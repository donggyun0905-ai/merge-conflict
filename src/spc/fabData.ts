import { perDeal } from '../missions/dealt'
import { analyze } from './engine'

/**
 * Made-up data from 한빛반도체, the fab whose yield analytics Dativus's data platform team builds.
 * Seeded, so the missions can compute the right answers the same way every time.
 */

function rng(seed: number) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const gauss = () => {
    const u = Math.max(next(), 1e-12)
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * next())
  }
  return { next, gauss }
}

const r2 = (v: number) => Math.round(v * 100) / 100
const r1 = (v: number) => Math.round(v * 10) / 10

export function toCsv(rows: Record<string, string | number>[]) {
  const cols = Object.keys(rows[0]!)
  return cols.join(',') + '\n' + rows.map((r) => cols.map((c) => r[c]).join(',')).join('\n') + '\n'
}

// ── 기초 교육: 증착 두께, 챔버 A · B ─────────────────────────────────────────────────

export const EDU_SEED = 12
/** Chamber B starts creeping up from its 31st wafer. */
export const EDU_DRIFT_FROM = 30

export function eduRows(seed = EDU_SEED) {
  const g = rng(seed)
  const rows: { wafer: string; chamber: string; thickness: number }[] = []
  let b = 0
  for (let i = 0; i < 100; i++) {
    const chamber = i % 2 ? 'B' : 'A'
    let t = 500 + 1.1 * g.gauss()
    if (chamber === 'B') {
      if (b >= EDU_DRIFT_FROM) t += 0.25 * (b - EDU_DRIFT_FROM + 1)
      b++
    }
    rows.push({ wafer: `W${String(i + 1).padStart(3, '0')}`, chamber, thickness: r2(t) })
  }
  return rows
}

// ── 업무: 식각 불량 원인 (ETCH-03 챔버 B 가 3월 7일 PM 뒤 온도가 오름) ────────────────

export const ETCH_SEED = 7
export const TOOLS = ['ETCH-01', 'ETCH-02', 'ETCH-03', 'ETCH-04']
/** What went wrong is another tool, day and strength in each game (missions/black/deal.ts). */
export const badTool = () => perDeal('ETCH-03', 'ETCH-02', 'ETCH-04', 'ETCH-01')
export const badChamber = () => perDeal('B', 'A', 'A', 'B')
export const pmDay = () => perDeal(7, 6, 8, 7)
/** Defects for each degree over. */
export const perDegree = () => perDeal(1.7, 2.1, 2.7, 2.4)
/** RF power of each tool; the bad one runs at the lowest. */
function rfPower(): Record<string, number> {
  const rf: Record<string, number> = { 'ETCH-01': 1200, 'ETCH-02': 1250, 'ETCH-03': 1180, 'ETCH-04': 1300 }
  const bad = badTool()
  ;[rf[bad], rf['ETCH-03']] = [rf['ETCH-03']!, rf[bad]!]
  return rf
}

export interface EtchRow {
  date: string
  lot: string
  tool: string
  chamber: string
  rf_power: number
  pressure: number
  temp: number | ''
  cd: number
  defects: number | ''
}

export function etchRows(seed = ETCH_SEED): EtchRow[] {
  const g = rng(seed + perDeal(0, 100, 200, 300))
  const RF = rfPower()
  const rows: EtchRow[] = []
  let k = 0
  for (let day = 1; day <= 12; day++) {
    for (let n = 1; n <= 4; n++) {
      for (const tool of TOOLS) {
        for (const chamber of ['A', 'B']) {
          const bad = tool === badTool() && chamber === badChamber()
          let temp = 60 + 0.3 * g.gauss()
          if (bad && day >= pmDay()) temp += 0.28 * ++k
          // Higher RF tools run a little dirtier, so across all tools defects follow rf_power too (a trap).
          const base = 2.5 + (RF[tool]! - 1180) / 60
          const defects = Math.max(0, Math.round(base + perDegree() * (temp - 60) + 0.9 * g.gauss()))
          rows.push({
            date: `2026-03-${String(day).padStart(2, '0')}`,
            lot: `L03${String(day).padStart(2, '0')}-${tool.slice(-2)}${chamber}${n}`,
            tool,
            chamber,
            rf_power: Math.round(RF[tool]! + 6 * g.gauss()),
            pressure: r2(30 + 0.4 * g.gauss()),
            temp: r2(temp),
            cd: r2(45 + 0.25 * g.gauss() + (bad ? 0.04 * (temp - 60) : 0)),
            defects,
          })
        }
      }
    }
  }
  // A sensor dropped out a few times, and two lots (never of the bad chamber) never got inspected.
  rows[37]!.temp = ''
  rows[300]!.temp = ''
  rows[perDeal(121, 121, 121, 122)]!.defects = ''
  rows[perDeal(358, 358, 357, 358)]!.defects = ''
  return rows
}

