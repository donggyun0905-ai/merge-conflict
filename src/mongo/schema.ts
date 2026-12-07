import { MongoError, ObjectId, isPlainObject } from './values'
import type { Doc } from './values'

/**
 * Document shapes: the `$jsonSchema` subset collection validators use, and the field analysis
 * the explorer's Schema tab shows (what MongoDB Compass calls "Analyze Schema").
 */

/** The BSON type name of a value, as `$type` and `bsonType` spell it. */
export function bsonTypeOf(v: unknown): string {
  if (v === null || v === undefined) return 'null'
  if (typeof v === 'string') return 'string'
  if (typeof v === 'boolean') return 'bool'
  if (typeof v === 'number') return Number.isInteger(v) ? 'int' : 'double'
  if (v instanceof ObjectId) return 'objectId'
  if (v instanceof Date) return 'date'
  if (v instanceof RegExp) return 'regex'
  if (Array.isArray(v)) return 'array'
  return 'object'
}

/** bsonType: 'number' takes any number; 'long' and 'int' take whole numbers. */
function typeMatches(want: string, v: unknown): boolean {
  const t = bsonTypeOf(v)
  if (want === 'number' || want === 'double' || want === 'decimal') return typeof v === 'number'
  if (want === 'long') return t === 'int'
  if (want === 'boolean') return t === 'bool'
  return want === t
}

/** JSON Schema `type` names, mapped to BSON. */
const JSON_TYPES: Record<string, string> = {
  string: 'string',
  number: 'number',
  integer: 'int',
  boolean: 'bool',
  object: 'object',
  array: 'array',
  null: 'null',
}

const KNOWN = new Set([
  'bsonType',
  'type',
  'required',
  'properties',
  'additionalProperties',
  'minimum',
  'maximum',
  'exclusiveMinimum',
  'exclusiveMaximum',
  'minLength',
  'maxLength',
  'pattern',
  'enum',
  'items',
  'minItems',
  'maxItems',
  'uniqueItems',
  'description',
  'title',
])

/** Throws for keywords the server does not know (so a typo is not silently ignored). */
export function checkSchemaKeywords(schema: unknown, path = '$jsonSchema'): void {
  if (!isPlainObject(schema)) throw new MongoError('MongoServerError', `${path} must be an object`)
  for (const k of Object.keys(schema))
    if (!KNOWN.has(k)) throw new MongoError('MongoServerError', `Unknown $jsonSchema keyword: ${k}`)
  if (isPlainObject(schema.properties))
    for (const [k, s] of Object.entries(schema.properties)) checkSchemaKeywords(s, `${path}.properties.${k}`)
  if (isPlainObject(schema.items)) checkSchemaKeywords(schema.items, `${path}.items`)
}

const show = (v: unknown) => (typeof v === 'string' ? `'${v}'` : v instanceof Date ? v.toISOString() : String(v))

/**
 * Why a value breaks the schema (in Korean, naming the field), or null when it fits.
 * `at` is the field path so far ('' at the top).
 */
export function schemaProblem(schema: Doc, v: unknown, at = ''): string | null {
  const name = at || '문서'
  const types =
    schema.bsonType ??
    (schema.type !== undefined ? [schema.type].flat().map((t) => JSON_TYPES[String(t)] ?? String(t)) : undefined)
  if (types !== undefined) {
    const list = [types].flat().map(String)
    if (!list.some((t) => typeMatches(t, v)))
      return `${name} 는 ${list.join(' 또는 ')} 이어야 하는데 지금은 ${bsonTypeOf(v)}`
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(v)))
    return `${name} 는 ${schema.enum.map(show).join(', ')} 중 하나여야 해요 (지금 ${show(v)})`
  if (typeof v === 'number') {
    const exMin = schema.exclusiveMinimum === true
    const exMax = schema.exclusiveMaximum === true
    if (typeof schema.minimum === 'number' && (exMin ? v <= schema.minimum : v < schema.minimum))
      return `${name} 는 ${schema.minimum} ${exMin ? '보다 커야' : '이상이어야'} 해요 (지금 ${v})`
    if (typeof schema.maximum === 'number' && (exMax ? v >= schema.maximum : v > schema.maximum))
      return `${name} 는 ${schema.maximum} ${exMax ? '보다 작아야' : '이하여야'} 해요 (지금 ${v})`
  }
  if (typeof v === 'string') {
    if (typeof schema.minLength === 'number' && [...v].length < schema.minLength)
      return `${name} 는 ${schema.minLength}글자 이상이어야 해요`
    if (typeof schema.maxLength === 'number' && [...v].length > schema.maxLength)
      return `${name} 는 ${schema.maxLength}글자 이하여야 해요`
    if (typeof schema.pattern === 'string' && !new RegExp(schema.pattern).test(v))
      return `${name} 가 형식 ${schema.pattern} 에 맞지 않아요 (지금 ${show(v)})`
  }
  if (Array.isArray(v)) {
    if (typeof schema.minItems === 'number' && v.length < schema.minItems)
      return `${name} 에는 ${schema.minItems}개 이상 있어야 해요`
    if (typeof schema.maxItems === 'number' && v.length > schema.maxItems)
      return `${name} 에는 ${schema.maxItems}개까지만 돼요`
    if (schema.uniqueItems === true && new Set(v.map((x) => JSON.stringify(x))).size !== v.length)
      return `${name} 에 같은 값이 두 번 있어요`
    if (isPlainObject(schema.items))
      for (let i = 0; i < v.length; i++) {
        const p = schemaProblem(schema.items, v[i], `${at}.${i}`)
        if (p) return p
      }
  }
  if (isPlainObject(v)) {
    const sub = (k: string) => (at ? `${at}.${k}` : k)
    if (Array.isArray(schema.required))
      for (const k of schema.required as string[]) if (!(k in v)) return `${sub(k)} 필드가 없어요 (required)`
    const props = isPlainObject(schema.properties) ? schema.properties : {}
    for (const [k, s] of Object.entries(props))
      if (k in v && isPlainObject(s)) {
        const p = schemaProblem(s, v[k], sub(k))
        if (p) return p
      }
    if (schema.additionalProperties === false) {
      const extra = Object.keys(v).find((k) => !(k in props) && !(at === '' && k === '_id'))
      if (extra) return `${sub(extra)} 는 스키마에 없는 필드예요 (additionalProperties: false)`
    }
  }
  return null
}

