import { Query, aggregate as mingoAggregate, find as mingoFind, update as mingoUpdate } from 'mingo'
import type { Node, Statement } from './parse'
import { parse } from './parse'
import { checkSchemaKeywords, schemaProblem } from './schema'
import { MongoError, ObjectId, bsonSize, clone, fromEjson, inspect, isPlainObject, keyOf, toEjson } from './values'
import type { Doc } from './values'

/**
 * A MongoDB server for the Mongo shell. Queries, updates and aggregation run on mingo
 * (an open-source implementation of MongoDB's query language); collections, unique indexes,
 * query plans (explain) and the shell's printing are ours, written to match mongosh 2 / MongoDB 7.
 */

export interface IndexDef {
  name: string
  key: [string, 1 | -1][]
  unique?: boolean
  /** Leave out documents that do not have the field. */
  sparse?: boolean
  /** Only documents matching this filter are in the index (saved as Extended JSON). */
  partialFilterExpression?: Doc
  /** TTL: documents whose date field is older than this many seconds are deleted. */
  expireAfterSeconds?: number
}

interface MergeSpec {
  into: string
  on: string[]
  whenMatched: 'merge' | 'replace' | 'keepExisting' | 'fail'
  whenNotMatched: 'insert' | 'discard' | 'fail'
}

/** A collection's validation rules (createCollection / collMod). */
export interface Validation {
  validator: Doc
  /** error: refuse the write; warn: let it through (the server only logs it). */
  action: 'error' | 'warn'
}

interface Collection {
  docs: Doc[]
  indexes: IndexDef[]
  validation?: Validation
}

export interface MongoDump {
  dbs: Record<string, Record<string, { docs: unknown[]; indexes: IndexDef[]; validation?: unknown }>>
  counter: number
}

/** The explorer's query bar: filter, project, sort, skip, limit. */
export interface FindOptions {
  filter?: Doc
  projection?: Doc
  sort?: Doc
  skip?: number
  limit?: number
}

/** One shell connection: the current database and the cursor `it` continues. */
export interface MongoSession {
  db: string
  rest: Doc[] | null
}
export const newMongoSession = (db = 'test'): MongoSession => ({ db, rest: null })

const BATCH = 20
const ID_INDEX: IndexDef = { name: '_id_', key: [['_id', 1]] }

const serverError = (msg: string) => new MongoError('MongoServerError', msg)
const notSupported = (msg: string) => new MongoError('NotSupported', msg)

/** Read a dotted path (a.b.c) from a document. */
function getPath(doc: unknown, path: string): unknown {
  let v: unknown = doc
  for (const part of path.split('.')) {
    if (Array.isArray(v) && !/^\d+$/.test(part)) {
      const vals = v.map((x) => (isPlainObject(x) ? x[part] : undefined)).filter((x) => x !== undefined)
      v = vals.length ? vals : undefined
    } else v = isPlainObject(v) || Array.isArray(v) ? (v as Doc)[part] : undefined
    if (v === undefined) return undefined
  }
  return v
}

/** The dup key part of E11000, the way the server prints it. */
function dupKey(index: IndexDef, doc: Doc): string {
  const parts = index.key.map(([f]) => {
    const v = getPath(doc, f)
    return `${f}: ${typeof v === 'string' ? JSON.stringify(v) : inspect(v ?? null)}`
  })
  return `{ ${parts.join(', ')} }`
}

const indexName = (key: [string, number][]) => key.map(([f, d]) => `${f}_${d}`).join('_')

/** Mingo errors look like the server's when they reach the player. */
function mingoCall<T>(fn: () => T): T {
  try {
    return fn()
  } catch (e) {
    if (e instanceof MongoError) throw e
    // The server writes these without a closing period.
    throw serverError((e instanceof Error ? e.message : String(e)).replace(/\.$/, ''))
  }
}

const UPDATE_STAGES = new Set(['$set', '$addFields', '$unset', '$project', '$replaceRoot', '$replaceWith'])

/** `updateMany(filter, [stages])`: the document after the stages, so a field can be made from its own value. */
const pipelineUpdate = (doc: Doc, stages: unknown[]): Doc =>
  (mingoCall(() => mingoAggregate([doc] as never, clone(stages) as never)) as Doc[])[0] ?? doc

class DbRef {
  name: string
  constructor(name: string) {
    this.name = name
  }
}
class CollRef {
  db: string
  name: string
  constructor(db: string, name: string) {
    this.db = db
    this.name = name
  }
  get ns() {
    return `${this.db}.${this.name}`
  }
}
class FindCursor {
  coll: CollRef
  filter: Doc
  projection: Doc | undefined
  sortSpec: Doc | null = null
  skipN = 0
  limitN = 0
  constructor(coll: CollRef, filter: Doc, projection?: Doc) {
    this.coll = coll
    this.filter = filter
    this.projection = projection
  }
}
class Method {
  of: unknown
  name: string
  path: string
  constructor(of: unknown, name: string, path: string) {
    this.of = of
    this.name = name
    this.path = path
  }
}

/** The server version db.version() reports (mongosh 2 talks to MongoDB 7). */
export const MONGO_VERSION = '7.0.14'
export const MONGOSH_VERSION = '2.3.1'

const DB_METHODS = new Set([
  'runCommand',
  'getCollectionInfos',
  'getName',
  'getCollectionNames',
  'getCollection',
  'createCollection',
  'dropDatabase',
  'getSiblingDB',
  'stats',
  'version',
])
const COLL_METHODS = new Set([
  'find',
  'findOne',
  'insertOne',
  'insertMany',
  'updateOne',
  'updateMany',
  'replaceOne',
  'deleteOne',
  'deleteMany',
  'countDocuments',
  'estimatedDocumentCount',
  'count',
  'distinct',
  'aggregate',
  'createIndex',
  'getIndexes',
  'dropIndex',
  'dropIndexes',
  'drop',
  'renameCollection',
  'findOneAndUpdate',
  'findOneAndDelete',
  'findOneAndReplace',
  'bulkWrite',
  'stats',
])
const CURSOR_METHODS = new Set(['sort', 'skip', 'limit', 'count', 'toArray', 'pretty', 'explain', 'size', 'itcount'])

/** `{ $merge: "coll" }` or `{ $merge: { into, on, whenMatched, whenNotMatched } }`. */
function mergeSpec(v: unknown): MergeSpec {
  const o = typeof v === 'string' ? { into: v } : isPlainObject(v) ? v : {}
  if (typeof o.into !== 'string') throw serverError("$merge requires an 'into' collection name")
  const pick = <T extends string>(name: string, given: unknown, allowed: T[]): T => {
    if (given === undefined) return allowed[0]!
    if (!allowed.includes(given as T)) throw notSupported(`$merge 의 ${name} 은 ${allowed.join(' · ')} 만 돼요.`)
    return given as T
  }
  const on = o.on === undefined ? ['_id'] : Array.isArray(o.on) ? o.on.map(String) : [String(o.on)]
  return {
    into: o.into,
    on,
    whenMatched: pick('whenMatched', o.whenMatched, ['merge', 'replace', 'keepExisting', 'fail']),
    whenNotMatched: pick('whenNotMatched', o.whenNotMatched, ['insert', 'discard', 'fail']),
  }
}

