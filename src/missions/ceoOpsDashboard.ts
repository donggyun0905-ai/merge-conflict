import { checkDoc, sectionsOf, templateByKind } from '../docs/check'
import { breaches, DASHBOARD_TEMPLATE, series, statValue } from '../docs/dashboard'
import { runDashboard } from '../docs/dashRun'
import type { DashboardRun } from '../docs/dashRun'
import { installTemplates } from '../docs/files'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { ranCommand } from '../terminal/workspace'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 시니어 업무 · 회사 문서 2: 대표가 매일 아침 볼 데이터 플랫폼 현황판 + 주간 보고. 1) 배치
 * 성공률 (%) 숫자 패널에 기준선 95 (밑으로 가면 경고); 2) 일별 처리 건수 (선) · 작업별 평균 소요
 * 시간 (막대) · 품질 검사 실패 건수 (숫자), `dash check` 통과; 3) 그 숫자로 쓴 주간 보고. Every
 * number is checked against the CSV files, so any correct SQL passes.
 */
export const OPS_DIR = `${HOME}/ops`
export const OPS_DASH = `${OPS_DIR}/platform.json`
export const OPS_WEEKLY = `${OPS_DIR}/weekly.md`
const DAYS = Array.from({ length: 7 }, (_, i) => `2026-03-${String(i + 8).padStart(2, '0')}`)
export const OPS_JOBS = ['ingest_orders', 'build_daily_sales', 'quality_checks', 'refresh_dashboard']
const QUALITY = ['orders_not_null', 'orders_unique_id', 'sales_freshness']

/** One run per job per day; two failed (no rows), deterministic. */
export function opsRunRows() {
  return DAYS.flatMap((day, d) =>
    OPS_JOBS.map((job, j) => {
      const failed = (d === 2 && j === 1) || (d === 5 && j === 0)
      return {
        run_date: day,
        job,
        status: failed ? 'failed' : 'success',
        minutes: [12, 25, 4, 2][j]! + ((d * 3 + j) % 5),
        rows: failed ? 0 : (180_000 + d * 7_000 + j * 1_000) * (j === 3 ? 0 : 1),
      }
    }),
  )
}

/** One row per check per day; failed is 0 or 1. */
export function qualityRows() {
  return DAYS.flatMap((day, d) =>
    QUALITY.map((check, c) => ({
      check_date: day,
      check_name: check,
      failed: (d === 1 && c === 2) || (d === 4 && c === 0) || (d === 6 && c === 2) ? 1 : 0,
    })),
  )
}

export const opsExpected = () => {
  const runs = opsRunRows()
  const jobs = new Map<string, number>()
  for (const j of OPS_JOBS) {
    const mine = runs.filter((r) => r.job === j)
    jobs.set(j, mine.reduce((s, r) => s + r.minutes, 0) / mine.length)
  }
  return {
    successRate: (runs.filter((r) => r.status === 'success').length / runs.length) * 100,
    rowsPerDay: DAYS.map((d) => runs.filter((r) => r.run_date === d).reduce((s, r) => s + r.rows, 0)),
    minutesByJob: jobs,
    qualityFailed: qualityRows().reduce((s, r) => s + r.failed, 0),
  }
}

const csv = (rows: Record<string, string | number>[]) =>
  Object.keys(rows[0]!).join(',') + '\n' + rows.map((r) => Object.values(r).join(',')).join('\n') + '\n'

const REQUEST = `[대표 요청] 데이터 플랫폼 현황판 (정혜원)

매일 아침 9시에 이 화면 하나만 보고 싶어요. 숫자는 지난 7일 (3월 8일 ~ 14일).

1. 배치 성공률 (%): batch_runs.csv 에서 success 비율. 95% 밑이면 경고로.
2. 일별 처리 건수: 날짜마다 rows 합계. 늘었는지 줄었는지.
3. 작업별 평균 소요 시간 (분): 어느 작업이 오래 걸리는지.
4. 품질 검사 실패 건수: quality_checks.csv 의 failed 합계.

파일: ~/ops/platform.json (대시보드 템플릿으로)
그리고 금요일이니 주간 보고 한 장 (~/ops/weekly.md): 지표 칸에 위 1 · 4 숫자를 그대로.
`

async function prepare(disk: Disk) {
  await installTemplates(disk)
  await disk.mkdirp(OPS_DIR)
  await disk.writeText(`${OPS_DIR}/batch_runs.csv`, csv(opsRunRows()))
  await disk.writeText(`${OPS_DIR}/quality_checks.csv`, csv(qualityRows()))
  await disk.writeText(`${OPS_DIR}/request.txt`, REQUEST)
}

