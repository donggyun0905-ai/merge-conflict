import { readCsv } from '../missions/dataQuality'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'

/**
 * A small SPC (statistical process control) tool: an I-MR control chart over one numeric column of a
 * CSV, as a fab's yield team draws it. Limits come from a base period (the first points, when the
 * process was known to be fine): center = mean, sigma = average moving range / 1.128, limits = ±3σ.
 * Three run rules (Western Electric / Nelson): a point beyond 3σ, 9 in a row on one side, 6 in a row
 * going one way. The terminal `spc` and the 공정 관리도 app both call `spc()`; each chart drawn is
 * logged in STATE_FILE so missions can see what was looked at.
 */
export const STATE_FILE = '/var/lib/mc/spc.json'
export const D2 = 1.128
export const DEFAULT_BASE = 25

export const RULES: Record<Rule, string> = {
  1: '3σ 밖',
  2: '9개 연속 한쪽',
  3: '6개 연속 오르거나 내림',
}

export type Rule = 1 | 2 | 3

export interface Violation {
  rule: Rule
  /** Where the rule fires (0-based point). */
  at: number
  /** Where the pattern starts: the first point that already belonged to it. */
  from: number
}

export interface Limits {
  center: number
  sigma: number
  ucl: number
  lcl: number
  base: number
}

export interface Chart extends Limits {
  file: string
  col: string
  where: [string, string][]
  labelCol: string
  labels: string[]
  values: number[]
  violations: Violation[]
  first: Violation | null
}

export interface SpcRun {
  file: string
  col: string
  where: [string, string][]
  base: number
  n: number
  first: { rule: Rule; at: string; from: string } | null
  time: number
}

