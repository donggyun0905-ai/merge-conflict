/**
 * A small Avro (1.11): schemas (.avsc JSON), schema compatibility the way Confluent Schema Registry
 * checks it, the JSON encoding kafka-avro-console-producer reads, the binary encoding on the wire
 * (magic byte 0 + 4-byte schema id + body), and reading old data with a newer schema (resolution).
 * Not here: fixed, logical types (read as their base type), recursive types, aliases on types.
 */

export type Primitive = 'null' | 'boolean' | 'int' | 'long' | 'float' | 'double' | 'bytes' | 'string'
export const PRIMITIVES: Primitive[] = ['null', 'boolean', 'int', 'long', 'float', 'double', 'bytes', 'string']

export interface Field {
  name: string
  type: Schema
  default?: unknown
  aliases?: string[]
}
export interface RecordSchema {
  type: 'record'
  name: string
  fields: Field[]
}
export interface EnumSchema {
  type: 'enum'
  name: string
  symbols: string[]
  default?: string
}
export interface ArraySchema {
  type: 'array'
  items: Schema
}
export interface MapSchema {
  type: 'map'
  values: Schema
}
export type Schema = Primitive | RecordSchema | EnumSchema | ArraySchema | MapSchema | Schema[]

/** What Avro's parser throws (org.apache.avro.SchemaParseException). */
export class SchemaError extends Error {}
/** What reading or writing a value against a schema throws (org.apache.avro.AvroTypeException). */
export class AvroTypeError extends Error {}

// ─── parsing ──────────────────────────────────────────────────────────────────────────────

const isPrimitive = (v: unknown): v is Primitive => typeof v === 'string' && (PRIMITIVES as string[]).includes(v)
const shortName = (n: string) => n.slice(n.lastIndexOf('.') + 1)

/** Parse an .avsc text. Throws SchemaError with Avro's own wording. */
export function parseSchema(text: string): Schema {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch (e) {
    throw new SchemaError(
      `org.apache.avro.SchemaParseException: com.fasterxml.jackson.core.JsonParseException: ${(e as Error).message}`,
    )
  }
  return norm(json, new Map(), '')
}

