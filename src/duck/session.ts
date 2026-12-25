import type { Disk } from '../terminal/fs'
import { resolvePath } from '../terminal/io'
import { duckBackend } from './backend'
import type { DuckBackend, DuckConn, DuckResult } from './backend'
import { MODES, formatResult } from './format'
import type { Mode } from './format'
import { ensureLake } from './lake'

/**
 * A DuckDB connection that works on the game's disk: file paths in a query ('orders.csv',
 * '/srv/lake/events/*\/*.csv') are read from the disk, and COPY … TO writes the file back to it.
 * The database itself is in memory, like `duckdb` started without a file.
 */

export class DuckError extends Error {}

/** Split SQL into statements on `;` outside quotes and comments. */
export function splitStatements(sql: string): string[] {
  const out: string[] = []
  let cur = ''
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i]!
    if (ch === "'" || ch === '"') {
      const end = sql.indexOf(ch, i + 1)
      const stop = end < 0 ? sql.length : end
      cur += sql.slice(i, stop + 1)
      i = stop
    } else if (ch === '-' && sql[i + 1] === '-') {
      const end = sql.indexOf('\n', i)
      i = end < 0 ? sql.length : end - 1
    } else if (ch === '/' && sql[i + 1] === '*') {
      const end = sql.indexOf('*/', i + 2)
      i = end < 0 ? sql.length : end + 1
    } else if (ch === ';') {
      if (cur.trim()) out.push(cur.trim())
      cur = ''
    } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

/** Quoted strings in a statement, with where they are. */
function literals(sql: string): { start: number; end: number; text: string }[] {
  const out: { start: number; end: number; text: string }[] = []
  const re = /'((?:[^']|'')*)'/g
  for (let m = re.exec(sql); m; m = re.exec(sql))
    out.push({ start: m.index, end: m.index + m[0].length, text: m[1]!.replace(/''/g, "'") })
  return out
}

const DATA_FILE = /\.(csv|tsv|parquet|json|jsonl|ndjson|txt)(\.gz)?$/i
const looksLikePath = (s: string) =>
  !s.includes('://') &&
  !/\s/.test(s) &&
  (DATA_FILE.test(s) || s.startsWith('/') || s.startsWith('./') || s.startsWith('~/'))

function globToRegExp(glob: string): RegExp {
  let re = ''
  for (let i = 0; i < glob.length; i++) {
    const ch = glob[i]!
    if (ch === '*' && glob[i + 1] === '*') {
      re += '.*'
      i++
      if (glob[i + 1] === '/') i++
    } else if (ch === '*') re += '[^/]*'
    else if (ch === '?') re += '[^/]'
    else re += ch.replace(/[.+^${}()|[\]\\]/g, '\\$&')
  }
  return new RegExp(`^${re}$`)
}

export interface Ran {
  sql: string
  result: DuckResult
  /** A statement that changes things (CREATE, INSERT, COPY …): the CLI prints nothing for it. */
  changes: boolean
}

