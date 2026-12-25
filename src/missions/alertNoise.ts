import { RULES_DIR, evalRule, parseRules, readLoaded, reload } from '../metrics/rules'
import type { AlertRule, RuleStatus } from '../metrics/rules'
import { allSeries, nowSec } from '../metrics/series'
import type { MetricsEnv } from '../metrics/series'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { ranCommand } from '../terminal/workspace'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 시니어 · 알림 (docs/GAPS_PLAN.md G-5c): commute-api's rules file pages the on-call some 360 times a
 * day and nobody acts on any of it, so the night ApiDown fired nobody looked. Drop or fix the rules
 * nobody acts on (5xx > 0, disk 40%, a load that blinks every 5 minutes, a lag that wobbles), keep the
 * two that mean something (ApiDown, DiskAlmostFull), and page on the SLO instead: the 5xx share over
 * 5 minutes. Judged on what Prometheus has loaded, evaluated against normal traffic (must stay quiet)
 * and against the slow bus API (the SLO rule must fire) and a stopped API (ApiDown must fire).
 */

export const FILE = `${RULES_DIR}/commute.yml`
export const REPORT = `${HOME}/oncall/yesterday.txt`
/** Alertmanager's repeat_interval (alertmanager.yml): a rule that stays firing is sent again every 4 hours. */
const REPEATS_PER_DAY = 6

export const NOISY = `      - alert: AnyServerError
        expr: rate(http_requests_total{status=~"5.."}[1m]) > 0
        labels:
          severity: page
        annotations:
          summary: "5xx 가 하나라도 났어요"
      - alert: DiskOver40
        expr: node_filesystem_avail_bytes / node_filesystem_size_bytes < 0.6
        labels:
          severity: page
        annotations:
          summary: "{{ $labels.instance }} 디스크를 40% 넘게 씀"
      - alert: BatchBusy
        expr: node_load1{instance="batch-01:9100"} > 4
        labels:
          severity: page
        annotations:
          summary: "batch-01 부하 4 초과"
      - alert: OrderLagWobble
        expr: kafka_consumergroup_lag > 50
        labels:
          severity: warning
        annotations:
          summary: "주문 컨슈머 랙 50 초과"
`

export const KEEP = `      - alert: ApiDown
        expr: up{job="commute-api"} == 0
        for: 1m
        labels:
          severity: page
        annotations:
          summary: "commute-api 가 응답하지 않아요"
      - alert: DiskAlmostFull
        expr: node_filesystem_avail_bytes / node_filesystem_size_bytes < 0.1
        for: 10m
        labels:
          severity: page
        annotations:
          summary: "{{ $labels.instance }} 디스크가 10% 밑"
`

export const STARTER = `# 맑은 출근길 알림 (서비스개발팀). 고치면: promtool check rules → curl -X POST http://prometheus:9090/-/reload
groups:
  - name: commute
    rules:
${NOISY}${KEEP}`

/** The walkthrough's SLO rule: page when the 5xx share over 5 minutes eats the error budget (SLO 98%). */
export const SLO_RULE = `      - alert: ApiErrorBudgetBurn
        expr: sum(rate(http_requests_total{job="commute-api",status=~"5.."}[5m])) / sum(rate(http_requests_total{job="commute-api"}[5m])) > 0.05
        for: 5m
        labels:
          severity: page
        annotations:
          summary: "5xx 비율 5% 초과 (SLO 98%: 에러 예산 2% 를 2.5배 빠르게 써요)"
`

const NORMAL: MetricsEnv = { apiUp: true, busSlow: false }
const BUS_SLOW: MetricsEnv = { apiUp: true, busSlow: true }
const API_STOPPED: MetricsEnv = { apiUp: false, busSlow: false }

const statusIn = (env: MetricsEnv, r: AlertRule): RuleStatus => evalRule(allSeries(env), nowSec(), r)

/** How many notifications a rule sends a day in normal traffic (flapping ones every time, steady ones every 4 h). */
export function perDay(r: AlertRule): number {
  const st = statusIn(NORMAL, r)
  const steady = st.alerts.filter((a) => a.state === 'firing' && a.activeAt <= nowSec() - 3000).length
  return steady ? steady * REPEATS_PER_DAY : st.firings * 24
}

