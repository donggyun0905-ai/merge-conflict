import type { Disk } from '../terminal/fs'
import { charWidth } from '../terminal/io'
import { splitStatements } from '../sql/psql'
import { HIVE_URL, HIVE_VERSION, HiveError, TRINO_VERSION, human, runHive } from './engine'
import type { Engine, HiveResult, ScanStat } from './engine'

/**
 * The two clients of the Hive engine (docs/GAPS_PLAN.md G-6a): `beeline` (Hive's JDBC shell:
 * `+----+` tables, `N rows selected (0.4 seconds)`, `Error: … (state=…,code=…)`) and the `trino`
 * CLI (`--execute` prints quoted CSV like the real one, the prompt prints aligned tables and a
 * stats line). Both run one statement at a time on `runHive`; a session (`HiveRepl`) keeps the
 * prompt, the half-typed statement and the output format.
 */

const width = (s: string) => [...s].reduce((n, ch) => n + charWidth(ch), 0)
const padR = (s: string, w: number) => s + ' '.repeat(Math.max(0, w - width(s)))
const padL = (s: string, w: number) => ' '.repeat(Math.max(0, w - width(s))) + s
const center = (s: string, w: number) => padR(' '.repeat(Math.max(0, Math.floor((w - width(s)) / 2))) + s, w)

/** Result column names as Hive gives them: an expression without an alias is `_c0`, `_c1` … */
const hiveNames = (cols: string[]) => cols.map((c, i) => (/^[A-Za-z_]\w*$/.test(c) ? c : `_c${i}`))

export type BeelineFormat = 'table' | 'csv2' | 'tsv2'
export type TrinoFormat = 'ALIGNED' | 'CSV' | 'CSV_HEADER' | 'CSV_UNQUOTED' | 'TSV' | 'TSV_HEADER'

export function beelineTable(r: HiveResult, format: BeelineFormat = 'table', header = true): string[] {
  const cols = hiveNames(r.columns)
  const cells = r.rows.map((row) => row.map((v) => v ?? 'NULL'))
  if (format !== 'table') {
    const sep = format === 'csv2' ? ',' : '\t'
    return [...(header ? [cols.join(sep)] : []), ...cells.map((row) => row.join(sep))]
  }
  const w = cols.map((c, i) => Math.max(width(c), ...cells.map((row) => width(row[i]!))))
  const line = '+' + w.map((n) => '-'.repeat(n + 2)).join('+') + '+'
  const out = [line]
  if (header) out.push('|' + cols.map((c, i) => ` ${center(c, w[i]!)} `).join('|') + '|', line)
  for (const row of cells) out.push('|' + row.map((v, i) => ` ${padR(v, w[i]!)} `).join('|') + '|')
  out.push(line)
  return out
}

export function trinoTable(r: HiveResult, format: TrinoFormat): string[] {
  const cells = r.rows.map((row) => row.map((v) => v ?? (format === 'ALIGNED' ? 'NULL' : '')))
  const q = (v: string) => `"${v.replace(/"/g, '""')}"`
  switch (format) {
    case 'CSV':
      return cells.map((row) => row.map(q).join(','))
    case 'CSV_HEADER':
      return [r.columns.map(q).join(','), ...cells.map((row) => row.map(q).join(','))]
    case 'CSV_UNQUOTED':
      return cells.map((row) => row.join(','))
    case 'TSV':
      return cells.map((row) => row.join('\t'))
    case 'TSV_HEADER':
      return [r.columns.join('\t'), ...cells.map((row) => row.join('\t'))]
    default: {
      const w = r.columns.map((c, i) => Math.max(width(c), ...cells.map((row) => width(row[i]!))))
      return [
        (' ' + r.columns.map((c, i) => center(c, w[i]!)).join(' | ')).trimEnd(),
        w.map((n) => '-'.repeat(n + 2)).join('+'),
        ...cells.map((row) =>
          (' ' + row.map((v, i) => (r.numeric[i] ? padL(v, w[i]!) : padR(v, w[i]!))).join(' | ')).trimEnd(),
        ),
        `(${cells.length} ${cells.length === 1 ? 'row' : 'rows'})`,
      ]
    }
  }
}

/** One dim line per table read: what the partition filter saved (shown on the screen only). */
export function scanNote(sc: ScanStat): string {
  const parts = sc.total ? `파티션 ${sc.partitions}/${sc.total} · ` : ''
  return `INFO  : ${sc.table} 읽음: ${parts}파일 ${sc.files}개 · ${human(sc.bytes)}`
}

