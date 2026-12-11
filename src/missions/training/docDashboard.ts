import { DASHBOARD_TEMPLATE, breaches, series, statValue } from '../../docs/dashboard'
import { dashboardOk, runDashboard } from '../../docs/dashRun'
import type { DashboardRun } from '../../docs/dashRun'
import { installTemplates } from '../../docs/files'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · 회사 문서 3: 대시보드 (미들, before `mart-backfill-idempotent`, 서지윤). The 주문 일 집계
 * project ends in a dashboard the CEO reads at 9: a number (어제 매출), a line over days (일별 주문 수),
 * bars by category (분류별 매출) and the batch failure rate with a 5% threshold. Panels are judged by
 * the numbers their SQL returns, so any query that gets the right answer passes.
 */
export const EDU_DASH_DIR = `${HOME}/edu-dash`
export const DASH_FILE = `${EDU_DASH_DIR}/dashboard.json`
export const LAST_DAY = '2026-03-14'
const DAYS = Array.from({ length: 14 }, (_, i) => `2026-03-${String(i + 1).padStart(2, '0')}`)
export const CATEGORIES = ['digital', 'home', 'book', 'food']

/** Orders: a few a day, some cancelled; deterministic. */
export function orderRows() {
  const rows: { order_id: number; ordered_on: string; category: string; amount: number; status: string }[] = []
  let id = 9001
  DAYS.forEach((day, d) => {
    const n = 6 + ((d * 5) % 7)
    for (let k = 0; k < n; k++) {
      const c = CATEGORIES[(d + k * 3) % CATEGORIES.length]!
      rows.push({
        order_id: id++,
        ordered_on: day,
        category: c,
        amount: 5000 + ((d * 7 + k * 13) % 9) * 2500,
        status: (d + k) % 6 === 0 ? 'cancelled' : 'paid',
      })
    }
  })
  return rows
}

export const JOBS = ['extract_orders', 'build_daily_sales', 'refresh_dashboard']
/** Batch runs: one per job per day; a few failed. */
export function runRows() {
  return DAYS.flatMap((day, d) =>
    JOBS.map((job, j) => ({
      run_date: day,
      job,
      status: (d === 4 && j === 1) || (d === 9 && j === 0) || (d === 12 && j === 1) ? 'failed' : 'success',
      minutes: 3 + ((d + j * 4) % 6),
    })),
  )
}

export const expected = () => {
  const orders = orderRows()
  const paid = orders.filter((o) => o.status === 'paid')
  const byCat = new Map<string, number>()
  for (const o of paid) byCat.set(o.category, (byCat.get(o.category) ?? 0) + o.amount)
  const runs = runRows()
  return {
    yesterday: paid.filter((o) => o.ordered_on === LAST_DAY).reduce((s, o) => s + o.amount, 0),
    perDay: DAYS.map((d) => orders.filter((o) => o.ordered_on === d).length),
    byCategory: byCat,
    failRate: (runs.filter((r) => r.status === 'failed').length / runs.length) * 100,
  }
}

const csv = (rows: Record<string, string | number>[]) =>
  Object.keys(rows[0]!).join(',') + '\n' + rows.map((r) => Object.values(r).join(',')).join('\n') + '\n'

async function prepare(disk: Disk) {
  await installTemplates(disk)
  await disk.mkdirp(EDU_DASH_DIR)
  await disk.writeText(`${EDU_DASH_DIR}/orders.csv`, csv(orderRows()))
  await disk.writeText(`${EDU_DASH_DIR}/batch_runs.csv`, csv(runRows()))
  await disk.writeText(
    `${EDU_DASH_DIR}/request.txt`,
    `[대표님 요청] 아침 9시 회의 전에 한 화면으로 보고 싶은 것

1. 어제 (3월 14일) 매출: 숫자 하나로 크게. 취소된 주문은 빼고 (status = 'paid').
2. 일별 주문 수: 2주 동안 늘었는지 줄었는지 (취소 포함 모든 주문).
3. 분류별 매출: 어느 분류가 많이 팔리는지 (paid 만).
4. 배치 실패율 (%): batch_runs.csv 전체에서 failed 비율. 5% 를 넘으면 빨간불로.
`,
  )
  if (await disk.exists(DASH_FILE)) await disk.pfs.unlink(DASH_FILE)
}

const run = async (ws: Workspace): Promise<DashboardRun | null> =>
  (await ws.disk.exists(DASH_FILE)) ? runDashboard(ws.disk, DASH_FILE) : null

const near = (a: number | null, b: number, tol = 0.051) => a !== null && Math.abs(a - b) <= tol

/** The panel of `type` that gives the right numbers, if any. */
function findPanel(r: DashboardRun, type: string, ok: (p: DashboardRun['panels'][number]) => boolean) {
  return r.panels.find((p) => p.panel.type === type && p.result && !p.error && !p.problem && ok(p))
}

