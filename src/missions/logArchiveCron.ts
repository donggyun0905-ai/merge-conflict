import { parseCrontab, readCrontab } from '../cron/cron'
import type { CronJob } from '../cron/cron'
import { gunzipBytes, isGzip, unpackTar } from '../terminal/archive'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { LOG_DIR } from '../terminal/server'
import { ranCommand } from '../terminal/workspace'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 미들 · Linux (docs/GAPS_PLAN.md G-7c): commute-api's rotated logs pile up in /var/log (a small
 * volume that once filled and took the service down). Write a script that bundles the rotated logs
 * into one dated .tar.gz in archive/, removes the bundled logs, and deletes bundles older than 7
 * days; run it once by hand to see it work, then give it to cron for 03:00 every night.
 */

export const OLD = `${LOG_DIR}/old`
export const ARCHIVE = `${LOG_DIR}/archive`
export const SCRIPT = `${HOME}/bin/archive-logs.sh`
const MARK = `${LOG_DIR}/.scenario-archive`
/** Rotated logs waiting to be bundled. */
export const ROTATED = ['app-2026-03-09.log', 'app-2026-03-10.log', 'app-2026-03-11.log', 'app-2026-03-12.log']
/** Bundles already in the archive and how many days ago they changed. */
export const BUNDLES: [string, number][] = [
  ['app-2026-02-27.tar.gz', 13],
  ['app-2026-03-02.tar.gz', 10],
  ['app-2026-03-04.tar.gz', 8],
  ['app-2026-03-06.tar.gz', 6],
  ['app-2026-03-08.tar.gz', 4],
]
const kept = BUNDLES.filter(([, d]) => d <= 7).map(([n]) => n)
const expired = BUNDLES.filter(([, d]) => d > 7).map(([n]) => n)

function rotated(name: string): string {
  const day = name.slice(4, 14)
  const lines: string[] = []
  for (let i = 0; i < 200; i++)
    lines.push(
      `${day} ${String(8 + (i % 10)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}:00 INFO  BusController - GET /api/bus 200 (${100 + (i % 37)}ms)`,
    )
  return lines.join('\n') + '\n'
}

async function prepare(disk: Disk) {
  await disk.mkdirp(OLD)
  await disk.mkdirp(ARCHIVE)
  await disk.mkdirp(`${HOME}/bin`)
  if (await disk.exists(MARK)) return
  for (const name of ROTATED) await disk.writeText(`${OLD}/${name}`, rotated(name))
  for (const [name, days] of BUNDLES) {
    await disk.writeText(`${ARCHIVE}/${name}`, '')
    const t = new Date(Date.now() - days * 86_400_000)
    await disk.pfs.utimes(`${ARCHIVE}/${name}`, t, t)
  }
  await disk.writeText(MARK, 'prepared')
}

/** A new .tar.gz in the archive holding every rotated log. */
async function bundled(disk: Disk): Promise<boolean> {
  if (!(await disk.isDir(ARCHIVE))) return false
  for (const name of await disk.pfs.readdir(ARCHIVE)) {
    if (BUNDLES.some(([n]) => n === name) || !/\.(tar\.gz|tgz)$/.test(name)) continue
    const bytes = (await disk.pfs.readFile(`${ARCHIVE}/${name}`)) as Uint8Array
    if (!isGzip(bytes)) continue
    const entries = unpackTar(await gunzipBytes(bytes).catch(() => new Uint8Array()))
    if (entries && ROTATED.every((r) => entries.some((e) => e.name.split('/').pop() === r))) return true
  }
  return false
}

const has = (disk: Disk, name: string) => disk.exists(`${ARCHIVE}/${name}`)
const rotatedLeft = async (disk: Disk) => {
  const names = (await disk.isDir(OLD)) ? await disk.pfs.readdir(OLD) : []
  return names.filter((n) => n.endsWith('.log'))
}

async function scriptText(ws: Workspace) {
  return ws.disk.readText(SCRIPT).catch(() => '')
}

/** The crontab line that runs the script, if any. */
async function archiveJob(ws: Workspace): Promise<CronJob | null> {
  const text = await readCrontab(ws.disk)
  return text ? (parseCrontab(text).jobs.find((j) => /archive-logs\.sh/.test(j.command)) ?? null) : null
}

/** Once a night, in the quiet hours (00–06), every day. */
const nightly = (j: CronJob) =>
  j.minute.size === 1 &&
  j.hour.size === 1 &&
  [...j.hour][0]! <= 6 &&
  j.dom.size === 31 &&
  j.month.size === 12 &&
  j.dow.size === 7

