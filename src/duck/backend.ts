/**
 * The real DuckDB, compiled to WebAssembly (duckdb-wasm). The browser loads it from the CDN the
 * first time analysis SQL is used (it is tens of MB, so never part of the first screen);
 * tests run the same engine from node_modules.
 */

/** One column of a result, with the type name the duckdb CLI prints. */
export interface DuckColumn {
  name: string
  type: string
}
export interface DuckResult {
  columns: DuckColumn[]
  /** Values already shown as text (null stays null). */
  rows: (string | null)[][]
  /** Numbers (and other right-aligned types) per column. */
  numeric: boolean[]
}

export interface DuckConn {
  query(sql: string): Promise<DuckResult>
  close(): Promise<void>
}

/** What the game needs of the engine: connections, and files it reads and writes. */
export interface DuckBackend {
  version: string
  connect(): Promise<DuckConn>
  putFile(name: string, bytes: Uint8Array): Promise<void>
  takeFile(name: string): Promise<Uint8Array>
  dropFile(name: string): Promise<void>
}

// ---- Arrow results as text, the way the duckdb CLI prints them ----

interface ArrowType {
  typeId: number
  toString(): string
  scale?: number
  precision?: number
  children?: { type: ArrowType }[]
}
interface ArrowTable {
  numRows: number
  schema: { fields: { name: string; type: ArrowType }[] }
  getChildAt(i: number): { get(r: number): unknown } | null
}

