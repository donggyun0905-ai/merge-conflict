import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import {
  APP_LOG,
  CONF,
  DEFAULT_CONF,
  ensureServer,
  readState,
  restartService,
  setting,
  textSetting,
  writeState,
} from '../terminal/server'
import { ranCommand } from '../terminal/workspace'
import type { HttpRecord, Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 미들 긴급 · HTTP: at the morning peak the public bus API (apis.data.go.kr) takes 9 seconds, past our
 * 5 s timeout, so /api/bus answers 504 while the rest of the service is fine. Find which path fails
 * (curl -w), read why (journalctl), and degrade gracefully: serve the cached answer marked stale
 * (`bus.api.fallback=cache`) instead of waiting longer (a 10 s timeout piles up threads). Restart,
 * check with curl, and post a short incident update.
 */
export const UPDATE_FILE = `${HOME}/oncall/api/update.md`
export const API_MARK = '/srv/commute-api/.scenario-5xx'
export const UPSTREAM_MS = 9200
const MAX_TIMEOUT = 5000
const BUS = "'localhost:8080/api/bus?station=228000710'"
const DUST = "'localhost:8080/api/dust?region=수원'"

/** This morning's errors: the public bus API is slow, everything else answers. */
export function peakLog(): string {
  const lines: string[] = []
  for (let i = 0; i < 60; i++) {
    const t = `2026-12-14 08:${String(i).padStart(2, '0')}:${String((i * 17) % 60).padStart(2, '0')}`
    if (i % 3 === 0)
      lines.push(
        `${t} ERROR BusApiClient - timeout after 5000ms calling busarrivalservice (upstream took ${UPSTREAM_MS}ms)`,
      )
    else if (i % 3 === 1) lines.push(`${t} WARN  BusController - GET /api/bus 504 (5004ms)`)
    else lines.push(`${t} INFO  DustController - GET /api/dust 200 (${80 + (i % 9)}ms)`)
  }
  return lines.join('\n') + '\n'
}

const PEAK_CONF = DEFAULT_CONF.replace('bus.api.timeout-ms=3000', `bus.api.timeout-ms=${MAX_TIMEOUT}`)

async function prepare(disk: Disk) {
  await disk.mkdirp(HOME)
  await ensureServer(disk)
  if (await disk.exists(API_MARK)) return
  await disk.writeText(APP_LOG, peakLog())
  await disk.writeText(CONF, PEAK_CONF)
  const s = await readState(disk)
  await writeState(disk, { ...s, status: 'active', reason: '', config: PEAK_CONF, busUpstreamMs: UPSTREAM_MS })
  if (await disk.exists(UPDATE_FILE)) await disk.pfs.unlink(UPDATE_FILE)
  await disk.writeText(API_MARK, 'prepared')
}

/** When time runs out, 오태식 turns the cache fallback on and restarts the service. */
export async function recover5xx(disk: Disk) {
  const conf = (await disk.readText(CONF).catch(() => PEAK_CONF)).replace(/^bus\.api\.fallback=.*\n?/m, '')
  await disk.writeText(CONF, `${conf.replace(/\n?$/, '\n')}bus.api.fallback=cache\n`)
  await restartService(disk)
}

const log = (ws: Workspace) => ws.httpLog ?? []
const commute = (r: HttpRecord, path: string) =>
  new RegExp(`^http://(localhost|127\\.0\\.0\\.1|commute-api):8080${path.replace('/', '\\/')}(\\?|$)`).test(r.url)

const goodConf = (conf: string) => {
  const t = setting(conf, 'bus.api.timeout-ms')
  return textSetting(conf, 'bus.api.fallback') === 'cache' && t !== null && t <= MAX_TIMEOUT
}

const FIELDS = ['영향', '원인', '조치', '다음']

async function updateWritten(ws: Workspace): Promise<boolean> {
  const text = await ws.disk.readText(UPDATE_FILE).catch(() => '')
  return FIELDS.every((f) => new RegExp(`^[-*\\s]*${f}\\s*:\\s*\\S`, 'm').test(text))
}

export const api5xx: MissionDef = {
  id: 'api-5xx-spike',
  title: '[긴급] 출근 시간 버스 API 504 급증',
  summary:
    '출근 시간에 /api/bus 가 504 로 쏟아진다. 어느 경로가 문제인지 curl 로 좁히고, 로그로 원인을 보고, 기다리는 대신 캐시로 답하게 (bus.api.fallback=cache) 바꿔 다시 띄운 뒤, 상황 공유 글을 쓴다.',
  rank: '미들',
  skill: 'HTTP · API · Linux',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'linux-http',
  names: ['/srv/commute-api/application.properties', 'bus.api.fallback=cache', '~/oncall/api/update.md'],
  parSeconds: 600,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'scope',
      label: '어느 경로가 문제인지⟦: /api/bus 504, /api/dust 200¦: /api/bus 와 /api/dust 를 보내 견주기⟧',
      hint: `\`curl -s -o /dev/null -w '%{http_code} %{time_total}\\n' ${BUS}\` 와 같은 방법으로 \`${DUST}\`. 하나만 죽었으면 그 뒤쪽 (외부 API) 을 의심해요.`,
      gui: 'API 클라이언트에서 `버스 도착` 과 `미세먼지` 를 차례로 보내 상태 코드와 시간 (ms) 을 비교해요.',
      check: async (ws) =>
        log(ws).some((r) => commute(r, '/api/bus') && r.status === 504) &&
        log(ws).some((r) => commute(r, '/api/dust') && r.status === 200),
    },
    {
      id: 'why',
      label: '서비스 로그에서 원인 보기 (journalctl · grep)',
      hint: '`journalctl -u commute-api -p err -n 5`. 또는 `grep -c "timeout after" /var/log/commute-api/app.log`. 외부 버스 API 가 9초 넘게 걸려 우리 5초 타임아웃에 걸려요.',
      gui: '서버 관리 앱 `로그` 탭에서 ERROR 만 보기.',
      check: async (ws) =>
        ranCommand(ws, ['shell'], /\bjournalctl\b.*commute-api/) ||
        ranCommand(ws, ['shell'], /\bgrep\b.*(timeout|ERROR|504).*\/var\/log\/commute-api/),
    },
    {
      id: 'fallback',
      label: '기다리지 말고 캐시로 답하게: bus.api.fallback=cache (타임아웃은 5000 이하)',
      hint: '`code /srv/commute-api/application.properties` 에 `bus.api.fallback=cache` 한 줄을 더해요. 타임아웃을 10초로 늘리면 요청마다 스레드가 10초씩 잡혀 서버 전체가 느려져요. 5000 이하로 둬요.',
      gui: '코드 앱 위 칸에 `/srv/commute-api/application.properties` 를 쓰고 열어 한 줄 더하고 저장.',
      check: async (ws) => goodConf(await ws.disk.readText(CONF).catch(() => '')),
      async stuck(ws) {
        const conf = await ws.disk.readText(CONF).catch(() => '')
        const t = setting(conf, 'bus.api.timeout-ms')
        if (t !== null && t > MAX_TIMEOUT)
          return `타임아웃을 ${t}ms 로 늘렸네요. 외부가 9초 걸리는 동안 요청이 쌓여 스레드가 바닥나요 (다른 API 까지 느려져요). ${MAX_TIMEOUT} 이하로 두고 \`bus.api.fallback=cache\` 로 캐시를 내줘요.`
        if (/bus\.api\.fallback/.test(conf) && textSetting(conf, 'bus.api.fallback') !== 'cache')
          return '값은 `cache` 예요: `bus.api.fallback=cache` (띄어쓰기 · 따옴표 없이).'
        return null
      },
    },
    {
      id: 'restart',
      label: '다시 띄우고 curl 로 200 (X-Cache: STALE) 확인',
      hint: `\`systemctl restart commute-api\` → \`curl -si ${BUS} | head -5\`. 200 과 \`X-Cache: STALE\` 이면 앱은 몇 분 전 정보라도 보여 줘요.`,
      gui: '서버 관리 앱 `개요` 의 commute-api `재시작` → API 클라이언트 `버스 도착` → 응답 `헤더` 탭에서 X-Cache.',
      check: async (ws) => {
        const s = await readState(ws.disk)
        const last = log(ws)
          .filter((r) => commute(r, '/api/bus'))
          .at(-1)
        return s.status === 'active' && goodConf(s.config) && last?.status === 200
      },
      async stuck(ws) {
        const s = await readState(ws.disk)
        if (!goodConf(s.config) && goodConf(await ws.disk.readText(CONF).catch(() => '')))
          return '설정 파일은 고쳤어요. 서버는 켜질 때만 설정을 읽어요: `systemctl restart commute-api`.'
        return null
      },
    },
    {
      id: 'update',
      label: '상황 공유: ~/oncall/api/update.md 에 영향 · 원인 · 조치 · 다음',
      hint: "`mkdir -p ~/oncall/api` 그다음 한 줄씩: `echo '- 영향: 08시부터 버스 도착 504 (앱 빈 칸)' >> ~/oncall/api/update.md`, 원인 (외부 버스 API 9초) · 조치 (캐시로 응답, 몇 분 전 정보) · 다음 (외부 정상화 확인 후 되돌림, 서킷 브레이커 검토).",
      gui: '코드 앱 위 칸에 `~/oncall/api/update.md` 를 쓰면 새 파일이 열려요. 네 줄을 쓰고 저장.',
      check: updateWritten,
    },
  ],

  solution: [
    {
      title: '어디가 아픈가',
      commands: [
        `curl -s -o /dev/null -w '%{http_code} %{time_total}\\n' ${BUS}`,
        `curl -s -o /dev/null -w '%{http_code} %{time_total}\\n' ${DUST}`,
      ],
      text: '버스만 504 이고 5초 걸려요. 미세먼지는 200. 우리 서버 전체가 아니라 버스 뒤쪽 (외부 API) 이 문제예요.',
    },
    {
      title: '왜',
      commands: ['journalctl -u commute-api -p err -n 3', 'grep -c "timeout after" /var/log/commute-api/app.log'],
      text: '외부 버스 API 가 9.2초 걸려 5초 타임아웃에 걸렸어요. 우리 코드를 고쳐서 될 일이 아니에요.',
    },
    {
      title: '기다리지 말고 캐시로',
      commands: [
        'cat /srv/commute-api/application.properties',
        'echo bus.api.fallback=cache >> /srv/commute-api/application.properties',
      ],
      text: '타임아웃을 늘리면 요청이 쌓여 다른 API 까지 느려져요. 몇 분 전 정보라도 STALE 표시를 붙여 주는 게 빈 화면보다 나아요 (우아한 성능 저하).',
    },
    {
      title: '다시 띄우고 확인',
      commands: ['systemctl restart commute-api', `curl -si ${BUS} | head -5`],
      text: '200 과 X-Cache: STALE. 앱에는 "몇 분 전 정보" 가 떠요.',
    },
    {
      title: '상황 공유',
      commands: [
        'mkdir -p ~/oncall/api',
        "echo '- 영향: 08:00 부터 버스 도착 API 504, 앱 버스 칸 비어 있음' >> ~/oncall/api/update.md",
        "echo '- 원인: 외부 버스 정보 API 응답 9초 (우리 타임아웃 5초)' >> ~/oncall/api/update.md",
        "echo '- 조치: 캐시로 응답 (bus.api.fallback=cache), 몇 분 전 정보로 표시' >> ~/oncall/api/update.md",
        "echo '- 다음: 외부 API 정상화 확인 후 되돌림, 서킷 브레이커 검토, 30분 뒤 다시 공유' >> ~/oncall/api/update.md",
      ],
      text: '장애 중 공유는 짧게, 네 가지 (영향 · 원인 · 조치 · 다음) 로. 다음 공유 시각까지 적으면 묻는 사람이 줄어요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '[긴급] 출근 시간인데 버스 도착 API 가 504 로 쏟아진대. 고객센터 문의 폭주 중. 90분 안에 정리해.',
      },
    ],
    steps: {
      scope: [{ from: 'devil', text: '버스만이네. 로그 봐. 우리 문제야, 밖의 문제야?' }],
      why: [
        {
          from: 'taesik',
          text: '공공 API 가 9초씩 걸리네요. 타임아웃을 늘리면 스레드 다 잡혀요. 캐시로 버티는 설정 있어요: bus.api.fallback=cache.',
        },
      ],
      fallback: [{ from: 'devil', text: '설정만 바꾸면 안 돼. 다시 띄우고 실제로 200 나오는지 curl 로.' }],
      restart: [
        {
          from: 'devil',
          text: '살았네. 마지막으로 ~/oncall/api/update.md 에 영향 · 원인 · 조치 · 다음. 고객센터에 그대로 넘길 거야.',
        },
      ],
    },
    complete: [
      {
        from: 'devil',
        text: '정리 깔끔하네. 밖이 죽어도 우리는 버티는 것, 그게 미들이야. 다음 주에 서킷 브레이커 이야기해.',
      },
      { from: 'angel', text: '상황 공유 네 줄, 정말 좋았어요. 장애 때 그게 제일 어려워요!' },
    ],
  },
}