const num = (v: number | '') => (v === '' ? null : v)
const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

/** Mean defects per (tool, chamber), missing values skipped. */
export function defectsByTool() {
  const m = new Map<string, number>()
  for (const tool of TOOLS)
    for (const ch of ['A', 'B']) {
      const xs = etchRows()
        .filter((r) => r.tool === tool && r.chamber === ch)
        .map((r) => num(r.defects))
        .filter((v): v is number => v !== null)
      m.set(`${tool}/${ch}`, avg(xs))
    }
  return m
}

/** Least squares of y on x over the rows that have both (what cov / var gives in pandas). */
export function fit(xs: (number | '')[], ys: (number | '')[]) {
  const pairs = xs.map((x, i) => [num(x), num(ys[i]!)] as const).filter(([x, y]) => x !== null && y !== null) as [
    number,
    number,
  ][]
  const mx = avg(pairs.map((p) => p[0]))
  const my = avg(pairs.map((p) => p[1]))
  const sxy = pairs.reduce((a, [x, y]) => a + (x - mx) * (y - my), 0)
  const sxx = pairs.reduce((a, [x]) => a + (x - mx) ** 2, 0)
  const syy = pairs.reduce((a, [, y]) => a + (y - my) ** 2, 0)
  return { slope: sxy / sxx, r: sxy / Math.sqrt(sxx * syy) }
}

export function badRows() {
  return etchRows().filter((r) => r.tool === badTool() && r.chamber === badChamber())
}

// ── 긴급: CVD 두께가 서서히 올라감 ───────────────────────────────────────────────────

export const CVD_SEED = 8
export const CVD_TOOLS = ['CVD-01', 'CVD-02', 'CVD-03']
export const DRIFT_TOOL = 'CVD-02'
/** CVD-02 starts drifting from its 37th lot. */
export const CVD_DRIFT_FROM = 36

export function cvdRows(seed = CVD_SEED) {
  const g = rng(seed)
  const rows: { time: string; lot: string; tool: string; thickness: number }[] = []
  let k = 0
  for (let i = 0; i < 180; i++) {
    const tool = CVD_TOOLS[i % 3]!
    let t = 2000 + 5 * g.gauss()
    if (tool === DRIFT_TOOL) {
      if (k >= CVD_DRIFT_FROM) t += 0.7 * (k - CVD_DRIFT_FROM + 1)
      k++
    }
    const minute = i * 8
    const hh = String(Math.floor(minute / 60) % 24).padStart(2, '0')
    const mm = String(minute % 60).padStart(2, '0')
    const day = 13 + Math.floor(minute / 1440)
    rows.push({ time: `2026-03-${day} ${hh}:${mm}`, lot: `C${String(5000 + i)}`, tool, thickness: r1(t) })
  }
  return rows
}

/** The CVD-02 chart as the on-call engineer draws it, and the lots to hold from where trouble began. */
export function cvdAnswer() {
  const mine = cvdRows().filter((r) => r.tool === DRIFT_TOOL)
  const a = analyze(mine.map((r) => r.thickness))
  const first = a.first!
  const firstOut = a.violations.find((v) => v.rule === 1)
  return {
    first,
    hold: mine.slice(first.from).map((r) => r.lot),
    /** The lots after the first point beyond 3σ only: what a 3σ-only reading would hold. */
    late: firstOut ? mine.slice(firstOut.at).map((r) => r.lot) : [],
  }
}