/** The duckdb type name for an Arrow type (the CLI prints these under the column names). */
export function typeName(t: ArrowType): string {
  const s = String(t)
  if (s === 'Utf8' || s === 'LargeUtf8') return 'varchar'
  if (s === 'Bool') return 'boolean'
  if (s === 'Float64') return 'double'
  if (s === 'Float32') return 'float'
  if (s === 'Binary') return 'blob'
  if (s.startsWith('Date')) return 'date'
  if (s.startsWith('Timestamp')) return 'timestamp'
  if (s.startsWith('Time')) return 'time'
  if (s.startsWith('Interval')) return 'interval'
  if (s.startsWith('Struct')) return 'struct'
  const int = /^(U?)Int(8|16|32|64)$/.exec(s)
  if (int) return `${int[1] ? 'u' : ''}int${int[2]}`
  const dec = /^Decimal\[(\d+)e/.exec(s)
  if (dec) return t.scale === 0 && dec[1] === '38' ? 'int128' : `decimal(${dec[1]},${t.scale ?? 0})`
  if (s.startsWith('List')) return `${t.children?.[0] ? typeName(t.children[0].type) : 'varchar'}[]`
  return s.toLowerCase()
}

const pad2 = (n: number) => String(n).padStart(2, '0')

function isoDate(ms: number): string {
  const d = new Date(ms)
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`
}

function isoTime(ms: number): string {
  const d = new Date(ms)
  const frac = d.getUTCMilliseconds() ? `.${String(d.getUTCMilliseconds()).padStart(3, '0')}` : ''
  return `${pad2(d.getUTCHours())}:${pad2(d.getUTCMinutes())}:${pad2(d.getUTCSeconds())}${frac}`
}

/** An unscaled decimal (digits) with its scale put back: 1234, 2 → 12.34. */
function scaled(digits: string, scale: number): string {
  if (!scale) return digits
  const neg = digits.startsWith('-')
  const d = (neg ? digits.slice(1) : digits).padStart(scale + 1, '0')
  return `${neg ? '-' : ''}${d.slice(0, -scale)}.${d.slice(-scale)}`
}

/** One value as the CLI shows it. */
export function show(v: unknown, t: ArrowType): string | null {
  if (v === null || v === undefined) return null
  const name = typeName(t)
  if (name === 'date') return isoDate(Number(v))
  if (name === 'timestamp') return `${isoDate(Number(v))} ${isoTime(Number(v))}`
  if (name === 'time') return isoTime(Number(BigInt(v as bigint) / 1000n))
  if (name.startsWith('decimal') || name === 'int128') return scaled(String(v), t.scale ?? 0)
  if (name === 'double' || name === 'float') {
    const n = Number(v)
    return Number.isInteger(n) && Math.abs(n) < 1e15 ? `${n}.0` : String(n)
  }
  if (name.endsWith('[]')) {
    const child = t.children?.[0]?.type
    const items = [...(v as Iterable<unknown>)].map((x) => (child ? show(x, child) : String(x)) ?? 'NULL')
    return `[${items.join(', ')}]`
  }
  if (v instanceof Uint8Array) return new TextDecoder().decode(v)
  if (typeof v === 'object') return JSON.stringify(v, (_, x: unknown) => (typeof x === 'bigint' ? Number(x) : x))
  return String(v)
}

const RIGHT = /^(u?int\d+|int128|double|float|decimal.*)$/

export function fromArrow(table: ArrowTable): DuckResult {
  const fields = table.schema.fields
  const columns = fields.map((f) => ({ name: f.name, type: typeName(f.type) }))
  const vectors = fields.map((_, i) => table.getChildAt(i))
  const rows: (string | null)[][] = []
  for (let r = 0; r < table.numRows; r++) rows.push(fields.map((f, i) => show(vectors[i]?.get(r), f.type)))
  return { columns, rows, numeric: columns.map((c) => RIGHT.test(c.type)) }
}

// ---- loading ----

/** The duckdb-wasm release (also the CDN path). */
export const DUCKDB_WASM = '1.33.1-dev57.0'

let loading: Promise<DuckBackend> | null = null
let loaded = false

/** True once the engine is ready (the first load downloads it). */
export const duckLoaded = () => loaded

/** The engine, loaded once. */
export function duckBackend(): Promise<DuckBackend> {
  loading ??= (typeof Worker === 'undefined' ? inNode() : inBrowser()).then(
    (b) => ((loaded = true), b),
    (e: unknown) => {
      loading = null
      throw e
    },
  )
  return loading
}

/** Browser: a Web Worker running the build that suits this browser, from jsDelivr. */
async function inBrowser(): Promise<DuckBackend> {
  const duckdb = await import('@duckdb/duckdb-wasm')
  const bundle = await duckdb.selectBundle(duckdb.getJsDelivrBundles())
  // A worker script from another origin has to be started through a same-origin blob.
  const url = URL.createObjectURL(
    new Blob([`importScripts(${JSON.stringify(bundle.mainWorker)});`], { type: 'text/javascript' }),
  )
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), new Worker(url))
  await db.instantiate(bundle.mainModule, bundle.pthreadWorker)
  URL.revokeObjectURL(url)
  const version = await db.getVersion()
  return {
    version,
    async connect() {
      const c = await db.connect()
      return {
        query: async (sql) => fromArrow((await c.query(sql)) as unknown as ArrowTable),
        close: () => c.close(),
      }
    },
    putFile: (name, bytes) => db.registerFileBuffer(name, bytes),
    takeFile: (name) => db.copyFileToBuffer(name),
    dropFile: async (name) => void (await db.dropFile(name)),
  }
}

/** Tests (Node): the same engine, run in place from node_modules. */
async function inNode(): Promise<DuckBackend> {
  const spec = '@duckdb/duckdb-wasm/blocking'
  const duckdb = (await import(/* @vite-ignore */ spec)) as typeof import('@duckdb/duckdb-wasm/blocking')
  const { createRequire } = await import(/* @vite-ignore */ 'node:module')
  const req = (createRequire as (u: string) => NodeJS.Require)(import.meta.url)
  const dist = req.resolve('@duckdb/duckdb-wasm/dist/duckdb-eh.wasm').replace(/duckdb-eh\.wasm$/, '')
  const db = await duckdb.createDuckDB(
    {
      mvp: { mainModule: `${dist}duckdb-mvp.wasm`, mainWorker: '' },
      eh: { mainModule: `${dist}duckdb-eh.wasm`, mainWorker: '' },
    },
    new duckdb.VoidLogger(),
    duckdb.NODE_RUNTIME,
  )
  await db.instantiate()
  return {
    version: db.getVersion(),
    async connect() {
      const c = db.connect()
      return {
        query: async (sql) => fromArrow(c.query(sql) as unknown as ArrowTable),
        close: async () => c.close(),
      }
    },
    putFile: async (name, bytes) => db.registerFileBuffer(name, bytes),
    takeFile: async (name) => db.copyFileToBuffer(name),
    dropFile: async (name) => db.dropFile(name),
  }
}
