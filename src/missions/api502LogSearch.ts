import { readLogQueries, readStreams, logClock, parseQuery } from '../loki/engine'
import { HOSTS, ensureHost, hostRoot } from '../net/hosts'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { ranCommand } from '../terminal/workspace'
import type { Workspace } from '../terminal/workspace'
import { dealtMission, perDeal } from './dealt'
import type { MissionDef } from './types'

/**
 * 시니어 · 로그 검색 (docs/GAPS_PLAN.md G-5c-2): this morning 맑은 출근길 answered 502 for about four
 * minutes. Four servers, four log formats: instead of logging in to each and grepping, search them all
 * at once (logcli / the 로그 tab). nginx's 502s line up with commute-api's "too many clients", which is
 * PostgreSQL refusing connections, because the new station report on batch-01 opened 120 at 09:10.
 * Judged by the queries run (and the lines they showed) and the report.
 */

export const REPORT = `${HOME}/oncall/502-report.md`
const MARK = '/var/lib/mc/logs/scenario-502'
export const REPORT_JOB = 'station_report'
export const FATAL = 'FATAL:  sorry, too many clients already'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const pad = (n: number) => String(n).padStart(2, '0')
/** When the outage starts, in minutes of the day, and how many workers the new report opens. */
const start = () => perDeal(9 * 60 + 10, 8 * 60 + 40, 10 * 60 + 20, 7 * 60 + 50)
const workers = () => perDeal(120, 150, 80, 200)
const hm = (min: number) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`
const from = () => hm(start())
const till = () => hm(start() + 4)
const hour = () => Math.floor(start() / 60)
/** Seconds after 20 minutes before the outage → HH:MM:SS. */
const clock = (s: number) => {
  const t = (start() - 20) * 60 + s
  return `${pad(Math.floor(t / 3600))}:${pad(Math.floor(t / 60) % 60)}:${pad(t % 60)}`
}
/** The outage: four and a half minutes, in seconds after the lines begin. */
const FROM = 20 * 60
const TO = 24 * 60 + 30
const END = 40 * 60

/** The day's lines per server file (day = YYYY-MM-DD). */
export function scenario(day: string): Record<string, Record<string, string[]>> {
  const [y, m, d] = day.split('-')
  const nginxDay = `${d}/${MONTHS[Number(m) - 1]}/${y}`
  const access: string[] = []
  const app: string[] = []
  const pg: string[] = []
  const routes = ['/api/bus?station=228000710', '/api/dust?region=suwon', '/api/bus?station=228000455', '/api/stations']
  for (let s = 0; s <= END; s += 20) {
    const down = s >= FROM + 3 && s <= TO
    const route = routes[(s / 20) % routes.length]!
    access.push(
      `10.20.0.10 - - [${nginxDay}:${clock(s)} +0900] "GET ${route} HTTP/1.1" ${down ? '502 157' : `200 ${route.includes('dust') ? 233 : 812}`}`,
    )
    if (down && s % 40 === 0)
      app.push(
        `${day} ${clock(s)}.412 ERROR 1187 --- [nio-8080-exec-${(s / 40) % 9}] o.h.engine.jdbc.spi.SqlExceptionHelper : ${FATAL.replace('  ', ' ')}`,
      )
    else if (s % 300 === 0)
      app.push(
        `${day} ${clock(s)}.018  INFO 1187 --- [nio-8080-exec-2] c.d.commute.bus.BusController : station=228000710 arrivals=3`,
      )
    if (down && s % 30 === 0) pg.push(`${day} ${clock(s)}.118 KST [${2400 + s}] ${FATAL}`)
  }
  pg.unshift(
    `${day} ${clock(FROM)}.004 KST [2231] LOG:  connection authorized: user=report database=commute application_name=station_report`,
  )
  pg.push(
    `${day} ${clock(TO + 1)}.550 KST [2231] LOG:  disconnection: session time: 0:04:31 user=report database=commute`,
  )
  return {
    'web-01': { '/var/log/nginx/access.log': access, '/var/log/commute-api/app.log': app },
    'db-01': { '/var/log/postgresql/postgresql-16-main.log': pg.sort() },
    'batch-01': {
      '/var/log/cron.log': [`${day} ${clock(FROM)} CRON[3321]: (report) CMD (/opt/report/${REPORT_JOB}.sh)`],
      [`/var/log/batch/${REPORT_JOB}.log`]: [
        `${day} ${clock(FROM)} ${REPORT_JOB} 시작 (새 버전: 병렬 workers=${workers()}, 워커마다 DB 연결 1개)`,
        `${day} ${clock(TO)} ${REPORT_JOB} 끝 (rows=88412)`,
      ],
    },
  }
}

async function prepare(disk: Disk) {
  if (await disk.exists(MARK)) return
  // The day after the newest line the servers already have (other jobs may have written logs).
  const clockNow = logClock(await readStreams(disk))
  const day = new Date((clockNow || Date.parse('2026-03-02T00:00:00+09:00')) + 9 * 3600_000 + 86400_000)
    .toISOString()
    .slice(0, 10)
  for (const [host, files] of Object.entries(scenario(day))) {
    await ensureHost(
      disk,
      HOSTS.find((h) => h.name === host)!,
    )
    for (const [path, lines] of Object.entries(files)) {
      const full = hostRoot(host) + path
      await disk.mkdirp(full.slice(0, full.lastIndexOf('/')))
      const old = await disk.readText(full).catch(() => '')
      await disk.writeText(full, old + lines.join('\n') + '\n')
    }
  }
  await disk.mkdirp(MARK.slice(0, MARK.lastIndexOf('/')))
  await disk.writeText(MARK, day)
  await disk.mkdirp(REPORT.slice(0, REPORT.lastIndexOf('/')))
}

const queries = async (ws: Workspace) => (await readLogQueries(ws.disk)).filter((q) => q.ok)
const selects = (text: string, label: string, value: RegExp) => {
  try {
    const p = parseQuery(text)
    const log = p.kind === 'log' ? p.q : p.q.log
    return log.matchers.some((m) => m.name === label && value.test(m.value))
  } catch {
    return false
  }
}
const isMetric = (text: string) => {
  try {
    return parseQuery(text).kind === 'metric'
  } catch {
    return false
  }
}

export const api502LogSearch: MissionDef = dealtMission(() => ({
  id: 'api-502-logsearch',
  title: `아침 ${hour()}시 ${start() % 60}분, 4분 동안 502`,
  summary:
    '오늘 아침 맑은 출근길이 4분쯤 502 를 냈다. 서버마다 들어가 grep 하지 않고, 회사 로그 검색 (logcli · 로그 탭) 으로 네 서버의 로그를 한 번에 시간순으로 맞춰 원인을 찾고 보고서를 쓴다.',
  rank: '시니어',
  skill: 'Prometheus · 알림 · Linux',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'incident-alerts',
  names: [REPORT, `${REPORT_JOB}`],
  parSeconds: 720,
  parCommands: 8,

  setup: async (disk) => {
    await disk.pfs.unlink(MARK).catch(() => {})
    await prepare(disk)
  },
  prepareWork: prepare,

  steps: [
    {
      id: 'labels',
      label: '어떤 로그가 있는지 (logcli labels · series)',
      hint: '`logcli labels` → `logcli labels job` → `logcli series \'{host=~".+"}\'`. 서버 (host) 와 프로그램 (job) 마다 스트림이 하나씩이에요.',
      gui: '문서 작업실 `로그` 탭의 라벨 목록.',
      check: async (ws) => ranCommand(ws, ['shell'], /\blogcli\s+(labels|series)\b/),
    },
    {
      id: 'count',
      label: 'nginx 502 를 시간대별로 세어 언제부터 언제까지인지',
      hint: `\`logcli query 'sum(count_over_time({job="nginx"} |= " 502 " [1m]))'\` 처럼 세거나, \`logcli query '{job="nginx"} |= " 502 "' --since=1h --forward\` 로 처음과 끝 줄. 502 는 ${from()} 부터 ${till()} 까지예요.`,
      gui: '로그 탭에서 `{job="nginx"} |= " 502 "` 를 실행.',
      check: async (ws) =>
        (await queries(ws)).some(
          (q) =>
            selects(q.query, 'job', /nginx/) &&
            /502/.test(q.query) &&
            (isMetric(q.query) ? q.results > 0 : q.shown.some((l) => / 502 /.test(l))),
        ),
    },
    {
      id: 'app',
      label: '같은 시간 commute-api 는 무엇을 남겼나',
      hint: '`logcli query \'{job="commute-api"} |= "ERROR"\' --since=1h`. 502 는 nginx 가 뒤쪽 (API) 에서 답을 못 받았다는 뜻이에요.',
      gui: '로그 탭에서 `{job="commute-api"} |= "ERROR"`.',
      check: async (ws) =>
        (await queries(ws)).some((q) => q.shown.some((l) => /too many clients/.test(l) && /ERROR/.test(l))),
    },
    {
      id: 'db',
      label: '⟦DB (db-01) 로그에서 거절한 이유와 누가 연결했는지¦그 뒤쪽 서버의 로그에서 진짜 까닭 찾기⟧',
      hint: '`logcli query \'{host="db-01"}\' --since=1h --forward`. FATAL 앞에 어떤 사용자 · 프로그램이 들어왔는지 봐요.',
      gui: '로그 탭에서 `{host="db-01"}`.',
      check: async (ws) =>
        (await queries(ws)).some(
          (q) =>
            q.shown.some((l) => /too many clients/.test(l) && /KST/.test(l)) ||
            q.shown.some((l) => /application_name=station_report/.test(l)),
        ),
    },
    {
      id: 'batch',
      label: '⟦그 시각 batch-01 에서 시작한 작업 찾기¦누가 그 일을 일으켰는지 찾기⟧',
      hint: `\`logcli query '{host="batch-01"}' --since=1h\`. ${from()}:00 에 cron 이 무엇을 돌렸고, 그 작업이 연결을 몇 개 열었는지.`,
      gui: '로그 탭에서 `{host="batch-01"}`.',
      check: async (ws) => (await queries(ws)).some((q) => q.shown.some((l) => l.includes(`workers=${workers()}`))),
    },
    {
      id: 'report',
      label: `보고서 ${REPORT}: 언제 · 무엇이 · 왜`,
      hint: `세 줄이면 돼요: 언제 (${from()} ~ ${till()}), 어디서 무엇이 (db-01 PostgreSQL 이 "too many clients" 로 거절 → API 오류 → nginx 502), 왜 (batch-01 의 station_report 새 버전이 연결 ${workers()}개).`,
      gui: `**코드** 앱에서 \`${REPORT}\` 를 만들어 써요.`,
      check: async (ws) => {
        const t = await ws.disk.readText(REPORT).catch(() => '')
        return (
          t.includes(from().slice(0, 4)) &&
          /station_report|batch-01/.test(t) &&
          /too many clients|max_connections|연결|커넥션/.test(t) &&
          /db-01|postgres|PostgreSQL|DB/i.test(t)
        )
      },
    },
  ],

  solution: [
    {
      title: '무슨 로그가 있나',
      commands: ['logcli labels', 'logcli labels job', 'logcli series \'{host=~".+"}\''],
      text: '서버 넷, 프로그램 다섯 (nginx · commute-api · postgresql · batch · syslog). ssh 로 네 번 들어갈 일을 한 군데서 본다.',
    },
    {
      title: '502 는 언제',
      commands: [
        'logcli query \'sum(count_over_time({job="nginx"} |= " 502 " [10m]))\'',
        'logcli query \'{job="nginx"} |= " 502 "\' --since=1h --forward --limit=3',
      ],
      text: `${from()}:20 부터 ${till()}:20 까지. 그 앞뒤는 200 이다.`,
    },
    {
      title: '같은 시각의 API · DB · 배치',
      commands: [
        'logcli query \'{job="commute-api"} |= "ERROR"\' --since=1h --limit=3',
        'logcli query \'{host="db-01"}\' --since=1h --forward --limit=3',
        'logcli query \'{host="batch-01"}\' --since=1h',
      ],
      text: `API 는 DB 가 "too many clients" 로 거절했다고 하고, DB 는 ${from()} 에 report 사용자가 들어온 직후부터 거절했다. batch-01 의 station_report 새 버전이 워커 ${workers()}개에 연결을 하나씩 열었다.`,
    },
    {
      title: '보고서',
      commands: [
        `echo '언제: ${from()} ~ ${till()} (4분), 맑은 출근길 API 502' > ${REPORT}`,
        `echo '무엇이: db-01 PostgreSQL 이 too many clients 로 새 연결을 거절 → commute-api 오류 → nginx 502' >> ${REPORT}`,
        `echo '왜: batch-01 station_report 새 버전이 ${from()} cron 에서 워커 ${workers()}개 · 연결 ${workers()}개를 열어 max_connections 를 다 씀' >> ${REPORT}`,
        `cat ${REPORT}`,
      ],
      text: '다음 할 일은 배치의 연결 수를 풀로 묶거나 (예: 10개), 배치 전용 DB 사용자에 연결 한도를 두는 것.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: `오늘 아침 ${hour()}시 ${start() % 60}분부터 4분 동안 맑은 출근길이 502 였다. 지금은 멀쩡하고. 원인 찾아 와. 서버 넷 하나씩 들어가서 grep 하지 말고.`,
      },
      {
        from: 'taesik',
        text: '서버 로그는 전부 Loki 로 모여요. 터미널에서 logcli, 아니면 문서 작업실 로그 탭. 시간순으로 서버를 가로질러 볼 수 있어요.',
      },
    ],
    steps: {
      count: [{ from: 'taesik', text: '4분짜리네요. 그 시각에 API 는 뭐라고 했을까요?' }],
      app: [{ from: 'taesik', text: 'DB 가 연결을 거절했어요. DB 쪽 로그에서 누가 먼저 들어왔는지 봐요.' }],
      db: [{ from: 'taesik', text: 'report 사용자, station_report. 배치 서버 로그로 가 봐요.' }],
    },
    complete: [
      { from: 'devil', text: '배치 하나가 서비스를 죽였군. 연결 한도부터 걸자. 잘 찾았다.' },
      { from: 'taesik', text: '서버를 가로질러 시간을 맞추는 게 로그 검색의 힘이에요.' },
    ],
  },
}))