export class Mongo {
  private dbs = new Map<string, Map<string, Collection>>()
  private counter = 0
  dirty = false
  private now: () => number

  constructor(now: () => number = () => Date.now()) {
    this.now = now
  }

  // ---- storage ----

  dump(): MongoDump {
    const dbs: MongoDump['dbs'] = {}
    for (const [db, colls] of this.dbs) {
      dbs[db] = {}
      for (const [name, c] of colls)
        dbs[db]![name] = {
          docs: c.docs.map(toEjson),
          indexes: c.indexes.map((i) =>
            i.partialFilterExpression
              ? { ...i, partialFilterExpression: toEjson(i.partialFilterExpression) as Doc }
              : i,
          ),
          ...(c.validation
            ? { validation: { validator: toEjson(c.validation.validator), action: c.validation.action } }
            : {}),
        }
    }
    return { dbs, counter: this.counter }
  }

  load(d: MongoDump) {
    this.dbs.clear()
    for (const [db, colls] of Object.entries(d.dbs ?? {})) {
      const m = new Map<string, Collection>()
      for (const [name, c] of Object.entries(colls)) {
        const v = c.validation as { validator?: unknown; action?: string } | undefined
        m.set(name, {
          docs: c.docs.map((x) => fromEjson(x) as Doc),
          indexes: (c.indexes ?? [ID_INDEX]).map((i) =>
            i.partialFilterExpression
              ? { ...i, partialFilterExpression: fromEjson(i.partialFilterExpression) as Doc }
              : i,
          ),
          ...(v && isPlainObject(v.validator)
            ? {
                validation: {
                  validator: fromEjson(v.validator) as Doc,
                  action: v.action === 'warn' ? 'warn' : 'error',
                },
              }
            : {}),
        })
      }
      this.dbs.set(db, m)
    }
    this.counter = d.counter ?? 0
    this.dirty = false
  }

  /** Documents of a collection (copies), for checks and the side panel. */
  docs(db: string, coll: string): Doc[] {
    return (this.dbs.get(db)?.get(coll)?.docs ?? []).map(clone)
  }
  indexes(db: string, coll: string): IndexDef[] {
    return (
      this.dbs
        .get(db)
        ?.get(coll)
        ?.indexes.map((i) => ({ ...i })) ?? []
    )
  }
  databases(): string[] {
    return [...this.dbs.keys()].filter((d) => this.dbs.get(d)!.size).sort()
  }
  collections(db: string): string[] {
    return [...(this.dbs.get(db)?.keys() ?? [])].sort()
  }
  /** The collection's validation rules, if it has any. */
  validation(db: string, coll: string): Validation | null {
    const v = this.dbs.get(db)?.get(coll)?.validation
    return v ? { validator: clone(v.validator), action: v.action } : null
  }
  /** Documents that break a validator, each with the reason (the explorer's Validation tab). */
  invalidDocs(db: string, coll: string, validator: Doc): { doc: Doc; why: string }[] {
    const out: { doc: Doc; why: string }[] = []
    for (const d of this.dbs.get(db)?.get(coll)?.docs ?? []) {
      const why = this.validationProblem(validator, d)
      if (why) out.push({ doc: clone(d), why })
    }
    return out
  }

  /**
   * The TTL monitor: delete documents whose TTL index date has passed. The real server does this
   * every 60 seconds in the background; here it runs whenever the server is opened.
   */
  expire(): number {
    let n = 0
    const now = this.now()
    for (const colls of this.dbs.values())
      for (const c of colls.values())
        for (const idx of c.indexes) {
          if (idx.expireAfterSeconds === undefined) continue
          const field = idx.key[0]![0]
          const before = c.docs.length
          c.docs = c.docs.filter((d) => {
            const v = getPath(d, field)
            const dates = (Array.isArray(v) ? v : [v]).filter((x): x is Date => x instanceof Date)
            if (!dates.length) return true // not a date: never expires
            const first = Math.min(...dates.map((x) => x.getTime()))
            return first + idx.expireAfterSeconds! * 1000 > now
          })
          n += before - c.docs.length
        }
    if (n) this.dirty = true
    return n
  }

  /** Put documents straight in (missions lay out their data this way). */
  seed(db: string, coll: string, docs: Doc[], indexes: IndexDef[] = []) {
    const c = this.coll(new CollRef(db, coll), true)!
    for (const d of docs) c.docs.push(clone({ _id: d._id ?? this.oid(), ...d }))
    for (const i of indexes) if (!c.indexes.some((x) => x.name === i.name)) c.indexes.push(i)
    this.dirty = true
  }

  newObjectId(): ObjectId {
    return this.oid()
  }

  private oid(): ObjectId {
    this.counter += 1
    this.dirty = true
    const ts = Math.floor(this.now() / 1000)
      .toString(16)
      .padStart(8, '0')
    return new ObjectId(`${ts}6d6f6e676f${(this.counter % 0xffffff).toString(16).padStart(6, '0')}`)
  }

  private coll(ref: CollRef, create = false): Collection | null {
    let db = this.dbs.get(ref.db)
    if (!db) {
      if (!create) return null
      db = new Map()
      this.dbs.set(ref.db, db)
    }
    let c = db.get(ref.name)
    if (!c && create) {
      c = { docs: [], indexes: [ID_INDEX] }
      db.set(ref.name, c)
      this.dirty = true
    }
    return c ?? null
  }

  // ---- for the GUI (the explorer view runs the same operations the shell does) ----

  /** One value typed in a box: { a: 1 }, [ ... ], 'text'. Empty text is `fallback`. */
  value(text: string, fallback: unknown = {}): unknown {
    if (!text.trim()) return fallback
    const stmts = parse(text)
    const [first] = stmts
    if (stmts.length !== 1 || first?.k !== 'expr') throw new MongoError('SyntaxError', 'Expected one value here.')
    return this.eval(first.e, newMongoSession())
  }

  /** A collection method, as `db.<coll>.<name>(...args)` would run it. */
  callColl(db: string, coll: string, name: string, args: unknown[]): unknown {
    if (!COLL_METHODS.has(name)) throw new MongoError('TypeError', `db.${coll}.${name} is not a function`)
    return this.collMethod(new CollRef(db, coll), name, args, newMongoSession(db))
  }