function norm(j: unknown, names: Map<string, Schema>, ns: string): Schema {
  if (typeof j === 'string') {
    if (isPrimitive(j)) return j
    const named = names.get(j) ?? names.get(ns ? `${ns}.${j}` : j)
    if (named) return named
    throw new SchemaError(`org.apache.avro.SchemaParseException: Undefined name: "${j}"`)
  }
  if (Array.isArray(j)) {
    const branches = j.map((b) => norm(b, names, ns))
    const seen = new Set<string>()
    for (const b of branches) {
      if (Array.isArray(b))
        throw new SchemaError(`org.apache.avro.AvroRuntimeException: Nested union: ${JSON.stringify(j)}`)
      const key = typeName(b)
      if (seen.has(key)) throw new SchemaError(`org.apache.avro.AvroRuntimeException: Duplicate in union:${key}`)
      seen.add(key)
    }
    return branches
  }
  if (!j || typeof j !== 'object')
    throw new SchemaError(`org.apache.avro.SchemaParseException: No type: ${JSON.stringify(j)}`)
  const o = j as Record<string, unknown>
  const t = o.type
  if (t === undefined) throw new SchemaError(`org.apache.avro.SchemaParseException: No type: ${JSON.stringify(j)}`)
  if (typeof t !== 'string') return norm(t, names, ns)
  if (isPrimitive(t)) return t
  if (t === 'array') {
    if (o.items === undefined)
      throw new SchemaError(`org.apache.avro.SchemaParseException: Array has no items type: ${JSON.stringify(j)}`)
    return { type: 'array', items: norm(o.items, names, ns) }
  }
  if (t === 'map') {
    if (o.values === undefined)
      throw new SchemaError(`org.apache.avro.SchemaParseException: Map has no values type: ${JSON.stringify(j)}`)
    return { type: 'map', values: norm(o.values, names, ns) }
  }
  if (t === 'record' || t === 'enum') {
    if (typeof o.name !== 'string' || !o.name)
      throw new SchemaError(`org.apache.avro.SchemaParseException: No name in schema: ${JSON.stringify(j)}`)
    if (!/^[A-Za-z_][A-Za-z0-9_.]*$/.test(o.name))
      throw new SchemaError(`org.apache.avro.SchemaParseException: Illegal initial character: ${o.name}`)
    const space = o.name.includes('.')
      ? o.name.slice(0, o.name.lastIndexOf('.'))
      : typeof o.namespace === 'string'
        ? o.namespace
        : ns
    const full = space ? `${space}.${shortName(o.name)}` : o.name
    if (names.has(full)) throw new SchemaError(`org.apache.avro.SchemaParseException: Can't redefine: ${full}`)
    if (t === 'enum') {
      if (!Array.isArray(o.symbols) || !o.symbols.every((s) => typeof s === 'string'))
        throw new SchemaError(`org.apache.avro.SchemaParseException: Enum has no symbols: ${JSON.stringify(j)}`)
      const e: EnumSchema = { type: 'enum', name: full, symbols: o.symbols as string[] }
      if (typeof o.default === 'string') e.default = o.default
      names.set(full, e)
      return e
    }
    if (!Array.isArray(o.fields))
      throw new SchemaError(`org.apache.avro.SchemaParseException: Record has no fields: ${JSON.stringify(j)}`)
    const rec: RecordSchema = { type: 'record', name: full, fields: [] }
    names.set(full, rec)
    const seen = new Set<string>()
    for (const f of o.fields as Record<string, unknown>[]) {
      if (!f || typeof f.name !== 'string')
        throw new SchemaError(`org.apache.avro.SchemaParseException: No field name: ${JSON.stringify(f)}`)
      if (f.type === undefined)
        throw new SchemaError(`org.apache.avro.SchemaParseException: No field type: ${JSON.stringify(f)}`)
      if (seen.has(f.name))
        throw new SchemaError(`org.apache.avro.SchemaParseException: Duplicate field ${f.name} in record ${full}`)
      seen.add(f.name)
      const type = norm(f.type, names, space)
      const field: Field = { name: f.name, type }
      if ('default' in f) {
        if (!validDefault(type, f.default))
          throw new SchemaError(
            `org.apache.avro.AvroTypeException: Invalid default for field ${f.name}: ${JSON.stringify(f.default)} not a ${JSON.stringify(f.type)}`,
          )
        field.default = f.default
      }
      if (Array.isArray(f.aliases)) field.aliases = f.aliases.filter((a): a is string => typeof a === 'string')
      rec.fields.push(field)
    }
    return rec
  }
  if (t === 'fixed') throw new SchemaError('fixed 타입은 이 연습용 Avro 에서 지원하지 않아요 (bytes 를 써요)')
  const named = names.get(t)
  if (named) return named
  throw new SchemaError(`org.apache.avro.SchemaParseException: Undefined name: "${t}"`)
}

/** A default must be a JSON value of the field's type (for a union: of its first branch). */
function validDefault(s: Schema, v: unknown): boolean {
  if (Array.isArray(s)) return validDefault(s[0]!, v)
  if (typeof s === 'string') {
    if (s === 'null') return v === null
    if (s === 'boolean') return typeof v === 'boolean'
    if (s === 'int') return Number.isInteger(v) && Math.abs(v as number) <= 2 ** 31
    if (s === 'long') return Number.isInteger(v)
    if (s === 'float' || s === 'double') return typeof v === 'number'
    return typeof v === 'string'
  }
  if (s.type === 'enum') return typeof v === 'string' && s.symbols.includes(v)
  if (s.type === 'array') return Array.isArray(v) && v.every((x) => validDefault(s.items, x))
  if (s.type === 'map')
    return !!v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((x) => validDefault(s.values, x))
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  const o = v as Record<string, unknown>
  return s.fields.every((f) => (f.name in o ? validDefault(f.type, o[f.name]) : f.default !== undefined))
}

/** The name a union branch goes by in the JSON encoding ("string", "com.dativus.Device"). */
export function typeName(s: Schema): string {
  if (Array.isArray(s)) return 'union'
  if (typeof s === 'string') return s
  if (s.type === 'record' || s.type === 'enum') return s.name
  return s.type
}

// ─── compatibility ─────────────────────────────────────────────────────────────────────────

export type Level =
  'NONE' | 'BACKWARD' | 'BACKWARD_TRANSITIVE' | 'FORWARD' | 'FORWARD_TRANSITIVE' | 'FULL' | 'FULL_TRANSITIVE'