export function report(rules: AlertRule[]): string {
  const rows = rules.map((r) => ({ r, n: perDay(r) }))
  const total = rows.reduce((s, x) => s + x.n, 0)
  const pages = rows.filter((x) => x.r.labels.severity === 'page').reduce((s, x) => s + x.n, 0)
  return [
    `어제 Alertmanager 가 보낸 알림: ${total}개 (그중 사람을 깨우는 page: ${pages}개)`,
    '누가 무엇을 했나: 아무도 아무것도 안 했어요. 23:40 에 ApiDown 이 섞여 울렸을 때도요 (3시간 뒤 고객 문의로 알았어요).',
    '',
    `${'규칙'.padEnd(16)}${'보낸 수'.padStart(6)}  severity`,
    ...rows.map((x) => `${x.r.alert.padEnd(18)}${String(x.n).padStart(6)}  ${x.r.labels.severity ?? '-'}`),
    '',
    'SLO: 맑은 출근길 API 는 한 달 98% 성공 (5xx 2% 까지가 에러 예산). 평소 5xx 는 1% 남짓 (공공 API 가 가끔 실패).',
    '',
  ].join('\n')
}

async function prepare(disk: Disk) {
  await disk.mkdirp(RULES_DIR)
  await disk.writeText(FILE, STARTER)
  await disk.mkdirp(REPORT.slice(0, REPORT.lastIndexOf('/')))
  await disk.writeText(REPORT, report(parseRules(STARTER, FILE)))
  await reload(disk)
}

const mine = async (ws: Workspace) => (await readLoaded(ws.disk)).rules.filter((r) => r.file === FILE)
const onDisk = async (ws: Workspace): Promise<AlertRule[]> => {
  try {
    return parseRules(await ws.disk.readText(FILE), FILE)
  } catch {
    return []
  }
}

/** In normal traffic nothing of this file fires or blinks. */
export const quietRules = (rules: AlertRule[]) =>
  rules.length > 0 &&
  rules.every((r) => {
    const st = statusIn(NORMAL, r)
    return !st.error && st.firings === 0 && st.state !== 'firing'
  })

const fires = (env: MetricsEnv, r: AlertRule) => {
  const st = statusIn(env, r)
  return !st.error && st.state === 'firing'
}

/** ApiDown still pages when the API stops, and a disk rule is still there. */
export const keptRules = (rules: AlertRule[]) =>
  rules.some((r) => r.labels.severity === 'page' && /\bup\b/.test(r.expr) && fires(API_STOPPED, r)) &&
  rules.some((r) => /node_filesystem_avail_bytes/.test(r.expr))

/** A page on the 5xx share: quiet in normal traffic, firing when the bus API fails. */
export const sloRule = (rules: AlertRule[]) =>
  rules.some(
    (r) =>
      r.labels.severity === 'page' &&
      /http_requests_total/.test(r.expr) &&
      r.expr.includes('/') &&
      fires(BUS_SLOW, r) &&
      !fires(NORMAL, r) &&
      statusIn(NORMAL, r).firings === 0,
  )

const notLoaded = async (ws: Workspace, ok: (rules: AlertRule[]) => boolean) =>
  ok(await onDisk(ws)) && !ok(await mine(ws))
    ? '파일은 됐어요. `promtool check rules` 다음 `curl -X POST http://prometheus:9090/-/reload` 해야 Prometheus 가 읽어요.'
    : null

