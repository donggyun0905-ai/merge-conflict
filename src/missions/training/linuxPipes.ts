import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import { executable } from '../../terminal/perms'
import { ensureServer, readState } from '../../terminal/server'
import { EDU_WORKER_PID, eduWorkerRunning, startEduWorker } from '../../terminal/system'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 2차 · Linux 2부 (미들, before `slow-endpoint-report`): pipes, counting what shows up most
 * (sort | uniq -c | sort -rn), file permissions (ls -l · chmod +x · running a script) and processes
 * (ps · kill). Everything lives in ~/edu-pipes plus one practice process; the server is not touched.
 */
export const EDU_PIPES_DIR = `${HOME}/edu-pipes`
export const PIPES_LOG = `${EDU_PIPES_DIR}/access.log`
export const PIPES_TOP = `${EDU_PIPES_DIR}/top.txt`
export const PIPES_SCRIPT = `${EDU_PIPES_DIR}/count.sh`
export const PIPES_REPORT = `${EDU_PIPES_DIR}/report.txt`
const BUSY_LOOP = `${EDU_PIPES_DIR}/busy_loop.py`

/** method, path, status, how many times. 40 requests; 8 of them POST. */
const REQUESTS: [method: string, path: string, status: number, n: number][] = [
  ['GET', '/api/commute', 200, 14],
  ['GET', '/api/bus/arrivals', 200, 6],
  ['GET', '/api/bus/arrivals', 503, 3],
  ['GET', '/api/dust', 200, 6],
  ['POST', '/api/reports', 201, 5],
  ['POST', '/api/login', 200, 2],
  ['POST', '/api/login', 401, 1],
  ['GET', '/api/me', 200, 2],
  ['GET', '/api/me', 404, 1],
]

/** One request a line: `date time METHOD path status ms` (fields 1-6, split by spaces). */
export function pipesLog(): string {
  // Deal the requests round-robin so the same path is spread through the log, not in one block.
  const queues = REQUESTS.map(([m, p, s, n]) => Array.from({ length: n }, () => `${m} ${p} ${s}`))
  const order: string[] = []
  while (queues.some((q) => q.length)) for (const q of queues) if (q.length) order.push(q.shift()!)
  return (
    order
      .map((r, i) => {
        const t = `2026-12-10 09:${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i * 13) % 60).padStart(2, '0')}`
        return `${t} ${r} ${40 + ((i * 37) % 260)}ms`
      })
      .join('\n') + '\n'
  )
}

const count = (key: (m: string, p: string, s: number) => string) => {
  const out = new Map<string, number>()
  for (const [m, p, s, n] of REQUESTS) out.set(key(m, p, s), (out.get(key(m, p, s)) ?? 0) + n)
  return out
}
/** Requests per path, most first. */
export const pathCounts = () => [...count((_, p) => p)].sort((a, b) => b[1] - a[1])
export const statusCounts = () => count((_, __, s) => String(s))
export const POST_COUNT = REQUESTS.filter((r) => r[0] === 'POST').reduce((n, r) => n + r[3], 0)

export const COUNT_SCRIPT = [
  '#!/bin/bash',
  '# 상태 코드마다 요청 수를 세어 report.txt 에 적어요',
  "cut -d' ' -f5 ~/edu-pipes/access.log | sort | uniq -c | sort -rn > ~/edu-pipes/report.txt",
  'echo "report.txt 에 저장했어요"',
].join('\n')

async function prepare(disk: Disk) {
  await ensureServer(disk)
  await disk.mkdirp(EDU_PIPES_DIR)
  await disk.writeText(PIPES_LOG, pipesLog())
  // A fresh file, so a chmod from an earlier try does not carry over.
  for (const f of [PIPES_SCRIPT, PIPES_TOP, PIPES_REPORT]) if (await disk.exists(f)) await disk.pfs.unlink(f)
  await disk.writeText(PIPES_SCRIPT, COUNT_SCRIPT + '\n')
  await disk.writeText(BUSY_LOOP, '# 일부러 끝나지 않는 연습 프로그램 (교육용)\nwhile True:\n    pass\n')
  await startEduWorker(disk)
}

/** `   14 /api/commute` lines as uniq -c writes them. */
async function counted(ws: Workspace, path: string): Promise<[string, number][] | null> {
  const text = await ws.disk.readText(path).catch(() => null)
  if (text === null) return null
  const rows: [string, number][] = []
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    const m = /^\s*(\d+)\s+(\S+)\s*$/.exec(line)
    if (!m) return null
    rows.push([m[2]!, Number(m[1])])
  }
  return rows
}

