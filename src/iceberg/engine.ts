import { fileSize, readState, removePath, saveState, seedFile } from '../hdfs/engine'
import type { HdfsState } from '../hdfs/engine'
import { HiveError } from '../hive/engine'
import type { HiveResult } from '../hive/engine'
import { parseParquet, parquetRows } from '../parquet/inspect'
import type { ParquetFile } from '../parquet/inspect'
import type { Disk } from '../terminal/fs'

/**
 * Apache Iceberg tables behind Trino's `iceberg` catalog (docs/GAPS_PLAN.md G-6e). A table is a
 * list of snapshots; each snapshot is the full list of data files at that moment. Writing never
 * changes a file: INSERT adds files, DELETE writes the surviving rows of the files it touches to
 * new files (copy-on-write), and the commit is one swap of the current snapshot. So time travel
 * (`FOR VERSION AS OF` · `FOR TIMESTAMP AS OF`) reads an older list, and
 * `CALL iceberg.system.rollback_to_snapshot` points the table back at one. Columns have ids, so a
 * rename or a new column never rewrites files: old files are read by id (a new column is NULL in
 * them). `ALTER TABLE … EXECUTE optimize` rewrites small files into one per partition,
 * `expire_snapshots` forgets old snapshots and deletes files no snapshot needs any more (and with
 * them, the time travel to there). Metadata tables `"t$snapshots"` · `"t$history"` · `"t$files"`.
 *
 * Data files are the game's Parquet (parquet/inspect.ts) on the game's HDFS, with each column's
 * Iceberg field id in the file schema; every commit also writes `metadata/v<N>.metadata.json`.
 * The table list is one JSON file. Queries run on DuckDB over the files of the snapshot asked for.
 */

export const CATALOG_FILE = '/var/lib/mc/iceberg/catalog.json'
export const WAREHOUSE = '/warehouse/iceberg'
/** Trino's default iceberg.expire_snapshots.min-retention. */
export const MIN_RETENTION_DAYS = 7

export interface Field {
  id: number
  name: string
  /** Trino type: integer · bigint · double · varchar · boolean · date · timestamp(6). */
  type: string
}
export interface DataFile {
  path: string
  partition: Record<string, string> | null
  records: number
  bytes: number
}
export interface Snapshot {
  id: string
  parent: string | null
  /** ms */
  at: number
  operation: 'append' | 'overwrite' | 'delete' | 'replace'
  files: string[]
  summary: Record<string, string>
}
export interface IcebergTable {
  schema: string
  name: string
  location: string
  fields: Field[]
  lastFieldId: number
  partitionBy: string[]
  snapshots: Snapshot[]
  current: string | null
  /** When each snapshot became current (commits and rollbacks). */
  history: { at: number; id: string }[]
  metadataVersion: number
  files: Record<string, DataFile>
  nextFile: number
  /** Snapshots ever made (ids stay unique after expire_snapshots). */
  made?: number
}
interface Catalog {
  tables: Record<string, IcebergTable>
}

// ── catalog ───────────────────────────────────────────────────────────────────────

export async function readCatalog(disk: Disk): Promise<Catalog> {
  try {
    return JSON.parse(await disk.readText(CATALOG_FILE)) as Catalog
  } catch {
    return { tables: {} }
  }
}
export async function saveCatalog(disk: Disk, c: Catalog) {
  await disk.mkdirp(CATALOG_FILE.slice(0, CATALOG_FILE.lastIndexOf('/')))
  await disk.writeText(CATALOG_FILE, JSON.stringify(c))
}

/** Drop a table and its files (missions start clean). */
export async function forgetIcebergTable(disk: Disk, key: string) {
  const c = await readCatalog(disk)
  const t = c.tables[key]
  if (!t) return
  const s = await readState(disk)
  removePath(s, t.location)
  await saveState(disk, s)
  delete c.tables[key]
  await saveCatalog(disk, c)
}

/** `lake.orders`, `iceberg.lake.orders`, `"orders"` → `lake.orders` (the session schema for a bare name). */
export function keyOf(name: string, schema: string | null): string {
  const parts = name.replace(/"/g, '').toLowerCase().split('.')
  if (parts.length === 3) parts.shift()
  if (parts.length === 1) {
    if (!schema) throw new HiveError('line 1:1: Schema must be specified when session schema is not set', 'other')
    parts.unshift(schema)
  }
  return parts.join('.')
}

// ── ids · time ────────────────────────────────────────────────────────────────────

function fnv(s: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h
}
const snapshotId = (t: IcebergTable) => snapshotIdFor(t.schema, t.name, t.made ?? t.snapshots.length)
/** A 19-digit snapshot id, like Iceberg's random longs (stable for the same table and count). */
export function snapshotIdFor(schema: string, name: string, n: number): string {
  const seed = `${schema}.${name}#${n}`
  return `${1 + (fnv(seed) % 8)}${String(fnv(seed + 'a')).padStart(10, '0')}${String(fnv(seed + 'b') % 1e8).padStart(8, '0')}`
}

const KST = 9 * 3600_000
/**
 * The iceberg stories happen on the morning of 2026-03-06 (KST), whatever the game day: the seeds
 * are dated then, and a statement the player runs is stamped that morning plus the time since the
 * page loaded, so it always comes after the seeds and `FOR TIMESTAMP AS OF` the dates in the
 * README · textbook works. (The machine clock put commits in the player's real year and month.)
 */
const STORY_START = Date.parse('2026-03-06T09:30:00+09:00')
const LOADED = Date.now()
export const icebergNow = () => STORY_START + (Date.now() - LOADED)
/** `2026-03-06 03:10:00.000 Asia/Seoul` */
export function showTime(ms: number): string {
  return `${new Date(ms + KST).toISOString().replace('T', ' ').replace('Z', '')} Asia/Seoul`
}
/** `2026-03-06 03:10:00` (KST, or with an explicit zone / offset) → ms. */
export function parseTime(text: string): number | null {
  const m =
    /^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?))?\s*(Asia\/Seoul|UTC|Z|[+-]\d{2}:\d{2})?$/.exec(
      text.trim(),
    )
  if (!m) return null
  const zone = m[3] === 'UTC' || m[3] === 'Z' ? 'Z' : m[3] && m[3] !== 'Asia/Seoul' ? m[3] : '+09:00'
  const ms = Date.parse(`${m[1]}T${m[2] ?? '00:00:00'}${zone}`)
  return Number.isNaN(ms) ? null : ms
}

