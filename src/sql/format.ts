import type { SqlResult } from './db'

/** One value as the SQL console shows it. */
export function cell(v: unknown): string {
  if (v === null || v === undefined) return 'NULL'
  if (v instanceof Date) {
    // A `timestamp` (no time zone) arrives as local time: show the same wall clock it was stored with.
    const p = (n: number) => String(n).padStart(2, '0')
    return `${v.getFullYear()}-${p(v.getMonth() + 1)}-${p(v.getDate())} ${p(v.getHours())}:${p(v.getMinutes())}:${p(v.getSeconds())}`
  }
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

/** The result the console shows for a script: the last one with columns, else the last one. */
export const shownResult = (results: SqlResult[]): SqlResult | null =>
  [...results].reverse().find((r) => r.columns.length) ?? results.at(-1) ?? null

/**
 * What the console shows, as text: `col | col` then one line per row and `(N행)`; or
 * `완료 · N행 영향`; or `ERROR: …`. The reference books print SQL examples this way.
 */
export function formatSql(results: SqlResult[], error: string | null): string {
  if (error) return `ERROR: ${error}`
  const r = shownResult(results)
  if (!r) return ''
  if (!r.columns.length) return `완료 · ${r.affected}행 영향`
  return [
    r.columns.join(' | '),
    ...r.rows.map((row) => r.columns.map((c) => cell(row[c])).join(' | ')),
    `(${r.rows.length}행)`,
  ].join('\n')
}

/** Read `formatSql` text back as a table (null for messages and errors). */
export function parseSqlTable(text: string): { columns: string[]; rows: string[][]; footer: string } | null {
  const lines = text.split('\n')
  const footer = lines.at(-1) ?? ''
  if (lines.length < 2 || !/^\(\d+행\)$/.test(footer)) return null
  return {
    columns: lines[0]!.split(' | '),
    rows: lines.slice(1, -1).map((l) => l.split(' | ')),
    footer,
  }
}