async function topSaved(ws: Workspace): Promise<boolean> {
  const rows = await counted(ws, PIPES_TOP)
  const want = pathCounts()
  if (!rows || rows.length < 3) return false
  return want.slice(0, 3).every(([p, n], i) => rows[i]![0] === p && rows[i]![1] === n)
}

async function reportMade(ws: Workspace): Promise<boolean> {
  const rows = await counted(ws, PIPES_REPORT)
  const want = statusCounts()
  return !!rows && rows.length === want.size && rows.every(([s, n]) => want.get(s) === n)
}

async function scriptExecutable(ws: Workspace): Promise<boolean> {
  return ws.disk.pfs
    .stat(PIPES_SCRIPT)
    .then((s) => executable(s.mode))
    .catch(() => false)
}

const shell = (ws: Workspace, re: RegExp) => ranCommand(ws, ['shell'], re)

export const linuxPipesTraining: MissionDef = {
  id: 'edu-linux-pipes',
  title: '기초 교육: 파이프 · 권한 · 프로세스',
  summary:
    '~/edu-pipes 의 연습 로그를 파이프로 세고, count.sh 에 실행 권한을 줘서 돌리고, 연습 프로세스를 ps 로 찾아 kill 한다. 서버는 바꾸지 않는다.',
  rank: '미들',
  skill: 'Linux',
  service: '기초 교육',
  from: 'angel',
  chapter: 'linux-logs',
  names: ['~/edu-pipes/access.log', '~/edu-pipes/top.txt', '~/edu-pipes/count.sh'],
  parSeconds: 300,
  parCommands: 9,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'pipe',
      label: 'POST 요청 수 세기 (cat | grep | wc -l)',
      hint: '`cat ~/edu-pipes/access.log | grep POST | wc -l`. `|` (파이프) 는 앞 명령의 출력을 뒤 명령의 입력으로 넘겨요. 파일로 저장하지 않고 여러 명령을 이어 붙여요.',
      gui: `서버 관리 → \`파일\` 탭 → \`~ 홈\` → edu-pipes → access.log → 명령 잇기에 단계 둘: 글자가 든 줄만 (grep) \`POST\`, 줄 수 세기 (wc -l) → \`실행\`. 단계 사이의 | 가 파이프예요.`,
      // `cat file | grep POST | wc -l`, or the file given to grep itself (what the app's 명령 잇기 writes).
      check: async (ws) => shell(ws, /\bgrep\b[^|]*\|\s*wc\s+-l\b/),
    },
    {
      id: 'top',
      label: '가장 많이 불린 주소 3개를 ~/edu-pipes/top.txt 로 (sort | uniq -c | sort -rn | head)',
      hint: "`cut -d' ' -f4 ~/edu-pipes/access.log | sort | uniq -c | sort -rn | head -3 > ~/edu-pipes/top.txt` 그다음 `cat ~/edu-pipes/top.txt`. 4번째 칸이 주소예요. uniq 는 이웃한 같은 줄만 합치니까 먼저 sort 해요.",
      gui: `access.log 의 명령 잇기를 \`비우기\` → 칸 하나 고르기 (cut) 4번째 칸 → \`+ 많이 나온 순\` → 앞 몇 줄 (head) 3 → 파일로 저장 \`~/edu-pipes/top.txt\` → \`실행\`.`,
      check: topSaved,
    },
    {
      id: 'chmod',
      label: 'count.sh 에 실행 권한 주고 실행 (ls -l · chmod +x · ./count.sh)',
      hint: '`cd ~/edu-pipes` → `ls -l` 로 count.sh 의 권한 (`-rw-r--r--`) 을 봐요. `./count.sh` 는 x 가 없어서 "허가 거부". `chmod +x count.sh` → `ls -l` (`-rwxr-xr-x`) → `./count.sh` → `cat report.txt`.',
      gui: `서버 관리 \`파일\` 탭에서 edu-pipes 의 count.sh 를 고르면 권한 (-rw-r--r--) 이 보여요. \`실행 (…/count.sh)\` 은 "허가 거부" → \`실행 권한 주기 (chmod +x)\` → 다시 \`실행\`. report.txt 가 생겨요.`,
      check: async (ws) => (await scriptExecutable(ws)) && (await reportMade(ws)),
      async stuck(ws) {
        if (await scriptExecutable(ws)) return null
        if (!shell(ws, /(^|[\s;&|])(\.\/|~\/edu-pipes\/|\/home\/intern\/edu-pipes\/)count\.sh\b/)) return null
        return '"허가 거부" 는 실행 권한 (x) 이 없다는 뜻이에요. `chmod +x count.sh` 로 권한을 주고 다시 `./count.sh` 해요. `ls -l` 로 rw- 가 rwx 로 바뀐 걸 볼 수 있어요.'
      },
    },
    {
      id: 'kill',
      label: 'CPU 를 잡아먹는 연습 프로세스 끝내기 (ps aux | grep · kill)',
      hint: '`ps aux | grep edu-pipes` 로 busy_loop.py 의 PID (두 번째 칸) 를 찾아 `kill <PID>`. `ps aux | grep edu-pipes` 를 다시 하면 grep 자신만 남아요. 다른 프로세스 (commute-api 등) 는 건드리지 않아요.',
      gui: `서버 관리 → \`프로세스\` 탭 → 거르기 칸에 \`edu-pipes\` → busy_loop.py 줄의 \`끝내기\` → \`정말 끝내기\`. 다른 줄은 누르지 않아요.`,
      check: async (ws) => !(await eduWorkerRunning(ws.disk)),
      async stuck(ws) {
        if ((await readState(ws.disk)).status === 'failed' && shell(ws, /\bkill\b/))
          return `앗, 서버 프로그램 (commute-api) 이 꺼졌어요. \`systemctl restart commute-api\` 로 다시 켜고, 연습 프로세스 (PID ${EDU_WORKER_PID}) 만 끝내요.`
        if (shell(ws, /\bkill\s+(-\S+\s+)*[^\d\s-]/))
          return 'kill 에는 이름 말고 PID 숫자를 넣어요. `ps aux | grep edu-pipes` 의 두 번째 칸이 PID 예요 (이름으로 끝내려면 `pkill -f busy_loop`).'
        return null
      },
    },
  ],

  solution: [
    {
      title: '파이프로 잇기',
      commands: ['cat ~/edu-pipes/access.log | grep POST | wc -l'],
      text: `POST 요청은 ${POST_COUNT}개예요. cat 의 출력이 grep 으로, grep 의 출력이 wc 로 가요.`,
    },
    {
      title: '많이 나온 것 세기',
      commands: [
        "cut -d' ' -f4 ~/edu-pipes/access.log | sort | uniq -c | sort -rn | head -3 > ~/edu-pipes/top.txt",
        'cat ~/edu-pipes/top.txt',
      ],
      text: '주소만 잘라 (cut) → 같은 것끼리 모으고 (sort) → 세고 (uniq -c) → 많은 순 (sort -rn) → 위 3개 (head). 로그 분석에서 가장 많이 쓰는 줄이에요.',
    },
    {
      title: '권한과 스크립트',
      commands: ['cd ~/edu-pipes', 'ls -l', './count.sh', 'chmod +x count.sh', 'ls -l', './count.sh', 'cat report.txt'],
      text: 'rw-r--r-- 는 나 (읽기 · 쓰기), 그룹 (읽기), 다른 사람 (읽기). x 가 있어야 ./ 로 실행돼요. `bash count.sh` 는 권한 없이도 읽어서 실행해요.',
    },
    {
      title: '프로세스 끝내기',
      commands: ['ps aux | grep edu-pipes', `kill ${EDU_WORKER_PID}`, 'ps aux | grep edu-pipes'],
      text: 'ps 의 두 번째 칸이 PID, 세 번째가 CPU% 예요. kill 은 TERM 신호로 정중하게 끝내 달라고 하고, 안 끝나면 kill -9 로 강제로 끝내요.',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '오늘 Linux 2부 교육은 {{taesik}} 님이 해 줄 거예요. 로그 분석이 쉬워질 거예요!' },
      {
        from: 'taesik',
        text: '오태식입니다. 연습 폴더 `~/edu-pipes`. 먼저 파이프. `cat ~/edu-pipes/access.log | grep POST | wc -l`',
      },
    ],
    steps: {
      pipe: [
        {
          from: 'taesik',
          text: "많이 불린 주소 3개. `cut -d' ' -f4 ~/edu-pipes/access.log | sort | uniq -c | sort -rn | head -3 > ~/edu-pipes/top.txt`",
        },
      ],
      top: [
        {
          from: 'taesik',
          text: '권한. `cd ~/edu-pipes` → `ls -l` → `./count.sh`. 막힐 거예요. `chmod +x count.sh` 하고 다시.',
        },
      ],
      chmod: [
        {
          from: 'taesik',
          text: '마지막. 뭔가 CPU 를 먹어요. `ps aux | grep edu-pipes` 로 PID 찾고 `kill <PID>`.',
        },
      ],
    },
    complete: [
      {
        from: 'taesik',
        text: '끝. 파이프 · sort | uniq -c · chmod +x · ps · kill. 오늘 느린 API 보고서에 그대로 써요.',
      },
    ],
  },
}