// ── values ────────────────────────────────────────────────────────────────────────

type Value = string | number | boolean | null
type Row = Record<number, Value>

const TYPES = /^(integer|int|bigint|double|real|varchar(\(\d+\))?|boolean|date|timestamp(\(\d\))?)$/i
function normType(t: string): string {
  const x = t.trim().toLowerCase()
  if (!TYPES.test(x))
    throw new HiveError(`Unknown type '${t}' (integer · bigint · double · varchar · boolean · date · timestamp(6))`)
  if (x === 'int') return 'integer'
  if (x === 'real') return 'double'
  if (x.startsWith('varchar')) return 'varchar'
  if (x.startsWith('timestamp')) return 'timestamp(6)'
  return x
}
const duckType = (t: string) =>
  ({ integer: 'INTEGER', bigint: 'BIGINT', double: 'DOUBLE', varchar: 'VARCHAR', boolean: 'BOOLEAN', date: 'DATE' })[
    t
  ] ?? 'TIMESTAMP'
const parquetType = (t: string) =>
  ({ integer: 'integer', bigint: 'long', double: 'double', boolean: 'boolean' })[t] ?? 'string'

/** DuckDB's text for a value (or a SQL literal) → the stored value. */
function cast(v: string | null, type: string): Value {
  if (v === null || v === 'NULL') return null
  if (type === 'integer' || type === 'bigint' || type === 'double') {
    const n = Number(v)
    if (Number.isNaN(n)) throw new HiveError(`Cannot cast '${v}' to ${type}`)
    return type === 'double' ? n : Math.trunc(n)
  }
  if (type === 'boolean') return v === 'true'
  return v
}
const lit = (v: Value) => (v === null ? 'NULL' : typeof v === 'string' ? `'${v.replace(/'/g, "''")}'` : String(v))

// ── files ─────────────────────────────────────────────────────────────────────────

function readFile(s: HdfsState, path: string): Row[] {
  const f = s.files[path]
  if (!f) throw new HiveError(`Error opening Iceberg split ${path}: File does not exist`)
  const pf = parseParquet(f.text)
  if (typeof pf === 'string') throw new HiveError(`Error opening Iceberg split ${path}: ${pf}`)
  const ids = (pf.schema as { name: string; field_id?: number }[]).map((c) => [c.name, c.field_id ?? -1] as const)
  return parquetRows(pf).map((r) => Object.fromEntries(ids.map(([n, id]) => [id, (r[n] ?? null) as Value])))
}

function writeFile(
  s: HdfsState,
  t: IcebergTable,
  rows: Row[],
  partition: Record<string, string> | null,
  snap: string,
  now: number,
): DataFile {
  const dir = partition
    ? `${t.location}/data/${Object.entries(partition)
        .map(([k, v]) => `${k}=${v}`)
        .join('/')}`
    : `${t.location}/data`
  const path = `${dir}/${String(t.nextFile++).padStart(5, '0')}-${snap.slice(0, 8)}-0.parquet`
  const columns = t.fields.map((f) => {
    const vals = rows.map((r) => r[f.id] ?? null)
    const present = vals.filter((v) => v !== null) as (string | number | boolean)[]
    const sorted = [...present].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0))
    return {
      name: f.name,
      min: sorted[0] ?? null,
      max: sorted.at(-1) ?? null,
      nulls: vals.length - present.length,
      size: JSON.stringify(vals).length,
    }
  })
  const pf: ParquetFile = {
    version: 1,
    created_by: 'parquet-mr version 1.13.1 (Trino 435 iceberg)',
    codec: 'ZSTD',
    num_rows: rows.length,
    schema: t.fields.map((f) => ({ name: f.name, type: parquetType(f.type), field_id: f.id })) as ParquetFile['schema'],
    row_groups: [
      {
        num_rows: rows.length,
        columns,
        data: Object.fromEntries(t.fields.map((f) => [f.name, rows.map((r) => r[f.id] ?? null)])),
      },
    ],
  }
  seedFile(s, path, `PAR1\n${JSON.stringify(pf)}\nPAR1`, 3, now)
  const file = { path, partition, records: rows.length, bytes: fileSize(s.files[path]!) }
  t.files[path] = file
  return file
}

