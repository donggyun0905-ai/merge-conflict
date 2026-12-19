import { withKafka } from '../kafka/engine'
import { encode, fromJson, parseSchema, wireValue } from '../registry/avro'
import { isError, readRegistry, register, saveRegistry } from '../registry/engine'
import type { Db } from '../sql/db'
import type { Disk } from '../terminal/fs'

/**
 * Change data capture (docs/GAPS_PLAN.md G-6c): Kafka Connect (3.8) with the Debezium PostgreSQL
 * connector (2.7) on the company database. Creating a connector puts a row trigger on each table it
 * watches; the trigger writes every change to `_cdc.log` (a stand-in for the WAL and its replication
 * slot), and `pumpCdc` turns new log rows into Debezium change events on Kafka topics
 * `<topic.prefix>.<schema>.<table>`: `op` c / u / d (r for the first snapshot), `before`, `after`,
 * `source`. As in Debezium, an UPDATE's `before` is null and a DELETE's holds only the key unless
 * the table has REPLICA IDENTITY FULL; timestamps are microseconds; numeric follows
 * decimal.handling.mode. With the Avro converter the value goes through the Schema Registry.
 * The REST API answers curl at http://connect:8083 and the Kafka UI's Kafka Connect page.
 */

export const CONNECT_STATE = '/var/lib/mc/connect/state.json'
export const CONNECT_HOSTS = ['connect', 'kafka-connect', 'connect.dativus.internal']
export const CONNECT_PORT = 8083
export const CONNECT_URL = `http://connect:${CONNECT_PORT}`
export const DEBEZIUM_CLASS = 'io.debezium.connector.postgresql.PostgresConnector'
export const AVRO_CONVERTER = 'io.confluent.connect.avro.AvroConverter'
const VERSION = '2.7.3.Final'
const WORKER = 'connect-1:8083'
/** What the connector may connect to (the company PostgreSQL). */
export const DB_HOSTS = ['db-01', 'db-01.dativus.internal', 'localhost', '127.0.0.1']
export const DB_NAME = 'postgres'

export type ConnectorState = 'RUNNING' | 'PAUSED' | 'FAILED'

export interface Connector {
  config: Record<string, string>
  state: ConnectorState
  /** Why it failed (the task's stack trace, as GET /status shows it). */
  trace?: string
  /** The last `_cdc.log` position turned into events (the replication slot's confirmed LSN). */
  lsn: number
  created: number
}

export interface ConnectState {
  connectors: Record<string, Connector>
}

export async function readConnect(disk: Disk): Promise<ConnectState> {
  try {
    return JSON.parse(await disk.readText(CONNECT_STATE)) as ConnectState
  } catch {
    return { connectors: {} }
  }
}

export async function saveConnect(disk: Disk, s: ConnectState) {
  await disk.mkdirp(CONNECT_STATE.slice(0, CONNECT_STATE.lastIndexOf('/')))
  await disk.writeText(CONNECT_STATE, JSON.stringify(s))
}

// ─── the database side ──────────────────────────────────────────────────────────────────

const CAPTURE = `
CREATE SCHEMA IF NOT EXISTS _cdc;
CREATE TABLE IF NOT EXISTS _cdc.log (
  lsn bigserial PRIMARY KEY, schema_name text, table_name text, op text, before jsonb, after jsonb
);
CREATE OR REPLACE FUNCTION _cdc.capture() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO _cdc.log (schema_name, table_name, op, before, after) VALUES (
    TG_TABLE_SCHEMA, TG_TABLE_NAME,
    CASE TG_OP WHEN 'INSERT' THEN 'c' WHEN 'UPDATE' THEN 'u' ELSE 'd' END,
    CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END,
    CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END);
  RETURN NULL;
END $$;
`

const ident = (s: string) => `"${s.replace(/"/g, '""')}"`

/** Tables a connector watches: table.include.list (regexes on schema.table), else every public table. */
async function watchedTables(db: Db, config: Record<string, string>): Promise<{ schema: string; table: string }[]> {
  const all = await db.query<{ schema: string; table: string }>(
    `SELECT table_schema AS schema, table_name AS "table" FROM information_schema.tables
     WHERE table_type = 'BASE TABLE' AND table_schema NOT IN ('pg_catalog', 'information_schema', '_cdc')
     ORDER BY 1, 2`,
  )
  const list = config['table.include.list']
  if (!list) return all.filter((t) => t.schema === 'public')
  const res = list.split(',').map((p) => new RegExp(`^(?:${p.trim()})$`))
  return all.filter((t) => res.some((r) => r.test(`${t.schema}.${t.table}`)))
}

