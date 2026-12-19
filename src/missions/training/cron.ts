import { CRON_LOG, nextRuns, parseCrontab, readCrontab } from '../../cron/cron'
import { gunzipBytes, gzipBytes, isGzip, unpackTar } from '../../terminal/archive'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · tar · gzip · cron (docs/GAPS_PLAN.md G-7c, 미들, the morning of `log-archive-cron`),
 * taught by 오태식: read a compressed log without unpacking it (zcat), compress one keeping the
 * original (gzip -k), bundle the folder (tar czf) and look inside (tar tzf), then hand a small job to
 * cron, watch it run on the game clock, clear archives older than 7 days with find (looking before
 * -delete), and take the practice line out of the crontab again.
 */

export const EDU = `${HOME}/edu-cron`
const LOGS = `${EDU}/logs`
const ARCHIVE = `${EDU}/archive`
export const TICK = `${EDU}/tick.log`
/** Old bundles in the archive and how many days ago they changed: two are past 7 days. */
export const OLD_BUNDLES: [string, number][] = [
  ['logs-0218.tar.gz', 12],
  ['logs-0220.tar.gz', 10],
  ['logs-0226.tar.gz', 4],
  ['logs-0227.tar.gz', 3],
]

function logOf(day: string, errors: number): string {
  const lines: string[] = []
  for (let i = 0; i < 40; i++) {
    const t = `2026-${day.slice(0, 2)}-${day.slice(2)} 09:${String(i).padStart(2, '0')}:00`
    lines.push(
      i < errors ? `${t} ERROR BusApiClient - timeout after 3000ms` : `${t} INFO  BusController - GET /api/bus 200`,
    )
  }
  return lines.join('\n') + '\n'
}

async function prepare(disk: Disk, fresh: boolean) {
  if (!fresh && (await disk.exists(EDU))) return
  if (await disk.exists(EDU)) await removeTree(disk, EDU)
  await disk.mkdirp(LOGS)
  await disk.mkdirp(ARCHIVE)
  await disk.pfs.writeFile(`${LOGS}/app-0301.log.gz`, await gzipBytes(new TextEncoder().encode(logOf('0301', 7))), {
    mode: 0o644,
  })
  await disk.writeText(`${LOGS}/app-0302.log`, logOf('0302', 3))
  await disk.writeText(`${LOGS}/app-0303.log`, logOf('0303', 0))
  for (const [name, days] of OLD_BUNDLES) {
    await disk.writeText(`${ARCHIVE}/${name}`, '')
    const t = new Date(Date.now() - days * 86_400_000)
    await disk.pfs.utimes(`${ARCHIVE}/${name}`, t, t)
  }
}

async function removeTree(disk: Disk, path: string) {
  if (!(await disk.isDir(path))) return disk.pfs.unlink(path)
  for (const name of await disk.pfs.readdir(path)) await removeTree(disk, `${path}/${name}`)
  await disk.pfs.rmdir(path)
}

const cmd = (ws: Workspace, re: RegExp) => ranCommand(ws, ['shell'], re)

/** A .tar.gz in the archive folder with the three logs under logs/. */
async function bundleMade(ws: Workspace): Promise<boolean> {
  if (!(await ws.disk.isDir(ARCHIVE))) return false
  for (const name of await ws.disk.pfs.readdir(ARCHIVE)) {
    if (OLD_BUNDLES.some(([n]) => n === name) || !/\.(tar\.gz|tgz)$/.test(name)) continue
    const bytes = (await ws.disk.pfs.readFile(`${ARCHIVE}/${name}`)) as Uint8Array
    if (!isGzip(bytes)) continue
    const entries = unpackTar(await gunzipBytes(bytes).catch(() => new Uint8Array()))
    if (entries && entries.filter((e) => /(^|\/)app-030[123]\.log/.test(e.name)).length >= 3) return true
  }
  return false
}