const partOf = (t: IcebergTable, r: Row): Record<string, string> | null =>
  t.partitionBy.length
    ? Object.fromEntries(
        t.partitionBy.map((n) => {
          const f = t.fields.find((x) => x.name === n)!
          return [n, String(r[f.id] ?? 'null')]
        }),
      )
    : null

/** Rows grouped by partition, one new file each. */
function writeRows(s: HdfsState, t: IcebergTable, rows: Row[], snap: string, now: number): DataFile[] {
  const groups = new Map<string, Row[]>()
  for (const r of rows) {
    const k = JSON.stringify(partOf(t, r))
    groups.set(k, [...(groups.get(k) ?? []), r])
  }
  return [...groups.entries()].map(([k, rs]) => writeFile(s, t, rs, JSON.parse(k), snap, now))
}

// ── snapshots ─────────────────────────────────────────────────────────────────────

export const currentSnapshot = (t: IcebergTable) => t.snapshots.find((x) => x.id === t.current) ?? null
const total = (t: IcebergTable, files: string[]) => files.reduce((n, f) => n + (t.files[f]?.records ?? 0), 0)

function writeMetadata(s: HdfsState, t: IcebergTable, now: number) {
  t.metadataVersion++
  const meta = {
    'format-version': 2,
    location: `hdfs://namenode:8020${t.location}`,
    'last-updated-ms': now,
    'last-column-id': t.lastFieldId,
    schemas: [
      {
        'schema-id': 0,
        type: 'struct',
        fields: t.fields.map((f) => ({ id: f.id, name: f.name, required: false, type: f.type })),
      },
    ],
    'partition-specs': [{ 'spec-id': 0, fields: t.partitionBy.map((n) => ({ name: n, transform: 'identity' })) }],
    'current-snapshot-id': t.current === null ? -1 : Number(t.current),
    snapshots: t.snapshots.map((x) => ({
      'snapshot-id': Number(x.id),
      'parent-snapshot-id': x.parent === null ? undefined : Number(x.parent),
      'timestamp-ms': x.at,
      summary: { operation: x.operation, ...x.summary },
      'manifest-list': `${t.location}/metadata/snap-${x.id}-1.avro`,
    })),
    'snapshot-log': t.history.map((h) => ({ 'timestamp-ms': h.at, 'snapshot-id': Number(h.id) })),
  }
  seedFile(
    s,
    `${t.location}/metadata/v${t.metadataVersion}.metadata.json`,
    JSON.stringify(meta, null, 2) + '\n',
    3,
    now,
  )
}

/** Commit a new snapshot whose file list is `files`. */
function commit(
  s: HdfsState,
  t: IcebergTable,
  op: Snapshot['operation'],
  files: string[],
  now: number,
  id = snapshotId(t),
) {
  const prev = currentSnapshot(t)
  const before = new Set(prev?.files ?? [])
  const after = new Set(files)
  const added = files.filter((f) => !before.has(f))
  const removed = [...before].filter((f) => !after.has(f))
  const at = Math.max(now, (t.history.at(-1)?.at ?? 0) + 1000)
  const snap: Snapshot = {
    id,
    parent: prev?.id ?? null,
    at,
    operation: op,
    files,
    summary: {
      'added-data-files': String(added.length),
      'deleted-data-files': String(removed.length),
      'added-records': String(total(t, added)),
      'deleted-records': String(total(t, removed)),
      'total-records': String(total(t, files)),
      'total-data-files': String(files.length),
    },
  }
  t.snapshots.push(snap)
  t.made = (t.made ?? t.snapshots.length - 1) + 1
  t.current = id
  t.history.push({ at, id })
  writeMetadata(s, t, at)
  return snap
}

/** The snapshot current at a time (from the history). */
function snapshotAt(t: IcebergTable, ms: number): Snapshot {
  const h = [...t.history].reverse().find((x) => x.at <= ms)
  if (!h) throw new HiveError(`No version history table ${t.schema}.${t.name} at or before ${showTime(ms)}`)
  return t.snapshots.find((x) => x.id === h.id)!
}

/** Snapshot ids from the current one back through its parents. */
function ancestors(t: IcebergTable): Set<string> {
  const out = new Set<string>()
  let x = currentSnapshot(t)
  while (x) {
    out.add(x.id)
    x = x.parent ? (t.snapshots.find((y) => y.id === x!.parent) ?? null) : null
  }
  return out
}

// ── results ───────────────────────────────────────────────────────────────────────

const table = (columns: string[], data: (string | null)[][], numeric?: boolean[]): HiveResult => ({
  columns,
  rows: data,
  numeric: numeric ?? columns.map(() => false),
  lines: [],
  scans: [],
  query: true,
})
const done = (lines: string[] = []): HiveResult => ({
  columns: [],
  rows: [],
  numeric: [],
  lines,
  scans: [],
  query: false,
})

function needTable(c: Catalog, name: string, schema: string | null): IcebergTable {
  const key = keyOf(name, schema)
  const t = c.tables[key]
  if (!t) throw new HiveError(`Table 'iceberg.${key}' does not exist`, 'missing')
  return t
}

