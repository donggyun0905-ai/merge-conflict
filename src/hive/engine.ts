import type { Disk } from '../terminal/fs'
import { fileSize, filesUnder, hpath, readState, saveState, seedDirs, seedFile } from '../hdfs/engine'
import type { HdfsState } from '../hdfs/engine'
import { parquetRows, parseParquet } from '../parquet/inspect'

/**
 * Hive and Trino on the game's HDFS (docs/GAPS_PLAN.md G-6a). A metastore (one JSON file) keeps
 * external tables: columns, partition keys, an HDFS location and the partitions it knows about.
 * Data stays in HDFS as CSV under `location/dt=…/`; a query copies the files of the partitions it
 * needs to the local disk and runs on DuckDB. Partition pruning is real: conditions on a partition
 * key (`dt = '…'`, IN, BETWEEN, < >) decide which folders are read; a function around the key
 * (`substr(dt, 1, 7)`) or an OR reads them all, as in Hive. Every query is logged with what it read
 * (partitions, files, bytes in the HDFS size model) for missions. `beeline` and `trino` share this.
 */

export const METASTORE = '/var/lib/mc/hive/metastore.json'
export const QUERY_LOG = '/var/lib/mc/hive/queries.json'
const SCRATCH = '/tmp/.hive'
export const HIVE_VERSION = '3.1.3'
export const TRINO_VERSION = '435'
export const HIVE_URL = 'jdbc:hive2://hive:10000'

export type Engine = 'hive' | 'trino'

export interface HiveColumn {
  name: string
  type: string
}

export interface HiveTable {
  db: string
  name: string
  columns: HiveColumn[]
  partitionKeys: HiveColumn[]
  /** HDFS folder, no scheme (`/warehouse/app_events`). */
  location: string
  delimiter: string
  header: boolean
  /** Partitions the metastore knows (`dt=2026-03-06`); folders not listed here are not read. */
  partitions: string[]
  /** STORED AS: text (CSV) when missing. Parquet files are the practice Spark's (parquet/inspect.ts). */
  format?: 'textfile' | 'parquet'
}

interface Metastore {
  tables: Record<string, HiveTable>
}

/** What a query read of one table. */
export interface ScanStat {
  table: string
  partitions: number
  /** Partitions the table has in the metastore. */
  total: number
  files: number
  bytes: number
  /** Data lines in the files read (headers not counted). */
  rows: number
}

export interface QueryRecord {
  engine: Engine
  sql: string
  scans: ScanStat[]
  ok: boolean
}

export interface HiveResult {
  columns: string[]
  rows: (string | null)[][]
  numeric: boolean[]
  /** Lines instead of (or before) a table: DDL notes, EXPLAIN, MSCK. */
  lines: string[]
  scans: ScanStat[]
  /** The statement returns rows (a SELECT, SHOW, DESCRIBE) rather than only doing something. */
  query: boolean
}

export class HiveError extends Error {
  /** Hive's error class (`SemanticException [Error 10001]`) or Trino's message head. */
  kind: 'semantic' | 'parse' | 'missing' | 'other'
  constructor(message: string, kind: HiveError['kind'] = 'other') {
    super(message)
    this.kind = kind
  }
}

// ── metastore ──────────────────────────────────────────────────────────────────────

export async function readMetastore(disk: Disk): Promise<Metastore> {
  try {
    return JSON.parse(await disk.readText(METASTORE)) as Metastore
  } catch {
    return { tables: {} }
  }
}

export async function saveMetastore(disk: Disk, m: Metastore) {
  await disk.mkdirp(METASTORE.slice(0, METASTORE.lastIndexOf('/')))
  await disk.writeText(METASTORE, JSON.stringify(m))
}

export async function readQueryLog(disk: Disk): Promise<QueryRecord[]> {
  try {
    return JSON.parse(await disk.readText(QUERY_LOG)) as QueryRecord[]
  } catch {
    return []
  }
}

async function logQuery(disk: Disk, r: QueryRecord) {
  const log = (await readQueryLog(disk)).slice(-49)
  log.push(r)
  await disk.mkdirp(QUERY_LOG.slice(0, QUERY_LOG.lastIndexOf('/')))
  await disk.writeText(QUERY_LOG, JSON.stringify(log))
}