let queryNo = 0
const queryId = () => `20260306_093000_${String(++queryNo).padStart(5, '0')}_hive1`

function hiveError(e: unknown): string {
  if (!(e instanceof HiveError)) return `Error: ${e instanceof Error ? e.message : String(e)} (state=08S01,code=1)`
  if (e.kind === 'missing')
    return `Error: Error while compiling statement: FAILED: SemanticException [Error 10001]: ${e.message} (state=42S02,code=10001)`
  if (e.kind === 'parse') return `Error: Error while compiling statement: FAILED: ${e.message} (state=42000,code=40000)`
  return `Error: Error while compiling statement: FAILED: SemanticException ${e.message} (state=42000,code=40000)`
}

function trinoError(e: unknown): string {
  let msg = e instanceof Error ? e.message : String(e)
  const missing = /^Table not found '([^']+)'/.exec(msg)
  if (missing) {
    const name = missing[1]!.split('.')
    msg = `Table 'hive.${name.length > 1 ? name.at(-2) : 'default'}.${name.at(-1)}' does not exist`
  }
  return `Query ${queryId()} failed: ${msg}`
}

export interface ReplOptions {
  engine: Engine
  disk: Disk
  out: (line: string) => void
  /** Notes, errors and stats: the screen only (stderr). */
  err: (line: string) => void
  /** Interactive (a prompt): Trino prints its aligned table and a stats line. */
  interactive?: boolean
  beelineFormat?: BeelineFormat
  header?: boolean
  trinoFormat?: TrinoFormat
  /** Trino's session schema (`--schema`); without one, a bare table name is an error. */
  schema?: string | null
  /** Trino's session catalog (`--catalog`): `iceberg` sends every statement to iceberg/engine.ts. */
  catalog?: string | null
  /** Beeline is connected (`-u`, `!connect`). */
  connected?: boolean
  /** Hide beeline's INFO lines (`--silent=true`). */
  silent?: boolean
}

/** A Hive or Trino session: lines in, results out. */
export class HiveRepl {
  buffer = ''
  failed = false
  readonly o: Required<Omit<ReplOptions, 'schema' | 'catalog'>> & { schema: string | null; catalog: string | null }

  constructor(o: ReplOptions) {
    this.o = {
      interactive: false,
      beelineFormat: 'table',
      header: true,
      trinoFormat: o.interactive ? 'ALIGNED' : 'CSV',
      schema: null,
      catalog: null,
      connected: true,
      silent: false,
      ...o,
    }
  }

  prompt(): string {
    const more = !!this.buffer.trim()
    if (this.o.engine === 'trino') return more ? '     -> ' : this.o.schema ? `trino:${this.o.schema}> ` : 'trino> '
    if (!this.o.connected) return 'beeline> '
    const head = `0: ${HIVE_URL}/default`
    return more ? `${'. '.repeat(Math.ceil(head.length / 2)).slice(0, head.length)}> ` : `${head}> `
  }

  /** A typed line; true when the session ends. */
  async line(text: string): Promise<boolean> {
    const t = text.trim()
    if (!this.buffer.trim()) {
      if (this.o.engine === 'hive' && t.startsWith('!')) return this.bang(t)
      if (this.o.engine === 'trino' && /^(quit|exit)\s*;?$/i.test(t)) return true
      if (this.o.engine === 'trino' && /^help\s*;?$/i.test(t)) {
        this.o.out('Supported commands: QUIT · EXIT · HELP · SQL 문 (; 로 끝)')
        return false
      }
    }
    this.buffer += (this.buffer ? '\n' : '') + text
    const { complete, rest } = splitStatements(this.buffer)
    this.buffer = rest.trim() ? rest : ''
    for (const stmt of complete) await this.statement(stmt)
    return false
  }

  /** A whole script (`-f` and `-e` with several statements). */
  async script(text: string) {
    for (const l of text.split('\n')) if (await this.line(l)) return
    if (this.buffer.trim()) {
      const left = this.buffer
      this.buffer = ''
      await this.statement(left)
    }
  }

  private async bang(t: string): Promise<boolean> {
    const [cmd, arg] = t.split(/\s+/)
    if (cmd === '!quit' || cmd === '!q' || cmd === '!exit') return true
    if (cmd === '!connect') {
      if (!arg || !/^jdbc:hive2:\/\/(hive|localhost|127\.0\.0\.1):10000(\/\w*)?$/.test(arg)) {
        this.o.err(
          `Error: Could not open client transport with JDBC Uri: ${arg ?? ''}: java.net.UnknownHostException (state=08S01,code=0)`,
        )
        this.failed = true
        return false
      }
      this.o.err(`Connecting to ${arg}`)
      this.o.err(`Connected to: Apache Hive (version ${HIVE_VERSION})`)
      this.o.connected = true
      return false
    }
    if (cmd === '!tables') {
      await this.statement('SHOW TABLES')
      return false
    }
    this.o.err(`Unknown command: ${t.slice(1)}`)
    return false
  }