// ── DuckDB ────────────────────────────────────────────────────────────────────────

interface View {
  name: string
  columns: { name: string; type: string }[]
  rows: Value[][]
}

async function duck(disk: Disk, views: View[], sql: string) {
  const { DuckSession } = await import('../duck/session')
  const d = await DuckSession.open(disk, '/', true)
  try {
    for (const v of views) {
      await d.exec(
        `CREATE TEMP TABLE ${v.name} (${v.columns.map((c) => `"${c.name}" ${duckType(c.type)}`).join(', ')})`,
      )
      for (let i = 0; i < v.rows.length; i += 200)
        await d.exec(
          `INSERT INTO ${v.name} VALUES ${v.rows
            .slice(i, i + 200)
            .map((r) => `(${r.map(lit).join(', ')})`)
            .join(', ')}`,
        )
    }
    const [ran] = await d.exec(sql)
    return ran!.result
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    throw new HiveError(msg.replace(/\bv\d+_/g, '').split('\n')[0]!)
  } finally {
    await d.close()
  }
}

/** The rows of a table at a snapshot, as a DuckDB view (plus a hidden file · row index). */
function viewOf(s: HdfsState, t: IcebergTable, snap: Snapshot | null, name: string, withPos = false): View {
  const rows: Value[][] = []
  for (const f of snap?.files ?? []) {
    readFile(s, f).forEach((r, i) => rows.push([...t.fields.map((x) => r[x.id] ?? null), ...(withPos ? [f, i] : [])]))
  }
  return {
    name,
    columns: [
      ...t.fields.map((f) => ({ name: f.name, type: f.type })),
      ...(withPos
        ? [
            { name: '__file', type: 'varchar' },
            { name: '__pos', type: 'integer' },
          ]
        : []),
    ],
    rows,
  }
}

function metaView(t: IcebergTable, kind: string, name: string): View {
  const v = (cols: [string, string][], rows: Value[][]): View => ({
    name,
    columns: cols.map(([n, ty]) => ({ name: n, type: ty })),
    rows,
  })
  if (kind === 'snapshots')
    return v(
      [
        ['committed_at', 'varchar'],
        ['snapshot_id', 'bigint'],
        ['parent_id', 'bigint'],
        ['operation', 'varchar'],
        ['manifest_list', 'varchar'],
        ['summary', 'varchar'],
      ],
      t.snapshots.map((x) => [
        showTime(x.at),
        x.id,
        x.parent,
        x.operation,
        `hdfs://namenode:8020${t.location}/metadata/snap-${x.id}-1.avro`,
        `{${Object.entries(x.summary)
          .map(([k, val]) => `${k}=${val}`)
          .join(', ')}}`,
      ]),
    )
  if (kind === 'history') {
    const anc = ancestors(t)
    return v(
      [
        ['made_current_at', 'varchar'],
        ['snapshot_id', 'bigint'],
        ['parent_id', 'bigint'],
        ['is_current_ancestor', 'boolean'],
      ],
      t.history.map((h) => [
        showTime(h.at),
        h.id,
        t.snapshots.find((x) => x.id === h.id)?.parent ?? null,
        anc.has(h.id),
      ]),
    )
  }
  if (kind === 'files')
    return v(
      [
        ['content', 'integer'],
        ['file_path', 'varchar'],
        ['file_format', 'varchar'],
        ['partition', 'varchar'],
        ['record_count', 'bigint'],
        ['file_size_in_bytes', 'bigint'],
      ],
      (currentSnapshot(t)?.files ?? []).map((p) => {
        const f = t.files[p]!
        return [
          0,
          `hdfs://namenode:8020${p}`,
          'PARQUET',
          f.partition
            ? `{${Object.entries(f.partition)
                .map(([k, val]) => `${k}=${val}`)
                .join(', ')}}`
            : null,
          f.records,
          f.bytes,
        ]
      }),
    )
  throw new HiveError(
    `Table 'iceberg.${t.schema}.${t.name}$${kind}' does not exist ($snapshots · $history · $files)`,
    'missing',
  )
}

const TABLE_REF =
  /(\bfrom|\bjoin)\s+((?:"?[\w]+"?\.){0,2}"?[\w]+(?:\$\w+)?"?)(\s+for\s+(version|timestamp)\s+as\s+of\s+(timestamp\s+'[^']+'|'[^']+'|\d+))?/gi