/** Forget every table and the query log (practice runs start clean). */
export async function forgetHive(disk: Disk) {
  await saveMetastore(disk, { tables: {} })
  await disk.mkdirp(QUERY_LOG.slice(0, QUERY_LOG.lastIndexOf('/')))
  await disk.writeText(QUERY_LOG, '[]')
}

/** Remove one table definition and the queries logged on it (a lesson or job starts from there). */
export async function forgetTable(disk: Disk, name: string) {
  const m = await readMetastore(disk)
  delete m.tables[keyOf(name)]
  await saveMetastore(disk, m)
  const log = (await readQueryLog(disk)).filter((q) => !q.scans.some((sc) => sc.table === keyOf(name)))
  await disk.mkdirp(QUERY_LOG.slice(0, QUERY_LOG.lastIndexOf('/')))
  await disk.writeText(QUERY_LOG, JSON.stringify(log))
}

/** A table name as written (`events`, `default.events`, `hive.default.events`) → metastore key. */
export function keyOf(name: string): string {
  const parts = name.replace(/[`"]/g, '').toLowerCase().split('.')
  if (parts.length === 3) parts.shift()
  return parts.length === 2 ? parts.join('.') : `default.${parts[0]}`
}

// ── HDFS ───────────────────────────────────────────────────────────────────────────

/** Partition specs found as folders under a table's location (`dt=…`, nested for several keys). */
function foldersOf(s: HdfsState, t: HiveTable): string[] {
  const found = new Set<string>()
  const depth = t.partitionKeys.length
  for (const f of filesUnder(s, t.location)) {
    const rel = f.slice(t.location.length + 1).split('/')
    if (rel.length !== depth + 1) continue
    const ok = rel.slice(0, depth).every((seg, i) => seg.startsWith(`${t.partitionKeys[i]!.name}=`))
    if (ok) found.add(rel.slice(0, depth).join('/'))
  }
  return [...found].sort()
}

const specValues = (spec: string) => Object.fromEntries(spec.split('/').map((p) => p.split('=') as [string, string]))

// ── partition pruning ──────────────────────────────────────────────────────────────

/** The partitions a query must read, from its WHERE conditions on the partition keys. */
export function prune(sql: string, t: HiveTable): string[] {
  const where = /\bwhere\b([\s\S]*)$/i.exec(sql)?.[1]
  if (!where || /\bor\b/i.test(where)) return t.partitions
  let keep = t.partitions
  for (const key of t.partitionKeys) {
    const k = `(?<![\\w])(?:\\w+\\.)?${key.name}`
    const value = (spec: string) => specValues(spec)[key.name] ?? ''
    const cmp = new RegExp(`${k}\\s*(=|==|>=|<=|<>|!=|>|<)\\s*'([^']*)'`, 'gi')
    for (const m of where.matchAll(cmp)) {
      const [op, v] = [m[1]!, m[2]!]
      keep = keep.filter((p) => {
        const x = value(p)
        return op === '=' || op === '=='
          ? x === v
          : op === '>='
            ? x >= v
            : op === '<='
              ? x <= v
              : op === '>'
                ? x > v
                : op === '<'
                  ? x < v
                  : x !== v
      })
    }
    for (const m of where.matchAll(new RegExp(`${k}\\s+in\\s*\\(([^)]*)\\)`, 'gi'))) {
      const list = [...m[1]!.matchAll(/'([^']*)'/g)].map((x) => x[1]!)
      keep = keep.filter((p) => list.includes(value(p)))
    }
    for (const m of where.matchAll(new RegExp(`${k}\\s+between\\s+'([^']*)'\\s+and\\s+'([^']*)'`, 'gi')))
      keep = keep.filter((p) => value(p) >= m[1]! && value(p) <= m[2]!)
  }
  return keep
}

// ── DDL ────────────────────────────────────────────────────────────────────────────

const HIVE_TYPES = [
  'string',
  'varchar',
  'int',
  'integer',
  'bigint',
  'smallint',
  'double',
  'float',
  'decimal',
  'date',
  'timestamp',
  'boolean',
]

