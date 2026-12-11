import type { DuckResult } from '../duck/backend'

/**
 * 대시보드 (Grafana · Superset 처럼): a dashboard is a JSON file of panels; each panel is one SQL query
 * (analysis SQL = DuckDB, over CSV files) drawn as a stat, a time series, a bar chart or a table,
 * with an optional threshold line. The 문서 작업실's 대시보드 tab, `dash check` and `dash show` all
 * read the file with `parseDashboard` and judge each panel's result with `fitProblem`.
 */

export const PANEL_TYPES = ['stat', 'timeseries', 'barchart', 'table'] as const
export type PanelType = (typeof PANEL_TYPES)[number]
export const panelTypeName: Record<PanelType, string> = {
  stat: '숫자 (stat)',
  timeseries: '시간 흐름 선 (timeseries)',
  barchart: '막대 (barchart)',
  table: '표 (table)',
}

export interface Panel {
  title: string
  type: PanelType
  sql: string
  /** A line at this value; `above`: being over it is bad (실패율), else under it is bad (성공률). */
  threshold?: { value: number; above: boolean }
  /** Shown after numbers: '%', '건', '원', '분'. */
  unit?: string
}

export interface Dashboard {
  title: string
  panels: Panel[]
}

export const DASHBOARD_TEMPLATE = `{
  "title": "대시보드 이름",
  "panels": [
    {
      "title": "패널 제목",
      "type": "stat",
      "sql": "SELECT count(*) FROM 'orders.csv'",
      "unit": "건"
    }
  ]
}
`

export class DashboardError extends Error {}

/** Read a dashboard file. Throws DashboardError in words a player can act on. */
export function parseDashboard(text: string): Dashboard {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch (e) {
    const m = /position (\d+)/.exec(String(e))
    const line = m ? text.slice(0, Number(m[1])).split('\n').length : null
    throw new DashboardError(
      `JSON 형식이 틀렸어요${line ? ` (${line}번째 줄 근처)` : ''}. 쉼표 · 따옴표 · 괄호를 봐요 (마지막 항목 뒤에는 쉼표 없음).`,
    )
  }
  const o = raw as Record<string, unknown>
  if (!o || typeof o !== 'object' || !Array.isArray(o.panels))
    throw new DashboardError('맨 위에 "title" 과 "panels": [ … ] 가 있어야 해요.')
  const panels = o.panels.map((p, i): Panel => {
    const q = (p ?? {}) as Record<string, unknown>
    const at = `패널 ${i + 1}`
    if (typeof q.title !== 'string' || !q.title.trim()) throw new DashboardError(`${at}: "title" (제목) 이 없어요.`)
    if (!PANEL_TYPES.includes(q.type as PanelType))
      throw new DashboardError(`${at} "${q.title}": "type" 은 ${PANEL_TYPES.join(' · ')} 중 하나예요.`)
    if (typeof q.sql !== 'string' || !q.sql.trim()) throw new DashboardError(`${at} "${q.title}": "sql" 이 없어요.`)
    const panel: Panel = { title: q.title, type: q.type as PanelType, sql: q.sql }
    if (q.threshold !== undefined) {
      const t = q.threshold as Record<string, unknown>
      if (typeof t !== 'object' || t === null || typeof t.value !== 'number')
        throw new DashboardError(`${at} "${q.title}": "threshold" 는 { "value": 숫자, "above": true } 모양이에요.`)
      panel.threshold = { value: t.value, above: t.above !== false }
    }
    if (typeof q.unit === 'string') panel.unit = q.unit
    return panel
  })
  return { title: typeof o.title === 'string' ? o.title : '', panels }
}

const DATE_LIKE = /^\d{4}-\d{2}-\d{2}/
const isTimeType = (t: string) => /date|time/i.test(t)

/**
 * Why a query result does not suit the panel type (null: it fits). The usual slips: a stat that
 * returns many rows, a time series without dates first, a bar chart over time, a line over categories.
 */
