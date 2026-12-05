/** BSON-ish values for the Mongo shell: ObjectId, copies, saving as Extended JSON, and mongosh's printing. */

export class ObjectId {
  readonly hex: string
  constructor(hex: string) {
    if (!/^[0-9a-f]{24}$/i.test(hex)) throw new MongoError('BSONError', 'input must be a 24 character hex string')
    this.hex = hex.toLowerCase()
  }
  /** mingo compares custom types by their string form. */
  toString() {
    return this.hex
  }
  toJSON() {
    return { $oid: this.hex }
  }
  getTimestamp() {
    return new Date(parseInt(this.hex.slice(0, 8), 16) * 1000)
  }
}

/** An error as mongosh prints it: `MongoServerError: …`, `SyntaxError: …`. */
export class MongoError extends Error {
  readonly kind: string
  constructor(kind: string, message: string) {
    super(message)
    this.kind = kind
  }
}

export type Doc = Record<string, unknown>

export const isPlainObject = (v: unknown): v is Doc =>
  typeof v === 'object' &&
  v !== null &&
  !Array.isArray(v) &&
  !(v instanceof ObjectId) &&
  !(v instanceof Date) &&
  !(v instanceof RegExp)

/** A deep copy that keeps ObjectId, Date and RegExp. */
export function clone<T>(v: T): T {
  if (Array.isArray(v)) return v.map(clone) as T
  if (v instanceof Date) return new Date(v.getTime()) as T
  if (v instanceof ObjectId || v instanceof RegExp) return v
  if (isPlainObject(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) as T
  return v
}

/** To Extended JSON (what is saved on disk). */
export function toEjson(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(toEjson)
  if (v instanceof ObjectId) return { $oid: v.hex }
  if (v instanceof Date) return { $date: v.toISOString() }
  if (v instanceof RegExp) return { $regex: v.source, $options: v.flags }
  if (isPlainObject(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toEjson(x)]))
  return v
}

export function fromEjson(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(fromEjson)
  if (isPlainObject(v)) {
    const keys = Object.keys(v)
    if (keys.length === 1 && typeof v.$oid === 'string') return new ObjectId(v.$oid)
    if (keys.length === 1 && typeof v.$date === 'string') return new Date(v.$date)
    if (keys.length === 2 && typeof v.$regex === 'string') return new RegExp(v.$regex, String(v.$options ?? ''))
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, fromEjson(x)]))
  }
  return v
}

/** The same value, as mongosh / Mongo compare them (for unique indexes and distinct). */
export function keyOf(v: unknown): string {
  return JSON.stringify(toEjson(v === undefined ? null : v))
}

const IDENT = /^[A-Za-z_$][\w$]*$/

function quote(s: string): string {
  return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n')}'`
}

/** One value on one line, as Node's util.inspect would write it. */
function flat(v: unknown): string {
  if (v === null) return 'null'
  if (v === undefined) return 'undefined'
  if (typeof v === 'string') return quote(v)
  if (typeof v === 'number') return Object.is(v, -0) ? '-0' : String(v)
  if (typeof v === 'boolean') return String(v)
  if (v instanceof ObjectId) return `ObjectId('${v.hex}')`
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? 'Invalid Date' : `ISODate('${v.toISOString()}')`
  if (v instanceof RegExp) return String(v)
  if (Array.isArray(v)) return v.length ? `[ ${v.map(flat).join(', ')} ]` : '[]'
  if (isPlainObject(v)) {
    const entries = Object.entries(v)
    if (!entries.length) return '{}'
    return `{ ${entries.map(([k, x]) => `${IDENT.test(k) ? k : quote(k)}: ${flat(x)}`).join(', ')} }`
  }
  return String(v)
}

/**
 * Print a value like mongosh: on one line when it fits in 72 characters,
 * else one entry per line, two spaces deeper each level.
 */
export function inspect(v: unknown, indent = 0, lead = 0): string {
  const one = flat(v)
  if (one.length + indent + lead <= 72 || (!Array.isArray(v) && !isPlainObject(v))) return one
  const pad = ' '.repeat(indent + 2)
  const end = ' '.repeat(indent)
  if (Array.isArray(v)) return `[\n${v.map((x) => pad + inspect(x, indent + 2)).join(',\n')}\n${end}]`
  const entries = Object.entries(v as Doc)
  return `{\n${entries
    .map(([k, x]) => {
      const key = IDENT.test(k) ? k : quote(k)
      return `${pad}${key}: ${inspect(x, indent + 2, key.length + 2)}`
    })
    .join(',\n')}\n${end}}`
}

/** Bytes a document takes, roughly like BSON (for show dbs / stats). */
export function bsonSize(v: unknown): number {
  if (v === null || v === undefined) return 1
  if (typeof v === 'string') return 5 + new TextEncoder().encode(v).length
  if (typeof v === 'number') return 8
  if (typeof v === 'boolean') return 1
  if (v instanceof ObjectId) return 12
  if (v instanceof Date) return 8
  if (v instanceof RegExp) return v.source.length + v.flags.length + 2
  if (Array.isArray(v)) return 5 + v.reduce((n: number, x, i) => n + 2 + String(i).length + bsonSize(x), 0)
  return 5 + Object.entries(v as Doc).reduce((n, [k, x]) => n + 2 + k.length + bsonSize(x), 0)
}

/** A value on one line (the mongosh command a GUI action stands for). */
export const inspectLine = (v: unknown): string => flat(v)