  /** A database method, as `db.<name>(...args)` would run it. */
  callDb(db: string, name: string, args: unknown[]): unknown {
    if (!DB_METHODS.has(name)) throw new MongoError('TypeError', `db.${name} is not a function`)
    return this.dbMethod(new DbRef(db), name, args)
  }

  /** find() with the explorer's options. */
  findDocs(db: string, coll: string, q: FindOptions): Doc[] {
    return this.runCursor(this.cursorFor(db, coll, q))
  }

  /** explain('executionStats') for the same options. */
  explainFind(db: string, coll: string, q: FindOptions): Doc {
    return this.explain(this.cursorFor(db, coll, q), 'executionStats')
  }

  private cursorFor(db: string, coll: string, q: FindOptions): FindCursor {
    const cur = new FindCursor(new CollRef(db, coll), q.filter ?? {}, q.projection)
    if (q.sort && Object.keys(q.sort).length) cur.sortSpec = q.sort
    cur.skipN = q.skip ?? 0
    cur.limitN = q.limit ?? 0
    return cur
  }

  // ---- running a line ----

  /** Run a typed line: what mongosh would print, as lines. */
  run(line: string, session: MongoSession): string[] {
    this.expire()
    let stmts: Statement[]
    try {
      stmts = parse(line)
    } catch (e) {
      return [errorText(e)]
    }
    const out: string[] = []
    for (const s of stmts) {
      try {
        out.push(...this.statement(s, session))
      } catch (e) {
        out.push(errorText(e))
        break
      }
    }
    return out
  }

  private statement(s: Statement, session: MongoSession): string[] {
    if (s.k === 'use') {
      if (session.db === s.db) return [`already on db ${s.db}`]
      session.db = s.db
      session.rest = null
      return [`switched to db ${s.db}`]
    }
    if (s.k === 'show') {
      const what = s.what.toLowerCase()
      if (what === 'dbs' || what === 'databases') {
        const rows: [string, number][] = [
          ['admin', 40960],
          ['config', 61440],
          ['local', 40960],
          ...this.databases().map((d): [string, number] => [d, this.dbSize(d)]),
        ]
        rows.sort((a, b) => (a[0] < b[0] ? -1 : 1))
        const w = Math.max(...rows.map(([n]) => n.length)) + 2
        const sizes = rows.map(([, b]) => (b / 1024).toFixed(2))
        const sw = Math.max(...sizes.map((x) => x.length))
        return rows.map(([n], i) => `${n.padEnd(w)}${sizes[i]!.padStart(sw)} KiB`)
      }
      if (what === 'collections' || what === 'tables') return this.collections(session.db)
      throw new MongoError('MongoshInvalidInputError', `'${s.what}' is not a valid argument for "show".`)
    }
    if (s.k === 'it') {
      if (!session.rest?.length) return ['no cursor']
      return this.printDocs(session.rest, session)
    }
    return this.print(this.eval(s.e, session), session)
  }

  private dbSize(db: string): number {
    let n = 8192
    for (const c of this.dbs.get(db)?.values() ?? [])
      n += 4096 * c.indexes.length + c.docs.reduce((a, d) => a + bsonSize(d), 0)
    return Math.ceil(n / 4096) * 4096
  }

  private print(v: unknown, session: MongoSession): string[] {
    if (v instanceof FindCursor) return this.printDocs(this.runCursor(v), session)
    if (v === undefined) return []
    if (v instanceof DbRef) return [v.name]
    if (v instanceof CollRef) return [v.ns]
    if (v instanceof Method) return [`[Function: ${v.name}]`]
    if (typeof v === 'string') return [v]
    return inspect(v).split('\n')
  }

  /** mongosh shows 20 documents at a time; `it` shows the next 20. */
  private printDocs(docs: Doc[], session: MongoSession): string[] {
    if (!docs.length) {
      session.rest = null
      return []
    }
    const page = docs.slice(0, BATCH)
    session.rest = docs.length > BATCH ? docs.slice(BATCH) : null
    const out = inspect(page).split('\n')
    if (session.rest) out.push('Type "it" for more')
    return out
  }

  // ---- evaluating expressions ----

  private eval(n: Node, session: MongoSession): unknown {
    switch (n.k) {
      case 'lit':
        return n.v
      case 'regex':
        try {
          return new RegExp(n.source, n.flags)
        } catch (e) {
          throw new MongoError('SyntaxError', e instanceof Error ? e.message : 'Invalid regular expression')
        }
      case 'arr':
        return n.items.map((x) => this.eval(x, session))
      case 'obj':
        return Object.fromEntries(n.entries.map(([k, x]) => [k, this.eval(x, session)]))
      case 'neg': {
        const v = this.eval(n.of, session)
        if (typeof v !== 'number') throw new MongoError('TypeError', 'Cannot negate a non-number')
        return -v
      }
      case 'new':
        return this.construct(
          n.name,
          n.args.map((x) => this.eval(x, session)),
          true,
        )
      case 'id':
        if (n.name === 'db') return new DbRef(session.db)
        if (
          [
            'ObjectId',
            'ISODate',
            'Date',
            'NumberInt',
            'NumberLong',
            'NumberDecimal',
            'Double',
            'Int32',
            'printjson',
            'print',
          ].includes(n.name)
        )
          return new Method(null, n.name, n.name)
        throw new MongoError('ReferenceError', `${n.name} is not defined`)
      case 'member': {
        const of = this.eval(n.of, session)
        const path = `${describe(n.of)}.${n.name}`
        if (of instanceof DbRef) {
          if (DB_METHODS.has(n.name)) return new Method(of, n.name, path)
          return new CollRef(of.name, n.name)
        }
        if (of instanceof CollRef) {
          if (COLL_METHODS.has(n.name)) return new Method(of, n.name, path)
          return new CollRef(of.db, `${of.name}.${n.name}`)
        }
        if (of instanceof FindCursor) return CURSOR_METHODS.has(n.name) ? new Method(of, n.name, path) : undefined
        if (of instanceof ObjectId && (n.name === 'getTimestamp' || n.name === 'toString'))
          return new Method(of, n.name, path)
        if (isPlainObject(of) || Array.isArray(of)) {
          if (Array.isArray(of) && n.name === 'length') return of.length
          // aggregate() gives its results as an array here; mongosh gives a cursor with these.
          if (Array.isArray(of) && (n.name === 'toArray' || n.name === 'pretty')) return new Method(of, n.name, path)
          return (of as Doc)[n.name]
        }
        if (of === null || of === undefined)
          throw new MongoError('TypeError', `Cannot read properties of ${String(of)} (reading '${n.name}')`)
        return undefined
      }
      case 'call': {
        const fn = this.eval(n.fn, session)
        if (!(fn instanceof Method)) throw new MongoError('TypeError', `${describe(n.fn)} is not a function`)
        const args = n.args.map((x) => this.eval(x, session))
        if (fn.of === null) return this.construct(fn.name, args, false)
        return this.call(fn, args, session)
      }
    }
  }