/** The crontab line writing to the practice tick log, if there is one. */
async function tickJob(ws: Workspace) {
  const text = await readCrontab(ws.disk)
  return text ? (parseCrontab(text).jobs.find((j) => /edu-cron\/tick\.log/.test(j.command)) ?? null) : null
}

const exists = (ws: Workspace, name: string) => ws.disk.exists(`${ARCHIVE}/${name}`)

export const cronTraining: MissionDef = {
  id: 'edu-cron-basics',
  title: '기초 교육: tar · gzip · cron',
  summary:
    '압축한 로그를 풀지 않고 읽고 (zcat), 원본을 두고 압축하고 (gzip -k), 폴더째 묶어 (tar czf) 안을 본다 (tar tzf). 몇 분마다 도는 작업을 crontab 에 넣어 게임 시계로 도는 걸 확인하고, 7일 지난 묶음을 find 로 먼저 본 다음 지우고, 연습 줄을 crontab 에서 뺀다.',
  rank: '미들',
  skill: 'Linux',
  service: '기초 교육',
  from: 'angel',
  chapter: 'linux-cron',
  names: ['~/edu-cron', 'crontab', '/var/log/cron.log'],
  parSeconds: 600,
  parCommands: 12,

  setup: (disk) => prepare(disk, true),
  prepareWork: (disk) => prepare(disk, false),

  steps: [
    {
      id: 'zcat',
      label: '압축된 로그를 풀지 않고 ERROR 세기: zcat … | grep -c ERROR',
      hint: '`zcat ~/edu-cron/logs/app-0301.log.gz | grep -c ERROR` → 7. `cat` 으로 보면 깨진 글자만 나와요 (gzip 바이트).',
      gui: '**터미널** 앱에서 `zcat ~/edu-cron/logs/app-0301.log.gz | grep -c ERROR`.',
      check: async (ws) => cmd(ws, /\bzcat\b.*app-0301\.log\.gz/),
    },
    {
      id: 'gzip',
      label: '원본을 두고 app-0302.log 압축하기: gzip -k',
      hint: '`gzip -k ~/edu-cron/logs/app-0302.log` → `app-0302.log.gz` 가 생기고 원본도 남아요. `-k` 없이 하면 원본이 사라져요 (그래도 괜찮아요, `gunzip` 으로 되돌려요).',
      gui: '터미널 앱에서 `gzip -k ~/edu-cron/logs/app-0302.log` 다음 `ls -l ~/edu-cron/logs`.',
      check: async (ws) => ws.disk.exists(`${LOGS}/app-0302.log.gz`),
    },
    {
      id: 'tar',
      label: 'logs 폴더를 archive/ 에 .tar.gz 로 묶고 tar -tzf 로 안 보기',
      hint: '`tar -czf ~/edu-cron/archive/logs-0303.tar.gz -C ~/edu-cron logs` (`-C` 로 그 폴더에서 묶으면 안의 이름이 `logs/…` 로 짧아요) → `tar -tzf ~/edu-cron/archive/logs-0303.tar.gz`.',
      gui: '터미널 앱에서 `tar -czf ~/edu-cron/archive/logs-0303.tar.gz -C ~/edu-cron logs` 다음 `tar -tzf` 로 목록.',
      check: async (ws) => (await bundleMade(ws)) && cmd(ws, /\btar\s+(-?\w*t\w*|--list)\b/),
      async stuck(ws) {
        if (!(await bundleMade(ws))) return null
        return '묶음은 됐어요. 풀지 않고 안을 보는 건 `tar -tzf 묶음.tar.gz` (t = 목록).'
      },
    },
    {
      id: 'crontab',
      label: 'crontab 에 몇 분마다 도는 줄 넣기: date >> ~/edu-cron/tick.log',
      hint: "`echo '*/2 * * * * date >> /home/intern/edu-cron/tick.log' | crontab -` 다음 `crontab -l`. 칸은 분 시 일 월 요일. 터미널 앱이면 `crontab -e` 로 vim 에서 써도 돼요.",
      gui: '터미널 앱에서 `crontab -e` → `o` 로 새 줄 → `*/2 * * * * date >> /home/intern/edu-cron/tick.log` → Esc → `:wq`.',
      // Once it has run, taking the line out later (the last step) keeps this step done.
      check: async (ws) => {
        if ((await ws.disk.readText(CRON_LOG).catch(() => '')).includes('edu-cron/tick.log')) return true
        const job = await tickJob(ws)
        const now = Date.UTC(2026, 2, 3, 9, 0)
        return !!job && (nextRuns(job, now, 1)[0] ?? Infinity) - now <= 10 * 60_000
      },
      async stuck(ws) {
        const job = await tickJob(ws)
        if (!job) return null
        return '그 줄은 너무 드물게 돌아요. 연습이니 10분 안에 돌게: `*/2 * * * *` (2분마다).'
      },
    },
    {
      id: 'ran',
      label: 'cron 이 돌 때까지 기다렸다가 tick.log 와 /var/log/cron.log 확인',
      hint: '게임 시계로 몇 분 지나면 돌아요. `cat ~/edu-cron/tick.log` 에 날짜가 쌓이고, `tail -3 /var/log/cron.log` 에 `CRON[…]: (dev) CMD (…)` 줄이 있어요.',
      gui: '터미널 앱에서 몇 분 뒤 `cat ~/edu-cron/tick.log` 와 `tail -3 /var/log/cron.log`.',
      check: async (ws) =>
        (await ws.disk.readText(TICK).catch(() => '')).trim().length > 0 &&
        (await ws.disk.readText(CRON_LOG).catch(() => '')).includes('edu-cron/tick.log'),
    },
    {
      id: 'find',
      label: '7일 지난 묶음 지우기: 먼저 find … -mtime +7 로 보고, 그다음 -delete',
      hint: "`find ~/edu-cron/archive -name '*.tar.gz' -mtime +7` 로 무엇이 지워질지 보고 (0218 · 0220 두 개), 같은 줄 끝에 `-delete`.",
      gui: "터미널 앱에서 `find ~/edu-cron/archive -name '*.tar.gz' -mtime +7` → 확인 → 끝에 ` -delete` 를 붙여 다시.",
      check: async (ws) =>
        cmd(ws, /\bfind\b.*-mtime\s+\+7(?!.*-delete)/) &&
        !(await exists(ws, 'logs-0218.tar.gz')) &&
        !(await exists(ws, 'logs-0220.tar.gz')) &&
        (await exists(ws, 'logs-0226.tar.gz')) &&
        (await exists(ws, 'logs-0227.tar.gz')),
      async stuck(ws) {
        if (!(await exists(ws, 'logs-0226.tar.gz')) || !(await exists(ws, 'logs-0227.tar.gz')))
          return '최근 묶음 (0226 · 0227) 까지 지웠어요. 7일 지난 것만 지워야 해요. 교육은 기록실에서 다시 할 수 있어요.'
        if (!cmd(ws, /\bfind\b.*-mtime\s+\+7(?!.*-delete)/))
          return '`-delete` 는 되돌릴 수 없어요. 먼저 `-delete` 없이 같은 find 를 돌려 목록을 보는 습관이에요.'
        return null
      },
    },
    {
      id: 'cleanup',
      label: '연습 줄을 crontab 에서 빼기 (crontab -r 이나 crontab -e)',
      hint: '`crontab -r` (crontab 전체를 지움) 이나 `crontab -e` 로 그 줄만 지우기. 그대로 두면 2분마다 계속 돌아요.',
      gui: '터미널 앱에서 `crontab -e` → 그 줄에서 `dd` → `:wq`. 또는 `crontab -r`.',
      check: async (ws) =>
        cmd(ws, /\bcrontab\b/) && !(await tickJob(ws)) && !!(await ws.disk.readText(TICK).catch(() => '')),
    },
  ],

  solution: [
    {
      title: '압축된 로그 읽기 · 압축하기',
      commands: [
        'zcat ~/edu-cron/logs/app-0301.log.gz | grep -c ERROR',
        'gzip -k ~/edu-cron/logs/app-0302.log',
        'ls ~/edu-cron/logs',
      ],
      text: '`zcat` 은 풀어서 보여 주기만 해요 (파일은 그대로). `gzip -k` 는 원본을 남겨요. 글 로그는 보통 10분의 1 이하로 줄어요.',
    },
    {
      title: '폴더째 묶기',
      commands: [
        'tar -czf ~/edu-cron/archive/logs-0303.tar.gz -C ~/edu-cron logs',
        'tar -tzf ~/edu-cron/archive/logs-0303.tar.gz',
      ],
      text: 'c 만들기 · z gzip · f 파일 이름. `-C` 는 "그 폴더에서" 라 안의 이름이 `logs/…` 로 짧아져요. 풀 때는 `tar -xzf 묶음 -C 어디`.',
    },
    {
      title: 'cron 에 맡기기',
      commands: ["echo '*/2 * * * * date >> /home/intern/edu-cron/tick.log' | crontab -", 'crontab -l'],
      text: '분 시 일 월 요일 명령. `*/2` 는 2분마다. cron 은 집 폴더에서, 화면 없이 돌아요. 게임 시계로 몇 분 지나면 tick.log 에 줄이 생겨요.',
    },
    {
      title: '돌았는지 보기 (몇 분 뒤)',
      waitMinutes: 5,
      commands: ['cat ~/edu-cron/tick.log', 'tail -3 /var/log/cron.log'],
      text: '돌았는지는 cron 로그 (`CMD (…)`), 무엇을 했는지는 결과 파일로 봐요.',
    },
    {
      title: '오래된 묶음 지우기',
      commands: [
        "find ~/edu-cron/archive -name '*.tar.gz' -mtime +7",
        "find ~/edu-cron/archive -name '*.tar.gz' -mtime +7 -delete",
        'ls ~/edu-cron/archive',
      ],
      text: '`-mtime +7` 은 바뀐 지 7일이 넘은 것. `-delete` 는 되돌릴 수 없으니 먼저 목록을 봐요.',
    },
    {
      title: '연습 줄 빼기',
      commands: ['crontab -r', 'crontab -l'],
      text: '연습 줄은 지워요. 회사 crontab 에 아무도 모르는 줄이 남으면 다음 사람이 고생해요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '오늘은 로그를 묶고 줄이고, 정해진 시각에 돌리는 법을 배워요. {{taesik}} 님이 알려 줄 거예요!',
      },
      {
        from: 'taesik',
        text: '오태식입니다. 사람이 매일 새벽에 로그를 지우러 올 수는 없잖아요. 압축부터 하고, cron 에게 맡기는 데까지 가 봅시다.',
      },
    ],
    steps: {
      zcat: [{ from: 'taesik', text: '풀지 않고 읽었죠. 이제 하나를 직접 줄여 봐요. 원본은 남기고.' }],
      gzip: [{ from: 'taesik', text: '파일 하나씩은 gzip. 폴더째 하나로 묶을 땐 tar 예요.' }],
      tar: [{ from: 'taesik', text: '좋아요. 이걸 매일 손으로 하면 안 되겠죠. crontab 에 한 줄.' }],
      crontab: [{ from: 'taesik', text: '넣었으면 기다려요. 게임 시계로 몇 분이면 돌아요. 돌았는지는 cron 로그에서.' }],
      ran: [{ from: 'taesik', text: '돌았네요. 이제 오래된 묶음 정리. -delete 는 꼭 마지막에 붙여요.' }],
      find: [{ from: 'taesik', text: '마지막으로 연습 줄을 빼요. 두면 2분마다 계속 돌아요.' }],
    },
    complete: [
      {
        from: 'taesik',
        text: '묶고, 줄이고, 맡기고, 오래된 건 보고 나서 지우기. 오늘 업무가 딱 이거예요. 수고했어요.',
      },
    ],
  },
}