function columnsOf(text: string): HiveColumn[] {
  return text
    .split(/,(?![^(]*\))/)
    .map((c) => c.trim())
    .filter(Boolean)
    .map((c) => {
      const m = /^`?(\w+)`?\s+(\w+(?:\s*\([\d\s,]+\))?)/i.exec(c)
      if (!m) throw new HiveError(`ParseException line 1:0 cannot recognize input near '${c}'`, 'parse')
      const type = m[2]!.toLowerCase().replace(/\s+/g, '')
      if (!HIVE_TYPES.includes(type.replace(/\(.*$/, '')))
        throw new HiveError(`ParseException line 1:0 cannot recognize input near '${m[2]}' in column type`, 'parse')
      return { name: m[1]!.toLowerCase(), type }
    })
}

/** The text inside the parentheses that open at `from` (nested ones included). */
function group(sql: string, from: number): { inner: string; end: number } | null {
  const start = sql.indexOf('(', from)
  if (start < 0) return null
  let depth = 0
  for (let i = start; i < sql.length; i++) {
    if (sql[i] === '(') depth++
    else if (sql[i] === ')' && --depth === 0) return { inner: sql.slice(start + 1, i), end: i + 1 }
  }
  return null
}

function createTable(sql: string, m: Metastore, s: HdfsState): string[] {
  const head = /^create\s+(external\s+)?table\s+(if\s+not\s+exists\s+)?([\w.`]+)\s*/i.exec(sql)!
  if (!head[1])
    throw new HiveError(
      "managed table 은 이 연습에서 만들지 않아요: CREATE EXTERNAL TABLE … LOCATION 'hdfs 경로' 로 데이터가 있는 폴더를 가리켜요",
      'semantic',
    )
  const key = keyOf(head[3]!)
  if (m.tables[key]) {
    if (head[2]) return []
    throw new HiveError(`AlreadyExistsException(message:Table hive.${key} already exists)`, 'semantic')
  }
  const cols = group(sql, head[0].length)
  if (!cols) throw new HiveError("ParseException line 1:0 missing ( at 'table'", 'parse')
  const rest = sql.slice(cols.end)
  const pm = /partitioned\s+by\s*/i.exec(rest)
  const parts = pm ? group(rest, pm.index) : null
  const loc = /\blocation\s+'([^']+)'/i.exec(rest)
  if (!loc) throw new HiveError("외부 표에는 LOCATION 'hdfs:///…' 이 있어야 해요 (데이터가 있는 폴더)", 'semantic')
  const location = hpath(loc[1]!)
  if (!s.dirs.includes(location))
    throw new HiveError(
      `MetaException(message:java.io.FileNotFoundException: File ${location} does not exist)`,
      'semantic',
    )
  const stored = /\bstored\s+as\s+(\w+)/i.exec(rest)?.[1]?.toLowerCase() ?? 'textfile'
  if (stored !== 'textfile' && stored !== 'parquet')
    throw new HiveError(`STORED AS ${stored.toUpperCase()} 은 이 연습에 없어요 (TEXTFILE · PARQUET)`, 'semantic')
  const delim = /fields\s+terminated\s+by\s+'([^']*)'/i.exec(rest)?.[1]?.replace('\\t', '\t') ?? '\u0001'
  const columns = columnsOf(cols.inner)
  const partitionKeys = parts ? columnsOf(parts.inner) : []
  for (const p of partitionKeys)
    if (columns.some((c) => c.name === p.name))
      throw new HiveError(`Column repeated in partitioning columns: ${p.name}`, 'semantic')
  const [db, name] = key.split('.') as [string, string]
  m.tables[key] = {
    db,
    name,
    columns,
    partitionKeys,
    location,
    delimiter: delim,
    header: /'skip\.header\.line\.count'\s*=\s*'1'/i.test(rest),
    partitions: [],
    ...(stored === 'parquet' ? { format: 'parquet' as const } : {}),
  }
  return partitionKeys.length
    ? [`표를 만들었어요. 파티션은 아직 0개예요: MSCK REPAIR TABLE ${name} 로 폴더를 등록해요.`]
    : []
}

function needTable(m: Metastore, name: string): HiveTable {
  const t = m.tables[keyOf(name)]
  if (!t) throw new HiveError(`Table not found '${name.replace(/`/g, '')}'`, 'missing')
  return t
}

function partitionSpec(t: HiveTable, text: string): string {
  const pairs = [...text.matchAll(/(\w+)\s*=\s*'([^']*)'/g)].map((x) => [x[1]!.toLowerCase(), x[2]!] as const)
  const names = t.partitionKeys.map((k) => k.name)
  if (pairs.length !== names.length || pairs.some(([k], i) => k !== names[i]))
    throw new HiveError(`Partition spec is incorrect. 파티션 열은 (${names.join(', ')}) 이에요`, 'semantic')
  return pairs.map(([k, v]) => `${k}=${v}`).join('/')
}

/** MSCK REPAIR TABLE: folders in HDFS that the metastore does not know yet are added. */
export function repair(t: HiveTable, s: HdfsState): string[] {
  const folders = foldersOf(s, t)
  const missing = folders.filter((p) => !t.partitions.includes(p))
  // MSCK only adds: a partition whose folder is gone is named, and stays until ALTER TABLE … DROP PARTITION.
  const gone = t.partitions.filter((p) => !folders.includes(p))
  const lost = gone.length
    ? [`Partitions missing from filesystem:\t${gone.map((p) => `${t.name}:${p}`).join('\t')}`]
    : []
  if (!missing.length) return lost
  t.partitions = [...t.partitions, ...missing].sort()
  return [
    ...lost,
    `Partitions not in metastore:\t${missing.map((p) => `${t.name}:${p}`).join('\t')}`,
    ...missing.map((p) => `Repair: Added partition to metastore ${t.name}:${p}`),
  ]
}

// ── queries ────────────────────────────────────────────────────────────────────────

const DUCK_TYPE: Record<string, string> = {
  string: 'VARCHAR',
  varchar: 'VARCHAR',
  int: 'INTEGER',
  integer: 'INTEGER',
  smallint: 'SMALLINT',
  bigint: 'BIGINT',
  double: 'DOUBLE',
  float: 'FLOAT',
  decimal: 'DOUBLE',
  date: 'DATE',
  timestamp: 'TIMESTAMP',
  boolean: 'BOOLEAN',
}
const duckType = (t: string) => DUCK_TYPE[t.replace(/\(.*$/, '')] ?? 'VARCHAR'
const quote = (s: string) => `'${s.replace(/'/g, "''")}'`

/** Tables a statement reads (after FROM or JOIN), as written. */
function tablesIn(sql: string, m: Metastore): string[] {
  const out: string[] = []
  for (const x of sql.matchAll(/\b(?:from|join)\s+([\w.`"]+)/gi)) {
    const name = x[1]!
    if (m.tables[keyOf(name)] && !out.includes(name)) out.push(name)
  }
  return out
}

interface Prepared {
  views: string[]
  sql: string
  scans: ScanStat[]
}

/** Copy the needed partitions' files to the local disk and build DuckDB views over them. */
async function prepare(disk: Disk, sql: string, m: Metastore, s: HdfsState): Promise<Prepared> {
  const views: string[] = []
  const scans: ScanStat[] = []
  let text = sql
  for (const written of tablesIn(sql, m)) {
    const t = m.tables[keyOf(written)]!
    const view = `${t.db}_${t.name}`
    text = text.replace(
      new RegExp(`(\\b(?:from|join)\\s+)${written.replace(/[.`"]/g, '\\$&')}(?![\\w.])`, 'gi'),
      `$1${view}`,
    )
    const specs = t.partitionKeys.length ? prune(sql, t) : ['']
    const colDef = `{${t.columns.map((c) => `${quote(c.name)}: ${quote(duckType(c.type))}`).join(', ')}}`
    const parts: string[] = []
    let files = 0
    let bytes = 0
    let lines = 0
    for (const spec of specs) {
      const dir = spec ? `${t.location}/${spec}` : t.location
      const inDir = filesUnder(s, dir).filter(
        (f) => f.slice(dir.length + 1).indexOf('/') < 0 && !/\/[._][^/]*$/.test(f),
      )
      if (!inDir.length) continue
      const local: string[] = []
      const parquet = t.format === 'parquet'
      for (const f of inDir) {
        const path = `${SCRATCH}/${t.db}/${t.name}${f.slice(t.location.length)}${parquet ? '.csv' : ''}`
        await disk.mkdirp(path.slice(0, path.lastIndexOf('/')))
        if (parquet) {
          // Columnar: only the columns the query names are read (their compressed size), the rest skipped.
          const pf = parseParquet(s.files[f]!.text)
          if (typeof pf === 'string')
            throw new HiveError(
              `Failed with exception java.io.IOException: ${f} is not a Parquet file (${pf})`,
              'other',
            )
          const rows = parquetRows(pf)
          await disk.writeText(
            path,
            rows.map((r) => t.columns.map((c) => csvCell(r[c.name])).join(',')).join('\n') + '\n',
          )
          const used = t.columns.filter((c) => new RegExp(`\\b${c.name}\\b`, 'i').test(sql) || /select\s+\*/i.test(sql))
          bytes +=
            pf.row_groups.reduce(
              (a, g) =>
                a + g.columns.filter((c) => used.some((u) => u.name === c.name)).reduce((b, c) => b + c.size, 0),
              0,
            ) * MB_PER_BYTE
          lines += pf.num_rows
        } else {
          await disk.writeText(path, s.files[f]!.text)
          bytes += fileSize(s.files[f]!)
          lines += s.files[f]!.text.split('\n').filter((l) => l.trim()).length - (t.header ? 1 : 0)
        }
        local.push(path)
        files++
      }
      const keys = spec
        ? Object.entries(specValues(spec))
            .map(
              ([k, v]) => `, CAST(${quote(v)} AS ${duckType(t.partitionKeys.find((p) => p.name === k)!.type)}) AS ${k}`,
            )
            .join('')
        : ''
      parts.push(
        `SELECT *${keys} FROM read_csv([${local.map(quote).join(', ')}], header = ${parquet ? false : t.header}, delim = ${quote(parquet ? ',' : t.delimiter)}, columns = ${colDef}, auto_detect = false, hive_partitioning = false)`,
      )
    }
    if (!parts.length) {
      const all = [...t.columns, ...t.partitionKeys]
      parts.push(`SELECT ${all.map((c) => `CAST(NULL AS ${duckType(c.type)}) AS ${c.name}`).join(', ')} WHERE false`)
    }
    views.push(`CREATE OR REPLACE TEMP VIEW ${view} AS ${parts.join(' UNION ALL ')}`)
    scans.push({
      table: `${t.db}.${t.name}`,
      partitions: t.partitionKeys.length ? specs.length : 0,
      total: t.partitions.length,
      files,
      bytes,
      rows: lines,
    })
  }
  return { views, sql: text, scans }
}

/** Run a SELECT on DuckDB over the prepared views. */
async function select(
  disk: Disk,
  p: Prepared,
): Promise<{ columns: string[]; rows: (string | null)[][]; numeric: boolean[] }> {
  const { DuckSession } = await import('../duck/session')
  const duck = await DuckSession.open(disk, '/', true)
  try {
    for (const v of p.views) await duck.exec(v)
    const [ran] = await duck.exec(p.sql)
    const r = ran!.result
    return { columns: r.columns.map((c) => c.name), rows: r.rows, numeric: r.numeric }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    // DuckDB names our views db_table; show the table name the player wrote.
    throw new HiveError(
      msg.replace(/\bdefault_(\w+)/g, '$1').split('\n')[0]!,
      /Binder|Catalog/.test(msg) ? 'semantic' : 'other',
    )
  } finally {
    await duck.close()
  }
}

/** EXPLAIN: which partitions and files the query would read (no data is read). */
function explainLines(scans: ScanStat[], engine: Engine): string[] {
  const out: string[] = []
  if (engine === 'trino') {
    out.push('Fragment 0 [SOURCE]')
    for (const sc of scans)
      out.push(
        `    ScanFilterProject[table = hive:${sc.table}]`,
        `        partitions: ${sc.partitions} of ${sc.total}`,
        `        Estimates: {files: ${sc.files}, size: ${human(sc.bytes)}}`,
      )
    return out
  }
  out.push(
    'STAGE DEPENDENCIES:',
    '  Stage-0 is a root stage',
    '',
    'STAGE PLANS:',
    '  Stage: Stage-0',
    '    Fetch Operator',
  )
  for (const sc of scans)
    out.push(
      '        TableScan',
      `          alias: ${sc.table.split('.')[1]}`,
      `          partitions: ${sc.partitions} of ${sc.total}`,
      `          Statistics: Num files: ${sc.files} Data size: ${sc.bytes} Basic stats: COMPLETE`,
    )
  return out
}

export function human(bytes: number): string {
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  let v = bytes
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  return `${i ? v.toFixed(1) : v}${units[i]}`
}

const rows = (columns: string[], data: (string | null)[][], numeric?: boolean[]): HiveResult => ({
  columns,
  rows: data,
  numeric: numeric ?? columns.map(() => false),
  lines: [],
  scans: [],
  query: true,
})
const note = (lines: string[] = []): HiveResult => ({
  columns: [],
  rows: [],
  numeric: [],
  lines,
  scans: [],
  query: false,
})

/** HDFS's size model: one byte of text is 1MB (hdfs/engine.ts `fileSize`). */
const MB_PER_BYTE = fileSize({ text: 'a', rep: 1, mtime: 0, blocks: [] })

/** A value as a CSV cell for DuckDB (quoted when it holds a comma, quote or newline). */
function csvCell(v: unknown): string {
  if (v === null || v === undefined) return ''
  const text = typeof v === 'string' ? v : JSON.stringify(v)
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function describe(t: HiveTable, formatted: boolean): HiveResult {
  const data: (string | null)[][] = t.columns.map((c) => [c.name, c.type, ''])
  if (t.partitionKeys.length) {
    data.push(['', null, null], ['# Partition Information', null, null], ['# col_name', 'data_type', 'comment'])
    for (const k of t.partitionKeys) data.push([k.name, k.type, ''])
  }
  if (formatted)
    data.push(
      ['', null, null],
      ['# Detailed Table Information', null, null],
      ['Database:', t.db, null],
      ['Table:', t.name, null],
      ['Location:', `hdfs://namenode:8020${t.location}`, null],
      ['Table Type:', 'EXTERNAL_TABLE', null],
      [
        'InputFormat:',
        t.format === 'parquet'
          ? 'org.apache.hadoop.hive.ql.io.parquet.MapredParquetInputFormat'
          : 'org.apache.hadoop.mapred.TextInputFormat',
        null,
      ],
      ['Partitions:', String(t.partitions.length), null],
    )
  return rows(['col_name', 'data_type', 'comment'], data)
}

/** Trino says these with its own SQL; the rest of Hive's DDL is Hive-only here. */
const TRINO_SYNC =
  /^call\s+(?:hive\.)?system\.sync_partition_metadata\s*\(\s*'(\w+)'\s*,\s*'(\w+)'\s*,\s*'(\w+)'\s*\)$/i

/** One statement on the engine; throws HiveError. */
export async function runHive(disk: Disk, statement: string, engine: Engine = 'hive'): Promise<HiveResult> {
  const sql = statement
    .replace(/--[^\n]*/g, ' ')
    .trim()
    .replace(/;+\s*$/, '')
  const m = await readMetastore(disk)
  const s = await readState(disk)
  const save = () => saveMetastore(disk, m)
  const hiveOnly = (what: string) => {
    if (engine === 'trino')
      throw new HiveError(`${what} 은 Hive 문법이에요. 표 만들기 · 파티션 등록은 beeline 에서 해요`, 'other')
  }
  let mm: RegExpExecArray | null

  if (/^use\s+(\w+)$/i.test(sql)) return note()
  if (/^show\s+(tables|databases|schemas)\b/i.test(sql)) {
    if (/databases|schemas/i.test(sql)) return rows([engine === 'trino' ? 'Schema' : 'database_name'], [['default']])
    const names = Object.values(m.tables)
      .map((t) => t.name)
      .sort()
    return rows(
      [engine === 'trino' ? 'Table' : 'tab_name'],
      names.map((n) => [n]),
    )
  }
  if ((mm = /^show\s+partitions\s+([\w.`"]+)$/i.exec(sql))) {
    const t = needTable(m, mm[1]!)
    if (!t.partitionKeys.length) throw new HiveError(`Table ${t.name} is not a partitioned table`, 'semantic')
    return rows(
      ['partition'],
      t.partitions.map((p) => [p]),
    )
  }
  if ((mm = /^(?:describe|desc)\s+(formatted\s+|extended\s+)?([\w.`"]+)$/i.exec(sql)))
    return describe(needTable(m, mm[2]!), !!mm[1])
  if (/^create\s+/i.test(sql)) {
    hiveOnly('CREATE TABLE')
    const lines = createTable(sql, m, s)
    await save()
    return note(lines)
  }
  if ((mm = /^drop\s+table\s+(if\s+exists\s+)?([\w.`"]+)$/i.exec(sql))) {
    hiveOnly('DROP TABLE')
    const key = keyOf(mm[2]!)
    if (!m.tables[key]) {
      if (mm[1]) return note()
      throw new HiveError(`Table not found '${mm[2]}'`, 'missing')
    }
    delete m.tables[key]
    await save()
    return note(['외부 표라 메타스토어에서만 지웠어요. HDFS 의 데이터는 그대로예요.'])
  }
  if ((mm = /^msck\s+repair\s+table\s+([\w.`"]+)$/i.exec(sql))) {
    hiveOnly('MSCK REPAIR')
    const t = needTable(m, mm[1]!)
    const lines = repair(t, s)
    await save()
    return note(lines)
  }
  if ((mm = TRINO_SYNC.exec(sql))) {
    const t = needTable(m, `${mm[1]}.${mm[2]}`)
    repair(t, s)
    await save()
    return note()
  }
  if (
    (mm = /^alter\s+table\s+([\w.`"]+)\s+(add|drop)\s+(if\s+(?:not\s+)?exists\s+)?partition\s*\(([^)]*)\)/i.exec(sql))
  ) {
    hiveOnly('ALTER TABLE … PARTITION')
    const t = needTable(m, mm[1]!)
    const spec = partitionSpec(t, mm[4]!)
    if (mm[2]!.toLowerCase() === 'add') {
      if (t.partitions.includes(spec)) {
        if (mm[3]) return note()
        throw new HiveError(`AlreadyExistsException(message:Partition already exists: ${spec})`, 'semantic')
      }
      t.partitions = [...t.partitions, spec].sort()
    } else {
      if (!t.partitions.includes(spec)) {
        if (mm[3]) return note()
        throw new HiveError(`No partition matches the specification: ${spec}`, 'semantic')
      }
      t.partitions = t.partitions.filter((p) => p !== spec)
    }
    await save()
    return note()
  }
  if ((mm = /^explain\s+([\s\S]+)$/i.exec(sql))) {
    const p = await prepare(disk, mm[1]!, m, s)
    return { ...note(explainLines(p.scans, engine)), scans: p.scans }
  }
  if (/^(select|with)\b/i.test(sql)) {
    for (const x of sql.matchAll(/\b(?:from|join)\s+([\w.`"]+)/gi)) {
      const name = x[1]!
      if (/^\(|^(select|lateral|unnest)$/i.test(name)) continue
      if (!m.tables[keyOf(name)] && !new RegExp(`\\bwith\\b[\\s\\S]*\\b${name}\\s+as\\s*\\(`, 'i').test(sql))
        throw new HiveError(`Table not found '${name.replace(/[`"]/g, '')}'`, 'missing')
    }
    const p = await prepare(disk, sql, m, s)
    try {
      const r = await select(disk, p)
      await logQuery(disk, { engine, sql, scans: p.scans, ok: true })
      return { ...rows(r.columns, r.rows, r.numeric), scans: p.scans }
    } catch (e) {
      await logQuery(disk, { engine, sql, scans: p.scans, ok: false })
      throw e
    }
  }
  throw new HiveError(`ParseException line 1:0 cannot recognize input near '${sql.split(/\s+/)[0] ?? ''}'`, 'parse')
}

// ── practice data ──────────────────────────────────────────────────────────────────

export const APP_EVENTS = '/warehouse/app_events'
export const EVENT_DAYS = ['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06']
const EVENT_TYPES = ['open', 'search', 'favorite', 'alert', 'share']

/** One day of app events (header + rows: user_id,event,station,ts). */
export function appEventsCsv(day: string, rowsPerDay = 24): string {
  const d = EVENT_DAYS.indexOf(day) + 1 || Number(day.slice(-2))
  const lines = ['user_id,event,station,ts']
  for (let i = 0; i < rowsPerDay; i++) {
    const user = 1 + ((i * 7 + d * 3) % 30)
    const ev = EVENT_TYPES[(i + d) % EVENT_TYPES.length]!
    const station = ['강남', '판교', '여의도', '홍대입구', '잠실'][(i * 3 + d) % 5]!
    const hh = String(7 + (i % 12)).padStart(2, '0')
    lines.push(`${user},${ev},${station},${day} ${hh}:${String((i * 13) % 60).padStart(2, '0')}:00`)
  }
  return lines.join('\n') + '\n'
}

/**
 * Put app events in HDFS (`/warehouse/app_events/dt=…/part-00000.csv`, one folder a day) if they
 * are not there. `days` defaults to the five lake days.
 */
export async function seedAppEvents(disk: Disk, days = EVENT_DAYS, location = APP_EVENTS, rowsPerDay = 24) {
  const s = await readState(disk)
  let changed = false
  seedDirs(s, location)
  for (const day of days) {
    const path = `${location}/dt=${day}/part-00000.csv`
    if (s.files[path]) continue
    seedFile(s, path, appEventsCsv(day, rowsPerDay), 3, Date.now())
    changed = true
  }
  if (changed || !s.dirs.includes(location)) await saveState(disk, s)
}