  private construct(name: string, args: unknown[], isNew: boolean): unknown {
    switch (name) {
      case 'ObjectId':
        return args[0] === undefined ? this.oid() : new ObjectId(String(args[0]))
      case 'ISODate':
      case 'Date': {
        if (name === 'Date' && !isNew) return new Date(this.now()).toString()
        const d = args.length ? new Date(args[0] as string | number) : new Date(this.now())
        if (Number.isNaN(d.getTime())) throw new MongoError('BSONError', `${String(args[0])} is not a valid ISODate`)
        return d
      }
      case 'NumberInt':
      case 'NumberLong':
      case 'NumberDecimal':
      case 'Double':
      case 'Int32':
        return Number(args[0] ?? 0)
      case 'printjson':
      case 'print':
        throw notSupported(`${name}() 대신 값을 그대로 입력하면 출력돼요.`)
    }
    throw new MongoError('ReferenceError', `${name} is not defined`)
  }

  private call(m: Method, a: unknown[], session: MongoSession): unknown {
    const { of, name } = m
    if (of instanceof ObjectId) return name === 'getTimestamp' ? of.getTimestamp() : of.hex
    if (of instanceof DbRef) return this.dbMethod(of, name, a)
    if (of instanceof FindCursor) return this.cursorMethod(of, name, a)
    if (of instanceof CollRef) return this.collMethod(of, name, a, session)
    if (Array.isArray(of)) return of
    throw new MongoError('TypeError', `${m.path} is not a function`)
  }

  private dbMethod(db: DbRef, name: string, a: unknown[]): unknown {
    switch (name) {
      case 'version':
        return MONGO_VERSION
      case 'getName':
        return db.name
      case 'getCollectionNames':
        return this.collections(db.name)
      case 'getCollection':
        return new CollRef(db.name, String(a[0]))
      case 'getSiblingDB':
        return new DbRef(String(a[0]))
      case 'createCollection': {
        const ref = new CollRef(db.name, String(a[0]))
        if (this.coll(ref)) throw serverError(`Collection ${ref.ns} already exists.`)
        const opts = isPlainObject(a[1]) ? a[1] : {}
        const validation = this.validationFrom(opts)
        const c = this.coll(ref, true)!
        if (validation) c.validation = validation
        return { ok: 1 }
      }
      case 'runCommand': {
        const cmd = a[0]
        if (!isPlainObject(cmd)) throw new MongoError('MongoInvalidArgumentError', 'Command must be an object')
        const name = Object.keys(cmd)[0]
        if (name === 'ping') return { ok: 1 }
        if (name === 'collMod') {
          const c = this.coll(new CollRef(db.name, String(cmd.collMod)))
          if (!c) throw serverError(`ns does not exist: ${db.name}.${String(cmd.collMod)}`)
          const validation = this.validationFrom(cmd, c.validation)
          if (validation) c.validation = validation
          else delete c.validation
          this.dirty = true
          return { ok: 1 }
        }
        throw serverError(`no such command: '${name}'`)
      }
      case 'getCollectionInfos': {
        const want = isPlainObject(a[0]) && typeof a[0].name === 'string' ? a[0].name : null
        return this.collections(db.name)
          .filter((n) => !want || n === want)
          .map((n) => {
            const v = this.dbs.get(db.name)!.get(n)!.validation
            return {
              name: n,
              type: 'collection',
              options: v ? { validator: v.validator, validationLevel: 'strict', validationAction: v.action } : {},
              info: { readOnly: false },
            }
          })
      }
      case 'dropDatabase':
        this.dbs.delete(db.name)
        this.dirty = true
        return { ok: 1, dropped: db.name }
      case 'stats': {
        const colls = [...(this.dbs.get(db.name)?.values() ?? [])]
        return {
          db: db.name,
          collections: colls.length,
          objects: colls.reduce((n, c) => n + c.docs.length, 0),
          dataSize: colls.reduce((n, c) => n + c.docs.reduce((x, d) => x + bsonSize(d), 0), 0),
          indexes: colls.reduce((n, c) => n + c.indexes.length, 0),
          ok: 1,
        }
      }
    }
    return undefined
  }

  // ---- reading ----

  private matches(c: Collection | null, filter: Doc): Doc[] {
    const q = mingoCall(() => new Query(filter)) // a bad operator is an error even on no documents
    if (!c) return []
    return mingoCall(() => c.docs.filter((d) => q.test(d)))
  }

  private runCursor(cur: FindCursor): Doc[] {
    const c = this.coll(cur.coll)
    mingoCall(() => new Query(cur.filter))
    let docs: Doc[] = c ? (mingoCall(() => mingoFind(c.docs, cur.filter).all()) as Doc[]) : []
    if (cur.sortSpec) {
      const spec = cur.sortSpec
      docs = mingoCall(() =>
        mingoFind(docs, {})
          .sort(spec as Record<string, 1 | -1>)
          .all(),
      ) as Doc[]
    }
    docs = docs.slice(cur.skipN, cur.limitN ? cur.skipN + Math.abs(cur.limitN) : undefined)
    return docs.map((d) => this.project(d, cur.projection))
  }

  private project(d: Doc, projection?: Doc): Doc {
    if (!projection || !Object.keys(projection).length) return clone(d)
    const [p] = mingoCall(() => mingoFind([clone(d)], {}, projection).all()) as Doc[]
    // Keep the document's own field order (_id first), as the server does.
    const order = Object.keys(d)
    const keys = Object.keys(p!).sort((x, y) => {
      const ix = order.indexOf(x)
      const iy = order.indexOf(y)
      return (ix < 0 ? 1e9 : ix) - (iy < 0 ? 1e9 : iy)
    })
    return Object.fromEntries(keys.map((k) => [k, p![k]]))
  }

  private cursorMethod(cur: FindCursor, name: string, a: unknown[]): unknown {
    switch (name) {
      case 'sort':
        if (!isPlainObject(a[0])) throw new MongoError('MongoInvalidArgumentError', 'Invalid sort format')
        cur.sortSpec = a[0]
        return cur
      case 'skip':
        cur.skipN = Number(a[0] ?? 0)
        return cur
      case 'limit':
        cur.limitN = Number(a[0] ?? 0)
        return cur
      case 'pretty':
        return cur
      case 'toArray':
        return this.runCursor(cur)
      case 'count':
      case 'size':
      case 'itcount':
        return name === 'count' ? this.matches(this.coll(cur.coll), cur.filter).length : this.runCursor(cur).length
      case 'explain':
        return this.explain(cur, String(a[0] ?? 'queryPlanner'))
    }
    return undefined
  }