const yesterdayOk = (r: DashboardRun) => !!findPanel(r, 'stat', (p) => statValue(p.result!) === expected().yesterday)
const perDayOk = (r: DashboardRun) =>
  !!findPanel(r, 'timeseries', (p) => {
    const s = series(p.result!)
    return s.length === 14 && s.every((d, i) => d.y === expected().perDay[i])
  })
const byCategoryOk = (r: DashboardRun) =>
  !!findPanel(r, 'barchart', (p) => {
    const s = series(p.result!)
    const want = expected().byCategory
    return s.length === want.size && s.every((d) => want.get(d.x) === d.y)
  })
const failRateOk = (r: DashboardRun) =>
  !!findPanel(
    r,
    'stat',
    (p) =>
      near(statValue(p.result!), expected().failRate) &&
      p.panel.threshold?.value === 5 &&
      p.panel.threshold.above &&
      breaches(p.panel, 6) &&
      p.panel.unit === '%',
  )

/** The first thing wrong with the file or a panel, in words. */
function firstProblem(r: DashboardRun): string | null {
  if (r.error) return r.error
  for (const p of r.panels) {
    if (p.error) return `패널 "${p.panel.title}" 쿼리 오류: ${p.error}`
    if (p.problem) return `패널 "${p.panel.title}": ${p.problem}`
  }
  return null
}

const Q = {
  yesterday: `SELECT sum(amount) AS revenue FROM 'orders.csv' WHERE ordered_on = '${LAST_DAY}' AND status = 'paid'`,
  perDay: "SELECT ordered_on, count(*) AS orders FROM 'orders.csv' GROUP BY ordered_on ORDER BY ordered_on",
  byCategory:
    "SELECT category, sum(amount) AS revenue FROM 'orders.csv' WHERE status = 'paid' GROUP BY category ORDER BY revenue DESC",
  failRate:
    "SELECT round(100.0 * count(*) FILTER (WHERE status = 'failed') / count(*), 1) AS fail_rate FROM 'batch_runs.csv'",
}

const panelJson = (o: object) => JSON.stringify(o, null, 2).replace(/^/gm, '    ')
export const DASH_FILLED = `{
  "title": "주문 일 집계 현황",
  "panels": [
${[
  panelJson({ title: '어제 매출', type: 'stat', sql: Q.yesterday, unit: '원' }),
  panelJson({ title: '일별 주문 수', type: 'timeseries', sql: Q.perDay, unit: '건' }),
  panelJson({ title: '분류별 매출', type: 'barchart', sql: Q.byCategory, unit: '원' }),
  panelJson({ title: '배치 실패율', type: 'stat', sql: Q.failRate, unit: '%', threshold: { value: 5, above: true } }),
].join(',\n')}
  ]
}
`

const dashed = (ws: Workspace) => ranCommand(ws, ['shell'], /^\s*dash\s+check\b.*dashboard\.json/)