/** A SELECT over Iceberg tables (any snapshot) on DuckDB. */
async function select(disk: Disk, s: HdfsState, c: Catalog, sql: string, schema: string | null) {
  const views: View[] = []
  let n = 0
  const text = sql.replace(TABLE_REF, (all, kw: string, name: string, travel?: string, kind?: string, at?: string) => {
    if (/^\(/.test(name)) return all
    const bare = name.replace(/"/g, '')
    if (views.some((v) => v.name === bare)) return all
    const meta = /\$(\w+)$/.exec(bare)
    const t = needTable(c, bare.replace(/\$\w+$/, ''), schema)
    const view = `v${n++}_${t.name}`
    if (meta) {
      if (travel) throw new HiveError('Metadata tables can not be read with FOR VERSION / FOR TIMESTAMP')
      views.push(metaView(t, meta[1]!.toLowerCase(), view))
    } else {
      let snap = currentSnapshot(t)
      if (travel) {
        const val = at!.replace(/^timestamp\s+/i, '').replace(/'/g, '')
        if (kind!.toLowerCase() === 'version') {
          snap = t.snapshots.find((x) => x.id === val) ?? null
          if (!snap) throw new HiveError(`Iceberg snapshot ID does not exists: ${val}`)
        } else {
          const ms = parseTime(val)
          if (ms === null)
            throw new HiveError(`Invalid timestamp '${val}' (예: TIMESTAMP '2026-03-06 03:00:00 Asia/Seoul')`)
          snap = snapshotAt(t, ms)
        }
      }
      views.push(viewOf(s, t, snap, view))
    }
    return `${kw} ${view}`
  })
  if (!views.length && /\bfrom\b/i.test(sql)) throw new HiveError('Iceberg 표가 없는 쿼리예요')
  return duck(disk, views, text)
}

// ── statements ────────────────────────────────────────────────────────────────────

function splitTop(text: string): string[] {
  const out: string[] = []
  let depth = 0
  let q = false
  let cur = ''
  for (const ch of text) {
    if (ch === "'") q = !q
    if (!q && ch === '(') depth++
    if (!q && ch === ')') depth--
    if (!q && depth === 0 && ch === ',') {
      out.push(cur.trim())
      cur = ''
    } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

function valuesRows(text: string): (string | null)[][] {
  const rows: (string | null)[][] = []
  for (const tuple of splitTop(text)) {
    const inner = /^\((.*)\)$/s.exec(tuple.trim())?.[1]
    if (inner === undefined) throw new HiveError(`line 1:1: mismatched input '${tuple.slice(0, 20)}'`, 'parse')
    rows.push(
      splitTop(inner).map((v) => {
        const x = v.trim()
        if (/^null$/i.test(x)) return null
        const m = /^(?:(?:date|timestamp)\s+)?'((?:[^']|'')*)'$/i.exec(x)
        return m ? m[1]!.replace(/''/g, "'") : x
      }),
    )
  }
  return rows
}

export const QUERY_LOG = '/var/lib/mc/iceberg/queries.json'
export interface IcebergQuery {
  sql: string
  ok: boolean
}
export async function readIcebergLog(disk: Disk): Promise<IcebergQuery[]> {
  try {
    return JSON.parse(await disk.readText(QUERY_LOG)) as IcebergQuery[]
  } catch {
    return []
  }
}

/** One Trino statement on the iceberg catalog; every statement is logged (missions read it). */
export async function runIceberg(
  disk: Disk,
  statement: string,
  schema: string | null = null,
  now = icebergNow(),
): Promise<HiveResult> {
  let ok = false
  try {
    const r = await statementOn(disk, statement, schema, now)
    ok = true
    return r
  } finally {
    const log = [...(await readIcebergLog(disk)), { sql: statement.trim(), ok }].slice(-200)
    await disk.mkdirp(QUERY_LOG.slice(0, QUERY_LOG.lastIndexOf('/')))
    await disk.writeText(QUERY_LOG, JSON.stringify(log))
  }
}

async function statementOn(
  disk: Disk,
  statement: string,
  schema: string | null = null,
  now = icebergNow(),
): Promise<HiveResult> {
  const sql = statement
    .replace(/--[^\n]*/g, ' ')
    .trim()
    .replace(/;+\s*$/, '')
  const c = await readCatalog(disk)
  const s = await readState(disk)
  const save = async () => {
    await saveState(disk, s)
    await saveCatalog(disk, c)
  }
  let m: RegExpExecArray | null

  if (/^show\s+schemas\b/i.test(sql))
    return table(
      ['Schema'],
      [...new Set(['information_schema', ...Object.values(c.tables).map((t) => t.schema)])].sort().map((x) => [x]),
    )
  if ((m = /^show\s+tables(?:\s+(?:from|in)\s+([\w.]+))?$/i.exec(sql))) {
    const sch = m[1]?.split('.').at(-1) ?? schema
    if (!sch) throw new HiveError('line 1:1: Schema must be specified when session schema is not set')
    return table(
      ['Table'],
      Object.values(c.tables)
        .filter((t) => t.schema === sch)
        .map((t) => [t.name])
        .sort(),
    )
  }
  if ((m = /^(?:describe|desc|show\s+columns\s+from)\s+([\w."]+)$/i.exec(sql))) {
    const t = needTable(c, m[1]!, schema)
    return table(
      ['Column', 'Type', 'Extra', 'Comment'],
      t.fields.map((f) => [f.name, f.type, '', '']),
    )
  }
  if ((m = /^show\s+create\s+table\s+([\w."]+)$/i.exec(sql))) {
    const t = needTable(c, m[1]!, schema)
    const part = t.partitionBy.length
      ? `,\n   partitioning = ARRAY[${t.partitionBy.map((p) => `'${p}'`).join(',')}]`
      : ''
    return table(
      ['Create Table'],
      [
        [
          `CREATE TABLE iceberg.${t.schema}.${t.name} (\n${t.fields.map((f) => `   ${f.name} ${f.type}`).join(',\n')}\n)\nWITH (\n   format = 'PARQUET',\n   format_version = 2,\n   location = 'hdfs://namenode:8020${t.location}'${part}\n)`,
        ],
      ],
    )
  }
  if ((m = /^create\s+schema\s+(if\s+not\s+exists\s+)?([\w.]+)$/i.exec(sql))) return done(['CREATE SCHEMA'])
  if (
    (m = /^create\s+table\s+(if\s+not\s+exists\s+)?([\w."]+)\s*\(([\s\S]*?)\)\s*(?:with\s*\(([\s\S]*)\))?$/i.exec(sql))
  ) {
    const key = keyOf(m[2]!, schema)
    if (c.tables[key]) {
      if (m[1]) return done(['CREATE TABLE'])
      throw new HiveError(`line 1:1: Table 'iceberg.${key}' already exists`)
    }
    const fields = splitTop(m[3]!).map((col, i) => {
      const [name, ...type] = col.trim().split(/\s+/)
      if (!name || !type.length) throw new HiveError(`line 1:1: 열 정의가 이상해요: ${col}`, 'parse')
      return { id: i + 1, name: name.toLowerCase(), type: normType(type.join(' ')) }
    })
    const partitionBy = [
      ...(/partitioning\s*=\s*array\s*\[([^\]]*)\]/i.exec(m[4] ?? '')?.[1] ?? '').matchAll(/'(\w+)'/g),
    ].map((x) => x[1]!.toLowerCase())
    for (const p of partitionBy)
      if (!fields.some((f) => f.name === p))
        throw new HiveError(`Unable to parse partitioning value: Cannot find source column: ${p}`)
    const [sch, name] = key.split('.') as [string, string]
    const t: IcebergTable = {
      schema: sch,
      name,
      location: `${WAREHOUSE}/${sch}.db/${name}`,
      fields,
      lastFieldId: fields.length,
      partitionBy,
      snapshots: [],
      current: null,
      history: [],
      metadataVersion: 0,
      files: {},
      nextFile: 0,
    }
    writeMetadata(s, t, now)
    c.tables[key] = t
    await save()
    return done(['CREATE TABLE'])
  }
  if ((m = /^drop\s+table\s+(if\s+exists\s+)?([\w."]+)$/i.exec(sql))) {
    const key = keyOf(m[2]!, schema)
    if (!c.tables[key]) {
      if (m[1]) return done(['DROP TABLE'])
      throw new HiveError(`line 1:1: Table 'iceberg.${key}' does not exist`, 'missing')
    }
    await forgetIcebergTable(disk, key)
    return done(['DROP TABLE'])
  }
  if ((m = /^insert\s+into\s+([\w."]+)(?:\s*\(([^)]*)\))?\s+([\s\S]+)$/i.exec(sql))) {
    const t = needTable(c, m[1]!, schema)
    const cols = m[2] ? m[2].split(',').map((x) => x.trim().toLowerCase()) : t.fields.map((f) => f.name)
    for (const col of cols)
      if (!t.fields.some((f) => f.name === col))
        throw new HiveError(`line 1:1: Insert column name does not exist in target table: ${col}`)
    const body = m[3]!.trim()
    let raw: (string | null)[][]
    if (/^values\b/i.test(body)) raw = valuesRows(body.replace(/^values\s*/i, ''))
    else if (/^(select|with)\b/i.test(body)) raw = (await select(disk, s, c, body, schema)).rows
    else throw new HiveError(`line 1:1: mismatched input '${body.split(/\s+/)[0]}'`, 'parse')
    if (raw.some((r) => r.length !== cols.length))
      throw new HiveError('line 1:1: Insert query has mismatched column types / count')
    const rows: Row[] = raw.map((r) =>
      Object.fromEntries(
        cols.map((col, i) => {
          const f = t.fields.find((x) => x.name === col)!
          return [f.id, cast(r[i] ?? null, f.type)]
        }),
      ),
    )
    if (!rows.length) return done(['INSERT: 0 rows'])
    const id = snapshotId(t)
    const files = writeRows(s, t, rows, id, now)
    commit(s, t, 'append', [...(currentSnapshot(t)?.files ?? []), ...files.map((f) => f.path)], now, id)
    await save()
    return done([`INSERT: ${rows.length} row${rows.length === 1 ? '' : 's'}`])
  }
  if ((m = /^delete\s+from\s+([\w."]+)(?:\s+where\s+([\s\S]+))?$/i.exec(sql))) {
    const t = needTable(c, m[1]!, schema)
    const cur = currentSnapshot(t)
    if (!cur) return done(['DELETE: 0 rows'])
    const view = viewOf(s, t, cur, `v0_${t.name}`, true)
    const hit = await duck(disk, [view], `SELECT __file, __pos FROM v0_${t.name}${m[2] ? ` WHERE ${m[2]}` : ''}`)
    if (!hit.rows.length) return done(['DELETE: 0 rows'])
    const gone = new Map<string, Set<number>>()
    for (const [f, p] of hit.rows) gone.set(f!, (gone.get(f!) ?? new Set()).add(Number(p)))
    const id = snapshotId(t)
    const keep: string[] = []
    for (const f of cur.files) {
      const drop = gone.get(f)
      if (!drop) keep.push(f)
      else {
        const left = readFile(s, f).filter((_, i) => !drop.has(i))
        if (left.length) keep.push(writeFile(s, t, left, t.files[f]!.partition, id, now).path)
      }
    }
    commit(s, t, 'delete', keep, now, id)
    await save()
    return done([`DELETE: ${hit.rows.length} row${hit.rows.length === 1 ? '' : 's'}`])
  }
  if ((m = /^alter\s+table\s+([\w."]+)\s+add\s+column\s+(if\s+not\s+exists\s+)?(\w+)\s+([\w()]+)$/i.exec(sql))) {
    const t = needTable(c, m[1]!, schema)
    const name = m[3]!.toLowerCase()
    if (t.fields.some((f) => f.name === name)) {
      if (m[2]) return done(['ADD COLUMN'])
      throw new HiveError(`line 1:1: Column '${name}' already exists`)
    }
    t.fields.push({ id: ++t.lastFieldId, name, type: normType(m[4]!) })
    writeMetadata(s, t, now)
    await save()
    return done(['ADD COLUMN'])
  }
  if ((m = /^alter\s+table\s+([\w."]+)\s+rename\s+column\s+(\w+)\s+to\s+(\w+)$/i.exec(sql))) {
    const t = needTable(c, m[1]!, schema)
    const f = t.fields.find((x) => x.name === m![2]!.toLowerCase())
    if (!f) throw new HiveError(`line 1:1: Column '${m[2]}' does not exist`)
    if (t.fields.some((x) => x.name === m![3]!.toLowerCase()))
      throw new HiveError(`line 1:1: Column '${m[3]}' already exists`)
    if (t.partitionBy.includes(f.name))
      t.partitionBy = t.partitionBy.map((p) => (p === f.name ? m![3]!.toLowerCase() : p))
    f.name = m[3]!.toLowerCase()
    writeMetadata(s, t, now)
    await save()
    return done(['RENAME COLUMN'])
  }
  if ((m = /^alter\s+table\s+([\w."]+)\s+drop\s+column\s+(\w+)$/i.exec(sql))) {
    const t = needTable(c, m[1]!, schema)
    const name = m[2]!.toLowerCase()
    if (!t.fields.some((x) => x.name === name)) throw new HiveError(`line 1:1: Column '${name}' does not exist`)
    if (t.partitionBy.includes(name)) throw new HiveError(`Cannot drop partition field: ${name}`)
    t.fields = t.fields.filter((x) => x.name !== name)
    writeMetadata(s, t, now)
    await save()
    return done(['DROP COLUMN'])
  }
  const rollback =
    /^call\s+(?:iceberg\.)?system\.rollback_to_snapshot\s*\(\s*'(\w+)'\s*,\s*'(\w+)'\s*,\s*(\d+)\s*\)$/i.exec(sql) ??
    (() => {
      const x = /^alter\s+table\s+([\w."]+)\s+execute\s+rollback_to_snapshot\s*\(\s*(\d+)\s*\)$/i.exec(sql)
      if (!x) return null
      const [sch, name] = keyOf(x[1]!, schema).split('.')
      return [x[0], sch, name, x[2]] as unknown as RegExpExecArray
    })()
  if (rollback) {
    const t = needTable(c, `${rollback[1]}.${rollback[2]}`, schema)
    const id = rollback[3]!
    if (!t.snapshots.some((x) => x.id === id)) throw new HiveError(`Cannot roll back to unknown snapshot id: ${id}`)
    if (!ancestors(t).has(id))
      throw new HiveError(`Cannot roll back to snapshot, not an ancestor of the current state: ${id}`)
    t.current = id
    const at = Math.max(now, (t.history.at(-1)?.at ?? 0) + 1000)
    t.history.push({ at, id })
    writeMetadata(s, t, at)
    await save()
    return done(['CALL'])
  }
  if (
    (m =
      /^alter\s+table\s+([\w."]+)\s+execute\s+optimize(?:\s*\(\s*file_size_threshold\s*=>\s*'(\d+)(MB|kB|GB)'\s*\))?$/i.exec(
        sql,
      ))
  ) {
    const t = needTable(c, m[1]!, schema)
    const cur = currentSnapshot(t)
    if (!cur) return done(['ALTER TABLE EXECUTE'])
    // Without a threshold every file of a partition with several is merged (this HDFS counts 1 byte of text as 1MB).
    const limit = m[2] ? Number(m[2]) * { MB: 1, kB: 1 / 1024, GB: 1024 }[m[3] ?? 'MB']! * 1024 * 1024 : Infinity
    const small = cur.files.filter((f) => t.files[f]!.bytes < limit)
    const byPart = new Map<string, string[]>()
    for (const f of small) {
      const k = JSON.stringify(t.files[f]!.partition)
      byPart.set(k, [...(byPart.get(k) ?? []), f])
    }
    const merge = [...byPart.values()].filter((fs) => fs.length > 1)
    if (!merge.length) return done(['ALTER TABLE EXECUTE'])
    const id = snapshotId(t)
    const out = new Set(cur.files)
    for (const fs of merge) {
      const rows = fs.flatMap((f) => readFile(s, f))
      for (const f of fs) out.delete(f)
      out.add(writeFile(s, t, rows, t.files[fs[0]!]!.partition, id, now).path)
    }
    commit(s, t, 'replace', [...out], now, id)
    await save()
    return done(['ALTER TABLE EXECUTE'])
  }
  if (
    (m =
      /^alter\s+table\s+([\w."]+)\s+execute\s+expire_snapshots(?:\s*\(\s*retention_threshold\s*=>\s*'(\d+(?:\.\d+)?)(d|h|m|s)'\s*\))?$/i.exec(
        sql,
      ))
  ) {
    const t = needTable(c, m[1]!, schema)
    const unit = { d: 86400_000, h: 3600_000, m: 60_000, s: 1000 }[(m[3] ?? 'd') as 'd']!
    const keepMs = Number(m[2] ?? MIN_RETENTION_DAYS) * unit
    if (keepMs < MIN_RETENTION_DAYS * 86400_000)
      throw new HiveError(
        `Retention specified (${(keepMs / 86400_000).toFixed(2)}d) is shorter than the minimum retention configured in the system (${MIN_RETENTION_DAYS}.00d). Minimum retention can be changed with iceberg.expire_snapshots.min-retention configuration property or iceberg.expire_snapshots_min_retention session property`,
      )
    const cutoff = now - keepMs
    const kept = t.snapshots.filter((x) => x.id === t.current || x.at >= cutoff)
    if (kept.length === t.snapshots.length) return done(['ALTER TABLE EXECUTE'])
    t.snapshots = kept
    t.history = t.history.filter((h) => kept.some((x) => x.id === h.id))
    const needed = new Set(kept.flatMap((x) => x.files))
    for (const p of Object.keys(t.files))
      if (!needed.has(p)) {
        if (s.files[p]) removePath(s, p)
        delete t.files[p]
      }
    writeMetadata(s, t, now)
    await save()
    return done(['ALTER TABLE EXECUTE'])
  }
  if (/^(select|with)\b/i.test(sql)) {
    const r = await select(disk, s, c, sql, schema)
    return table(
      r.columns.map((x) => x.name),
      r.rows,
      r.numeric,
    )
  }
  if (/^update\b/i.test(sql))
    throw new HiveError('이 연습의 Iceberg 는 UPDATE 를 지원하지 않아요. DELETE 와 INSERT 로 해요')
  throw new HiveError(`line 1:1: mismatched input '${sql.split(/\s+/)[0] ?? ''}'`, 'parse')
}

// ── practice data ─────────────────────────────────────────────────────────────────

/** Make a table with history: each batch is one commit (an append of rows, or a delete), at a time. */
export async function seedIcebergTable(
  disk: Disk,
  def: { schema: string; name: string; columns: [string, string][]; partitionBy?: string[] },
  batches: { at: number; rows?: Value[][]; deleteWhere?: (r: Record<string, Value>) => boolean }[],
) {
  const key = `${def.schema}.${def.name}`
  await forgetIcebergTable(disk, key)
  const first = batches[0]?.at ?? icebergNow()
  await statementOn(
    disk,
    `CREATE TABLE iceberg.${key} (${def.columns.map(([n, ty]) => `${n} ${ty}`).join(', ')})${
      def.partitionBy?.length ? ` WITH (partitioning = ARRAY[${def.partitionBy.map((p) => `'${p}'`).join(', ')}])` : ''
    }`,
    null,
    first - 60_000,
  )
  const c = await readCatalog(disk)
  const s = await readState(disk)
  const t = c.tables[key]!
  for (const b of batches) {
    const id = snapshotId(t)
    if (b.rows) {
      const rows = b.rows.map((r) => Object.fromEntries(t.fields.map((f, i) => [f.id, r[i] ?? null])) as Row)
      const files = writeRows(s, t, rows, id, b.at)
      commit(s, t, 'append', [...(currentSnapshot(t)?.files ?? []), ...files.map((f) => f.path)], b.at, id)
    } else if (b.deleteWhere) {
      const cur = currentSnapshot(t)!
      const keep: string[] = []
      for (const f of cur.files) {
        const rows = readFile(s, f)
        const left = rows.filter(
          (r) => !b.deleteWhere!(Object.fromEntries(t.fields.map((x) => [x.name, r[x.id] ?? null]))),
        )
        if (left.length === rows.length) keep.push(f)
        else if (left.length) keep.push(writeFile(s, t, left, t.files[f]!.partition, id, b.at).path)
      }
      commit(s, t, 'delete', keep, b.at, id)
    }
  }
  await saveState(disk, s)
  await saveCatalog(disk, c)
}

/** The rows of a table's current snapshot, by column name (for missions). */
export async function currentRows(disk: Disk, key: string): Promise<Record<string, Value>[]> {
  const t = (await readCatalog(disk)).tables[key]
  if (!t) return []
  const s = await readState(disk)
  return (currentSnapshot(t)?.files ?? []).flatMap((f) =>
    readFile(s, f).map((r) => Object.fromEntries(t.fields.map((x) => [x.name, r[x.id] ?? null]))),
  )
}

/** Whether a snapshot is the current one or one of its parents. */
export const isCurrentAncestor = (t: IcebergTable, id: string) => ancestors(t).has(id)