  /** Which index a filter can use: the one whose leading fields the filter pins down the most. */
  /**
   * Which index a query uses: the one matching the most leading filter fields; on a tie, one that
   * also gives the sort order (so no blocking SORT stage), like the plan ranker prefers.
   */
  private plan(
    c: Collection | null,
    filter: Doc,
    sort: Doc | null = null,
  ): { index: IndexDef | null; fields: string[]; sorted: 'forward' | 'backward' | null } {
    if (!c) return { index: null, fields: [], sorted: null }
    const usable = (f: string) => {
      if (!(f in filter)) return false
      const cond = filter[f]
      if (!isPlainObject(cond)) return true // equality (also a regex: prefix scans count too)
      const ops = Object.keys(cond)
      return ops.length > 0 && ops.every((o) => ['$eq', '$gt', '$gte', '$lt', '$lte', '$in'].includes(o))
    }
    // An index gives the order when the sort fields come right after the equality fields, all in
    // the index's direction (a forward scan) or all reversed (a backward scan).
    const order = (idx: IndexDef, fields: string[]): 'forward' | 'backward' | null => {
      const spec = sort ? Object.entries(sort) : []
      if (!spec.length) return null
      const eq = fields.filter((f) => !isPlainObject(filter[f]) || '$eq' in (filter[f] as Doc))
      if (eq.length !== fields.length) return null
      const rest = idx.key.slice(eq.length)
      if (rest.length < spec.length) return null
      const same = spec.every(([f, d], i) => rest[i]![0] === f && rest[i]![1] === Number(d))
      const flipped = spec.every(([f, d], i) => rest[i]![0] === f && rest[i]![1] === -Number(d))
      return same ? 'forward' : flipped ? 'backward' : null
    }
    let best: { index: IndexDef | null; fields: string[]; sorted: 'forward' | 'backward' | null } = {
      index: null,
      fields: [],
      sorted: null,
    }
    for (const idx of c.indexes) {
      // A partial index only answers queries that ask for (at least) its own filter's fields.
      if (idx.partialFilterExpression && !Object.keys(idx.partialFilterExpression).every((f) => f in filter)) continue
      const fields: string[] = []
      for (const [f] of idx.key) {
        if (!usable(f)) break
        fields.push(f)
      }
      const sorted = order(idx, fields)
      if (!fields.length && !sorted) continue
      if (fields.length > best.fields.length || (fields.length === best.fields.length && sorted && !best.sorted))
        best = { index: idx, fields, sorted }
    }
    return best
  }

  private explain(cur: FindCursor, verbosity: string): Doc {
    const c = this.coll(cur.coll)
    const { index, fields, sorted } = this.plan(c, cur.filter, cur.sortSpec)
    const total = c?.docs.length ?? 0
    const returned = this.runCursor(cur).length
    const keyed = index ? this.matches(c, Object.fromEntries(fields.map((f) => [f, cur.filter[f]]))).length : 0
    let plan: Doc = index
      ? {
          stage: 'FETCH',
          inputStage: {
            stage: 'IXSCAN',
            keyPattern: Object.fromEntries(index.key),
            indexName: index.name,
            direction: sorted ?? 'forward',
          },
        }
      : { stage: 'COLLSCAN', filter: cur.filter, direction: 'forward' }
    const blockingSort = !!cur.sortSpec && !sorted
    if (blockingSort) plan = { stage: 'SORT', sortPattern: cur.sortSpec, inputStage: plan }
    if (cur.limitN) plan = { stage: 'LIMIT', limitAmount: Math.abs(cur.limitN), inputStage: plan }
    const out: Doc = {
      queryPlanner: {
        namespace: cur.coll.ns,
        parsedQuery: cur.filter,
        winningPlan: plan,
        rejectedPlans: [],
      },
    }
    if (verbosity === 'executionStats' || verbosity === 'allPlansExecution')
      out.executionStats = {
        executionSuccess: true,
        nReturned: returned,
        executionTimeMillis: 0,
        // Without a blocking sort, a limit stops the index scan early.
        totalKeysExamined: index ? (!blockingSort && cur.limitN ? Math.min(keyed, Math.abs(cur.limitN)) : keyed) : 0,
        totalDocsExamined: index
          ? !blockingSort && cur.limitN
            ? Math.min(keyed, Math.abs(cur.limitN))
            : keyed
          : total,
      }
    out.ok = 1
    return out
  }

  // ---- writing ----

  /** validator · validationAction from createCollection / collMod options (null: no rules). */
  private validationFrom(opts: Doc, current?: Validation): Validation | undefined {
    const action = opts.validationAction ?? current?.action ?? 'error'
    if (action !== 'error' && action !== 'warn')
      throw serverError(`Enumeration value '${String(action)}' for field 'validationAction' is not a valid value.`)
    if (!('validator' in opts)) return current ? { ...current, action } : undefined
    const v = opts.validator
    if (!isPlainObject(v)) throw serverError("'validator' option must be a document")
    if (!Object.keys(v).length) return undefined
    if ('$jsonSchema' in v) checkSchemaKeywords(v.$jsonSchema)
    // Other operators are checked by building the query (a bad one is an error now, not later).
    const rest = Object.fromEntries(Object.entries(v).filter(([k]) => k !== '$jsonSchema'))
    mingoCall(() => new Query(rest))
    return { validator: clone(v), action }
  }

  /** Why a document breaks a validator, or null. */
  private validationProblem(validator: Doc, d: Doc): string | null {
    if (isPlainObject(validator.$jsonSchema)) {
      const p = schemaProblem(validator.$jsonSchema, d)
      if (p) return p
    }
    const rest = Object.fromEntries(Object.entries(validator).filter(([k]) => k !== '$jsonSchema'))
    if (Object.keys(rest).length && !mingoCall(() => new Query(rest).test(d)))
      return `조건 ${inspect(rest)} 에 맞지 않아요`
    return null
  }

  /** A write the validator refuses (validationAction 'warn' lets it through). */
  private validate(c: Collection, docs: Doc[]) {
    if (!c.validation || c.validation.action === 'warn') return
    for (const d of docs) {
      const why = this.validationProblem(c.validation.validator, d)
      if (why)
        throw new MongoError(
          'MongoServerError',
          `Document failed validation\nAdditional information: { failingDocumentId: ${inspect(d._id ?? null)}, reason: '${why}' }`,
        )
    }
  }

  /** Whether a document is in an index (sparse: has the field; partial: matches the filter). */
  private inIndex(idx: IndexDef, d: Doc): boolean {
    if (idx.sparse && idx.key.every(([f]) => getPath(d, f) === undefined)) return false
    if (idx.partialFilterExpression && !mingoCall(() => new Query(idx.partialFilterExpression!).test(d))) return false
    return true
  }