const run = async (ws: Workspace): Promise<DashboardRun | null> =>
  (await ws.disk.exists(OPS_DASH)) ? runDashboard(ws.disk, OPS_DASH) : null

const near = (a: number | null, b: number, tol = 0.051) => a !== null && Math.abs(a - b) <= tol
type PanelRun = DashboardRun['panels'][number]
const good = (r: DashboardRun, type: string, ok: (p: PanelRun) => boolean) =>
  r.panels.some((p) => p.panel.type === type && p.result && !p.error && !p.problem && ok(p))

const rateOk = (r: DashboardRun) =>
  good(
    r,
    'stat',
    (p) =>
      near(statValue(p.result!), opsExpected().successRate) &&
      p.panel.threshold?.value === 95 &&
      !p.panel.threshold.above &&
      breaches(p.panel, 94) &&
      p.panel.unit === '%',
  )
const rowsOk = (r: DashboardRun) =>
  good(r, 'timeseries', (p) => {
    const s = series(p.result!)
    return s.length === 7 && s.every((d, i) => d.y === opsExpected().rowsPerDay[i])
  })
const minutesOk = (r: DashboardRun) =>
  good(r, 'barchart', (p) => {
    const s = series(p.result!)
    const want = opsExpected().minutesByJob
    return s.length === want.size && s.every((d) => want.has(d.x) && near(d.y, want.get(d.x)!))
  })
const qualityOk = (r: DashboardRun) => good(r, 'stat', (p) => statValue(p.result!) === opsExpected().qualityFailed)

function firstProblem(r: DashboardRun): string | null {
  if (r.error) return r.error
  for (const p of r.panels) {
    if (p.error) return `패널 "${p.panel.title}" 쿼리 오류: ${p.error}`
    if (p.problem) return `패널 "${p.panel.title}": ${p.problem}`
  }
  return null
}

const dashed = (ws: Workspace) => ranCommand(ws, ['shell'], /(?:^|&&|;)\s*dash\s+check\b.*platform\.json/)
const reviewed = (ws: Workspace) => ranCommand(ws, ['shell'], /(?:^|&&|;)\s*doccheck\b.*weekly\.md/)

/** The two numbers as a reader would write them: 92.9 (or 92.86) and 3. */
export const rateTexts = () => {
  const v = opsExpected().successRate
  return [v.toFixed(1), v.toFixed(2)]
}

/** What the weekly report still lacks (null: nothing). */
export function weeklyProblem(doc: string): string | null {
  const review = checkDoc(doc)
  if (review.kind !== 'weekly')
    return '주간 보고 템플릿 (`~/templates/weekly.md`) 으로 시작해요: 첫 줄 `# 주간 보고: …`.'
  if (!review.ok) {
    const f = review.findings[0]!
    return `검토에 걸린 곳: [${f.section}] ${f.text}`
  }
  const metrics = sectionsOf(doc).find((s) => s.name === '지표')?.body ?? ''
  if (!rateTexts().some((t) => metrics.includes(t)))
    return `지표에 대시보드의 배치 성공률을 그대로 적어요 (${rateTexts()[0]}%). 보고와 화면의 숫자가 다르면 신뢰를 잃어요.`
  if (!new RegExp(`품질[^\\n]*\\b${opsExpected().qualityFailed}\\b`).test(metrics))
    return `지표에 품질 검사 실패 건수를 적어요 ("품질 검사 실패 ${opsExpected().qualityFailed}건").`
  return null
}

const Q = {
  rate: "SELECT round(100.0 * count(*) FILTER (WHERE status = 'success') / count(*), 1) AS success_rate FROM 'batch_runs.csv'",
  rows: "SELECT run_date, sum(rows) AS rows FROM 'batch_runs.csv' GROUP BY run_date ORDER BY run_date",
  minutes:
    "SELECT job, round(avg(minutes), 1) AS avg_minutes FROM 'batch_runs.csv' GROUP BY job ORDER BY avg_minutes DESC",
  quality: "SELECT sum(failed) AS failed FROM 'quality_checks.csv'",
}

const panelJson = (o: object) => JSON.stringify(o, null, 2).replace(/^/gm, '    ')
const dash = (panels: object[]) => `{
  "title": "데이터 플랫폼 현황",
  "panels": [
${panels.map(panelJson).join(',\n')}
  ]
}
`
const RATE_PANEL = {
  title: '배치 성공률 (7일)',
  type: 'stat',
  sql: Q.rate,
  unit: '%',
  threshold: { value: 95, above: false },
}
export const OPS_DASH_RATE = dash([RATE_PANEL])
export const OPS_DASH_FILLED = dash([
  RATE_PANEL,
  { title: '일별 처리 건수', type: 'timeseries', sql: Q.rows, unit: '건' },
  { title: '작업별 평균 소요 시간', type: 'barchart', sql: Q.minutes, unit: '분' },
  { title: '품질 검사 실패', type: 'stat', sql: Q.quality, unit: '건' },
])