export const logArchiveCron: MissionDef = {
  id: 'log-archive-cron',
  title: '매일 새벽 오래된 로그 묶기 (tar · cron)',
  summary:
    '/var/log 가 또 차 간다. 돌린 로그를 날짜 붙은 .tar.gz 하나로 묶고 지우고, 7일 지난 묶음은 지우는 스크립트 ~/bin/archive-logs.sh 를 써서 손으로 한 번 돌려 보고, cron 에 매일 새벽 3시로 맡긴다.',
  rank: '미들',
  skill: 'Linux',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'linux-cron',
  names: ['/var/log/commute-api/old', '/var/log/commute-api/archive', '~/bin/archive-logs.sh', 'crontab'],
  parSeconds: 600,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'look',
      label: '무엇이 쌓였는지 보기: old/ 의 돌린 로그와 archive/ 의 묶음',
      hint: '`ls -l /var/log/commute-api/old /var/log/commute-api/archive` 와 `du -sh /var/log/commute-api/*`. 날짜를 보려면 `find /var/log/commute-api/archive -mtime +7`.',
      gui: '**터미널** 앱에서 `ls -l /var/log/commute-api/old` 와 `ls -l /var/log/commute-api/archive`.',
      check: async (ws) =>
        ranCommand(ws, ['shell'], /\b(ls|du|find|tree)\b.*\/var\/log\/commute-api\/(old|archive|\*)/),
    },
    {
      id: 'script',
      label: '~/bin/archive-logs.sh 쓰기: tar 로 묶기 · 묶은 로그 지우기 · 7일 지난 묶음 지우기 (실행 권한까지)',
      hint: "세 줄이면 돼요. `cd /var/log/commute-api/old && tar -czf /var/log/commute-api/archive/app-$(date +%F).tar.gz *.log && rm *.log` 그리고 `find /var/log/commute-api/archive -name '*.tar.gz' -mtime +7 -delete`. `&&` 로 이어야 묶기가 실패했을 때 지우지 않아요. 마지막에 `chmod +x ~/bin/archive-logs.sh`.",
      gui: '코드 앱 위 칸에 `~/bin/archive-logs.sh` 를 쓰면 새 파일이 열려요. 줄을 쓰고 저장한 뒤 터미널에서 `chmod +x ~/bin/archive-logs.sh`.',
      check: async (ws) => {
        const text = await scriptText(ws)
        if (!/\btar\s+-?\w*c\w*/.test(text) || !/-mtime\s+\+7/.test(text) || !/-delete\b/.test(text)) return false
        const mode = (await ws.disk.pfs.stat(SCRIPT)).mode
        return (mode & 0o100) !== 0
      },
      async stuck(ws) {
        const text = await scriptText(ws)
        if (!text) return null
        if (!/\btar\b/.test(text)) return '묶는 줄이 없어요: `tar -czf 묶음.tar.gz *.log`.'
        if (!/-mtime\s+\+7/.test(text))
          return "7일 지난 묶음을 지우는 줄: `find /var/log/commute-api/archive -name '*.tar.gz' -mtime +7 -delete`."
        if (/\brm\b/.test(text) && !/&&\s*rm\b/.test(text))
          return '`rm` 은 `tar … && rm *.log` 처럼 묶기가 성공했을 때만 돌게 이어요. 묶기가 실패해도 로그가 지워지면 되돌릴 수 없어요.'
        if (((await ws.disk.pfs.stat(SCRIPT)).mode & 0o100) === 0)
          return 'cron 은 `/home/intern/bin/archive-logs.sh` 처럼 바로 실행해요. 실행 권한이 있어야 해요: `chmod +x ~/bin/archive-logs.sh`.'
        return null
      },
    },
    {
      id: 'run',
      label: '손으로 한 번 돌려 보기: 새 묶음이 생기고, 돌린 로그와 7일 지난 묶음만 사라짐',
      hint: '`~/bin/archive-logs.sh` 다음 `ls /var/log/commute-api/old /var/log/commute-api/archive`. 새 .tar.gz 안에 로그 4개 (`tar -tzf`), 13 · 10 · 8일 된 묶음은 없고 6 · 4일 된 것은 남아요.',
      gui: '터미널 앱에서 `~/bin/archive-logs.sh` 다음 `ls -l /var/log/commute-api/archive`.',
      check: async (ws) => {
        const d = ws.disk
        if (!(await bundled(d)) || (await rotatedLeft(d)).length) return false
        for (const n of expired) if (await has(d, n)) return false
        for (const n of kept) if (!(await has(d, n))) return false
        return true
      },
      async stuck(ws) {
        const d = ws.disk
        for (const n of kept)
          if (!(await has(d, n)))
            return `${n} 은 아직 7일이 안 됐는데 지워졌어요. \`-mtime +7\` (7일 넘은 것) 인지 봐요. 업무는 기록실에서 다시 할 수 있어요.`
        if ((await rotatedLeft(d)).length && (await bundled(d)))
          return '묶음은 생겼는데 old/ 의 로그가 남았어요. 묶은 뒤 `&& rm *.log`.'
        if (!(await rotatedLeft(d)).length && !(await bundled(d)))
          return '로그는 지워졌는데 그 로그가 든 묶음이 없어요. 묶음 이름과 `-C` · `cd` 위치를 봐요.'
        return null
      },
    },
    {
      id: 'cron',
      label: 'cron 에 맡기기: 매일 새벽 3시 (0 3 * * *) 에 스크립트를 경로째',
      hint: "`echo '0 3 * * * /home/intern/bin/archive-logs.sh' | crontab -` 다음 `crontab -l`. 이미 crontab 이 있으면 `crontab -e` 로 한 줄 더해요 (파이프로 넣으면 통째로 바뀌어요).",
      gui: '터미널 앱에서 `crontab -e` → `o` → `0 3 * * * /home/intern/bin/archive-logs.sh` → Esc → `:wq` → `crontab -l`.',
      check: async (ws) => {
        const job = await archiveJob(ws)
        return !!job && nightly(job) && ranCommand(ws, ['shell'], /\bcrontab\s+-l\b/)
      },
      async stuck(ws) {
        const job = await archiveJob(ws)
        if (!job) return null
        if (!nightly(job))
          return '하루 한 번, 사람이 없는 새벽에: 분 · 시를 하나씩 (`0 3`), 나머지 셋은 `*`. 예) `0 3 * * * /home/intern/bin/archive-logs.sh`.'
        if (!/^(\/|~\/|bash\s+\/)/.test(job.command))
          return 'cron 은 집 폴더에서 돌아요. 스크립트는 `/home/intern/bin/archive-logs.sh` 처럼 처음부터 경로로 써요.'
        return '넣었으면 `crontab -l` 로 들어갔는지 확인해요.'
      },
    },
  ],

  solution: [
    {
      title: '무엇이 쌓였나',
      commands: [
        'ls -l /var/log/commute-api/old',
        'ls -l /var/log/commute-api/archive',
        "find /var/log/commute-api/archive -name '*.tar.gz' -mtime +7",
      ],
      text: '돌린 로그 4개가 그대로 쌓였고, 묶음 중 셋은 7일이 넘었어요.',
    },
    {
      title: '스크립트',
      commands: [
        'mkdir -p ~/bin',
        "echo 'cd /var/log/commute-api/old && tar -czf /var/log/commute-api/archive/app-$(date +%F).tar.gz *.log && rm *.log' > ~/bin/archive-logs.sh",
        'echo "find /var/log/commute-api/archive -name \'*.tar.gz\' -mtime +7 -delete" >> ~/bin/archive-logs.sh',
        'chmod +x ~/bin/archive-logs.sh',
        'cat ~/bin/archive-logs.sh',
      ],
      text: '작은따옴표 안의 `$(date +%F)` 는 지금 풀리지 않고 스크립트가 돌 때 그날 날짜가 돼요. `&& rm` 이라 묶기가 실패하면 지우지 않아요.',
    },
    {
      title: '손으로 한 번',
      commands: ['~/bin/archive-logs.sh', 'ls /var/log/commute-api/old', 'ls -l /var/log/commute-api/archive'],
      text: 'cron 에 넣기 전에 손으로 돌려 봐요. 새벽 3시에 처음 실패하면 아무도 모르니까요.',
    },
    {
      title: 'cron 에 맡기기',
      commands: ["echo '0 3 * * * /home/intern/bin/archive-logs.sh' | crontab -", 'crontab -l'],
      text: '매일 03:00. 내일 아침 `/var/log/cron.log` 에 `CMD (/home/intern/bin/archive-logs.sh)` 줄이 있으면 돌았던 거예요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'taesik',
        text: '/var/log 가 또 70% 넘었어요. 지난번처럼 꽉 차면 서비스가 죽어요. 돌린 로그를 매일 새벽에 묶고, 일주일 지난 묶음은 지우게 해 주세요. 사람 손 말고 cron 으로.',
      },
    ],
    steps: {
      look: [
        {
          from: 'taesik',
          text: 'old/ 에 로그 4개, archive/ 에 묶음 5개. 스크립트로 만들어요. 한 번에 다 하는 세 줄짜리.',
        },
      ],
      script: [{ from: 'taesik', text: '바로 cron 에 넣지 말고, 손으로 한 번 돌려서 결과를 눈으로 봐요.' }],
      run: [{ from: 'taesik', text: '7일 넘은 것만 사라졌네요. 이제 cron 에 매일 새벽 3시로.' }],
    },
    complete: [
      {
        from: 'taesik',
        text: '내일 아침 cron 로그에서 돌았는지 같이 봐요. 이런 건 한 번 만들어 두면 몇 년을 가요. 수고했어요.',
      },
      { from: 'angel', text: '손으로 먼저 돌려 본 거, 정말 좋은 습관이에요!' },
    ],
  },
}