interface SpcState {
  runs: SpcRun[]
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

export function limits(values: number[], base = DEFAULT_BASE): Limits {
  const b = Math.max(2, Math.min(base, values.length))
  const ref = values.slice(0, b)
  const center = mean(ref)
  const mr = ref.slice(1).map((v, i) => Math.abs(v - ref[i]!))
  const sigma = mr.length ? mean(mr) / D2 : 0
  return { center, sigma, ucl: center + 3 * sigma, lcl: center - 3 * sigma, base: b }
}

/** Every rule firing, in the order a person reading left to right would notice them. */
export function violations(values: number[], l: Limits): Violation[] {
  const out: Violation[] = []
  let side = 0
  let sideRun = 0
  let dir = 0
  let dirRun = 1
  values.forEach((v, i) => {
    if (l.sigma > 0 && (v > l.ucl || v < l.lcl)) out.push({ rule: 1, at: i, from: i })
    const s = v > l.center ? 1 : v < l.center ? -1 : 0
    sideRun = s !== 0 && s === side ? sideRun + 1 : s !== 0 ? 1 : 0
    side = s
    if (sideRun === 9) out.push({ rule: 2, at: i, from: i - 8 })
    if (i > 0) {
      const d = v > values[i - 1]! ? 1 : v < values[i - 1]! ? -1 : 0
      dirRun = d !== 0 && d === dir ? dirRun + 1 : d !== 0 ? 2 : 1
      dir = d
      if (dirRun === 6) out.push({ rule: 3, at: i, from: i - 5 })
    }
  })
  return out.sort((a, b) => a.at - b.at || a.from - b.from)
}

/** The first trouble: the earliest rule to fire, and from where its pattern began. */
export function firstViolation(vs: Violation[]): Violation | null {
  const at = vs[0]?.at
  if (at === undefined) return null
  return vs.filter((v) => v.at === at).sort((a, b) => a.from - b.from)[0]!
}

export function analyze(values: number[], base = DEFAULT_BASE) {
  const l = limits(values, base)
  const vs = violations(values, l)
  return { ...l, violations: vs, first: firstViolation(vs) }
}

const expandHome = (p: string) => (p === '~' ? HOME : p.startsWith('~/') ? HOME + p.slice(1) : p)

export function absPath(cwd: string, p: string) {
  const e = expandHome(p)
  const parts = (e.startsWith('/') ? e : `${cwd}/${e}`).split('/')
  const out: string[] = []
  for (const x of parts) {
    if (!x || x === '.') continue
    if (x === '..') out.pop()
    else out.push(x)
  }
  return '/' + out.join('/')
}

export async function readTable(disk: Disk, path: string) {
  const text = await disk.readText(path)
  const head = (text.split('\n')[0] ?? '').split(',').map((c) => c.trim().replace(/^"|"$/g, ''))
  return { columns: head.filter(Boolean), rows: readCsv(text) }
}

const isNum = (s: string | undefined) => s !== undefined && s.trim() !== '' && Number.isFinite(Number(s))

/** Columns where every filled cell is a number: what can be charted. */
export function numericColumns(columns: string[], rows: Record<string, string>[]) {
  return columns.filter((c) => rows.some((r) => isNum(r[c])) && rows.every((r) => !r[c]?.trim() || isNum(r[c])))
}

export async function readState(disk: Disk): Promise<SpcState> {
  try {
    return JSON.parse(await disk.readText(STATE_FILE)) as SpcState
  } catch {
    return { runs: [] }
  }
}

export async function forgetRuns(disk: Disk, file: string) {
  const s = await readState(disk)
  s.runs = s.runs.filter((r) => r.file !== file)
  await saveState(disk, s)
}

async function saveState(disk: Disk, s: SpcState) {
  await disk.mkdirp(STATE_FILE.slice(0, STATE_FILE.lastIndexOf('/')))
  await disk.writeText(STATE_FILE, JSON.stringify(s))
}

export interface ChartRequest {
  file: string
  col: string
  where?: [string, string][]
  base?: number
  label?: string
}

/** Draw one chart (and log it). Throws an Error with a Korean message the terminal prints. */
export async function chart(disk: Disk, req: ChartRequest, now = Date.now()): Promise<Chart> {
  if (!(await disk.exists(req.file))) throw new Error(`${req.file}: 파일이 없어요`)
  const { columns, rows } = await readTable(disk, req.file)
  const where = req.where ?? []
  for (const [c] of where)
    if (!columns.includes(c)) throw new Error(`'${c}' 열이 없어요. 있는 열: ${columns.join(', ')}`)
  if (!columns.includes(req.col)) throw new Error(`'${req.col}' 열이 없어요. 있는 열: ${columns.join(', ')}`)
  const labelCol = req.label && columns.includes(req.label) ? req.label : columns[0]!
  const picked = rows.filter((r) => where.every(([c, v]) => (r[c] ?? '') === v) && r[req.col]?.trim())
  if (!picked.length) throw new Error('조건에 맞는 줄이 없어요 (--where 값을 확인해요)')
  if (!picked.every((r) => isNum(r[req.col])))
    throw new Error(`'${req.col}' 열은 숫자가 아니에요. 관리도는 숫자 열로 그려요`)
  const values = picked.map((r) => Number(r[req.col]))
  const labels = picked.map((r, i) => r[labelCol] || String(i + 1))
  const a = analyze(values, req.base ?? DEFAULT_BASE)
  const c: Chart = { ...a, file: req.file, col: req.col, where, labelCol, labels, values }
  const s = await readState(disk)
  s.runs.push({
    file: req.file,
    col: req.col,
    where,
    base: a.base,
    n: values.length,
    first: a.first ? { rule: a.first.rule, at: labels[a.first.at]!, from: labels[a.first.from]! } : null,
    time: now,
  })
  s.runs = s.runs.slice(-40)
  await saveState(disk, s)
  return c
}

export const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(2) : Math.abs(v) >= 1 ? v.toFixed(3) : v.toFixed(4))

export const USAGE = `사용법: spc <파일.csv> <열> [--where 열=값]... [--base N] [--label 열]

  한 숫자 열로 관리도 (I-MR) 를 그려요. 처음 N개 (기본 ${DEFAULT_BASE}개) 를 기준 구간으로
  중심선과 ±3σ (σ = 이웃한 두 점 차이의 평균 / ${D2}) 를 정하고, 아래 규칙으로 이상을 찾아요.
    규칙 1  ${RULES[1]}
    규칙 2  ${RULES[2]} (중심선 위나 아래)
    규칙 3  ${RULES[3]}

  예) spc etch.csv temp --where tool=ETCH-03 --where chamber=B --label lot`