export const OPS_WEEKLY_FILLED = `# 주간 보고: 데이터플랫폼팀

- 기간: 2026-03-08 ~ 2026-03-14

## 이번 주 한 일

- 대표 현황판 (데이터 플랫폼 현황) 을 만들었어요: ~/ops/platform.json
- 3월 10일 build_daily_sales, 3월 13일 ingest_orders 실패를 재처리했어요

## 다음 주 할 일

- 배치 실패 알림을 붙여 아침 전에 알게 하기
- sales_freshness 품질 검사가 두 번 실패한 원인 찾기

## 지표

- 배치 성공률 ${rateTexts()[0]}% (기준 95% 밑, 실패 2건)
- 품질 검사 실패 ${opsExpected().qualityFailed}건 (21건 중)
- build_daily_sales 평균 약 27분

## 이슈 · 도움 필요

ingest_orders 실패는 Kafka 브로커 재시작 때문이었어요. 인프라팀과 점검 시간을 맞추고 싶어요.
`

export const ceoOpsDashboard: MissionDef = {
  id: 'ceo-ops-dashboard',
  title: '대표 현황판: 데이터 플랫폼 대시보드와 주간 보고',
  summary:
    '대표의 요청 (~/ops/request.txt) 대로 ~/ops/platform.json 에 배치 성공률 · 처리 건수 · 소요 시간 · 품질 실패 패널을 만들고, 그 숫자로 주간 보고 (~/ops/weekly.md) 를 쓴다.',
  rank: '시니어',
  skill: '대시보드 · DuckDB · 주간 보고',
  service: '데이터 플랫폼',
  from: 'devil',
  chapter: 'doc-dashboard',
  names: ['~/ops/platform.json', '~/ops/weekly.md'],
  parSeconds: 1200,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'rate',
      label: '배치 성공률 (%) 숫자 패널, 95 밑이면 경고 (기준선)',
      hint: '`cp ~/templates/dashboard.json ~/ops/platform.json` → stat 패널 SQL `SELECT round(100.0 * count(*) FILTER (WHERE status = \'success\') / count(*), 1) FROM \'batch_runs.csv\'`, `"unit": "%"`, `"threshold": {"value": 95, "above": false}` (밑으로 가면 경고).',
      gui: '바탕화면 **문서 작업실** → `대시보드` 탭 → 저장할 곳 `~/ops/platform.json` → `만들기` → 패널 종류 숫자, SQL, 단위 `%`, 기준선 95, "넘으면 경고" 는 끄기 → `저장`.',
      async check(ws) {
        const r = await run(ws)
        return !!r && rateOk(r)
      },
      async stuck(ws) {
        const r = await run(ws)
        if (!r) return null
        const p = firstProblem(r)
        if (p) return p
        if (!good(r, 'stat', (x) => near(statValue(x.result!), opsExpected().successRate)))
          return '성공률 숫자가 batch_runs.csv 와 달라요. success 개수 / 전체 개수 × 100 이에요.'
        return '성공률은 낮을수록 나빠요. 기준선 95 에 "넘으면 경고" 를 끄고 (above: false), 단위는 %.'
      },
    },
    {
      id: 'panels',
      label: '일별 처리 건수 (선) · 작업별 평균 소요 시간 (막대) · 품질 검사 실패 (숫자), dash check',
      hint: "선: `SELECT run_date, sum(rows) … GROUP BY run_date ORDER BY run_date`. 막대: `SELECT job, avg(minutes) … GROUP BY job`. 숫자: `SELECT sum(failed) FROM 'quality_checks.csv'`. 마지막에 `dash check ~/ops/platform.json`.",
      gui: '대시보드 탭 → `패널 더하기` 세 번 (선 그래프 · 막대 · 숫자) → SQL 을 넣고 `저장` → `검사 (dash check)`.',
      async check(ws) {
        const r = await run(ws)
        return !!r && !firstProblem(r) && rowsOk(r) && minutesOk(r) && qualityOk(r) && (await dashed(ws))
      },
      async stuck(ws) {
        const r = await run(ws)
        if (!r) return null
        const p = firstProblem(r)
        if (p) return p
        if (!rowsOk(r)) return '일별 처리 건수 선 그래프: 날짜 7개, 날짜마다 rows 합계 (실패한 작업은 0건).'
        if (!minutesOk(r)) return '작업별 평균 소요 시간 막대: 작업 4개, 작업마다 avg(minutes).'
        if (!qualityOk(r)) return '품질 검사 실패 숫자 패널: quality_checks.csv 의 failed 합계.'
        return '패널은 다 됐어요. `dash check ~/ops/platform.json` 으로 검사해요 (앱: `검사`).'
      },
    },
    {
      id: 'weekly',
      label: '주간 보고: 템플릿을 채우고 지표에 성공률 · 품질 실패 숫자, doccheck 통과',
      hint: '`cp ~/templates/weekly.md ~/ops/weekly.md` → 한 일 · 할 일 · 지표 (대시보드 숫자 그대로) · 이슈 → `doccheck weekly.md`.',
      gui: '문서 작업실 → `문서` 탭 → 문서 템플릿 "주간 보고", 저장할 곳 `~/ops/weekly.md` → `만들기` → 칸마다 채우고 `저장` → `검토 받기`.',
      async check(ws) {
        const doc = await ws.disk.readText(OPS_WEEKLY).catch(() => null)
        return doc !== null && !weeklyProblem(doc) && (await reviewed(ws))
      },
      async stuck(ws) {
        const doc = await ws.disk.readText(OPS_WEEKLY).catch(() => null)
        if (doc === null) return null
        return weeklyProblem(doc) ?? '보고는 됐어요. `doccheck weekly.md` 로 검토를 받아요 (앱: `검토 받기`).'
      },
    },
  ],

  solution: [
    {
      title: '요청 읽고 성공률 패널',
      commands: ['cat ~/ops/request.txt', 'cp ~/templates/dashboard.json ~/ops/platform.json'],
      edit: { file: OPS_DASH, find: DASHBOARD_TEMPLATE, replace: OPS_DASH_RATE },
      text: '대표가 보는 화면은 첫 숫자가 "괜찮은가?" 에 답해야 해요. 성공률은 낮을수록 나쁘니 기준선 아래로 가면 경고.',
    },
    {
      title: '나머지 패널 · 검사',
      commands: ['cd ~/ops', 'dash check platform.json'],
      edit: { file: OPS_DASH, find: OPS_DASH_RATE, replace: OPS_DASH_FILLED },
      text: '시간에 따른 변화는 선, 항목끼리 비교는 막대, 한 숫자는 stat. 차트를 맞게 고르면 설명이 필요 없어요.',
    },
    {
      title: '주간 보고',
      commands: ['cp ~/templates/weekly.md ~/ops/weekly.md'],
      edit: { file: OPS_WEEKLY, find: templateByKind.weekly.text, replace: OPS_WEEKLY_FILLED },
      text: '보고의 숫자는 대시보드와 같아야 해요. 다르면 "어느 게 맞아요?" 부터 시작하게 돼요.',
    },
    {
      title: '검토',
      commands: ['doccheck weekly.md'],
      text: '한 일 · 할 일 · 지표 · 도움 필요. 대표는 마지막 칸을 가장 먼저 읽어요.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '대표님이 매일 아침 데이터 플랫폼 상태를 한 화면으로 보고 싶으시단다. ~/ops/request.txt. 오늘 안에 현황판이랑 주간 보고까지.',
        prompt: 'd-ceo-dash',
      },
      {
        from: 'ceo',
        text: '복잡한 건 필요 없어요. 괜찮은지, 나빠지는지, 어디가 문제인지만 보이면 돼요.',
      },
    ],
    steps: {
      rate: [{ from: 'devil', text: '92.9%? 95 밑이군. 대표님이 바로 물어보실 거다. 나머지 패널로 이유를 보여.' }],
      panels: [{ from: 'ceo', text: '좋네요. 실패한 날 처리 건수가 뚝 떨어진 게 보여요. 보고서에 이유도 써 주세요.' }],
    },
    complete: [
      { from: 'ceo', text: '이번 주 보고 잘 봤어요. 인프라팀 점검 시간은 제가 같이 잡을게요.' },
      {
        from: 'devil',
        text: '대표가 보는 숫자는 하나라도 틀리면 다음부터 아무도 안 믿는다. 매주 같은 SQL 로 뽑아.',
      },
    ],
    prompts: {
      'd-ceo-dash': [
        {
          text: '대표님이 보실 네 숫자부터 SQL 로 확인하고 패널을 만들겠습니다.',
          effects: { devil: 3 },
          reactions: [{ from: 'devil', text: '그래. 숫자가 먼저, 색은 나중.' }],
        },
        {
          text: '엑셀로 그래프 캡처해서 메일로 보내 드리면 안 될까요?',
          effects: { devil: -2 },
          reactions: [{ from: 'devil', text: '매일 아침 캡처할 건가? 한 번 만들고 매일 보게 해.' }],
        },
      ],
    },
  },
}