export const LEVELS: Level[] = [
  'NONE',
  'BACKWARD',
  'BACKWARD_TRANSITIVE',
  'FORWARD',
  'FORWARD_TRANSITIVE',
  'FULL',
  'FULL_TRANSITIVE',
]

export interface Issue {
  errorType: string
  description: string
  additionalInfo: string
}

const PROMOTE: Record<string, string[]> = {
  int: ['long', 'float', 'double'],
  long: ['float', 'double'],
  float: ['double'],
  string: ['bytes'],
  bytes: ['string'],
}
const upper = (s: Schema) =>
  Array.isArray(s) ? 'UNION' : typeof s === 'string' ? s.toUpperCase() : s.type.toUpperCase()

/**
 * Can data written with `w` be read with `r`? The issues, worded like Confluent's checker.
 * `newReads`: the reader is the new schema (BACKWARD); false when the old one reads new data (FORWARD).
 */
export function canRead(r: Schema, w: Schema, newReads = true, path = ''): Issue[] {
  const [rs, ws] = newReads ? ['new', 'old'] : ['old', 'new']
  if (Array.isArray(w)) return w.flatMap((b) => canRead(r, b, newReads, path))
  if (Array.isArray(r)) {
    if (r.some((b) => canRead(b, w, newReads, path).length === 0)) return []
    return [
      {
        errorType: 'MISSING_UNION_BRANCH',
        description: `The ${rs} schema is missing a type inside a union field at path '${path || '/'}' in the ${ws} schema`,
        additionalInfo: `reader union lacking writer type: ${upper(w)}`,
      },
    ]
  }
  const mismatch = (): Issue[] => [
    {
      errorType: 'TYPE_MISMATCH',
      description: `The type (path '${path || '/'}') of a field in the ${rs} schema does not match with the ${ws} schema`,
      additionalInfo: `reader type: ${upper(r)} not compatible with writer type: ${upper(w)}`,
    },
  ]
  if (typeof w === 'string' || typeof r === 'string') {
    if (r === w || (typeof w === 'string' && typeof r === 'string' && PROMOTE[w]?.includes(r))) return []
    return mismatch()
  }
  if (r.type !== w.type) return mismatch()
  if (r.type === 'array') return canRead(r.items, (w as ArraySchema).items, newReads, `${path}/items`)
  if (r.type === 'map') return canRead(r.values, (w as MapSchema).values, newReads, `${path}/values`)
  const named = w as RecordSchema | EnumSchema
  if (shortName(r.name) !== shortName(named.name))
    return [
      {
        errorType: 'NAME_MISMATCH',
        description: `The name of the schema has changed (path '${path || '/'}/name')`,
        additionalInfo: `expected: ${named.name}`,
      },
    ]
  if (r.type === 'enum') {
    const missing = (named as EnumSchema).symbols.filter((s) => !r.symbols.includes(s))
    if (!missing.length || r.default !== undefined) return []
    return [
      {
        errorType: 'MISSING_ENUM_SYMBOLS',
        description: `The ${rs} schema is missing enum symbols '[${missing.join(', ')}]' at path '${path}/symbols' in the ${ws} schema`,
        additionalInfo: `[${missing.join(', ')}]`,
      },
    ]
  }
  const wr = named as RecordSchema
  return r.fields.flatMap((f, i) => {
    const wf = writerField(wr, f)
    if (wf) return canRead(f.type, wf.type, newReads, `${path}/fields/${i}/type`)
    if (f.default !== undefined) return []
    return [
      {
        errorType: 'READER_FIELD_MISSING_DEFAULT_VALUE',
        description: `The field '${f.name}' at path '${path}/fields/${i}' in the ${rs} schema has no default value and is missing in the ${ws} schema`,
        additionalInfo: f.name,
      },
    ]
  })
}

const writerField = (w: RecordSchema, f: Field) =>
  w.fields.find((x) => x.name === f.name) ?? w.fields.find((x) => f.aliases?.includes(x.name))

