import { beforeEach, describe, expect, it } from 'vitest'
import { Mongo, newMongoSession } from '../mongo/engine'
import type { MongoSession } from '../mongo/engine'
import { analyzeSchema, schemaProblem } from '../mongo/schema'

/** Validation, index options, TTL and bulkWrite: what mongosh 2 on MongoDB 7 does with them. */

let now = 1_700_000_000_000
let m: Mongo
let s: MongoSession
beforeEach(() => {
  now = 1_700_000_000_000
  m = new Mongo(() => now)
  s = newMongoSession()
})
const sh = (line: string) => m.run(line, s).join('\n')

const USER_SCHEMA =
  "{ $jsonSchema: { bsonType: 'object', required: ['name', 'age'], properties: { name: { bsonType: 'string', minLength: 2 }, age: { bsonType: 'int', minimum: 0, maximum: 150 }, role: { enum: ['admin', 'user'] } } } }"

describe('validation', () => {
  it('createCollection with a $jsonSchema validator refuses bad documents', () => {
    expect(sh(`db.createCollection('users', { validator: ${USER_SCHEMA} })`)).toContain('ok: 1')
    expect(sh("db.users.insertOne({ name: 'kim', age: 30 })")).toContain('acknowledged: true')
    const bad = sh("db.users.insertOne({ name: 'lee' })")
    expect(bad).toContain('MongoServerError')
    expect(bad).toContain('Document failed validation')
    expect(bad).toContain('age')
    expect(sh("db.users.insertOne({ name: 'park', age: 200 })")).toContain('Document failed validation')
    expect(sh("db.users.insertOne({ name: 'park', age: 20, role: 'boss' })")).toContain('Document failed validation')
    expect(sh('db.users.countDocuments()')).toBe('1')
  })

  it('updates are validated too', () => {
    sh(`db.createCollection('users', { validator: ${USER_SCHEMA} })`)
    sh("db.users.insertOne({ _id: 1, name: 'kim', age: 30 })")
    expect(sh("db.users.updateOne({ _id: 1 }, { $set: { age: 'thirty' } })")).toContain('Document failed validation')
    expect(sh('db.users.findOne().age')).toBe('30')
    expect(sh("db.users.updateOne({ _id: 1 }, { $unset: { name: '' } })")).toContain('Document failed validation')
  })

  it('query-operator validators work, and warn lets writes through', () => {
    sh("db.createCollection('orders', { validator: { qty: { $gt: 0 } }, validationAction: 'warn' })")
    expect(sh('db.orders.insertOne({ qty: -1 })')).toContain('acknowledged: true')
    sh("db.runCommand({ collMod: 'orders', validationAction: 'error' })")
    expect(sh('db.orders.insertOne({ qty: -2 })')).toContain('Document failed validation')
    expect(sh('db.orders.insertOne({ qty: 3 })')).toContain('acknowledged: true')
  })

  it('collMod adds and removes rules; getCollectionInfos shows them', () => {
    sh('db.items.insertOne({ x: 1 })')
    sh("db.runCommand({ collMod: 'items', validator: { $jsonSchema: { required: ['sku'] } } })")
    expect(sh('db.items.insertOne({ x: 2 })')).toContain('Document failed validation')
    expect(sh("db.getCollectionInfos({ name: 'items' })")).toContain("validationAction: 'error'")
    sh("db.runCommand({ collMod: 'items', validator: {} })")
    expect(sh('db.items.insertOne({ x: 3 })')).toContain('acknowledged: true')
    expect(sh("db.runCommand({ collMod: 'nope', validator: {} })")).toContain('ns does not exist')
    expect(sh('db.runCommand({ ping: 1 })')).toContain('ok: 1')
    expect(sh('db.runCommand({ frobnicate: 1 })')).toContain("no such command: 'frobnicate'")
  })

  it('unknown $jsonSchema keywords are refused up front', () => {
    expect(sh("db.createCollection('a', { validator: { $jsonSchema: { requird: ['x'] } } })")).toContain(
      'Unknown $jsonSchema keyword: requird',
    )
  })

  it('invalidDocs lists the documents a new rule would break', () => {
    sh("db.users.insertMany([{ name: 'kim', age: 30 }, { name: 'l' }])")
    const bad = m.invalidDocs('test', 'users', { $jsonSchema: { required: ['age'] } })
    expect(bad).toHaveLength(1)
    expect(bad[0]!.doc.name).toBe('l')
  })

  it('validators survive a dump and load', () => {
    sh(`db.createCollection('users', { validator: ${USER_SCHEMA} })`)
    const m2 = new Mongo(() => now)
    m2.load(JSON.parse(JSON.stringify(m.dump())))
    expect(m2.run("db.users.insertOne({ name: 'x' })", newMongoSession()).join('\n')).toContain(
      'Document failed validation',
    )
  })
})