/** The text the terminal prints for a chart. */
export function report(c: Chart) {
  const name = c.file.split('/').pop()
  const cond = c.where.length ? ' · ' + c.where.map(([k, v]) => `${k}=${v}`).join(', ') : ''
  const L = [
    `관리도 (I-MR) · ${name} · ${c.col}${cond}`,
    `점 ${c.values.length}개 · 기준 구간: 처음 ${c.base}개`,
    `중심선 CL ${fmt(c.center)} · σ ${fmt(c.sigma)} (이동범위 평균 / ${D2})`,
    `UCL ${fmt(c.ucl)} · LCL ${fmt(c.lcl)}`,
    '',
    spark(c),
    '',
  ]
  if (!c.violations.length) L.push('이상 없음: 모든 점이 관리 상태예요.')
  else {
    L.push(`이상 ${c.violations.length}건`)
    for (const v of c.violations.slice(0, 12)) {
      const from = v.from !== v.at ? ` (${v.from + 1}번째 ${c.labels[v.from]} 부터)` : ''
      L.push(`  규칙 ${v.rule} ${RULES[v.rule]}: ${v.at + 1}번째 ${c.labels[v.at]} ${fmt(c.values[v.at]!)}${from}`)
    }
    if (c.violations.length > 12) L.push(`  … ${c.violations.length - 12}건 더`)
    const f = c.first!
    L.push(
      '',
      `처음 벗어난 곳: 규칙 ${f.rule} · ${f.at + 1}번째 ${c.labels[f.at]} 에서 알았고, 패턴은 ${f.from + 1}번째 ${c.labels[f.from]} 부터예요.`,
    )
  }
  return L.join('\n')
}

/** One line of the chart in text: each point placed in a band of 7 (−3σ … +3σ), out of limits as X. */
function spark(c: Chart) {
  const rows = ['+3σ', '+2σ', '+1σ', ' CL', '-1σ', '-2σ', '-3σ']
  const last = c.values.slice(-60)
  const off = c.values.length - last.length
  const bad = new Set(c.violations.map((v) => v.at))
  const grid = rows.map(() => Array.from({ length: last.length }, () => ' '))
  last.forEach((v, i) => {
    const z = c.sigma > 0 ? (v - c.center) / c.sigma : 0
    const r = Math.max(0, Math.min(6, 3 - Math.round(z)))
    grid[r]![i] = z > 3 || z < -3 ? 'X' : bad.has(i + off) ? 'o' : '·'
  })
  const head = off ? `(마지막 60개)` : ''
  return [head, ...rows.map((r, i) => `${r} |${grid[i]!.join('')}`)].filter(Boolean).join('\n')
}

/** `spc …` as the terminal runs it. */
export async function spc(disk: Disk, args: string[], cwd: string, now = Date.now()) {
  if (!args.length || args[0] === '--help' || args[0] === 'help') return { out: USAGE, code: args.length ? 0 : 1 }
  const pos: string[] = []
  const where: [string, string][] = []
  let base: number | undefined
  let label: string | undefined
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!
    const val = () => {
      const eq = a.indexOf('=')
      return a.startsWith('--') && eq > 0 && !['--where'].includes(a.slice(0, eq)) ? a.slice(eq + 1) : args[++i]
    }
    if (a === '--where' || a.startsWith('--where=')) {
      const w = a === '--where' ? args[++i] : a.slice('--where='.length)
      const eq = w?.indexOf('=') ?? -1
      if (!w || eq < 1) return { out: 'spc: --where 는 열=값 으로 써요 (예: --where tool=ETCH-03)', code: 1 }
      where.push([w.slice(0, eq), w.slice(eq + 1)])
    } else if (a === '--base' || a.startsWith('--base=')) {
      base = Number(val())
      if (!Number.isInteger(base) || base < 2) return { out: 'spc: --base 는 2 이상의 정수예요', code: 1 }
    } else if (a === '--label' || a.startsWith('--label=')) label = val()
    else if (a.startsWith('-')) return { out: `spc: 모르는 옵션 ${a}\n\n${USAGE}`, code: 1 }
    else pos.push(a)
  }
  if (pos.length !== 2) return { out: USAGE, code: 1 }
  try {
    const c = await chart(disk, { file: absPath(cwd, pos[0]!), col: pos[1]!, where, base, label }, now)
    return { out: report(c), code: 0 }
  } catch (e) {
    return { out: `spc: ${(e as Error).message}`, code: 1 }
  }
}