const QUERY = /^\s*(\(|(SELECT|WITH|FROM|VALUES|TABLE|DESCRIBE|DESC|SHOW|SUMMARIZE|EXPLAIN|PRAGMA|CALL)\b)/i
export const changesData = (sql: string) => !QUERY.test(sql)

let scratchCount = 0

export class DuckSession {
  readonly disk: Disk
  cwd: string
  mode: Mode = 'duckbox'
  header = true
  timer = false
  private backend: DuckBackend
  private conn: DuckConn
  private scratch: string | null
  private registered = new Set<string>()

  private constructor(disk: Disk, cwd: string, backend: DuckBackend, conn: DuckConn, scratch: string | null) {
    this.disk = disk
    this.cwd = cwd
    this.backend = backend
    this.conn = conn
    this.scratch = scratch
  }

  get version() {
    return this.backend.version
  }

  /** Open a connection. `fresh`: its own empty database (each `duckdb -c` run starts empty). */
  static async open(disk: Disk, cwd: string, fresh = false): Promise<DuckSession> {
    await ensureLake(disk)
    const backend = await duckBackend()
    const conn = await backend.connect()
    let scratch: string | null = null
    if (fresh) {
      // Separate in-memory databases are named like memory_1 (the default one is "memory").
      scratch = `memory_${++scratchCount}`
      await conn.query(`ATTACH ':memory:' AS ${scratch}`)
      await conn.query(`USE ${scratch}`)
    }
    return new DuckSession(disk, cwd, backend, conn, scratch)
  }

  async close() {
    if (this.scratch) {
      await this.conn.query('USE memory')
      await this.conn.query(`DETACH ${this.scratch}`)
    }
    await this.conn.close()
  }

  // ---- files ----

  private async isFile(path: string) {
    return (await this.disk.exists(path)) && !(await this.disk.isDir(path))
  }

  /** Disk files a path or glob names. */
  private async matching(abs: string): Promise<string[]> {
    if (!/[*?]/.test(abs)) return (await this.isFile(abs)) ? [abs] : []
    const segs = abs.split('/')
    const firstWild = segs.findIndex((s) => /[*?]/.test(s))
    const base = segs.slice(0, firstWild).join('/') || '/'
    const re = globToRegExp(abs)
    const out: string[] = []
    const walk = async (dir: string) => {
      if (out.length > 2000 || !(await this.disk.isDir(dir))) return
      for (const name of await this.disk.pfs.readdir(dir)) {
        if (name === '.git' || name === 'node_modules') continue
        const p = `${dir === '/' ? '' : dir}/${name}`
        if (await this.disk.isDir(p)) await walk(p)
        else if (re.test(p)) out.push(p)
      }
    }
    await walk(base)
    return out.sort()
  }

  private async register(path: string) {
    const bytes = (await this.disk.pfs.readFile(path)) as Uint8Array
    if (this.registered.has(path)) await this.backend.dropFile(path)
    await this.backend.putFile(path, bytes)
    this.registered.add(path)
  }

  /** Run one statement with its files bridged to the disk. */
  private async statement(sql: string): Promise<DuckResult> {
    const head = sql.trimStart().slice(0, 40).toUpperCase()
    if (/^ATTACH\b/.test(head) && !/':memory:'/i.test(sql))
      throw new DuckError(
        '파일 DB 를 붙이는 ATTACH 는 지원하지 않아요. 메모리 DB 에서 CREATE TABLE … AS SELECT 로 만들어 쓰세요.',
      )
    if (/^(EXPORT|IMPORT) DATABASE\b/.test(head) || /^(INSTALL|LOAD|FORCE INSTALL)\b/.test(head))
      throw new DuckError(`${head.split(/\s+/)[0]} 은 지원하지 않아요. CSV · Parquet · JSON 읽기 쓰기는 기본으로 돼요.`)

    const isCopy = /^COPY\b/.test(head)
    const target = isCopy ? /\bTO\s+'((?:[^']|'')*)'/i.exec(sql) : null
    if (target && /\bPARTITION_BY\b/i.test(sql))
      throw new DuckError(
        "PARTITION_BY 로 폴더째 쓰기는 지원하지 않아요. 파티션마다 COPY (… WHERE dt = …) TO '…/dt=…/part-0.parquet' 로 써 주세요.",
      )

    // Rewrite file paths to absolute ones and register what they match.
    const shown = new Map<string, string>()
    let rewritten = ''
    let at = 0
    let outPath: string | null = null
    for (const lit of literals(sql)) {
      if (!looksLikePath(lit.text)) continue
      const abs = resolvePath(lit.text, this.cwd)
      const isTarget = !!target && lit.start === target.index + target[0].indexOf("'")
      if (isTarget) {
        const dir = abs.slice(0, abs.lastIndexOf('/')) || '/'
        if (!(await this.disk.isDir(dir)))
          throw new DuckError(`IO Error: Cannot open file "${lit.text}": No such file or directory`)
        outPath = abs
        if (this.registered.has(abs)) await this.backend.dropFile(abs)
        await this.backend.putFile(abs, new Uint8Array(0))
        this.registered.add(abs)
      } else for (const f of await this.matching(abs)) await this.register(f)
      shown.set(abs, lit.text)
      rewritten += `${sql.slice(at, lit.start)}'${abs.replace(/'/g, "''")}'`
      at = lit.end
      // Write straight to the file (DuckDB would otherwise write a temporary file and rename it).
      if (isTarget) {
        const rest = sql.slice(at)
        const opts = /^\s*\(/.exec(rest)
        if (/USE_TMP_FILE/i.test(rest)) continue
        if (opts) {
          rewritten += `${opts[0]}USE_TMP_FILE false, `
          at += opts[0].length
        } else rewritten += ' (USE_TMP_FILE false)'
      }
    }
    rewritten += sql.slice(at)

    let result: DuckResult
    try {
      result = await this.conn.query(rewritten)
    } catch (e) {
      let msg = e instanceof Error ? e.message : String(e)
      for (const [abs, typed] of shown) if (abs !== typed) msg = msg.split(abs).join(typed)
      throw new DuckError(msg.replace(/,? ?USE_TMP_FILE false,? ?/gi, '').replace(/ \(\)/g, ''))
    }
    // The `filename` column says a path as it was typed: inbox/a.csv, not /home/…/inbox/a.csv.
    if ([...shown.values()].some((typed) => !/^([/~]|\.\.)/.test(typed))) {
      const here = `${this.cwd}/`
      result = {
        ...result,
        rows: result.rows.map((row) =>
          row.map((c) => (c?.startsWith(here) && this.registered.has(c) ? c.slice(here.length) : c)),
        ),
      }
    }
    if (outPath) {
      const bytes = await this.backend.takeFile(outPath)
      await this.disk.pfs.writeFile(outPath, bytes)
    }
    return result
  }

  // ---- running ----

  /** Run SQL (one or more statements); each statement's result. Throws DuckError. */
  async exec(sql: string): Promise<Ran[]> {
    const out: Ran[] = []
    for (const s of splitStatements(sql)) out.push({ sql: s, result: await this.statement(s), changes: changesData(s) })
    return out
  }

  /** Tables and views in this database, with their columns. */
  async tables(): Promise<{ name: string; kind: 'table' | 'view'; columns: { name: string; type: string }[] }[]> {
    const r = await this.conn.query(
      `SELECT table_name, NULL, column_name, data_type FROM information_schema.columns
       WHERE table_catalog = current_database() AND table_schema = 'main' ORDER BY table_name, ordinal_position`,
    )
    const by = new Map<string, { name: string; kind: 'table' | 'view'; columns: { name: string; type: string }[] }>()
    const kinds = new Map(
      (
        await this.conn.query(
          `SELECT table_name, table_type FROM information_schema.tables WHERE table_catalog = current_database() AND table_schema = 'main'`,
        )
      ).rows.map((row) => [row[0]!, row[1] === 'VIEW' ? ('view' as const) : ('table' as const)]),
    )
    for (const [name, , col, type] of r.rows) {
      if (!by.has(name!)) by.set(name!, { name: name!, kind: kinds.get(name!) ?? 'table', columns: [] })
      by.get(name!)!.columns.push({ name: col!, type: type! })
    }
    return [...by.values()]
  }

  /** A typed line at the `duckdb` prompt: dot commands or SQL, as output lines. */
  async run(text: string): Promise<string[]> {
    const line = text.trim()
    if (line.startsWith('.')) return this.dot(line)
    const started = performance.now()
    const out: string[] = []
    try {
      for (const s of splitStatements(line)) {
        const r = await this.statement(s)
        if (!changesData(s)) out.push(...formatResult(r, this.mode, this.header))
      }
    } catch (e) {
      out.push(...(e instanceof Error ? e.message : String(e)).split('\n'))
    }
    if (this.timer) out.push(`Run Time (s): real ${((performance.now() - started) / 1000).toFixed(3)}`)
    return out
  }

  private async dot(line: string): Promise<string[]> {
    const [cmd, ...args] = line.split(/\s+/)
    switch (cmd) {
      case '.help':
        return [
          '.help                 이 목록',
          '.tables               테이블 이름',
          '.schema [테이블]       CREATE 문',
          `.mode [${MODES.join('|')}]   출력 모양`,
          '.timer on|off         실행 시간',
          '.read 파일.sql         파일의 SQL 실행',
          '.clear                화면 지우기 (앱에서)',
        ]
      case '.tables': {
        const names = (await this.tables()).map((t) => t.name)
        return names.length ? [names.join('  ')] : []
      }
      case '.schema': {
        const r = await this.conn.query(
          `SELECT sql FROM duckdb_tables() WHERE database_name = current_database()${args[0] ? ` AND table_name = '${args[0].replace(/'/g, "''")}'` : ''}
           UNION ALL SELECT sql FROM duckdb_views() WHERE database_name = current_database() AND NOT internal${args[0] ? ` AND view_name = '${args[0].replace(/'/g, "''")}'` : ''}`,
        )
        return r.rows.map((row) => row[0] ?? '')
      }
      case '.mode': {
        const m = args[0]
        if (!m) return [`current output mode: ${this.mode}`]
        if (!(MODES as readonly string[]).includes(m)) return [`Error: mode should be one of: ${MODES.join(' ')}`]
        this.mode = m as Mode
        return []
      }
      case '.timer':
        if (args[0] !== 'on' && args[0] !== 'off') return ['Usage: .timer on|off']
        this.timer = args[0] === 'on'
        return []
      case '.read': {
        const path = resolvePath(args[0], this.cwd)
        if (!args[0] || !(await this.isFile(path))) return [`Error: cannot open "${args[0] ?? ''}"`]
        return this.run(await this.disk.readText(path))
      }
      default:
        return [`Error: unknown command or invalid arguments:  "${cmd!.slice(1)}". Enter ".help" for help`]
    }
  }
}

/** The desktop app's connection per disk (the notebook and the CLI tab share it). */
const shared = new Map<string, Promise<DuckSession>>()
export function appSession(disk: Disk, cwd: string): Promise<DuckSession> {
  let s = shared.get(disk.name)
  if (!s) {
    s = DuckSession.open(disk, cwd, true)
    s.catch(() => shared.delete(disk.name))
    shared.set(disk.name, s)
  }
  return s
}
