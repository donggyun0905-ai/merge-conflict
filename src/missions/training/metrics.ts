import { readQueryLog } from '../../metrics/cli'
import type { PromQuery } from '../../metrics/cli'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · 지표 (docs/GAPS_PLAN.md G-5a, 미들, before `slow-endpoint-report`), taught by 오태식: the
 * company Prometheus from the terminal or the 문서 작업실 탐색 tab. Metric names, a counter turned
 * into a rate, the rate summed by route, and the p95 response time from the histogram. Judged by the
 * query log both write (metrics/cli.ts).
 */
export const PROM = 'http://prometheus:9090'
export const DIR = `${HOME}/edu-metrics`
export const P95_FILE = `${DIR}/p95.txt`

async function prepare(disk: Disk) {
  await disk.mkdirp(DIR)
  if (await disk.exists(P95_FILE)) await disk.writeText(P95_FILE, '')
}

const queries = async (ws: Workspace) => readQueryLog(ws.disk)
const ok = (re: RegExp) => async (ws: Workspace) =>
  (await queries(ws)).some((q: PromQuery) => q.ok && q.results > 0 && re.test(q.expr))
const rateRe = /\b(rate|irate|increase)\s*\(\s*http_requests_total\b[^)]*\[\d+[smh]\]\s*\)/
const sumByRe = /\bsum\s*(by\s*\(\s*route\s*\)\s*\(|\([\s\S]*\)\s*by\s*\(\s*route\s*\))/
const p95Re =
  /histogram_quantile\s*\(\s*0?\.95\s*,[\s\S]*\ble\b[\s\S]*http_request_duration_seconds_bucket[\s\S]*\[\d+[smh]\]/

export const metricsTraining: MissionDef = {
  id: 'edu-metrics-basics',
  title: '기초 교육: 지표 보기 (Prometheus · PromQL)',
  summary:
    '회사 Prometheus 에서 지표 이름을 보고, 요청 수 카운터를 rate 로 초당 요청 수로 바꾸고, 경로별로 더하고, 응답 시간 히스토그램에서 p95 를 구한다. 터미널 promtool 이나 문서 작업실 탐색 탭으로 한다.',
  rank: '미들',
  skill: 'Prometheus · PromQL · Linux',
  service: '기초 교육',
  from: 'angel',
  chapter: 'incident-metrics',
  names: [PROM, 'http_requests_total', 'http_request_duration_seconds_bucket'],
  parSeconds: 420,
  parCommands: 6,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'names',
      label: '지표 이름 목록 보기',
      hint: `\`promtool query labels ${PROM} __name__\`. \`_total\` 로 끝나면 카운터 (늘기만 함), \`_bucket\` 은 히스토그램이에요. \`up\` 도 한 번 조회해 보세요 (1 = 살아 있음).`,
      gui: '**문서 작업실** 앱 `탐색` 탭 왼쪽 "지표 이름" 에서 하나를 눌러요.',
      check: async (ws) =>
        (await queries(ws)).some(
          (q) =>
            q.ok &&
            ((q.mode === 'labels' && q.expr === 'labels __name__') || q.mode === 'series' || /^up\b/.test(q.expr)),
        ),
    },
    {
      id: 'rate',
      label: 'http_requests_total 을 rate 로 (초당 요청 수)',
      hint: `\`promtool query instant ${PROM} 'rate(http_requests_total[5m])'\`. 카운터 값 자체는 "켜진 뒤 몇 번" 이라 큰 숫자일 뿐이에요. rate 는 최근 5분 동안 초당 몇씩 늘었나예요.`,
      gui: '탐색 탭 PromQL 칸에 `rate(http_requests_total[5m])` → 실행.',
      check: ok(rateRe),
      stuck: async (ws) => {
        const q = (await queries(ws)).at(-1)
        if (!q) return null
        if (!q.ok && /rate\s*\(\s*http_requests_total\s*\)/.test(q.expr))
          return 'rate 에는 범위가 필요해요: rate(http_requests_total[5m]). [5m] 이 "최근 5분" 이에요.'
        if (q.ok && /^http_requests_total\b/.test(q.expr))
          return '카운터를 그대로 봤어요. 계속 오르는 큰 수라 그대로는 쓸모가 없어요. rate(…[5m]) 로 감싸요.'
        return null
      },
    },
    {
      id: 'sum',
      label: '경로 (route) 별로 더하기: sum by (route)',
      hint: `\`promtool query instant ${PROM} 'sum by (route) (rate(http_requests_total[5m]))'\`. status · method 가 다른 줄들이 route 하나로 합쳐져요. /api/bus 가 가장 많아요.`,
      gui: '탐색 탭에서 `sum by (route) (rate(http_requests_total[5m]))`. 그래프에 줄이 세 개.',
      check: async (ws) =>
        (await queries(ws)).some((q) => q.ok && q.results > 0 && sumByRe.test(q.expr) && rateRe.test(q.expr)),
      stuck: async (ws) =>
        (await queries(ws)).some((q) => q.ok && /rate\s*\(\s*sum/.test(q.expr))
          ? 'rate(sum(…)) 가 아니라 sum(rate(…)) 예요. 먼저 시계열마다 rate 를 구하고 더해요.'
          : null,
    },
    {
      id: 'p95',
      label: '/api/bus 응답 시간 p95 를 구해 ~/edu-metrics/p95.txt 에 (초)',
      hint: `\`promtool query instant ${PROM} 'histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket{route="/api/bus"}[5m])))'\`. sum by 에 \`le\` 를 꼭 남겨요. 나온 값을 \`echo 0.4 > ~/edu-metrics/p95.txt\` 처럼 (소수 둘째 자리까지면 돼요).`,
      gui: '탐색 탭에서 같은 식을 실행하고, 값을 **코드** 앱이나 터미널로 `~/edu-metrics/p95.txt` 에 써요.',
      check: async (ws) => {
        const hit = (await queries(ws)).some(
          (q) => q.ok && q.results > 0 && p95Re.test(q.expr) && /\/api\/bus/.test(q.expr),
        )
        if (!hit || !(await ws.disk.exists(P95_FILE))) return false
        const v = Number((await ws.disk.readText(P95_FILE)).match(/\d+(\.\d+)?/)?.[0])
        // The rate wobbles, so any value in the bucket the p95 falls in (0.25–0.5 s) is right.
        return v > 0.25 && v <= 0.5
      },
      stuck: async (ws) => {
        const qs = await queries(ws)
        const last = qs.at(-1)
        if (last?.ok && /histogram_quantile/.test(last.expr) && last.results === 0)
          return '결과가 비었어요. histogram_quantile 은 le 라벨로 버킷을 맞춰요. sum by (le) 처럼 le 를 남겨요.'
        if (last?.ok && /histogram_quantile/.test(last.expr) && !/\[\d+[smh]\]/.test(last.expr))
          return '버킷도 카운터예요. rate(…_bucket[5m]) 로 감싼 다음 histogram_quantile 에 넣어요.'
        if (await ws.disk.exists(P95_FILE)) {
          const v = Number((await ws.disk.readText(P95_FILE)).match(/\d+(\.\d+)?/)?.[0])
          if (v > 10) return '단위는 초예요. 0.4 처럼 써요 (밀리초 아님).'
        }
        return null
      },
    },
  ],

  solution: [
    {
      title: '지표 이름',
      commands: [`promtool query labels ${PROM} __name__`, `promtool query instant ${PROM} up`],
      text: '_total 은 카운터, _bucket 은 히스토그램, up 은 게이지 (1 이면 살아 있음).',
    },
    {
      title: 'rate',
      commands: [`promtool query instant ${PROM} 'rate(http_requests_total[5m])'`],
      text: '카운터는 rate 로 속도를 본다. 시계열마다 (route · status · method) 한 줄씩 나온다.',
    },
    {
      title: '경로별',
      commands: [`promtool query instant ${PROM} 'sum by (route) (rate(http_requests_total[5m]))'`],
      text: 'sum by (route) 는 route 만 남기고 나머지 라벨을 지우며 더한다.',
    },
    {
      title: 'p95',
      commands: [
        `promtool query instant ${PROM} 'histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket{route="/api/bus"}[5m])))'`,
        'echo 0.47 > ~/edu-metrics/p95.txt',
      ],
      text: '95% 의 요청이 이 시간 안에 끝난다. 평균은 느린 소수를 숨겨서, 응답 시간은 p95 · p99 로 본다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '서비스가 괜찮은지는 지표로 봐요. 서버 담당 {{taesik}} 님이 Prometheus 보는 법을 알려 준대요!',
      },
      {
        from: 'taesik',
        text: '로그는 무슨 일이 있었는지, 지표는 지금 얼마나인지예요. 장애 나면 제일 먼저 여는 게 이거예요.',
      },
    ],
    steps: {
      rate: [{ from: 'taesik', text: '카운터는 꼭 rate 로. 그냥 보면 오르는 선이라 아무것도 안 보여요.' }],
      sum: [{ from: 'taesik', text: 'bus 가 초당 12 쯤이죠? 대시보드 첫 줄이 보통 이거예요.' }],
    },
    complete: [
      {
        from: 'taesik',
        text: 'p95 0.47초. 이 숫자가 갑자기 4초가 되면 그게 장애예요. 오늘 느린 API 리포트도 이걸로 먼저 감 잡아 봐요.',
      },
    ],
  },
}