describe('index options', () => {
  it('sparse unique indexes ignore documents without the field', () => {
    sh('db.users.createIndex({ email: 1 }, { unique: true, sparse: true })')
    sh("db.users.insertMany([{ name: 'a' }, { name: 'b' }, { email: 'x@y' }])")
    expect(sh('db.users.countDocuments()')).toBe('3')
    expect(sh("db.users.insertOne({ email: 'x@y' })")).toContain('E11000')
  })

  it('partial unique indexes only cover matching documents', () => {
    sh('db.users.createIndex({ name: 1 }, { unique: true, partialFilterExpression: { active: true } })')
    sh("db.users.insertMany([{ name: 'kim', active: false }, { name: 'kim', active: false }])")
    expect(sh("db.users.insertOne({ name: 'kim', active: true })")).toContain('acknowledged: true')
    expect(sh("db.users.insertOne({ name: 'kim', active: true })")).toContain('E11000')
    expect(sh('db.users.getIndexes()')).toContain('partialFilterExpression')
  })

  it('refuses mixing sparse and partial, and compound TTL', () => {
    expect(sh('db.a.createIndex({ x: 1 }, { sparse: true, partialFilterExpression: { x: 1 } })')).toContain(
      'cannot mix "partialFilterExpression" and "sparse" options',
    )
    expect(sh('db.a.createIndex({ x: 1, y: 1 }, { expireAfterSeconds: 60 })')).toContain(
      'TTL indexes are single-field indexes',
    )
  })

  it('TTL indexes delete expired documents', () => {
    sh('db.sessions.createIndex({ createdAt: 1 }, { expireAfterSeconds: 3600 })')
    sh("db.sessions.insertMany([{ u: 'a', createdAt: new Date() }, { u: 'b', createdAt: 'not a date' }])")
    now += 30 * 60 * 1000
    expect(sh('db.sessions.countDocuments()')).toBe('2')
    now += 31 * 60 * 1000
    expect(sh('db.sessions.countDocuments()')).toBe('1')
    expect(sh('db.sessions.findOne().u')).toBe('b')
    expect(sh('db.sessions.getIndexes()')).toContain('expireAfterSeconds: 3600')
  })
})

describe('more collection methods', () => {
  it('bulkWrite runs every kind of operation', () => {
    sh('db.c.insertMany([{ _id: 1, n: 1 }, { _id: 2, n: 2 }])')
    const out = sh(
      'db.c.bulkWrite([{ insertOne: { document: { _id: 3, n: 3 } } }, { updateOne: { filter: { _id: 1 }, update: { $inc: { n: 10 } } } }, { deleteOne: { filter: { _id: 2 } } }, { replaceOne: { filter: { _id: 9 }, replacement: { n: 9 }, upsert: true } }])',
    )
    expect(out).toContain('insertedCount: 1')
    expect(out).toContain('modifiedCount: 1')
    expect(out).toContain('deletedCount: 1')
    expect(out).toContain('upsertedCount: 1')
    expect(sh('db.c.findOne({ _id: 1 }).n')).toBe('11')
  })

  it('ordered bulkWrite stops at the first error; unordered keeps going', () => {
    sh('db.c.insertOne({ _id: 1 })')
    expect(
      sh('db.c.bulkWrite([{ insertOne: { document: { _id: 1 } } }, { insertOne: { document: { _id: 2 } } }])'),
    ).toContain('MongoBulkWriteError')
    expect(sh('db.c.countDocuments()')).toBe('1')
    sh(
      'db.c.bulkWrite([{ insertOne: { document: { _id: 1 } } }, { insertOne: { document: { _id: 3 } } }], { ordered: false })',
    )
    expect(sh('db.c.countDocuments()')).toBe('2')
  })

  it('findOneAndReplace returns the old document unless asked for the new one', () => {
    sh("db.c.insertOne({ _id: 1, name: 'old' })")
    expect(sh("db.c.findOneAndReplace({ _id: 1 }, { name: 'new' })")).toContain("name: 'old'")
    expect(sh("db.c.findOneAndReplace({ _id: 1 }, { name: 'newer' }, { returnDocument: 'after' })")).toContain(
      "name: 'newer'",
    )
  })

  it('stats counts documents and indexes', () => {
    sh('db.c.insertMany([{ a: 1 }, { a: 2 }])')
    sh('db.c.createIndex({ a: 1 })')
    const out = sh('db.c.stats()')
    expect(out).toContain('count: 2')
    expect(out).toContain('nindexes: 2')
  })
})

describe('schema helpers', () => {
  it('schemaProblem explains what is wrong', () => {
    expect(schemaProblem({ required: ['a'] }, {})).toContain('a')
    expect(schemaProblem({ properties: { a: { bsonType: 'string' } } }, { a: 1 })).toContain('a')
    expect(schemaProblem({ properties: { a: { pattern: '^x' } } }, { a: 'xy' })).toBeNull()
    expect(schemaProblem({ additionalProperties: false, properties: { a: {} } }, { _id: 1, a: 1, b: 2 })).toContain('b')
  })

  it('analyzeSchema reports presence and types', () => {
    const stats = analyzeSchema([
      { name: 'a', age: 1 },
      { name: 'b', age: '2' },
      { name: 'c', addr: { city: 'x' } },
    ])
    const age = stats.find((f) => f.path === 'age')!
    expect(age.presence).toBeCloseTo(2 / 3)
    expect(age.types.map(([t]) => t).sort()).toEqual(['int', 'string'])
    expect(stats.find((f) => f.path === 'addr.city')!.presence).toBe(1)
  })
})