export const alertNoise: MissionDef = {
  id: 'alert-noise',
  title: '하루 알림 수백 개, 아무도 안 본다',
  summary:
    '맑은 출근길 알림 규칙이 하루 수백 번 울려서 진짜 장애 알림까지 묻혔다. 아무도 대응하지 않는 규칙을 지우거나 고치고, 의미 있는 두 개 (ApiDown · DiskAlmostFull) 는 남기고, 5xx 비율로 SLO 알림을 만든다.',
  rank: '시니어',
  skill: 'Prometheus · 알림 · Linux',
  service: '맑은 출근길',
  from: 'devil',
  chapter: 'incident-alerts',
  names: [FILE, REPORT],
  parSeconds: 720,
  parCommands: 8,

  setup: prepare,
  prepareWork: async (disk) => {
    if (!(await disk.exists(FILE))) await prepare(disk)
  },

  steps: [
    {
      id: 'look',
      label: '어제 알림 기록과 규칙 파일 읽기',
      hint: `\`cat ${REPORT}\` 로 규칙마다 보낸 수, \`cat ${FILE}\` 로 규칙. 알림 탭의 "지난 1시간 N번" 도 같아요. 하나씩 물어요: 이게 울리면 누가 무엇을 하나?`,
      gui: '문서 작업실 `알림` 탭에서 규칙마다 울린 횟수, **코드** 앱에서 commute.yml.',
      check: async (ws) => ranCommand(ws, ['shell'], /yesterday\.txt/) && ranCommand(ws, ['shell'], /commute\.yml/),
    },
    {
      id: 'quiet',
      label: '평소에 울리는 규칙 없애기 (지우거나 for · 임계값 고치기, 다시 읽기까지)',
      hint: '아무도 대응하지 않는 알림은 지워요: 5xx 가 하나라도 (평소 1% 남짓), 디스크 40% (멀쩡한 서버도 울림), 5분마다 튀는 부하, 출렁이는 랙. 남길 거면 `for:` 와 진짜 문제인 값으로. 그다음 `promtool check rules` → reload.',
      gui: '**코드** 앱에서 고치고 알림 탭 `규칙 검사` → `규칙 다시 읽기`. 울린 횟수가 모두 0.',
      check: async (ws) => quietRules(await mine(ws)),
      stuck: (ws) => notLoaded(ws, quietRules),
    },
    {
      id: 'kept',
      label: '의미 있는 알림은 남기기 (ApiDown · 디스크)',
      hint: 'ApiDown (API 가 1분 넘게 응답 없음) 과 DiskAlmostFull (10% 밑) 은 울리면 누군가 바로 움직여야 하는 알림이에요. 지웠다면 되살려요.',
      gui: '**코드** 앱에서 두 규칙이 남았는지.',
      check: async (ws) => keptRules(await mine(ws)),
    },
    {
      id: 'slo',
      label: '5xx 비율로 SLO 알림 (severity: page) 만들기',
      hint: '`sum(rate(http_requests_total{job="commute-api",status=~"5.."}[5m])) / sum(rate(http_requests_total{job="commute-api"}[5m])) > 0.05` 에 `for: 5m`, `severity: page`. 평소 (1% 남짓) 엔 조용하고, 공공 버스 API 가 죽어 504 가 쏟아지면 울려요. 개수가 아니라 비율이라 트래픽이 많아도 적어도 같은 뜻이에요.',
      gui: '**코드** 앱에서 규칙을 더하고 알림 탭 `규칙 검사` → `규칙 다시 읽기`.',
      check: async (ws) => sloRule(await mine(ws)),
      stuck: async (ws) => {
        const loaded = await notLoaded(ws, sloRule)
        if (loaded) return loaded
        const r = (await onDisk(ws)).find((x) => /http_requests_total/.test(x.expr) && x.expr.includes('/'))
        if (r && fires(NORMAL, r)) return '평소에도 울려요. 비율 기준이 너무 낮아요 (평소 5xx 는 1% 남짓).'
        if (r && r.labels.severity !== 'page') return 'SLO 를 깨는 중이면 사람을 깨워야 해요. severity: page.'
        return null
      },
    },
  ],

  solution: [
    {
      title: '무엇이 울리나',
      commands: [`cat ${REPORT}`, `cat ${FILE}`],
      text: '보낸 수의 대부분이 BatchBusy (5분마다 1분씩 튀는 부하) 다. 넷 모두 울려도 아무도 할 일이 없다. 그 사이에 ApiDown 이 묻혔다.',
    },
    {
      title: '정리 · SLO 알림',
      commands: [`code ${FILE}`],
      edit: { file: FILE, find: NOISY, replace: SLO_RULE },
      text: '대응할 수 없는 넷은 지우고, 사용자가 실제로 겪는 것 (5xx 비율) 으로 page 한다. ApiDown · DiskAlmostFull 은 그대로.',
    },
    {
      title: '검사 · 다시 읽기',
      commands: [`promtool check rules ${FILE}`, 'curl -X POST http://prometheus:9090/-/reload'],
      text: '파일만 저장하면 Prometheus 는 모른다. 알림 탭의 울린 횟수가 모두 0 이고 ApiErrorBudgetBurn 은 대기.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '어젯밤 commute-api 가 죽었는데 세 시간 동안 아무도 몰랐다. 알림은 울렸다. 하루 수백 개 중 하나로. 알림 규칙 정리해. 울리면 누가 무엇을 하는지 답이 없는 건 다 빼.',
      },
      {
        from: 'taesik',
        text: '어제 보낸 알림 수는 ~/oncall/yesterday.txt 에 뽑아 뒀어요. 규칙은 /etc/prometheus/rules/commute.yml.',
      },
    ],
    steps: {
      quiet: [{ from: 'taesik', text: '평소엔 조용하네요. 그럼 꼭 깨워야 하는 건 남아 있나요?' }],
      kept: [{ from: 'taesik', text: '좋아요. 마지막으로, 사용자가 겪는 걸로 울리는 알림 하나.' }],
    },
    complete: [
      { from: 'devil', text: '알림은 적을수록 믿는다. 울리면 일어나는 게 당연해야 해.' },
      { from: 'taesik', text: 'SLO 기준이라 이제 "몇 개" 말고 "얼마나 나쁜지" 로 깨워요. 수고했어요.' },
    ],
  },
}