  /** The first unique index the documents break, if any. */
  private uniqueViolation(c: Collection, docs: Doc[]): { index: IndexDef; doc: Doc } | null {
    for (const idx of c.indexes) {
      if (!(idx.unique || idx.name === '_id_')) continue
      const seen = new Set<string>()
      for (const d of docs) {
        if (!this.inIndex(idx, d)) continue
        const k = keyOf(idx.key.map(([f]) => getPath(d, f) ?? null))
        if (seen.has(k)) return { index: idx, doc: d }
        seen.add(k)
      }
    }
    return null
  }

  private dupError(ref: CollRef, v: { index: IndexDef; doc: Doc }, kind = 'MongoServerError') {
    return new MongoError(
      kind,
      `E11000 duplicate key error collection: ${ref.ns} index: ${v.index.name} dup key: ${dupKey(v.index, v.doc)}`,
    )
  }

  private insert(ref: CollRef, raw: unknown, bulk = false): unknown {
    if (!isPlainObject(raw)) throw new MongoError('MongoInvalidArgumentError', 'Document must be an object')
    const c = this.coll(ref, true)!
    const doc: Doc = raw._id === undefined ? { _id: this.oid(), ...clone(raw) } : clone(raw)
    this.validate(c, [doc])
    const v = this.uniqueViolation(c, [...c.docs, doc])
    if (v) throw this.dupError(ref, v, bulk ? 'MongoBulkWriteError' : 'MongoServerError')
    c.docs.push(doc)
    this.dirty = true
    return doc._id
  }

  private checkUpdate(u: unknown, replace: boolean) {
    if (Array.isArray(u) && !replace) {
      // An aggregation pipeline as the update: stages that reshape one document.
      for (const stage of u) {
        const name = isPlainObject(stage) ? Object.keys(stage)[0] : undefined
        if (!name || !UPDATE_STAGES.has(name))
          throw serverError(`${name ?? 'stage'} is not allowed to be used within an update`)
      }
      return
    }
    if (!isPlainObject(u)) throw new MongoError('MongoInvalidArgumentError', 'Update document must be an object')
    const ops = Object.keys(u)
    if (replace && ops.some((k) => k.startsWith('$')))
      throw new MongoError('MongoInvalidArgumentError', 'Replacement document must not contain atomic operators')
    if (!replace && (!ops.length || ops.some((k) => !k.startsWith('$'))))
      throw new MongoError('MongoInvalidArgumentError', 'Update document requires atomic operators')
  }

  private write(ref: CollRef, filter: unknown, u: unknown, opts: unknown, many: boolean, replace: boolean): Doc {
    if (!isPlainObject(filter)) throw new MongoError('MongoInvalidArgumentError', 'Filter must be an object')
    this.checkUpdate(u, replace)
    const upsert = isPlainObject(opts) && opts.upsert === true
    const c = this.coll(ref, upsert)
    const hit = this.matches(c, filter)
    const targets = many ? hit : hit.slice(0, 1)
    if (!targets.length) {
      if (!upsert) return { acknowledged: true, insertedId: null, matchedCount: 0, modifiedCount: 0, upsertedCount: 0 }
      // Upsert: the filter's plain equalities, then the update.
      const base: Doc = {}
      for (const [k, v] of Object.entries(filter))
        if (!k.startsWith('$')) base[k] = isPlainObject(v) && '$eq' in v ? v.$eq : v
      let doc: Doc
      if (replace) doc = { ...base, ...clone(u as Doc) }
      else {
        doc = clone(base)
        if (Array.isArray(u)) doc = pipelineUpdate(doc, u)
        else mingoCall(() => mingoUpdate(doc, clone(u as Doc) as never))
      }
      const id = this.insert(ref, doc)
      return { acknowledged: true, insertedId: id, matchedCount: 0, modifiedCount: 0, upsertedCount: 1 }
    }
    const next = new Map<Doc, Doc>()
    let modified = 0
    for (const d of targets) {
      let nd: Doc
      if (replace) nd = { _id: d._id, ...clone(u as Doc) }
      else if (Array.isArray(u)) nd = pipelineUpdate(clone(d), u)
      else {
        nd = clone(d)
        // `items.$.state` needs the filter that found the element, `items.$[x].state` its arrayFilters.
        const arrayFilters = isPlainObject(opts) && Array.isArray(opts.arrayFilters) ? (opts.arrayFilters as Doc[]) : []
        const changed = mingoCall(() => mingoUpdate(nd, clone(u as Doc) as never, arrayFilters, filter))
        if (!changed.length) continue
      }
      if (keyOf(nd._id) !== keyOf(d._id))
        throw serverError("Performing an update on the path '_id' would modify the immutable field '_id'")
      if (keyOf(nd) !== keyOf(d)) {
        next.set(d, nd)
        modified += 1
      }
    }
    this.validate(c!, [...next.values()])
    const after = c!.docs.map((d) => next.get(d) ?? d)
    const v = this.uniqueViolation(c!, after)
    if (v) throw this.dupError(ref, v)
    c!.docs = after
    if (modified) this.dirty = true
    return {
      acknowledged: true,
      insertedId: null,
      matchedCount: targets.length,
      modifiedCount: modified,
      upsertedCount: 0,
    }
  }

  /** `$merge`: results meet the target's documents by `on`; the others there stay as they are. */
  private mergeInto(ref: CollRef, results: Doc[], spec: MergeSpec) {
    const target = this.coll(ref, true)!
    const same = (a: Doc, b: Doc) => spec.on.every((f) => keyOf(a[f]) === keyOf(b[f]))
    const docs = [...target.docs]
    for (const r of results) {
      const i = docs.findIndex((d) => same(d, r))
      if (i < 0) {
        if (spec.whenNotMatched === 'fail')
          throw serverError('$merge could not find a matching document in the target collection')
        if (spec.whenNotMatched === 'insert') docs.push(r._id === undefined ? { _id: this.oid(), ...r } : r)
      } else if (spec.whenMatched === 'fail')
        throw serverError(`E11000 duplicate key error collection: ${ref.db}.${ref.name} index: _id_`)
      else if (spec.whenMatched === 'replace') docs[i] = { ...r, _id: docs[i]!._id }
      else if (spec.whenMatched === 'merge') docs[i] = { ...docs[i]!, ...r, _id: docs[i]!._id }
    }
    this.validate(
      target,
      docs.filter((d) => !target.docs.includes(d)),
    )
    const v = this.uniqueViolation(target, docs)
    if (v) throw this.dupError(ref, v)
    target.docs = docs
    this.dirty = true
  }