interface Column {
  name: string
  type: string
  scale: number | null
  nullable: boolean
}
interface TableInfo {
  columns: Column[]
  keys: string[]
  /** REPLICA IDENTITY FULL: updates and deletes carry the whole old row. */
  full: boolean
}

/** column.exclude.list (regexes on schema.table.column): those columns never leave the database. */
async function infoFor(db: Db, config: Record<string, string>, t: { schema: string; table: string }) {
  const info = await tableInfo(db, t.schema, t.table)
  const list = config['column.exclude.list']
  if (!list) return info
  const res = list.split(',').map((p) => new RegExp(`^(?:${p.trim()})$`))
  return { ...info, columns: info.columns.filter((c) => !res.some((r) => r.test(`${t.schema}.${t.table}.${c.name}`))) }
}

async function tableInfo(db: Db, schema: string, table: string): Promise<TableInfo> {
  const columns = (
    await db.query<{ name: string; type: string; scale: number | null; nullable: string }>(
      `SELECT column_name AS name, data_type AS type, numeric_scale AS scale, is_nullable AS nullable
       FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2 ORDER BY ordinal_position`,
      [schema, table],
    )
  ).map((c) => ({ ...c, nullable: c.nullable === 'YES' }))
  const keys = (
    await db.query<{ name: string }>(
      `SELECT a.attname AS name FROM pg_index i
       JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY (i.indkey)
       WHERE i.indrelid = ($1 || '.' || $2)::regclass AND i.indisprimary`,
      [ident(schema), ident(table)],
    )
  ).map((k) => k.name)
  const [rel] = await db.query<{ r: string }>(
    `SELECT relreplident AS r FROM pg_class WHERE oid = ($1 || '.' || $2)::regclass`,
    [ident(schema), ident(table)],
  )
  return { columns, keys, full: rel?.r === 'f' }
}

/** Put the capture trigger on the connector's tables. */
async function installCapture(db: Db, tables: { schema: string; table: string }[]) {
  await db.exec(CAPTURE)
  for (const t of tables) {
    const name = `${ident(t.schema)}.${ident(t.table)}`
    await db.exec(
      `DROP TRIGGER IF EXISTS _cdc_capture ON ${name};
       CREATE TRIGGER _cdc_capture AFTER INSERT OR UPDATE OR DELETE ON ${name} FOR EACH ROW EXECUTE FUNCTION _cdc.capture();`,
    )
  }
}

const lastLsn = async (db: Db) =>
  Number((await db.query<{ n: string | null }>('SELECT max(lsn)::text AS n FROM _cdc.log'))[0]?.n ?? 0)

// ─── events ─────────────────────────────────────────────────────────────────────────────

/** Debezium's value for one column (JSON converter, schemas off). */
function columnValue(c: Column, v: unknown, mode: string): unknown {
  if (v === null || v === undefined) return null
  if (c.type.startsWith('timestamp'))
    return Date.parse(`${String(v).replace(' ', 'T')}${/Z|[+-]\d\d:?\d\d$/.test(String(v)) ? '' : 'Z'}`) * 1000
  if (c.type === 'date') return Math.round(Date.parse(`${v}T00:00:00Z`) / 86_400_000)
  if (c.type === 'numeric') {
    if (mode === 'double') return Number(v)
    if (mode === 'string') return String(v)
    return preciseDecimal(String(v), c.scale ?? 0)
  }
  return v
}

/** decimal.handling.mode=precise: the unscaled value's big-endian two's complement bytes, base64. */
export function preciseDecimal(text: string, scale: number): string {
  const [whole, frac = ''] = text.replace(/^-/, '').split('.')
  let n = BigInt(`${whole}${frac.padEnd(scale, '0').slice(0, scale)}` || '0')
  if (text.startsWith('-')) n = -n
  const bytes: number[] = []
  let x = n
  do {
    bytes.unshift(Number(BigInt.asUintN(8, x)))
    x >>= 8n
  } while (!((x === 0n && (bytes[0]! & 0x80) === 0) || (x === -1n && (bytes[0]! & 0x80) !== 0)))
  return btoa(String.fromCharCode(...bytes))
}

function rowValue(info: TableInfo, row: Record<string, unknown> | null, mode: string, keysOnly = false) {
  if (!row) return null
  return Object.fromEntries(
    info.columns.map((c) => [
      c.name,
      keysOnly && !info.keys.includes(c.name) ? null : columnValue(c, row[c.name], mode),
    ]),
  )
}