/** Check `next` against the subject's versions (oldest first) at a level: the first failing version's issues. */
export function compatIssues(
  next: Schema,
  versions: Schema[],
  level: Level,
): { version: number; issues: Issue[] } | null {
  if (level === 'NONE' || !versions.length) return null
  const transitive = level.endsWith('_TRANSITIVE')
  const base = level.replace('_TRANSITIVE', '')
  const against = transitive
    ? versions.map((s, i) => [s, i] as const)
    : [[versions.at(-1)!, versions.length - 1] as const]
  for (const [old, i] of [...against].reverse()) {
    const issues: Issue[] = []
    if (base === 'BACKWARD' || base === 'FULL') issues.push(...canRead(next, old, true))
    if (base === 'FORWARD' || base === 'FULL') issues.push(...canRead(old, next, false))
    if (issues.length) return { version: i + 1, issues }
  }
  return null
}

/** Confluent's way of printing an issue in error messages. */
export const issueText = (i: Issue) =>
  `{errorType:'${i.errorType}', description:'${i.description}', additionalInfo:'${i.additionalInfo}'}`

// ─── values ───────────────────────────────────────────────────────────────────────────────

/** A value in memory: a union value remembers its branch. */
export type Datum = null | boolean | number | string | Datum[] | { [k: string]: Datum } | UnionValue
export interface UnionValue {
  branch: number
  value: Datum
}
const isUnion = (d: unknown): d is UnionValue =>
  !!d && typeof d === 'object' && !Array.isArray(d) && 'branch' in d && 'value' in d && Object.keys(d).length === 2

function token(j: unknown) {
  if (j === null) return 'VALUE_NULL'
  if (typeof j === 'string') return 'VALUE_STRING'
  if (typeof j === 'number') return Number.isInteger(j) ? 'VALUE_NUMBER_INT' : 'VALUE_NUMBER_FLOAT'
  if (typeof j === 'boolean') return j ? 'VALUE_TRUE' : 'VALUE_FALSE'
  return Array.isArray(j) ? 'START_ARRAY' : 'START_OBJECT'
}

/** Avro's JSON encoding → a value (what kafka-avro-console-producer does with each line). */
export function fromJson(s: Schema, j: unknown): Datum {
  if (Array.isArray(s)) {
    if (j === null) {
      const i = s.indexOf('null')
      if (i >= 0) return { branch: i, value: null }
    }
    if (!j || typeof j !== 'object' || Array.isArray(j))
      throw new AvroTypeError(`Expected start-union. Got ${token(j)}`)
    const keys = Object.keys(j)
    const i = s.findIndex(
      (b) =>
        typeName(b) === keys[0] ||
        (typeof b !== 'string' && !Array.isArray(b) && 'name' in b && shortName(b.name) === keys[0]),
    )
    if (keys.length !== 1 || i < 0) throw new AvroTypeError(`Unknown union branch ${keys[0] ?? ''}`)
    return { branch: i, value: fromJson(s[i]!, (j as Record<string, unknown>)[keys[0]!]) }
  }
  const expect = (ok: boolean, what: string) => {
    if (!ok) throw new AvroTypeError(`Expected ${what}. Got ${token(j)}`)
  }
  if (typeof s === 'string') {
    if (s === 'null') return (expect(j === null, 'null'), null)
    if (s === 'boolean') return (expect(typeof j === 'boolean', 'boolean'), j as boolean)
    if (s === 'int' || s === 'long') {
      expect(Number.isInteger(j), s)
      if (s === 'int' && Math.abs(j as number) > 2 ** 31)
        throw new AvroTypeError(`Numeric value (${j}) out of range of int`)
      return j as number
    }
    if (s === 'float' || s === 'double') return (expect(typeof j === 'number', s), j as number)
    return (expect(typeof j === 'string', s), j as string)
  }
  if (s.type === 'enum') {
    expect(typeof j === 'string', 'fixed')
    if (!s.symbols.includes(j as string)) throw new AvroTypeError(`Unknown symbol in enum ${j}`)
    return j as string
  }
  if (s.type === 'array')
    return (expect(Array.isArray(j), 'start-array'), (j as unknown[]).map((x) => fromJson(s.items, x)))
  expect(!!j && typeof j === 'object' && !Array.isArray(j), s.type === 'map' ? 'start-map' : 'record-start')
  const o = j as Record<string, unknown>
  if (s.type === 'map') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fromJson(s.values, v)]))
  const out: Record<string, Datum> = {}
  for (const f of s.fields) {
    if (!(f.name in o)) throw new AvroTypeError(`Expected field name not found: ${f.name}`)
    out[f.name] = fromJson(f.type, o[f.name])
  }
  return out
}