  async statement(sql: string): Promise<void> {
    const engine = this.o.engine
    if (engine === 'hive' && !this.o.connected) {
      this.failed = true
      this.o.err('No current connection')
      return
    }
    if (engine === 'trino' && !this.o.schema) {
      const bare = [...sql.matchAll(/\b(?:from|join)\s+([\w"]+)(?![\w.])/gi)].map((x) => x[1]!)
      if (bare.length && /^\s*(select|with|explain)\b/i.test(sql)) {
        this.failed = true
        this.o.err(`Query ${queryId()} failed: line 1:1: Schema must be specified when session schema is not set`)
        this.o.err('(hive.default.표 · iceberg.lake.표 처럼 어디 표인지 함께 써요. 무엇이 있나: SHOW CATALOGS)')
        return
      }
    }
    const started = performance.now()
    if (engine === 'trino' && /^\s*show\s+catalogs\s*$/i.test(sql)) {
      const names: HiveResult = {
        query: true,
        columns: ['Catalog'],
        rows: [['hive'], ['iceberg']],
        numeric: [false],
        lines: [],
        scans: [],
      }
      for (const l of trinoTable(names, this.o.trinoFormat)) this.o.out(l)
      return
    }
    let r: HiveResult
    const iceberg = engine === 'trino' && (this.o.catalog === 'iceberg' || /\biceberg(\.|\s*$)/i.test(sql))
    try {
      if (iceberg) {
        const { runIceberg } = await import('../iceberg/engine')
        r = await runIceberg(this.o.disk, sql, this.o.catalog === 'iceberg' ? this.o.schema : null)
      } else r = await runHive(this.o.disk, sql, engine)
    } catch (e) {
      this.failed = true
      this.o.err(engine === 'trino' ? trinoError(e) : hiveError(e))
      return
    }
    const secs = ((performance.now() - started) / 1000).toFixed(3)
    if (engine === 'hive') {
      for (const l of r.lines) (r.query ? this.o.out : this.o.err)(l)
      if (!this.o.silent) for (const sc of r.scans) if (r.query) this.o.err(scanNote(sc))
      if (r.query && r.columns.length) {
        for (const l of beelineTable(r, this.o.beelineFormat, this.o.header)) this.o.out(l)
        if (!this.o.silent) {
          const n = r.rows.length
          this.o.err(
            n ? `${n} ${n === 1 ? 'row' : 'rows'} selected (${secs} seconds)` : `No rows selected (${secs} seconds)`,
          )
        }
      } else if (!this.o.silent) this.o.err(`No rows affected (${secs} seconds)`)
      return
    }
    // Trino's CLI prints an update's type ("INSERT: 3 rows") to stderr when not at a prompt.
    for (const l of r.lines) (iceberg && !this.o.interactive ? this.o.err : this.o.out)(l)
    if (r.query && r.columns.length) for (const l of trinoTable(r, this.o.trinoFormat)) this.o.out(l)
    else if (!r.lines.length && this.o.interactive) this.o.out(/^\s*call\b/i.test(sql) ? 'CALL' : 'USE')
    if (this.o.interactive && r.query) {
      const read = r.scans.reduce((a, sc) => ({ rows: a.rows + sc.rows, bytes: a.bytes + sc.bytes }), {
        rows: 0,
        bytes: 0,
      })
      this.o.err('')
      this.o.err(`Query ${queryId()}, FINISHED, 6 nodes`)
      this.o.err(
        `${secs} [${read.rows} rows, ${human(read.bytes)}] [${r.scans.reduce((a, sc) => a + sc.files, 0)} files]`,
      )
    }
  }
}

export const BEELINE_BANNER = [
  `Connecting to ${HIVE_URL}`,
  `Connected to: Apache Hive (version ${HIVE_VERSION})`,
  `Driver: Hive JDBC (version ${HIVE_VERSION})`,
  'Transaction isolation: TRANSACTION_REPEATABLE_READ',
]
export const BEELINE_VERSION = `Beeline version ${HIVE_VERSION} by Apache Hive`
export const TRINO_VERSION_LINE = `Trino CLI ${TRINO_VERSION}`