interface ChangeEvent {
  key: string | null
  value: Record<string, unknown>
}

function event(
  prefix: string,
  t: { schema: string; table: string },
  info: TableInfo,
  op: 'r' | 'c' | 'u' | 'd',
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
  lsn: number,
  snapshot: string,
  mode: string,
  now: number,
): ChangeEvent {
  const keyRow = after ?? before
  const key =
    info.keys.length && keyRow ? JSON.stringify(Object.fromEntries(info.keys.map((k) => [k, keyRow[k]]))) : null
  return {
    key,
    value: {
      before:
        op === 'u' && !info.full
          ? null
          : op === 'd'
            ? rowValue(info, before, mode, !info.full)
            : rowValue(info, before, mode),
      after: rowValue(info, after, mode),
      source: {
        version: VERSION,
        connector: 'postgresql',
        name: prefix,
        ts_ms: now,
        snapshot,
        db: DB_NAME,
        schema: t.schema,
        table: t.table,
        lsn,
      },
      op,
      ts_ms: now,
    },
  }
}

const topicOf = (prefix: string, t: { schema: string; table: string }) => `${prefix}.${t.schema}.${t.table}`

// ─── Avro converter ─────────────────────────────────────────────────────────────────────

function avroType(c: Column, mode: string): string {
  if (c.type === 'integer' || c.type === 'smallint') return 'int'
  if (c.type === 'bigint' || c.type.startsWith('timestamp')) return 'long'
  if (c.type === 'date') return 'int'
  if (c.type === 'boolean') return 'boolean'
  if (c.type === 'real' || c.type === 'double precision') return 'double'
  if (c.type === 'numeric') return mode === 'double' ? 'double' : mode === 'string' ? 'string' : 'bytes'
  return 'string'
}

function envelopeSchema(prefix: string, t: { schema: string; table: string }, info: TableInfo, mode: string) {
  const ns = topicOf(prefix, t)
  const value = {
    type: 'record',
    name: 'Value',
    fields: info.columns.map((c) =>
      c.nullable
        ? { name: c.name, type: ['null', avroType(c, mode)], default: null }
        : { name: c.name, type: avroType(c, mode) },
    ),
  }
  return {
    type: 'record',
    name: 'Envelope',
    namespace: ns,
    fields: [
      { name: 'before', type: ['null', value], default: null },
      { name: 'after', type: ['null', 'Value'], default: null },
      {
        name: 'source',
        type: {
          type: 'record',
          name: 'Source',
          namespace: 'io.debezium.connector.postgresql',
          fields: ['version', 'connector', 'name', 'ts_ms', 'snapshot', 'db', 'schema', 'table', 'lsn'].map((n) => ({
            name: n,
            type: n === 'ts_ms' || n === 'lsn' ? 'long' : 'string',
          })),
        },
      },
      { name: 'op', type: 'string' },
      { name: 'ts_ms', type: ['null', 'long'], default: null },
    ],
  }
}

/** An event's value in Avro's JSON encoding (unions wrapped), for `fromJson`. */
function avroJson(ns: string, info: TableInfo, mode: string, v: Record<string, unknown>) {
  const row = (r: unknown) => {
    if (!r) return null
    const o = r as Record<string, unknown>
    return {
      [`${ns}.Value`]: Object.fromEntries(
        info.columns.map((c) => [
          c.name,
          c.nullable && o[c.name] !== null ? { [avroType(c, mode)]: o[c.name] } : o[c.name],
        ]),
      ),
    }
  }
  return { ...v, before: row(v.before), after: row(v.after), ts_ms: { long: v.ts_ms } }
}

// ─── the connector at work ──────────────────────────────────────────────────────────────

/** What one connector run produced, by topic. */
type Batch = Map<string, ChangeEvent[]>

