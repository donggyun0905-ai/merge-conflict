import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { APP_LOG, CONF, DEFAULT_CONF, ensureServer, readState, setting, writeState } from '../terminal/server'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

const STATIONS = ['강남', '판교', '여의도', '홍대입구', '잠실']
const MARK = '/srv/commute-api/.scenario-timeout'

/** This morning's log: normal traffic, slow responses, and bus API timeouts. */
export function timeoutLog(): string {
  const lines: string[] = []
  for (let i = 0; i < 140; i++) {
    const t = `2026-12-04 ${String(7 + Math.floor(i / 20)).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}:${String((i * 13) % 60).padStart(2, '0')}`
    const st = STATIONS[i % STATIONS.length]
    if (i % 11 === 5)
      lines.push(`${t} ERROR BusApiClient - timeout after 3000ms calling busarrivalservice (station=${st})`)
    else if (i % 7 === 3)
      lines.push(`${t} WARN  BusApiClient - slow response 2${((i * 37) % 900) + 100}ms (station=${st})`)
    else lines.push(`${t} INFO  CommuteController - GET /api/commute?station=${st} 200 (${30 + ((i * 17) % 90)}ms)`)
  }
  return lines.join('\n') + '\n'
}

export const errorLines = () =>
  timeoutLog()
    .split('\n')
    .filter((l) => l.includes(' ERROR '))

async function prepare(disk: Disk) {
  await disk.mkdirp(HOME)
  await ensureServer(disk)
  if (await disk.exists(MARK)) return
  await disk.writeText(APP_LOG, timeoutLog())
  await disk.writeText(CONF, DEFAULT_CONF)
  await writeState(disk, { status: 'active', reason: '', config: DEFAULT_CONF, restarts: 0 })
  await disk.writeText(MARK, 'prepared')
}

/** ~/errors.txt holds exactly the ERROR lines (line numbers from grep -n are fine). */
async function errorsSaved(ws: Workspace): Promise<boolean> {
  let text: string
  try {
    text = await ws.disk.readText(`${HOME}/errors.txt`)
  } catch {
    return false
  }
  const saved = text.split('\n').filter((l) => l.trim())
  const want = errorLines()
  return saved.length === want.length && want.every((e) => saved.some((s) => s.endsWith(e)))
}

const goodTimeout = (n: number | null) => n !== null && n >= 5000 && n <= 10000

export const apiTimeoutLogs: MissionDef = {
  id: 'api-timeout-logs',
  title: '버스 도착 정보 간헐적 실패 원인 찾기',
  summary: '서버 로그에서 에러만 골라 원인을 찾고, 타임아웃 설정을 늘려 서버를 다시 띄운다.',
  rank: '주니어',
  skill: 'Linux',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'linux-logs',
  names: ['~/errors.txt'],
  parSeconds: 300,
  parCommands: 7,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'errors',
      label: '로그에서 ERROR 줄만 골라 ~/errors.txt 로 저장',
      hint: '`grep ERROR /var/log/commute-api/app.log > ~/errors.txt` — `>` 는 화면 대신 파일로 보내요.',
      check: errorsSaved,
    },
    {
      id: 'config',
      label: '버스 API 타임아웃을 5초로 늘리기',
      hint: '에러는 전부 "timeout after 3000ms". `code /srv/commute-api/application.properties` 에서 `bus.api.timeout-ms=5000` 으로 바꾸고 저장해요.',
      check: async (ws) => goodTimeout(setting(await ws.disk.readText(CONF).catch(() => ''), 'bus.api.timeout-ms')),
    },
    {
      id: 'restart',
      label: '서버 재시작해서 새 설정 적용',
      hint: '설정 파일은 서버가 켜질 때만 읽어요. `systemctl restart commute-api` 후 `systemctl status commute-api`',
      check: async (ws) => {
        const s = await readState(ws.disk)
        return s.status === 'active' && goodTimeout(setting(s.config, 'bus.api.timeout-ms'))
      },
    },
  ],

  solution: [
    {
      title: '로그 훑어보기',
      commands: [
        'tail -n 5 /var/log/commute-api/app.log',
        'grep -c ERROR /var/log/commute-api/app.log',
        'grep ERROR /var/log/commute-api/app.log > ~/errors.txt',
      ],
      text: '로그는 140줄인데 ERROR 는 13줄뿐이다. grep 으로 필요한 줄만 골라내고 `>` 로 파일에 저장해 두면 보고할 때도 그대로 쓸 수 있다.',
    },
    {
      title: '원인과 설정',
      commands: ['cat ~/errors.txt', 'cat /srv/commute-api/application.properties'],
      edit: { file: CONF, find: 'bus.api.timeout-ms=3000', replace: 'bus.api.timeout-ms=5000' },
      text: '에러가 전부 "timeout after 3000ms" 이고, WARN 에는 2초대 후반 응답이 많다. 버스 API가 느린 시간대에 3초 제한을 넘긴 것. 타임아웃을 5초로 늘린다.',
    },
    {
      title: '다시 띄우기',
      commands: ['systemctl restart commute-api', 'systemctl status commute-api'],
      text: '서버 프로그램은 켜질 때 설정을 읽으므로, 파일만 고치면 아무것도 안 바뀐다. 재시작하고 status 로 active 인지 확인한다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '아침마다 버스 도착 정보가 가끔 안 뜬다고 민원이 와. 서버 로그 /var/log/commute-api/app.log 뒤져서 원인 찾고 고쳐.',
      },
      {
        from: 'angel',
        text: '로그가 길어도 겁먹지 말아요! `grep ERROR 파일` 로 에러 줄만 볼 수 있어요. 찾은 건 `> ~/errors.txt` 로 저장해 두면 보고할 때 편해요.',
      },
    ],
    steps: {
      errors: [
        {
          from: 'angel',
          text: '에러 메시지가 다 똑같죠? 몇 초에서 끊기는지 보고, /srv/commute-api 의 설정 파일을 열어 봐요.',
        },
      ],
      config: [{ from: 'devil', text: '파일 고쳤다고 끝이야? 서버는 켜질 때만 설정 읽어. 재시작해.' }],
    },
    complete: [
      { from: 'devil', text: '오후 내내 타임아웃 0건. 로그 보는 눈이 생겼네.' },
      { from: 'angel', text: 'grep, 리다이렉트, 재시작까지! 이제 서버 담당 다 됐네요' },
    ],
  },
}
