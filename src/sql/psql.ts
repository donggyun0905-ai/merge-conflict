import { explainSqlError } from './explain'
import { charWidth, resolvePath } from '../terminal/io'
import type { Workspace } from '../terminal/workspace'
import { runSql } from './console'
import type { SqlResult } from './db'
import { cell } from './format'

/**
 * psql, the PostgreSQL terminal client, on the company database (docs/GAPS_PLAN.md G-7b). The
 * terminal's `psql` (interactive, `-c`, `-f`, piped SQL) and the reference examples share this.
 * SQL goes through `runSql`, so it lands in the same history the DB 클라이언트 fills and every
 * mission check that reads that history accepts it. Output looks like psql 16's: aligned tables
 * with `(N rows)`, command tags (`INSERT 0 1`), `ERROR:  …`, `\d` descriptions.
 */

export const PSQL_DB = 'postgres'
export const PSQL_USER = 'postgres'

export const PSQL_HELP = `자주 쓰는 psql 명령 (\\ 로 시작하는 줄은 psql 이 직접 처리해요, SQL 은 ; 로 끝내요)
  \\dt [패턴]        표 목록
  \\dv               뷰 목록
  \\d                표 · 뷰 · 시퀀스 목록
  \\d 이름           표 하나의 열 · 인덱스 · 제약 (외래키 포함)
  \\x [on|off]       세로로 보기 (열이 많은 한 줄을 볼 때)
  \\timing [on|off]  쿼리마다 걸린 시간
  \\i 파일           파일의 SQL 실행
  \\conninfo         지금 접속 정보
  \\l                데이터베이스 목록
  \\r                입력 중인 쿼리 지우기
  \\g                입력 중인 쿼리 실행 (; 와 같아요)
  \\q                나가기 (quit · exit 도 돼요)`

/** Display options; `-A` · `-t` · `-x` on the command line set them too. */
export interface PsqlFormat {
  expanded: boolean
  timing: boolean
  /** -t: rows only, no header or (N rows). */
  tuplesOnly: boolean
  /** -A: `a|b` lines instead of the aligned table. */
  unaligned: boolean
  /** -F: what stands between the values of an unaligned line ('|' when not given). */
  separator?: string
}

const width = (s: string) => [...s].reduce((n, ch) => n + charWidth(ch), 0)
const padR = (s: string, w: number) => s + ' '.repeat(Math.max(0, w - width(s)))
const padL = (s: string, w: number) => ' '.repeat(Math.max(0, w - width(s))) + s
function center(s: string, w: number) {
  const left = Math.floor((w - width(s)) / 2)
  return padR(' '.repeat(Math.max(0, left)) + s, w)
}

/** A value as psql prints it: NULL is empty, booleans are t / f. */
function show(v: unknown): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'boolean') return v ? 't' : 'f'
  return cell(v)
}

const footer = (n: number) => `(${n} ${n === 1 ? 'row' : 'rows'})`

/** A result as psql's lines (aligned, expanded or unaligned). */
export function formatTable(r: SqlResult, f: PsqlFormat, title?: string): string[] {
  const cols = r.columns
  const rows = r.rows.map((row) => cols.map((c) => show(row[c])))
  const numeric = cols.map(
    (c) => r.rows.length > 0 && r.rows.every((row) => ['number', 'bigint'].includes(typeof row[c]) || row[c] == null),
  )

  if (f.unaligned) {
    const out = f.tuplesOnly ? [] : [cols.join(f.separator ?? '|')]
    for (const row of rows) out.push(row.join(f.separator ?? '|'))
    if (!f.tuplesOnly) out.push(footer(rows.length))
    return out
  }

  if (f.expanded) {
    if (!rows.length) return f.tuplesOnly ? [] : ['(0 rows)']
    const hw = Math.max(...cols.map(width))
    const vw = Math.max(1, ...rows.flat().map(width))
    const out: string[] = []
    rows.forEach((row, i) => {
      const label = `-[ RECORD ${i + 1} ]`
      out.push(
        label.length <= hw + 1
          ? (label + '-'.repeat(hw + 1 - label.length) + '+' + '-'.repeat(vw + 1)).trimEnd()
          : label + '-'.repeat(Math.max(0, vw + 3)),
      )
      cols.forEach((c, j) => out.push(`${padR(c, hw)} | ${row[j]}`.trimEnd()))
    })
    return out
  }

  const w = cols.map((c, j) => Math.max(width(c), ...rows.map((row) => width(row[j]!))))
  const out: string[] = []
  if (title && !f.tuplesOnly)
    out.push(
      center(
        title,
        w.reduce((a, b) => a + b + 3, -1),
      ).trimEnd(),
    )
  if (!f.tuplesOnly) {
    out.push((' ' + cols.map((c, j) => center(c, w[j]!)).join(' | ')).trimEnd())
    out.push(w.map((n) => '-'.repeat(n + 2)).join('+'))
  }
  for (const row of rows)
    out.push((' ' + row.map((v, j) => (numeric[j] ? padL(v, w[j]!) : padR(v, w[j]!))).join(' | ')).trimEnd())
  if (!f.tuplesOnly) out.push(footer(rows.length), '')
  return out
}

