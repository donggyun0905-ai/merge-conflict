import { charWidth } from '../terminal/io'
import type { DuckResult } from './backend'

/** The duckdb CLI's output modes (`.mode` and the -csv / -json / … flags). */
export const MODES = ['duckbox', 'box', 'csv', 'markdown', 'json', 'line', 'list'] as const
export type Mode = (typeof MODES)[number]

const MAX_ROWS = 40
const MAX_CELL = 40

const width = (s: string) => [...s].reduce((n, ch) => n + charWidth(ch), 0)

function cut(s: string): string {
  if (width(s) <= MAX_CELL) return s
  let out = ''
  for (const ch of s) {
    if (width(out) + charWidth(ch) > MAX_CELL - 1) break
    out += ch
  }
  return `${out}…`
}

const padEnd = (s: string, w: number) => s + ' '.repeat(Math.max(0, w - width(s)))
const padStart = (s: string, w: number) => ' '.repeat(Math.max(0, w - width(s))) + s
function center(s: string, w: number) {
  const gap = Math.max(0, w - width(s))
  return ' '.repeat(Math.floor(gap / 2)) + s + ' '.repeat(Math.ceil(gap / 2))
}

/**
 * The CLI's default "duckbox": names and types on top, numbers to the right, NULL shown as NULL,
 * and over 40 rows only the first and last 20 with dots between and a row count underneath.
 */
function duckbox(r: DuckResult): string[] {
  const cols = r.columns
  if (!cols.length) return []
  const total = r.rows.length
  const shownRows = total > MAX_ROWS ? [...r.rows.slice(0, MAX_ROWS / 2), null, ...r.rows.slice(-MAX_ROWS / 2)] : r.rows
  const text = shownRows.map((row) => row && row.map((v) => cut(v ?? 'NULL')))
  const w = cols.map((c, i) => Math.max(width(c.name), width(c.type), ...text.map((row) => (row ? width(row[i]!) : 1))))
  const note =
    total === 0 ? '0 rows' : total > MAX_ROWS ? `${total.toLocaleString('en-US')} rows (${MAX_ROWS} shown)` : ''
  // The row-count line spans the whole table; widen the last column if it would not fit.
  const inner = w.reduce((a, n) => a + n + 3, -1)
  if (note && inner < width(note) + 2) w[w.length - 1]! += width(note) + 2 - inner
  const line = (l: string, m: string, rr: string) => l + w.map((n) => '─'.repeat(n + 2)).join(m) + rr
  const out = [line('┌', '┬', '┐')]
  out.push(`│${cols.map((c, i) => ` ${center(c.name, w[i]!)} `).join('│')}│`)
  out.push(`│${cols.map((c, i) => ` ${center(c.type, w[i]!)} `).join('│')}│`)
  out.push(total === 0 ? line('├', '┴', '┤') : line('├', '┼', '┤'))
  for (const row of text) {
    if (!row) {
      for (let k = 0; k < 3; k++) out.push(`│${w.map((n) => ` ${center('·', n)} `).join('│')}│`)
      continue
    }
    out.push(`│${row.map((v, i) => ` ${r.numeric[i] ? padStart(v, w[i]!) : padEnd(v, w[i]!)} `).join('│')}│`)
  }
  const full = w.reduce((a, n) => a + n + 3, -1)
  if (note) {
    if (total) out.push(line('├', '┴', '┤'))
    out.push(`│ ${padEnd(note, full - 2)} │`)
    out.push(`└${'─'.repeat(full)}┘`)
  } else out.push(line('└', '┴', '┘'))
  return out
}

function csvCell(v: string | null): string {
  if (v === null) return ''
  return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
}

/** A JSON value for one cell: numbers as numbers, the rest as strings. */
function jsonCell(v: string | null, numeric: boolean): string {
  if (v === null) return 'null'
  if (numeric && /^-?\d+(\.\d+)?$/.test(v)) return v
  if (v === 'true' || v === 'false') return v
  return JSON.stringify(v)
}

/** The heading the CLI puts above an EXPLAIN plan. */
const PHYSICAL_PLAN = [
  '┌─────────────────────────────┐',
  '│┌───────────────────────────┐│',
  '││       Physical Plan       ││',
  '│└───────────────────────────┘│',
  '└─────────────────────────────┘',
]

/** A result in one of the CLI's modes, as lines. */
/** `header`: csv and list only, as -noheader does. */
export function formatResult(r: DuckResult, mode: Mode, header = true): string[] {
  const names = r.columns.map((c) => c.name)
  if (!names.length) return []
  // EXPLAIN prints the plan itself, whatever the mode.
  if (names.join() === 'explain_key,explain_value')
    return r.rows.flatMap((row) => [
      ...(row[0] === 'physical_plan' ? PHYSICAL_PLAN : []),
      ...(row[1] ?? '').split('\n'),
    ])
  switch (mode) {
    case 'duckbox':
    case 'box':
      return duckbox(r)
    case 'csv':
      return [...(header ? [names.map(csvCell).join(',')] : []), ...r.rows.map((row) => row.map(csvCell).join(','))]
    case 'list':
      return [...(header ? [names.join('|')] : []), ...r.rows.map((row) => row.map((v) => v ?? '').join('|'))]
    case 'markdown': {
      const w = names.map((n, i) => Math.max(width(n), 3, ...r.rows.map((row) => width(row[i] ?? ''))))
      const fmt = (cells: string[]) =>
        `| ${cells.map((c, i) => (r.numeric[i] ? padStart(c, w[i]!) : padEnd(c, w[i]!))).join(' | ')} |`
      const rule = `|${w.map((n, i) => (r.numeric[i] ? `${'-'.repeat(n + 1)}:` : '-'.repeat(n + 2))).join('|')}|`
      return [fmt(names), rule, ...r.rows.map((row) => fmt(row.map((v) => v ?? '')))]
    }
    case 'json': {
      if (!r.rows.length) return ['[]']
      const objs = r.rows.map(
        (row) => `{${row.map((v, i) => `${JSON.stringify(names[i])}:${jsonCell(v, r.numeric[i]!)}`).join(',')}}`,
      )
      return objs.map((o, i) => `${i ? '' : '['}${o}${i === objs.length - 1 ? ']' : ','}`)
    }
    case 'line': {
      const w = Math.max(...names.map(width))
      return r.rows.flatMap((row, k) => [
        ...(k ? [''] : []),
        ...row.map((v, i) => `${padStart(names[i]!, w)} = ${v ?? 'NULL'}`),
      ])
    }
  }
}