/** A value → Avro's JSON encoding (what kafka-avro-console-consumer prints). */
export function toJson(s: Schema, d: Datum): unknown {
  if (Array.isArray(s)) {
    const u = d as UnionValue
    const b = s[u.branch]!
    return b === 'null' ? null : { [typeName(b)]: toJson(b, u.value) }
  }
  if (typeof s === 'string' || s.type === 'enum') return d
  if (s.type === 'array') return (d as Datum[]).map((x) => toJson(s.items, x))
  const o = d as Record<string, Datum>
  if (s.type === 'map') return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, toJson(s.values, v)]))
  return Object.fromEntries(s.fields.map((f) => [f.name, toJson(f.type, o[f.name]!)]))
}

/** A field default (plain JSON, a union's in its first branch) as a value. */
export function fromDefault(s: Schema, v: unknown): Datum {
  if (Array.isArray(s)) return { branch: 0, value: fromDefault(s[0]!, v) }
  if (typeof s === 'string' || s.type === 'enum') return v as Datum
  if (s.type === 'array') return (v as unknown[]).map((x) => fromDefault(s.items, x))
  const o = v as Record<string, unknown>
  if (s.type === 'map') return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, fromDefault(s.values, x)]))
  return Object.fromEntries(s.fields.map((f) => [f.name, fromDefault(f.type, f.name in o ? o[f.name] : f.default)]))
}

/** Read data written with `w` as `r` (Avro schema resolution): fields only the reader has get their defaults. */
export function resolve(w: Schema, r: Schema, d: Datum): Datum {
  if (Array.isArray(w)) {
    const u = d as UnionValue
    return resolve(w[u.branch]!, r, u.value)
  }
  if (Array.isArray(r)) {
    const i = r.findIndex((b) => canRead(b, w).length === 0)
    if (i < 0) throw new AvroTypeError(`Found ${typeName(w)}, expecting ${JSON.stringify(r.map(typeName))}`)
    return { branch: i, value: resolve(w, r[i]!, d) }
  }
  if (typeof r === 'string' || typeof w === 'string') {
    if (canRead(r, w).length) throw new AvroTypeError(`Found ${typeName(w)}, expecting ${typeName(r)}`)
    return d
  }
  if (r.type === 'array') return (d as Datum[]).map((x) => resolve((w as ArraySchema).items, r.items, x))
  if (r.type === 'map')
    return Object.fromEntries(
      Object.entries(d as Record<string, Datum>).map(([k, x]) => [k, resolve((w as MapSchema).values, r.values, x)]),
    )
  if (r.type === 'enum') {
    if (r.symbols.includes(d as string)) return d
    if (r.default !== undefined) return r.default
    throw new AvroTypeError(`No match for ${d}`)
  }
  const wr = w as RecordSchema
  const o = d as Record<string, Datum>
  const out: Record<string, Datum> = {}
  for (const f of r.fields) {
    const wf = writerField(wr, f)
    if (wf) out[f.name] = resolve(wf.type, f.type, o[wf.name]!)
    else if (f.default !== undefined) out[f.name] = fromDefault(f.type, f.default)
    else throw new AvroTypeError(`Found ${wr.name}, expecting ${r.name}, missing required field ${f.name}`)
  }
  return out
}

// ─── binary ───────────────────────────────────────────────────────────────────────────────

function writeLong(out: number[], n: number) {
  let z = n >= 0 ? n * 2 : -n * 2 - 1
  while (z >= 128) {
    out.push((z % 128) | 128)
    z = Math.floor(z / 128)
  }
  out.push(z)
}