/** Serialise and send the events; Avro goes through the registry (a 409 fails the task). */
async function deliver(disk: Disk, c: Connector, prefix: string, batch: Batch, infos: Map<string, TableInfo>) {
  const avro = c.config['value.converter'] === AVRO_CONVERTER
  const mode = c.config['decimal.handling.mode'] ?? 'precise'
  const out = new Map<string, { key: string | null; value: string }[]>()
  if (avro) {
    const reg = await readRegistry(disk)
    for (const [topic, events] of batch) {
      const info = infos.get(topic)!
      const [schema, table] = topic.slice(prefix.length + 1).split('.') as [string, string]
      const text = JSON.stringify(envelopeSchema(prefix, { schema, table }, info, mode))
      const r = register(reg, `${topic}-value`, text)
      if (isError(r)) {
        c.state = 'FAILED'
        c.trace = `org.apache.kafka.connect.errors.DataException: Failed to serialize Avro data from topic ${topic} :\n\tat io.confluent.connect.avro.AvroConverter.fromConnectData(AvroConverter.java:107)\nCaused by: io.confluent.kafka.schemaregistry.client.rest.exceptions.RestClientException: ${r.message}; error code: ${r.error_code}`
        await saveRegistry(disk, reg)
        return false
      }
      const parsed = parseSchema(text)
      out.set(
        topic,
        events.map((e) => ({
          key: e.key,
          value: wireValue(r.id, encode(parsed, fromJson(parsed, avroJson(topic, info, mode, e.value)))),
        })),
      )
    }
    await saveRegistry(disk, reg)
  } else {
    for (const [topic, events] of batch)
      out.set(
        topic,
        events.map((e) => ({ key: e.key, value: JSON.stringify(e.value) })),
      )
  }
  await withKafka(disk, (k) => {
    for (const [topic, recs] of out) {
      if (!k.d.topics[topic]) k.createTopic(topic, 1, 3)
      if (recs.length) k.produce(topic, recs)
    }
  })
  return true
}

/** The first snapshot: every row of every watched table as op r. */
async function snapshot(disk: Disk, db: Db, c: Connector, now: number) {
  const prefix = c.config['topic.prefix']!
  const mode = c.config['decimal.handling.mode'] ?? 'precise'
  const tables = await watchedTables(db, c.config)
  await installCapture(db, tables)
  c.lsn = await lastLsn(db)
  const batch: Batch = new Map()
  const infos = new Map<string, TableInfo>()
  const all: [string, ChangeEvent][] = []
  for (const t of tables) {
    const info = await infoFor(db, c.config, t)
    const topic = topicOf(prefix, t)
    infos.set(topic, info)
    batch.set(topic, [])
    if ((c.config['snapshot.mode'] ?? 'initial') !== 'initial') continue
    const order = info.keys.length ? ` ORDER BY ${info.keys.map(ident).join(', ')}` : ''
    const rows = await db.query<{ j: Record<string, unknown> }>(
      `SELECT to_jsonb(t) AS j FROM ${ident(t.schema)}.${ident(t.table)} t${order}`,
    )
    for (const r of rows) all.push([topic, event(prefix, t, info, 'r', null, r.j, c.lsn, 'true', mode, now)])
  }
  for (const [i, [topic, e]] of all.entries()) {
    if (i === all.length - 1) (e.value.source as Record<string, unknown>).snapshot = 'last'
    batch.get(topic)!.push(e)
  }
  return deliver(disk, c, prefix, batch, infos)
}

/** New `_cdc.log` rows → change events for every running connector. Cheap when there is none. */
export async function pumpCdc(ws: { disk: Disk; db: Db }, now = Date.now()) {
  const s = await readConnect(ws.disk)
  const running = Object.values(s.connectors).filter((c) => c.state === 'RUNNING')
  if (!running.length) return
  for (const c of running) {
    const prefix = c.config['topic.prefix']!
    const mode = c.config['decimal.handling.mode'] ?? 'precise'
    const tables = await watchedTables(ws.db, c.config)
    const names = new Set(tables.map((t) => `${t.schema}.${t.table}`))
    const rows = await ws.db.query<{
      lsn: string
      schema_name: string
      table_name: string
      op: 'c' | 'u' | 'd'
      before: Record<string, unknown> | null
      after: Record<string, unknown> | null
    }>(
      'SELECT lsn::text AS lsn, schema_name, table_name, op, before, after FROM _cdc.log WHERE lsn > $1 ORDER BY lsn',
      [c.lsn],
    )
    if (!rows.length) continue
    const batch: Batch = new Map()
    const infos = new Map<string, TableInfo>()
    for (const r of rows) {
      const t = { schema: r.schema_name, table: r.table_name }
      if (!names.has(`${t.schema}.${t.table}`)) continue
      const topic = topicOf(prefix, t)
      if (!infos.has(topic)) infos.set(topic, await infoFor(ws.db, c.config, t))
      const list = batch.get(topic) ?? []
      list.push(event(prefix, t, infos.get(topic)!, r.op, r.before, r.after, Number(r.lsn), 'false', mode, now))
      batch.set(topic, list)
    }
    if (await deliver(ws.disk, c, prefix, batch, infos)) c.lsn = Number(rows.at(-1)!.lsn)
  }
  await saveConnect(ws.disk, s)
}