export const docDashboardTraining: MissionDef = {
  id: 'edu-doc-dashboard',
  title: '기초 교육: 회사 문서 3 (대시보드)',
  summary:
    '대표님 요청 ~/edu-dash/request.txt 대로 대시보드 ~/edu-dash/dashboard.json 을 만든다: 어제 매출 숫자, 일별 주문 수 선, 분류별 매출 막대, 배치 실패율 (기준선 5%). dash check 통과.',
  rank: '미들',
  skill: '대시보드 · DuckDB',
  service: '기초 교육',
  from: 'angel',
  chapter: 'doc-dashboard',
  names: [
    '~/templates/dashboard.json',
    '~/edu-dash/dashboard.json',
    '~/edu-dash/orders.csv',
    '~/edu-dash/batch_runs.csv',
  ],
  parSeconds: 720,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'stat',
      label: '템플릿으로 ~/edu-dash/dashboard.json 을 만들고 "어제 매출" 숫자 패널 (stat)',
      hint: `\`cd ~/edu-dash\` → \`cat request.txt\` → \`cp ~/templates/dashboard.json dashboard.json\` → \`code dashboard.json\`. 패널 하나를 \`"type": "stat"\`, \`"sql": "${Q.yesterday.replace(/"/g, '\\"')}"\` 로. \`dash show dashboard.json\` 으로 값을 봐요.`,
      gui: '바탕화면 **문서 작업실** → `대시보드` 탭 → `새 대시보드` `~/edu-dash/dashboard.json` → `만들기`. 패널의 제목 · 종류 `숫자 (stat)` · SQL 을 고치면 오른쪽에 바로 그려져요. `저장`.',
      check: async (ws) => {
        const r = await run(ws)
        return !!r && yesterdayOk(r)
      },
      async stuck(ws) {
        const r = await run(ws)
        if (!r) return null
        const p = firstProblem(r)
        if (p) return p
        return `어제 매출은 ${LAST_DAY} 의 paid 주문만 더해요 (취소 빼기): \`WHERE ordered_on = '${LAST_DAY}' AND status = 'paid'\`.`
      },
    },
    {
      id: 'charts',
      label: '"일별 주문 수" 는 시간 흐름 선 (timeseries), "분류별 매출" 은 막대 (barchart)',
      hint: `패널 두 개를 더해요. 일별: \`${Q.perDay}\` (첫 열이 날짜 → timeseries). 분류별: \`${Q.byCategory}\` (첫 열이 분류 → barchart). 시간은 선, 분류 비교는 막대.`,
      gui: '대시보드 탭 `패널 더하기` 두 번: 종류 `시간 흐름 선`, `막대` 를 고르고 SQL 을 써요. 종류가 결과와 안 맞으면 패널에 이유가 떠요.',
      check: async (ws) => {
        const r = await run(ws)
        return !!r && perDayOk(r) && byCategoryOk(r)
      },
      async stuck(ws) {
        const r = await run(ws)
        if (!r) return null
        const p = firstProblem(r)
        if (p) return p
        if (!perDayOk(r))
          return '일별 주문 수는 날짜마다 모든 주문 (취소 포함) 을 세요. 날짜 순서로 (ORDER BY ordered_on).'
        return '분류별 매출은 paid 만 category 로 묶어 amount 를 더해요.'
      },
    },
    {
      id: 'alert',
      label: '"배치 실패율" (%) 에 기준선 5% (넘으면 경고), dash check 통과',
      hint: `\`"sql": "${Q.failRate.replace(/"/g, '\\"')}"\`, \`"unit": "%"\`, \`"threshold": { "value": 5, "above": true }\`. 저장하고 \`dash check dashboard.json\`.`,
      gui: '대시보드 탭 `패널 더하기` → 종류 `숫자`, 단위 `%`, `기준선` 5 · `넘으면 경고` 체크 → `저장` → `검사 (dash check)`.',
      check: async (ws) => {
        const r = await run(ws)
        return !!r && dashboardOk(r) && failRateOk(r) && dashed(ws)
      },
      async stuck(ws) {
        const r = await run(ws)
        if (!r) return null
        const p = firstProblem(r)
        if (p) return p
        if (!failRateOk(r))
          return '실패율은 failed 줄 수 / 전체 줄 수 × 100 이에요. 단위 "%", 기준선은 `"threshold": { "value": 5, "above": true }`.'
        return '다 됐어요. `dash check dashboard.json` (앱: `검사`) 으로 검사를 받아요.'
      },
    },
  ],

  solution: [
    {
      title: '요청 읽고 템플릿에서',
      commands: [
        'cd ~/edu-dash',
        'cat request.txt',
        'head -3 orders.csv',
        'cp ~/templates/dashboard.json dashboard.json',
      ],
      text: '대시보드는 "누가 무엇을 보고 무엇을 결정하나" 에서 시작해요. 대표님은 9시 회의 전에 네 가지를 봐요.',
    },
    {
      title: '패널 네 개',
      edit: { file: DASH_FILE, find: DASHBOARD_TEMPLATE, replace: DASH_FILLED },
      text: '숫자 하나는 stat, 날짜에 따른 변화는 timeseries, 분류끼리 비교는 barchart. 나쁜 숫자에는 기준선.',
    },
    {
      title: '값 보기 · 검사',
      commands: ['dash show dashboard.json', 'dash check dashboard.json'],
      text: '올리기 전에 모든 패널이 돌아가는지 검사해요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '주문 일 집계의 마지막은 대표님이 보는 대시보드예요. 데이터 담당 {{jiyoon}} 님이 대시보드 만드는 법을 알려 줄 거예요.',
      },
      {
        from: 'jiyoon',
        text: '대시보드는 **패널 = 쿼리 하나 + 그릴 모양**이에요 (Grafana · Superset 이 다 이래요). `~/edu-dash/request.txt` 에 대표님이 보고 싶은 게 있어요. 어제 매출 숫자부터!',
      },
    ],
    steps: {
      stat: [
        {
          from: 'jiyoon',
          text: '좋아요. 이제 그래프 둘. 날짜에 따른 변화는 **선**, 분류끼리 비교는 **막대**예요. 반대로 고르면 읽는 사람이 헷갈려요.',
        },
      ],
      charts: [
        {
          from: 'jiyoon',
          text: '마지막은 배치 실패율. 숫자만 있으면 좋은지 나쁜지 몰라요. **기준선** 5% 를 넣으면 넘을 때 빨간불이 켜져요.',
        },
      ],
    },
    complete: [
      {
        from: 'jiyoon',
        text: '대시보드 완성! 패널마다 "이걸 보고 무엇을 결정하지?" 에 답할 수 있으면 좋은 대시보드예요. 답이 없는 패널은 빼도 돼요.',
      },
    ],
  },
}