/** A value → Avro binary. */
export function encode(s: Schema, d: Datum, out: number[] = []): number[] {
  if (Array.isArray(s)) {
    const u = d as UnionValue
    writeLong(out, u.branch)
    return encode(s[u.branch]!, u.value, out)
  }
  if (typeof s === 'string') {
    if (s === 'null') return out
    if (s === 'boolean') out.push(d ? 1 : 0)
    else if (s === 'int' || s === 'long') writeLong(out, d as number)
    else if (s === 'float' || s === 'double') {
      const buf = new DataView(new ArrayBuffer(s === 'float' ? 4 : 8))
      if (s === 'float') buf.setFloat32(0, d as number, true)
      else buf.setFloat64(0, d as number, true)
      out.push(...new Uint8Array(buf.buffer))
    } else {
      const bytes = new TextEncoder().encode(d as string)
      writeLong(out, bytes.length)
      out.push(...bytes)
    }
    return out
  }
  if (s.type === 'enum') return (writeLong(out, s.symbols.indexOf(d as string)), out)
  if (s.type === 'array') {
    const items = d as Datum[]
    if (items.length) writeLong(out, items.length)
    for (const x of items) encode(s.items, x, out)
    out.push(0)
    return out
  }
  const o = d as Record<string, Datum>
  if (s.type === 'map') {
    const entries = Object.entries(o)
    if (entries.length) writeLong(out, entries.length)
    for (const [k, v] of entries) {
      encode('string', k, out)
      encode(s.values, v, out)
    }
    out.push(0)
    return out
  }
  for (const f of s.fields) encode(f.type, o[f.name]!, out)
  return out
}

/** Avro binary → a value. Throws on bytes that run out. */
export function decode(s: Schema, bytes: Uint8Array, at = { pos: 0 }): Datum {
  const byte = () => {
    if (at.pos >= bytes.length) throw new AvroTypeError('java.io.EOFException')
    return bytes[at.pos++]!
  }
  const long = () => {
    let z = 0
    let mul = 1
    for (;;) {
      const b = byte()
      z += (b & 127) * mul
      if (b < 128) break
      mul *= 128
    }
    return z % 2 === 0 ? z / 2 : -(z + 1) / 2
  }
  if (Array.isArray(s)) {
    const i = long()
    if (i < 0 || i >= s.length) throw new AvroTypeError(`Unexpected union branch ${i}`)
    return { branch: i, value: decode(s[i]!, bytes, at) }
  }
  if (typeof s === 'string') {
    if (s === 'null') return null
    if (s === 'boolean') return byte() === 1
    if (s === 'int' || s === 'long') return long()
    if (s === 'float' || s === 'double') {
      const n = s === 'float' ? 4 : 8
      if (at.pos + n > bytes.length) throw new AvroTypeError('java.io.EOFException')
      const view = new DataView(bytes.buffer, bytes.byteOffset + at.pos, n)
      at.pos += n
      return s === 'float' ? Math.fround(view.getFloat32(0, true)) : view.getFloat64(0, true)
    }
    const n = long()
    if (n < 0 || at.pos + n > bytes.length) throw new AvroTypeError('java.io.EOFException')
    const text = new TextDecoder().decode(bytes.subarray(at.pos, at.pos + n))
    at.pos += n
    return text
  }
  if (s.type === 'enum') {
    const i = long()
    if (i < 0 || i >= s.symbols.length) throw new AvroTypeError(`Unexpected enum index ${i}`)
    return s.symbols[i]!
  }
  if (s.type === 'array' || s.type === 'map') {
    const items: Datum[] = []
    const map: Record<string, Datum> = {}
    for (let n = long(); n !== 0; n = long()) {
      for (let i = 0; i < Math.abs(n); i++) {
        if (s.type === 'array') items.push(decode(s.items, bytes, at))
        else {
          const k = decode('string', bytes, at) as string
          map[k] = decode(s.values, bytes, at)
        }
      }
    }
    return s.type === 'array' ? items : map
  }
  const out: Record<string, Datum> = {}
  for (const f of s.fields) out[f.name] = decode(f.type, bytes, at)
  return out
}

/** Confluent's wire format in a Kafka record value (bytes kept as a Latin-1 string): 0, the schema id, the body. */
export function wireValue(id: number, body: number[]): string {
  const head = [0, (id >>> 24) & 255, (id >>> 16) & 255, (id >>> 8) & 255, id & 255]
  return String.fromCharCode(...head, ...body)
}

/** A record value in the wire format → its schema id and body, or null when the first byte isn't 0. */
export function readWire(value: string): { id: number; body: Uint8Array } | null {
  if (value.length < 5 || value.charCodeAt(0) !== 0) return null
  const bytes = Uint8Array.from(value, (c) => c.charCodeAt(0) & 255)
  const id = ((bytes[1]! << 24) | (bytes[2]! << 16) | (bytes[3]! << 8) | bytes[4]!) >>> 0
  return { id, body: bytes.subarray(5) }
}

export { isUnion }