export function fitProblem(type: PanelType, r: DuckResult): string | null {
  const cols = r.columns.length
  const numericAt = r.numeric.findIndex((n) => n)
  if (type === 'table') return r.rows.length ? null : '결과가 0줄이에요.'
  if (type === 'stat') {
    if (r.rows.length !== 1 || numericAt < 0)
      return `숫자 패널은 숫자 하나 (1줄) 를 내야 해요. 지금은 ${r.rows.length}줄 · ${cols}열이에요 (sum · count 로 묶어요).`
    return null
  }
  if (cols < 2 || r.numeric.slice(1).every((n) => !n)) return '그래프는 첫 열이 x (날짜 · 분류), 다음 열이 숫자예요.'
  const firstIsTime = isTimeType(r.columns[0]!.type) || r.rows.every((row) => DATE_LIKE.test(row[0] ?? ''))
  if (type === 'timeseries') {
    if (!firstIsTime) return '시간 흐름 선은 첫 열이 날짜예요. 분류끼리 비교는 막대 (barchart) 가 맞아요.'
    if (r.rows.length < 2) return '선을 그리려면 날짜가 2개 이상 있어야 해요.'
    return null
  }
  if (firstIsTime) return '날짜에 따른 변화는 시간 흐름 선 (timeseries) 이 맞아요. 막대는 분류끼리 비교할 때.'
  return null
}

/** The panel's single number (stat), or null. */
export function statValue(r: DuckResult): number | null {
  const at = r.numeric.findIndex((n) => n)
  const v = at >= 0 ? r.rows[0]?.[at] : null
  return v === null || v === undefined ? null : Number(v)
}

/** x labels and numbers of a chart (first column, first numeric column after it). */
export function series(r: DuckResult): { x: string; y: number }[] {
  const at = r.numeric.findIndex((n, i) => n && i > 0)
  if (at < 0) return []
  return r.rows.map((row) => ({ x: String(row[0] ?? ''), y: Number(row[at] ?? 0) }))
}

/** Over the line (or under it, when `above` is false). */
export const breaches = (p: Panel, v: number) =>
  !!p.threshold && (p.threshold.above ? v > p.threshold.value : v < p.threshold.value)

const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString('ko-KR') : n.toFixed(2).replace(/\.?0+$/, ''))
export const showNumber = (n: number, unit?: string) => `${fmt(n)}${unit ?? ''}`

/** A panel as text, the way `dash show` prints it. */
export function panelText(p: Panel, r: DuckResult): string[] {
  const head = `■ ${p.title} (${p.type})`
  if (p.type === 'stat') {
    const v = statValue(r)
    if (v === null) return [head, '  (값 없음)']
    const line = p.threshold
      ? `   기준 ${showNumber(p.threshold.value, p.unit)}${breaches(p, v) ? '  넘음' : '  정상'}`
      : ''
    return [head, `  ${showNumber(v, p.unit)}${line}`]
  }
  if (p.type === 'table') {
    return [
      head,
      '  ' + r.columns.map((c) => c.name).join(' | '),
      ...r.rows.slice(0, 10).map((row) => '  ' + row.map((v) => v ?? 'NULL').join(' | ')),
    ]
  }
  const s = series(r)
  const max = Math.max(1, ...s.map((d) => Math.abs(d.y)), p.threshold?.value ?? 0)
  const w = Math.max(...s.map((d) => d.x.length), 4)
  return [
    head,
    ...s.map(
      (d) =>
        `  ${d.x.padEnd(w)} ${'█'.repeat(Math.round((Math.abs(d.y) / max) * 24))} ${showNumber(d.y, p.unit)}${p.threshold && breaches(p, d.y) ? ' (기준 넘음)' : ''}`,
    ),
    ...(p.threshold ? [`  기준선 ${showNumber(p.threshold.value, p.unit)}`] : []),
  ]
}