// ---- the Schema tab ----

export interface FieldStats {
  /** Dotted path: address.city */
  path: string
  depth: number
  /** Share of documents that have it (0..1). */
  presence: number
  /** Type name → count. */
  types: [string, number][]
  /** For numbers and dates: the smallest and largest. */
  min?: unknown
  max?: unknown
  /** For strings and booleans: the most common values with counts. */
  top?: [string, number][]
  /** Arrays: average length. */
  avgLength?: number
}

/** Walk documents and describe every field (up to three levels deep, like Compass's sample). */
export function analyzeSchema(docs: Doc[], maxDepth = 3): FieldStats[] {
  type Acc = {
    depth: number
    seen: number
    types: Map<string, number>
    nums: number[]
    dates: number[]
    vals: Map<string, number>
    lens: number[]
  }
  const acc = new Map<string, Acc>()
  const visit = (v: unknown, path: string, depth: number) => {
    let a = acc.get(path)
    if (!a) acc.set(path, (a = { depth, seen: 0, types: new Map(), nums: [], dates: [], vals: new Map(), lens: [] }))
    a.seen += 1
    const t = bsonTypeOf(v)
    a.types.set(t, (a.types.get(t) ?? 0) + 1)
    if (typeof v === 'number') a.nums.push(v)
    if (v instanceof Date) a.dates.push(v.getTime())
    if (typeof v === 'string' || typeof v === 'boolean') {
      const s = String(v)
      a.vals.set(s, (a.vals.get(s) ?? 0) + 1)
    }
    if (Array.isArray(v)) a.lens.push(v.length)
    if (isPlainObject(v) && depth < maxDepth)
      for (const [k, x] of Object.entries(v)) visit(x, `${path}.${k}`, depth + 1)
  }
  for (const d of docs) for (const [k, v] of Object.entries(d)) visit(v, k, 0)
  const n = docs.length || 1
  // Parents first, then their fields, each level in the order fields first appeared.
  const paths = [...acc.keys()]
  const ordered = [...paths].sort((x, y) => {
    const px = x.split('.')
    const py = y.split('.')
    for (let i = 0; i < Math.min(px.length, py.length); i++) {
      if (px[i] === py[i]) continue
      const ix = paths.indexOf(px.slice(0, i + 1).join('.'))
      const iy = paths.indexOf(py.slice(0, i + 1).join('.'))
      return ix - iy
    }
    return px.length - py.length
  })
  // A nested field's presence counts against its parent's documents only.
  return ordered.map((path) => {
    const a = acc.get(path)!
    const parent = path.includes('.') ? acc.get(path.slice(0, path.lastIndexOf('.'))) : undefined
    const base = parent ? (parent.types.get('object') ?? parent.seen) : n
    const s: FieldStats = {
      path,
      depth: a.depth,
      presence: Math.min(1, a.seen / (base || 1)),
      types: [...a.types].sort((x, y) => y[1] - x[1]),
    }
    if (a.nums.length) {
      s.min = Math.min(...a.nums)
      s.max = Math.max(...a.nums)
    } else if (a.dates.length) {
      s.min = new Date(Math.min(...a.dates))
      s.max = new Date(Math.max(...a.dates))
    }
    if (a.vals.size) s.top = [...a.vals].sort((x, y) => y[1] - x[1]).slice(0, 5)
    if (a.lens.length) s.avgLength = Math.round((a.lens.reduce((x, y) => x + y, 0) / a.lens.length) * 10) / 10
    return s
  })
}

/**
 * A starting $jsonSchema from what the documents look like: fields every document has become
 * required, and each field gets the type most documents use (the Validation tab's draft).
 */
export function suggestSchema(stats: FieldStats[]): Doc {
  const build = (prefix: string, depth: number): Doc => {
    const here = stats.filter(
      (f) => f.depth === depth && (prefix ? f.path.startsWith(`${prefix}.`) : true) && f.path !== '_id',
    )
    const properties: Doc = {}
    const required: string[] = []
    for (const f of here) {
      const name = prefix ? f.path.slice(prefix.length + 1) : f.path
      const [top] = f.types[0] ?? ['null']
      const prop: Doc = { bsonType: top === 'int' || top === 'double' ? 'number' : top }
      if (top === 'object') Object.assign(prop, build(f.path, depth + 1))
      properties[name] = prop
      if (f.presence === 1 && f.types.length === 1) required.push(name)
    }
    return { bsonType: 'object', ...(required.length ? { required } : {}), properties }
  }
  return build('', 0)
}