  /** bulkWrite([{ insertOne: … }, { updateOne: … }, …], { ordered }): one result for all of them. */
  private bulkWrite(ref: CollRef, ops: unknown, opts: unknown): Doc {
    if (!Array.isArray(ops) || !ops.length)
      throw new MongoError('MongoInvalidArgumentError', 'Invalid BulkOperation, Batch cannot be empty')
    const ordered = !(isPlainObject(opts) && opts.ordered === false)
    const r = {
      insertedCount: 0,
      matchedCount: 0,
      modifiedCount: 0,
      deletedCount: 0,
      upsertedCount: 0,
      insertedIds: {} as Doc,
      upsertedIds: {} as Doc,
    }
    const errors: string[] = []
    ops.forEach((op, i) => {
      if (errors.length && ordered) return
      try {
        if (!isPlainObject(op) || Object.keys(op).length !== 1)
          throw new MongoError('MongoInvalidArgumentError', 'Invalid BulkOperation, Batch cannot be empty')
        const [kind, body] = Object.entries(op)[0]!
        const b = isPlainObject(body) ? body : {}
        const f = isPlainObject(b.filter) ? b.filter : {}
        if (kind === 'insertOne') {
          r.insertedIds[String(i)] = this.insert(ref, b.document, true)
          r.insertedCount += 1
        } else if (kind === 'updateOne' || kind === 'updateMany' || kind === 'replaceOne') {
          const res = this.write(
            ref,
            f,
            kind === 'replaceOne' ? b.replacement : b.update,
            { upsert: b.upsert === true },
            kind === 'updateMany',
            kind === 'replaceOne',
          )
          r.matchedCount += Number(res.matchedCount)
          r.modifiedCount += Number(res.modifiedCount)
          if (res.upsertedCount) {
            r.upsertedCount += 1
            r.upsertedIds[String(i)] = res.insertedId
          }
        } else if (kind === 'deleteOne' || kind === 'deleteMany') {
          const res = this.collMethod(ref, kind, [f], newMongoSession(ref.db)) as Doc
          r.deletedCount += Number(res.deletedCount)
        } else throw new MongoError('MongoInvalidArgumentError', `Invalid BulkWriteOperation: ${kind}`)
      } catch (e) {
        if (!(e instanceof MongoError)) throw e
        errors.push(`op ${i}: ${e.message.split('\n')[0]}`)
      }
    })
    if (errors.length)
      throw new MongoError(
        'MongoBulkWriteError',
        `${errors[0]!.replace(/^op \d+: /, '')}${errors.length > 1 ? ` (and ${errors.length - 1} more)` : ''}\nAdditional information: { insertedCount: ${r.insertedCount}, matchedCount: ${r.matchedCount}, modifiedCount: ${r.modifiedCount}, deletedCount: ${r.deletedCount}, upsertedCount: ${r.upsertedCount} }`,
      )
    return { acknowledged: true, ...r }
  }