// ─── REST API ───────────────────────────────────────────────────────────────────────────

export interface ConnectReply {
  status: number
  headers: [string, string][]
  body: string
  ms: number
}

/** Kafka Connect's config check: the errors, worded like the real 400. */
export function configErrors(config: Record<string, string>): string[] {
  const errors: string[] = []
  const cls = config['connector.class']
  if (!cls) return ['Missing required configuration "connector.class" which has no default value.']
  if (cls !== DEBEZIUM_CLASS && cls !== 'PostgresConnector')
    return [
      `Failed to find any class that implements Connector and which name matches ${cls}, available connectors are: PluginDesc{klass=class ${DEBEZIUM_CLASS}, name='${DEBEZIUM_CLASS}', version='${VERSION}', type=source}`,
    ]
  for (const k of ['database.hostname', 'database.user', 'database.dbname', 'topic.prefix'])
    if (!config[k]) errors.push(`The '${k}' value is invalid: A value is required`)
  if (config['database.hostname'] && !DB_HOSTS.includes(config['database.hostname']))
    errors.push(
      `The 'database.hostname' value is invalid: Unable to connect: The connection attempt failed. (${config['database.hostname']}: 알 수 없는 호스트, 회사 DB 는 db-01)`,
    )
  if (config['database.dbname'] && config['database.dbname'] !== DB_NAME)
    errors.push(`The 'database.dbname' value is invalid: FATAL: database "${config['database.dbname']}" does not exist`)
  if (config['database.port'] && config['database.port'] !== '5432')
    errors.push(
      `The 'database.port' value is invalid: Connection to ${config['database.hostname']}:${config['database.port']} refused.`,
    )
  const snap = config['snapshot.mode']
  if (snap && !['initial', 'no_data', 'never'].includes(snap))
    errors.push(
      `The 'snapshot.mode' value is invalid: Value must be one of initial, no_data, never (그 밖의 모드는 이 연습용 Debezium 에 없어요)`,
    )
  const dec = config['decimal.handling.mode']
  if (dec && !['precise', 'double', 'string'].includes(dec))
    errors.push(`The 'decimal.handling.mode' value is invalid: Value must be one of precise, double, string`)
  const conv = config['value.converter']
  if (conv && conv !== AVRO_CONVERTER && conv !== 'org.apache.kafka.connect.json.JsonConverter')
    errors.push(`The 'value.converter' value is invalid: Class ${conv} could not be found.`)
  if (conv === AVRO_CONVERTER && !config['value.converter.schema.registry.url'])
    errors.push(`Missing required configuration "value.converter.schema.registry.url" which has no default value.`)
  try {
    for (const p of (config['table.include.list'] ?? '').split(',')) new RegExp(p.trim())
  } catch {
    errors.push(
      `The 'table.include.list' value is invalid: A comma-separated list of valid regular expressions is expected`,
    )
  }
  return errors
}

const statusOf = (name: string, c: Connector) => ({
  name,
  connector: { state: c.state === 'FAILED' ? 'RUNNING' : c.state, worker_id: WORKER },
  tasks: [{ id: 0, state: c.state, worker_id: WORKER, ...(c.trace ? { trace: c.trace } : {}) }],
  type: 'source',
})
const infoOf = (name: string, c: Connector) => ({
  name,
  config: { ...c.config, name },
  tasks: [{ connector: name, task: 0 }],
  type: 'source',
})