/** The tag psql prints for a statement that returns no rows (`INSERT 0 1`, `CREATE TABLE`). */
export function commandTag(sql: string, affected: number): string {
  const words = sql
    .replace(/--[^\n]*/g, ' ')
    .trim()
    .split(/\s+/)
    .map((w) => w.toUpperCase().replace(/[;(].*$/, ''))
  const [a = '', ...rest] = words
  const kind = rest.find(
    (w) => !['OR', 'REPLACE', 'UNIQUE', 'TEMP', 'TEMPORARY', 'IF', 'NOT', 'EXISTS', 'MATERIALIZED'].includes(w),
  )
  switch (a) {
    case 'INSERT':
      return `INSERT 0 ${affected}`
    case 'UPDATE':
    case 'DELETE':
    case 'MERGE':
    case 'SELECT':
      return `${a} ${affected}`
    case 'CREATE':
    case 'DROP':
    case 'ALTER':
      return `${a} ${rest.includes('MATERIALIZED') ? 'MATERIALIZED ' : ''}${kind ?? ''}`.trim()
    case 'START':
    case 'BEGIN':
      return 'BEGIN'
    case 'END':
    case 'COMMIT':
      return 'COMMIT'
    case 'TRUNCATE':
      return 'TRUNCATE TABLE'
    default:
      return a
  }
}

/**
 * Split typed text into complete statements (each ending at a `;` outside quotes and comments)
 * and what is left over (a statement still being typed).
 */
export function splitStatements(text: string): { complete: string[]; rest: string } {
  const complete: string[] = []
  let start = 0
  let i = 0
  while (i < text.length) {
    const ch = text[i]!
    if (ch === "'" || ch === '"') {
      const end = text.indexOf(ch, i + 1)
      i = end < 0 ? text.length : end + 1
    } else if (ch === '-' && text[i + 1] === '-') {
      const end = text.indexOf('\n', i)
      i = end < 0 ? text.length : end + 1
    } else if (ch === '$' && text[i + 1] === '$') {
      const end = text.indexOf('$$', i + 2)
      i = end < 0 ? text.length : end + 2
    } else if (ch === ';') {
      const stmt = text.slice(start, i).trim()
      if (stmt.replace(/--[^\n]*/g, '').trim()) complete.push(stmt)
      start = ++i
    } else i++
  }
  return { complete, rest: text.slice(start) }
}

/** `\d` and `\dt` (relkinds), each row: Schema | Name | Type | Owner. */
const LIST_SQL = (kinds: string[], pattern: string | null) => `
  SELECT n.nspname AS "Schema", c.relname AS "Name",
         CASE c.relkind WHEN 'r' THEN 'table' WHEN 'v' THEN 'view' WHEN 'm' THEN 'materialized view'
                        WHEN 'S' THEN 'sequence' WHEN 'i' THEN 'index' END AS "Type",
         pg_get_userbyid(c.relowner) AS "Owner"
  FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind IN (${kinds.map((k) => `'${k}'`).join(',')})
    AND c.relname NOT LIKE '\\_%'
    ${pattern ? `AND c.relname ~ '^(${pattern.replace(/'/g, "''").replace(/\*/g, '.*').replace(/\?/g, '.')})$'` : ''}
  ORDER BY 1, 2`

/** A psql session on the workspace's database: one per `psql` run. */
export class Psql {
  /** What has been typed of a statement not yet ended with `;`. */
  buffer = ''
  readonly format: PsqlFormat = { expanded: false, timing: false, tuplesOnly: false, unaligned: false }
  /** An error happened in the last line or script run. */
  failed = false

  private ws: Workspace
  private out: (line: string) => void
  private err: (line: string) => void

  constructor(ws: Workspace, out: (line: string) => void, err: (line: string) => void = out) {
    this.ws = ws
    this.out = out
    this.err = err
  }

  prompt(): string {
    return `${PSQL_DB}${this.buffer.trim() ? '-' : '='}# `
  }

  /** One line typed at the prompt; true when it ends the session. */
  async line(text: string): Promise<boolean> {
    const trimmed = text.trim()
    if (!this.buffer.trim()) {
      if (/^(quit|exit|\\q)\s*;?$/i.test(trimmed)) return true
      if (/^help\s*;?$/i.test(trimmed)) {
        this.out('psql 은 PostgreSQL 의 터미널 클라이언트예요.')
        this.out('  \\? 로 psql 명령 보기 · SQL 은 ; 로 끝내기 · \\q 로 나가기')
        return false
      }
    }
    // A meta-command after SQL on the same line (`SELECT 1 \g`): the SQL part first.
    const meta = trimmed.match(/(?:^|\s)(\\\S.*)$/)
    const sqlPart = meta ? text.slice(0, text.length - meta[1]!.length) : text
    if (sqlPart.trim()) {
      this.buffer += (this.buffer ? '\n' : '') + sqlPart
      const { complete, rest } = splitStatements(this.buffer)
      this.buffer = rest.trim() ? rest : ''
      for (const stmt of complete) await this.statement(stmt)
    }
    if (meta) return this.meta(meta[1]!)
    return false
  }

  /** A whole script (`-f`, `\i`, piped SQL): lines in order, as if typed. Stops at `\q`. */
  async script(text: string): Promise<void> {
    for (const l of text.split('\n')) if (await this.line(l)) return
    if (this.buffer.trim()) {
      const left = this.buffer
      this.buffer = ''
      await this.statement(left)
    }
  }

  /** Run one SQL statement and print what psql prints for it. */
  async statement(sql: string): Promise<void> {
    const started = performance.now()
    const { results, error } = await runSql(this.ws, sql)
    const ms = performance.now() - started
    if (error) {
      this.failed = true
      this.err(`ERROR:  ${error}`)
      const why = explainSqlError(error)
      if (why) this.err(`(${why.replaceAll('`', '')})`)
    } else {
      const r = results.at(-1)
      if (r && r.columns.length) for (const l of formatTable(r, this.format)) this.out(l)
      else if (!this.format.tuplesOnly) this.out(commandTag(sql, r?.affected ?? 0))
    }
    if (this.format.timing) this.out(`Time: ${ms.toFixed(3)} ms`)
  }

  private toggle(key: 'expanded' | 'timing', arg: string | undefined, name: string) {
    const v = arg?.toLowerCase()
    this.format[key] = v === 'on' ? true : v === 'off' ? false : !this.format[key]
    this.out(`${name} is ${this.format[key] ? 'on' : 'off'}.`)
  }

  private async rows(sql: string): Promise<SqlResult> {
    const [r] = await this.ws.db.exec(sql)
    return r ?? { columns: [], rows: [], affected: 0 }
  }

  /** A backslash command; true when it ends the session. */
  async meta(text: string): Promise<boolean> {
    const [cmd = '', ...args] = text.trim().split(/\s+/)
    const arg = args[0]
    switch (cmd) {
      case '\\q':
        return true
      case '\\?':
        for (const l of PSQL_HELP.split('\n')) this.out(l)
        return false
      case '\\x':
        this.toggle('expanded', arg, 'Expanded display')
        return false
      case '\\timing':
        this.toggle('timing', arg, 'Timing')
        return false
      case '\\r':
        this.buffer = ''
        this.out('Query buffer reset (cleared).')
        return false
      case '\\g':
      case '\\gx': {
        const left = this.buffer
        this.buffer = ''
        if (!left.trim()) return false
        const was = this.format.expanded
        if (cmd === '\\gx') this.format.expanded = true
        await this.statement(left)
        this.format.expanded = was
        return false
      }
      case '\\conninfo':
        this.out(
          `You are connected to database "${PSQL_DB}" as user "${PSQL_USER}" on host "localhost" (address "127.0.0.1") at port "5432".`,
        )
        return false
      case '\\l':
        for (const l of formatTable(
          {
            columns: ['Name', 'Owner', 'Encoding'],
            rows: [{ Name: PSQL_DB, Owner: PSQL_USER, Encoding: 'UTF8' }],
            affected: 0,
          },
          { ...this.format, expanded: false },
          'List of databases',
        ))
          this.out(l)
        return false
      case '\\i':
      case '\\ir': {
        if (!arg) {
          this.err('\\i: missing required argument')
          return false
        }
        const path = resolvePath(arg, this.ws.cwd)
        if (!(await this.ws.disk.exists(path)) || (await this.ws.disk.isDir(path))) {
          this.failed = true
          this.err(`${arg}: No such file or directory`)
          return false
        }
        await this.script(await this.ws.disk.readText(path))
        return false
      }
      case '\\dt':
      case '\\dt+':
        await this.list(['r'], arg ?? null)
        return false
      case '\\dv':
        await this.list(['v', 'm'], arg ?? null)
        return false
      case '\\di':
        await this.list(['i'], arg ?? null)
        return false
      case '\\ds':
        await this.list(['S'], arg ?? null)
        return false
      case '\\d':
      case '\\d+':
        if (arg) await this.describe(arg)
        else await this.list(['r', 'v', 'm', 'S'], null)
        return false
      default:
        this.failed = true
        this.err(`invalid command ${cmd}`)
        this.err('Try \\? for help.')
        return false
    }
  }

  private async list(kinds: string[], pattern: string | null) {
    const r = await this.rows(LIST_SQL(kinds, pattern))
    if (!r.rows.length) {
      this.err(pattern ? `Did not find any relation named "${pattern}".` : 'Did not find any relations.')
      return
    }
    for (const l of formatTable(r, { ...this.format, expanded: false }, 'List of relations')) this.out(l)
  }

  /** `\d 이름`: columns, then indexes, check and foreign-key constraints, and who refers to it. */
  private async describe(name: string) {
    const rel = name.replace(/^public\./, '').replace(/"/g, '')
    const q = rel.replace(/'/g, "''")
    const [kind] = (
      await this.rows(`SELECT c.oid::int AS oid, c.relkind AS kind FROM pg_class c
        JOIN pg_namespace n ON n.oid = c.relnamespace WHERE n.nspname = 'public' AND c.relname = '${q}'`)
    ).rows as { oid: number; kind: string }[]
    if (!kind) {
      this.failed = true
      this.err(`Did not find any relation named "${name}".`)
      return
    }
    const what = { r: 'Table', v: 'View', m: 'Materialized view', S: 'Sequence', i: 'Index' }[kind.kind] ?? 'Table'
    const cols = await this.rows(`
      SELECT a.attname AS "Column", format_type(a.atttypid, a.atttypmod) AS "Type", '' AS "Collation",
             CASE WHEN a.attnotnull THEN 'not null' ELSE '' END AS "Nullable",
             COALESCE(pg_get_expr(d.adbin, d.adrelid), '') AS "Default"
      FROM pg_attribute a LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
      WHERE a.attrelid = ${kind.oid} AND a.attnum > 0 AND NOT a.attisdropped ORDER BY a.attnum`)
    for (const l of formatTable(
      cols,
      { ...this.format, expanded: false, tuplesOnly: false },
      `${what} "public.${rel}"`,
    ))
      if (!/^\(\d+ rows?\)$/.test(l) && l !== '') this.out(l)

    const indexes = (
      await this.rows(`
      SELECT i.relname AS name, x.indisprimary AS pk, x.indisunique AS uq,
             EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conindid = x.indexrelid AND k.contype = 'u') AS uc,
             pg_get_indexdef(x.indexrelid) AS def
      FROM pg_index x JOIN pg_class i ON i.oid = x.indexrelid
      WHERE x.indrelid = ${kind.oid} ORDER BY x.indisprimary DESC, i.relname`)
    ).rows as { name: string; pk: boolean; uq: boolean; uc: boolean; def: string }[]
    if (indexes.length) {
      this.out('Indexes:')
      for (const ix of indexes) {
        const how = ix.def.match(/USING (.*)$/)?.[1] ?? ix.def
        const label = ix.pk ? 'PRIMARY KEY, ' : ix.uc ? 'UNIQUE CONSTRAINT, ' : ix.uq ? 'UNIQUE, ' : ''
        this.out(`    "${ix.name}" ${label}${how}`)
      }
    }
    const constraints = (
      await this.rows(`SELECT conname AS name, contype AS t, pg_get_constraintdef(oid) AS def
        FROM pg_constraint WHERE conrelid = ${kind.oid} AND contype IN ('c', 'f') ORDER BY conname`)
    ).rows as { name: string; t: string; def: string }[]
    for (const [t, head] of [
      ['c', 'Check constraints:'],
      ['f', 'Foreign-key constraints:'],
    ] as const) {
      const these = constraints.filter((c) => c.t === t)
      if (!these.length) continue
      this.out(head)
      for (const c of these) this.out(`    "${c.name}" ${c.def}`)
    }
    const refs = (
      await this.rows(`SELECT conrelid::regclass::text AS tbl, conname AS name, pg_get_constraintdef(oid) AS def
        FROM pg_constraint WHERE confrelid = ${kind.oid} AND contype = 'f' ORDER BY 1, 2`)
    ).rows as { tbl: string; name: string; def: string }[]
    if (refs.length) {
      this.out('Referenced by:')
      for (const r of refs) this.out(`    TABLE "${r.tbl}" CONSTRAINT "${r.name}" ${r.def}`)
    }
    if (kind.kind === 'v') {
      const [v] = (await this.rows(`SELECT pg_get_viewdef(${kind.oid}, true) AS def`)).rows as { def: string }[]
      if (v) {
        this.out('View definition:')
        for (const l of v.def.split('\n')) this.out(l)
      }
    }
    this.out('')
  }
}