  private collMethod(ref: CollRef, name: string, a: unknown[], session: MongoSession): unknown {
    const c = () => this.coll(ref)
    const filterArg = (i: number): Doc => {
      const f = a[i] ?? {}
      if (!isPlainObject(f))
        throw new MongoError('MongoInvalidArgumentError', 'Query filter must be a plain object or ObjectId')
      return f
    }
    switch (name) {
      case 'find':
        return new FindCursor(ref, filterArg(0), isPlainObject(a[1]) ? a[1] : undefined)
      case 'findOne': {
        const [d] = this.runCursor(
          Object.assign(new FindCursor(ref, filterArg(0), isPlainObject(a[1]) ? a[1] : undefined), { limitN: 1 }),
        )
        return d ?? null
      }
      case 'insertOne':
        return { acknowledged: true, insertedId: this.insert(ref, a[0]) }
      case 'insertMany': {
        if (!Array.isArray(a[0]))
          throw new MongoError('MongoInvalidArgumentError', 'Argument "docs" must be an array of documents')
        const ids: Doc = {}
        a[0].forEach((d, i) => (ids[String(i)] = this.insert(ref, d, true)))
        return { acknowledged: true, insertedIds: ids }
      }
      case 'updateOne':
      case 'updateMany':
        return this.write(ref, a[0], a[1], a[2], name === 'updateMany', false)
      case 'replaceOne':
        return this.write(ref, a[0], a[1], a[2], false, true)
      case 'deleteOne':
      case 'deleteMany': {
        const col = c()
        const hit = this.matches(col, filterArg(0))
        const gone = new Set(name === 'deleteOne' ? hit.slice(0, 1) : hit)
        if (col && gone.size) {
          col.docs = col.docs.filter((d) => !gone.has(d))
          this.dirty = true
        }
        return { acknowledged: true, deletedCount: gone.size }
      }
      case 'findOneAndReplace': {
        const col = c()
        const [d] = this.matches(col, filterArg(0))
        if (!d) return null
        const before = clone(d)
        this.write(ref, { _id: d._id }, a[1], {}, false, true)
        const ret = isPlainObject(a[2]) && a[2].returnDocument === 'after'
        return ret ? (this.docs(ref.db, ref.name).find((x) => keyOf(x._id) === keyOf(d._id)) ?? null) : before
      }
      case 'bulkWrite':
        return this.bulkWrite(ref, a[0], a[1])
      case 'stats': {
        const col = c()
        if (!col) throw serverError(`Collection [${ref.ns}] not found.`)
        const size = col.docs.reduce((n, d) => n + bsonSize(d), 0)
        return {
          ns: ref.ns,
          count: col.docs.length,
          size,
          avgObjSize: col.docs.length ? Math.round(size / col.docs.length) : 0,
          storageSize: Math.ceil((size + 4096) / 4096) * 4096,
          nindexes: col.indexes.length,
          totalIndexSize: col.indexes.length * 4096,
          indexSizes: Object.fromEntries(col.indexes.map((i) => [i.name, 4096])),
          ok: 1,
        }
      }
      case 'findOneAndUpdate':
      case 'findOneAndDelete': {
        const col = c()
        const [d] = this.matches(col, filterArg(0))
        if (!d) return null
        const before = clone(d)
        if (name === 'findOneAndDelete') {
          col!.docs = col!.docs.filter((x) => x !== d)
          this.dirty = true
          return before
        }
        this.write(ref, { _id: d._id }, a[1], {}, false, false)
        const ret = isPlainObject(a[2]) && a[2].returnDocument === 'after'
        return ret ? (this.docs(ref.db, ref.name).find((x) => keyOf(x._id) === keyOf(d._id)) ?? null) : before
      }
      case 'countDocuments':
      case 'count':
        return this.matches(c(), filterArg(0)).length
      case 'estimatedDocumentCount':
        return c()?.docs.length ?? 0
      case 'distinct': {
        const field = String(a[0])
        const out = new Map<string, unknown>()
        for (const d of this.matches(c(), filterArg(1))) {
          const v = getPath(d, field)
          for (const x of Array.isArray(v) ? v : [v]) if (x !== undefined) out.set(keyOf(x), x)
        }
        return [...out.values()].sort((x, y) => (keyOf(x) < keyOf(y) ? -1 : 1))
      }
      case 'aggregate': {
        const pipeline = a[0]
        if (!Array.isArray(pipeline)) throw new MongoError('MongoInvalidArgumentError', 'Pipeline must be an array')
        const last = pipeline[pipeline.length - 1] as Doc | undefined
        const outTo = isPlainObject(last) && typeof last.$out === 'string' ? last.$out : null
        const mergeTo = isPlainObject(last) && '$merge' in last ? mergeSpec(last.$merge) : null
        const stages = outTo || mergeTo ? pipeline.slice(0, -1) : pipeline
        if (stages.some((s) => isPlainObject(s) && ('$merge' in s || '$out' in s)))
          throw serverError('$merge and $out can only be the final stage in the pipeline')
        const result = mingoCall(() =>
          mingoAggregate(this.docs(ref.db, ref.name), stages as Doc[], {
            collectionResolver: (n: string) => this.docs(ref.db, n),
          }),
        ) as Doc[]
        const shaped = result.map((d) => ('_id' in d ? { _id: d._id, ...d } : d))
        if (mergeTo) {
          this.mergeInto(new CollRef(ref.db, mergeTo.into), shaped, mergeTo)
          session.rest = null
          return undefined
        }
        if (!outTo) return shaped
        const target = this.coll(new CollRef(ref.db, outTo), true)!
        target.docs = shaped.map((d) => (d._id === undefined ? { _id: this.oid(), ...d } : d))
        const v = this.uniqueViolation(target, target.docs)
        if (v) throw this.dupError(new CollRef(ref.db, outTo), v)
        this.dirty = true
        session.rest = null
        return undefined
      }
      case 'createIndex': {
        const keys = a[0]
        if (!isPlainObject(keys) || !Object.keys(keys).length) throw serverError('Index keys cannot be empty.')
        const key = Object.entries(keys).map(([f, d]): [string, 1 | -1] => {
          if (d === 'text' || d === '2dsphere' || d === 'hashed')
            throw notSupported(`'${String(d)}' 인덱스는 지원하지 않아요. 1(오름차순) · -1(내림차순)만 돼요.`)
          if (d !== 1 && d !== -1) throw serverError(`Values in the index key pattern can't be '${String(d)}'`)
          return [f, d]
        })
        const opts = isPlainObject(a[1]) ? a[1] : {}
        const nm = typeof opts.name === 'string' ? opts.name : indexName(key)
        const ttl = opts.expireAfterSeconds
        if (ttl !== undefined) {
          if (typeof ttl !== 'number' || !Number.isInteger(ttl) || ttl < 0)
            throw serverError("TTL index 'expireAfterSeconds' option must be a non-negative whole number")
          if (key.length > 1)
            throw serverError('TTL indexes are single-field indexes, compound indexes do not support TTL')
        }
        if (opts.sparse && opts.partialFilterExpression !== undefined)
          throw serverError('cannot mix "partialFilterExpression" and "sparse" options')
        if (opts.partialFilterExpression !== undefined) {
          if (!isPlainObject(opts.partialFilterExpression))
            throw serverError('partialFilterExpression must be an object')
          mingoCall(() => new Query(opts.partialFilterExpression as Doc))
        }
        const idx: IndexDef = {
          name: nm,
          key,
          ...(opts.unique ? { unique: true } : {}),
          ...(opts.sparse ? { sparse: true } : {}),
          ...(isPlainObject(opts.partialFilterExpression)
            ? { partialFilterExpression: clone(opts.partialFilterExpression) }
            : {}),
          ...(ttl !== undefined ? { expireAfterSeconds: ttl as number } : {}),
        }
        const col = this.coll(ref, true)!
        const same = col.indexes.find((i) => keyOf(i.key) === keyOf(key))
        if (same) {
          const sig = (i: IndexDef) =>
            keyOf([!!i.unique, !!i.sparse, i.partialFilterExpression ?? null, i.expireAfterSeconds ?? null])
          if (sig(same) !== sig(idx))
            throw serverError(
              `An existing index has the same name as the requested index. When index names are not specified, they are auto generated and can cause conflicts. Requested index: ${nm}, existing index: ${same.name}`,
            )
          return same.name
        }
        const v = this.uniqueViolation({ docs: col.docs, indexes: [idx] }, col.docs)
        if (v) throw this.dupError(ref, v)
        col.indexes.push(idx)
        this.dirty = true
        return nm
      }
      case 'getIndexes':
        return (c()?.indexes ?? []).map((i) => ({
          v: 2,
          key: Object.fromEntries(i.key),
          name: i.name,
          ...(i.unique ? { unique: true } : {}),
          ...(i.sparse ? { sparse: true } : {}),
          ...(i.partialFilterExpression ? { partialFilterExpression: i.partialFilterExpression } : {}),
          ...(i.expireAfterSeconds !== undefined ? { expireAfterSeconds: i.expireAfterSeconds } : {}),
        }))
      case 'dropIndex': {
        const col = c()
        const want = a[0]
        const idx = col?.indexes.find((i) =>
          typeof want === 'string'
            ? i.name === want
            : isPlainObject(want) && keyOf(Object.fromEntries(i.key)) === keyOf(want),
        )
        if (!idx) throw serverError(`index not found with name [${typeof want === 'string' ? want : inspect(want)}]`)
        if (idx.name === '_id_') throw serverError('cannot drop _id index')
        const was = col!.indexes.length
        col!.indexes = col!.indexes.filter((i) => i !== idx)
        this.dirty = true
        return { nIndexesWas: was, ok: 1 }
      }
      case 'dropIndexes': {
        const col = c()
        const was = col?.indexes.length ?? 0
        if (col) col.indexes = [ID_INDEX]
        this.dirty = true
        return { nIndexesWas: was, msg: 'non-_id indexes dropped for collection', ok: 1 }
      }
      case 'drop': {
        const existed = !!this.dbs.get(ref.db)?.delete(ref.name)
        if (existed) this.dirty = true
        return existed
      }
      case 'renameCollection': {
        const col = c()
        if (!col) throw serverError('source namespace does not exist')
        const to = String(a[0])
        if (this.dbs.get(ref.db)!.has(to)) throw serverError('target namespace exists')
        this.dbs.get(ref.db)!.delete(ref.name)
        this.dbs.get(ref.db)!.set(to, col)
        this.dirty = true
        return { ok: 1 }
      }
    }
    return undefined
  }
}

function describe(n: Node): string {
  if (n.k === 'id') return n.name
  if (n.k === 'member') return `${describe(n.of)}.${n.name}`
  if (n.k === 'call') return `${describe(n.fn)}(...)`
  return '(value)'
}

/** An error the way mongosh prints it. Out-of-scope features get a plain note. */
export function errorText(e: unknown): string {
  if (e instanceof MongoError) return e.kind === 'NotSupported' ? e.message : `${e.kind}: ${e.message}`
  return `Error: ${e instanceof Error ? e.message : String(e)}`
}