/** The REST API (caller has checked host and port). Needs the database to install capture and snapshot. */
export async function connectApi(
  disk: Disk,
  db: Db | undefined,
  req: { method: string; path: string; query: URLSearchParams; headers: Record<string, string>; body: string },
  now = Date.now(),
): Promise<ConnectReply> {
  const s = await readConnect(disk)
  const out = (status: number, body?: unknown): ConnectReply => ({
    status,
    headers: [['Content-Type', 'application/json']],
    body: body === undefined ? '' : JSON.stringify(body),
    ms: 8,
  })
  const err = (status: number, message: string) => out(status, { error_code: status, message })
  const parts = req.path.replace(/\/+$/, '').split('/').filter(Boolean).map(decodeURIComponent)
  const { method } = req
  let payload: Record<string, unknown> = {}
  if (method === 'POST' || method === 'PUT') {
    if (req.body && !/^application\/json\b/i.test(req.headers['content-type'] ?? ''))
      return err(415, 'HTTP 415 Unsupported Media Type')
    try {
      payload = req.body ? (JSON.parse(req.body) as Record<string, unknown>) : {}
    } catch (e) {
      return err(500, `Unexpected character: ${(e as Error).message}`)
    }
  }
  const [top, name, sub] = parts
  if (!top)
    return out(200, { version: '3.8.0', commit: '771b9576b00ecf5b', kafka_cluster_id: 'MkU3OEVBNTcwNTJENDM2Qk' })
  if (top === 'connector-plugins')
    return out(200, [
      { class: DEBEZIUM_CLASS, type: 'source', version: VERSION },
      { class: 'org.apache.kafka.connect.mirror.MirrorSourceConnector', type: 'source', version: '3.8.0' },
    ])
  if (top !== 'connectors') return err(404, 'HTTP 404 Not Found')
  const notFound = () => err(404, `Connector ${name} not found`)
  const strings = (o: unknown) =>
    Object.fromEntries(Object.entries((o ?? {}) as Record<string, unknown>).map(([k, v]) => [k, String(v)]))

  /** Create or replace a connector: check the config, install capture, take the snapshot. */
  const start = async (n: string, config: Record<string, string>, existing?: Connector) => {
    const errors = configErrors(config)
    if (errors.length)
      return err(
        400,
        `Connector configuration is invalid and contains the following ${errors.length} error(s):\n${errors.join('\n')}\nYou can also find the above list of errors at the endpoint \`/connector-plugins/{connectorType}/config/validate\``,
      )
    if (!db) return err(500, '이 PC 에서는 회사 DB 에 연결할 수 없어요')
    const c: Connector = existing
      ? { ...existing, config, state: 'RUNNING', trace: undefined }
      : { config, state: 'RUNNING', lsn: 0, created: now }
    s.connectors[n] = c
    if (!existing) await snapshot(disk, db, c, now)
    else await installCapture(db, await watchedTables(db, config))
    await saveConnect(disk, s)
    return null
  }

  if (!name) {
    if (method === 'GET') {
      const expand = req.query.getAll('expand')
      if (!expand.length) return out(200, Object.keys(s.connectors).sort())
      return out(
        200,
        Object.fromEntries(
          Object.entries(s.connectors).map(([n, c]) => [
            n,
            {
              ...(expand.includes('status') ? { status: statusOf(n, c) } : {}),
              ...(expand.includes('info') ? { info: infoOf(n, c) } : {}),
            },
          ]),
        ),
      )
    }
    if (method !== 'POST') return err(405, 'HTTP 405 Method Not Allowed')
    const n = typeof payload.name === 'string' ? payload.name : ''
    if (!n) return err(400, 'Connector name is required')
    if (s.connectors[n]) return err(409, `Connector ${n} already exists`)
    if (!payload.config || typeof payload.config !== 'object') return err(400, 'Connector config is required')
    const fail = await start(n, strings(payload.config))
    if (fail) return fail
    return out(201, infoOf(n, s.connectors[n]!))
  }
  const c = s.connectors[name]
  if (!sub) {
    if (method === 'GET') return c ? out(200, infoOf(name, c)) : notFound()
    if (method === 'DELETE') {
      if (!c) return notFound()
      delete s.connectors[name]
      await saveConnect(disk, s)
      return out(204)
    }
    return err(405, 'HTTP 405 Method Not Allowed')
  }
  if (sub === 'config') {
    if (method === 'GET') return c ? out(200, { ...c.config, name }) : notFound()
    if (method !== 'PUT') return err(405, 'HTTP 405 Method Not Allowed')
    const config = strings(payload)
    delete config.name
    const fail = await start(name, config, c)
    if (fail) return fail
    return out(c ? 200 : 201, infoOf(name, s.connectors[name]!))
  }
  if (!c) return notFound()
  if (sub === 'status' && method === 'GET') return out(200, statusOf(name, c))
  if (sub === 'tasks' && method === 'GET')
    return out(200, [{ id: { connector: name, task: 0 }, config: { ...c.config } }])
  if ((sub === 'pause' || sub === 'resume') && method === 'PUT') {
    if (c.state !== 'FAILED') c.state = sub === 'pause' ? 'PAUSED' : 'RUNNING'
    await saveConnect(disk, s)
    return out(202)
  }
  if (sub === 'restart' && method === 'POST') {
    c.state = 'RUNNING'
    delete c.trace
    await saveConnect(disk, s)
    return out(204)
  }
  return err(404, 'HTTP 404 Not Found')
}
