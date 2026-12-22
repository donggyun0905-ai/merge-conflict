import { beforeEach, describe, expect, it } from 'vitest'
import { isAttempt } from '../game/help'
import { Mongo, newMongoSession } from '../mongo/engine'
import type { MongoSession } from '../mongo/engine'
import { parse } from '../mongo/parse'
import { MONGO_DATA, runMongoLine, withMongo } from '../mongo/shell'
import { ObjectId, inspect } from '../mongo/values'
import { appsFor } from '../os/windows'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

/**
 * The Mongo shell against the real thing: each expectation is what mongosh 2 on MongoDB 7 prints
 * (mongodb.com manual pages), so what the player learns here works at a real prompt.
 */

let now = 1_700_000_000_000
let m: Mongo
let s: MongoSession
beforeEach(() => {
  now = 1_700_000_000_000
  m = new Mongo(() => now)
  s = newMongoSession()
})
const sh = (line: string) => m.run(line, s).join('\n')
/** Run a line and read its printed result back as data (for results we only check the values of). */
const value = (line: string): unknown => {
  const out = sh(line)
  return JSON.parse(
    out
      .replace(/ObjectId\('([0-9a-f]{24})'\)/g, '"$1"')
      .replace(/ISODate\('([^']+)'\)/g, '"$1"')
      .replace(/'((?:[^'\\]|\\.)*)'/g, (_, x: string) => JSON.stringify(x.replace(/\\'/g, "'")))
      .replace(/([{,]\s*)([A-Za-z_$][\w$]*):/g, '$1"$2":'),
  )
}

function seedUsers() {
  sh(
    "db.users.insertMany([{ _id: 1, name: 'kim', age: 30, team: 'data', tags: ['kafka', 'redis'] }, { _id: 2, name: 'lee', age: 24, team: 'web', tags: [] }, { _id: 3, name: 'park', age: 27, team: 'data' }])",
  )
}

describe('mongosh 문법 읽기', () => {
  it('객체 · 배열 · 문자열 · 정규식 · 생성자 · 체인', () => {
    const [st] = parse('db.users.find({ name: /^k/i, \'a.b\': [1, -2.5, "x"], ok: true }).sort({ age: -1 }).limit(2);')
    expect(st!.k).toBe('expr')
    expect(parse('show dbs')).toEqual([{ k: 'show', what: 'dbs' }])
    expect(parse('use shop')).toEqual([{ k: 'use', db: 'shop' }])
    expect(parse('db.a.find(); db.b.find()')).toHaveLength(2)
  })

  it('틀린 문법은 SyntaxError', () => {
    expect(sh('db.users.find(')).toBe('SyntaxError: Unexpected end of input.')
    expect(sh("db.users.find({ name: 'kim' )")).toMatch(/^SyntaxError: Unexpected token/)
    expect(sh('db.users.find({ name: "open })')).toBe('SyntaxError: Unterminated string constant.')
    expect(sh('foo.bar()')).toBe('ReferenceError: foo is not defined')
    expect(sh('db.users.fnd()')).toBe('TypeError: db.users.fnd is not a function')
  })
})

describe('출력 모양 (mongosh)', () => {
  it('짧으면 한 줄, 길면 2칸씩 들여 여러 줄', () => {
    expect(inspect({ a: 1, b: 'x', c: [1, 2], d: null })).toBe("{ a: 1, b: 'x', c: [ 1, 2 ], d: null }")
    expect(inspect({ s: "it's" })).toBe("{ s: 'it\\'s' }")
    expect(inspect({ 'a.b': 1, _id: new ObjectId('65a1b2c3d4e5f60718293a4b') })).toBe(
      "{ 'a.b': 1, _id: ObjectId('65a1b2c3d4e5f60718293a4b') }",
    )
    const long = inspect({ acknowledged: true, insertedId: null, matchedCount: 1, modifiedCount: 1, upsertedCount: 0 })
    expect(long.split('\n')).toEqual([
      '{',
      '  acknowledged: true,',
      '  insertedId: null,',
      '  matchedCount: 1,',
      '  modifiedCount: 1,',
      '  upsertedCount: 0',
      '}',
    ])
    expect(inspect(new Date('2026-03-02T09:00:00Z'))).toBe("ISODate('2026-03-02T09:00:00.000Z')")
    expect(inspect([])).toBe('[]')
  })

  it('show dbs · show collections · use', () => {
    expect(sh('show dbs')).toBe('admin   40.00 KiB\nconfig  60.00 KiB\nlocal   40.00 KiB')
    seedUsers()
    expect(sh('show dbs').split('\n').at(-1)).toMatch(/^test\s+\d+\.\d\d KiB$/)
    expect(sh('show collections')).toBe('users')
    expect(sh('use shop')).toBe('switched to db shop')
    expect(sh('use shop')).toBe('already on db shop')
    expect(sh('show collections')).toBe('')
    expect(sh('db.getName()')).toBe('shop')
    expect(sh('show tablez')).toBe('MongoshInvalidInputError: \'tablez\' is not a valid argument for "show".')
  })
})

describe('넣기 · 찾기', () => {
  it('insertOne 은 ObjectId 를 만들고, 같은 _id 는 E11000', () => {
    expect(sh("db.users.insertOne({ name: 'kim' })")).toBe(
      "{ acknowledged: true, insertedId: ObjectId('6553f1006d6f6e676f000001') }",
    )
    expect(new ObjectId('6553f1006d6f6e676f000001').getTimestamp().getTime()).toBe(now)
    sh('db.users.insertOne({ _id: 7 })')
    expect(sh('db.users.insertOne({ _id: 7 })')).toBe(
      'MongoServerError: E11000 duplicate key error collection: test.users index: _id_ dup key: { _id: 7 }',
    )
    expect(sh('db.users.insertMany([{ _id: 8 }, { _id: 7 }, { _id: 9 }])')).toMatch(/^MongoBulkWriteError: E11000/)
    // Ordered: the documents before the error went in, the ones after did not.
    expect(sh('db.users.countDocuments({ _id: { $in: [8, 9] } })')).toBe('1')
  })

  it('find: 조건 · 연산자 · 배열 · 정규식 · 점 표기', () => {
    seedUsers()
    sh("db.users.updateOne({ _id: 1 }, { $set: { 'addr.city': 'Seoul' } })")
    expect(value('db.users.find({ age: { $gte: 27 } }, { name: 1, _id: 0 })')).toEqual([
      { name: 'kim' },
      { name: 'park' },
    ])
    expect(value("db.users.find({ tags: 'redis' }, { name: 1 })")).toEqual([{ _id: 1, name: 'kim' }])
    expect(value('db.users.find({ tags: { $size: 0 } }, { _id: 1 })')).toEqual([{ _id: 2 }])
    expect(value('db.users.find({ name: /^P/i }, { _id: 1 })')).toEqual([{ _id: 3 }])
    expect(value("db.users.find({ 'addr.city': 'Seoul' }, { _id: 1 })")).toEqual([{ _id: 1 }])
    expect(value("db.users.find({ $or: [{ team: 'web' }, { age: { $gt: 29 } }] }, { _id: 1 })")).toEqual([
      { _id: 1 },
      { _id: 2 },
    ])
    expect(value('db.users.find({ tags: { $exists: false } }, { _id: 1 })')).toEqual([{ _id: 3 }])
    expect(sh('db.users.find({ $foo: 1 })')).toBe('MongoServerError: unknown top level operator: $foo')
    expect(sh('db.nothing.find({ $foo: 1 })')).toBe('MongoServerError: unknown top level operator: $foo')
    expect(sh('db.users.find({ age: 99 })')).toBe('')
  })

  it('sort · skip · limit · count · findOne · distinct · 프로젝션 순서', () => {
    seedUsers()
    expect(value('db.users.find({}, { age: 1 }).sort({ age: -1 }).skip(1).limit(1)')).toEqual([{ _id: 3, age: 27 }])
    expect(sh('db.users.find().count()')).toBe('3')
    expect(sh('db.users.countDocuments({ team: "data" })')).toBe('2')
    expect(sh('db.users.estimatedDocumentCount()')).toBe('3')
    expect(sh("db.users.findOne({ name: 'zzz' })")).toBe('null')
    expect(value("db.users.findOne({ name: 'lee' }, { team: 1, name: 1 })")).toEqual({
      _id: 2,
      name: 'lee',
      team: 'web',
    })
    expect(Object.keys(value("db.users.findOne({ name: 'lee' }, { team: 1, name: 1 })") as object)).toEqual([
      '_id',
      'name',
      'team',
    ])
    expect(value("db.users.distinct('team')")).toEqual(['data', 'web'])
    expect(value("db.users.distinct('tags')")).toEqual(['kafka', 'redis'])
    expect(sh('db.users.findOne().name')).toBe('kim')
  })

  it('20개가 넘으면 "it" 으로 다음 묶음', () => {
    sh(`db.n.insertMany([${Array.from({ length: 25 }, (_, i) => `{ _id: ${i} }`).join(', ')}])`)
    const first = sh('db.n.find()')
    expect(first.endsWith('Type "it" for more')).toBe(true)
    expect(first).toContain('_id: 19')
    expect(first).not.toContain('_id: 20')
    const next = sh('it')
    expect(next).toContain('_id: 24')
    expect(next).not.toContain('it" for more')
    expect(sh('it')).toBe('no cursor')
  })
})

describe('고치기 · 지우기', () => {
  beforeEach(seedUsers)

  it('updateOne / updateMany 결과와 연산자', () => {
    expect(value("db.users.updateMany({ team: 'data' }, { $inc: { age: 1 } })")).toEqual({
      acknowledged: true,
      insertedId: null,
      matchedCount: 2,
      modifiedCount: 2,
      upsertedCount: 0,
    })
    // Same value again: matched but not modified.
    expect(value('db.users.updateOne({ _id: 2 }, { $set: { team: "web" } })')).toMatchObject({
      matchedCount: 1,
      modifiedCount: 0,
    })
    sh("db.users.updateOne({ _id: 1 }, { $push: { tags: 'mongo' }, $unset: { team: '' } })")
    expect(value('db.users.findOne({ _id: 1 })')).toEqual({
      _id: 1,
      name: 'kim',
      age: 31,
      tags: ['kafka', 'redis', 'mongo'],
    })
    // Two operators on one field in one update: the server refuses, nothing changes.
    expect(sh("db.users.updateOne({ _id: 1 }, { $addToSet: { tags: 'kafka' }, $pull: { tags: 'redis' } })")).toMatch(
      /^MongoServerError: updating the path 'tags' would create a conflict at 'tags'$/i,
    )
    sh("db.users.updateOne({ _id: 1 }, { $pull: { tags: 'redis' }, $rename: { name: 'fullName' } })")
    expect(value('db.users.findOne({ _id: 1 })')).toEqual({
      _id: 1,
      age: 31,
      tags: ['kafka', 'mongo'],
      fullName: 'kim',
    })
  })

  it('연산자 없는 update 는 거절, _id 는 못 바꾼다', () => {
    expect(sh('db.users.updateOne({ _id: 1 }, { age: 5 })')).toBe(
      'MongoInvalidArgumentError: Update document requires atomic operators',
    )
    expect(sh('db.users.replaceOne({ _id: 1 }, { $set: { age: 5 } })')).toBe(
      'MongoInvalidArgumentError: Replacement document must not contain atomic operators',
    )
    expect(sh('db.users.updateOne({ _id: 1 }, { $set: { _id: 5 } })')).toBe(
      "MongoServerError: Performing an update on the path '_id' would modify the immutable field '_id'",
    )
    expect(sh('db.users.updateOne({ _id: 1 }, [{ $match: { a: 1 } }])')).toBe(
      'MongoServerError: $match is not allowed to be used within an update',
    )
  })

  it('파이프라인 업데이트는 문서 자기 값으로 새 값을 만든다', () => {
    sh('db.pay.insertMany([{ _id: 1, total: "1200" }, { _id: 2, total: 5 }])')
    expect(
      sh('db.pay.updateMany({ total: { $type: "string" } }, [{ $set: { total: { $toInt: "$total" } } }])'),
    ).toMatch(/modifiedCount: 1/)
    expect(sh('db.pay.countDocuments({ total: 1200 })')).toBe('1')
    expect(sh('db.pay.countDocuments({ total: 5 })')).toBe('1')
  })

  it('upsert 는 조건의 값으로 새 문서를 만든다, replaceOne 은 _id 만 남긴다', () => {
    const r = value(
      "db.users.updateOne({ name: 'choi', team: 'ops' }, { $set: { age: 40 } }, { upsert: true })",
    ) as Record<string, unknown>
    expect(r).toMatchObject({ matchedCount: 0, modifiedCount: 0, upsertedCount: 1 })
    expect(value("db.users.findOne({ name: 'choi' }, { _id: 0 })")).toEqual({ name: 'choi', team: 'ops', age: 40 })
    sh("db.users.replaceOne({ _id: 2 }, { nick: 'L' })")
    expect(value('db.users.findOne({ _id: 2 })')).toEqual({ _id: 2, nick: 'L' })
  })

  it('deleteOne · deleteMany · findOneAndUpdate · drop', () => {
    expect(sh("db.users.deleteOne({ team: 'data' })")).toBe('{ acknowledged: true, deletedCount: 1 }')
    expect(sh("db.users.deleteMany({ team: 'data' })")).toBe('{ acknowledged: true, deletedCount: 1 }')
    expect(
      value("db.users.findOneAndUpdate({ _id: 2 }, { $set: { age: 25 } }, { returnDocument: 'after' })"),
    ).toMatchObject({
      age: 25,
    })
    expect(sh('db.users.drop()')).toBe('true')
    expect(sh('db.users.drop()')).toBe('false')
    expect(sh('show collections')).toBe('')
  })
})

describe('집계', () => {
  beforeEach(() => {
    seedUsers()
    sh(
      'db.orders.insertMany([{ _id: 10, uid: 1, total: 100 }, { _id: 11, uid: 1, total: 50 }, { _id: 12, uid: 2, total: 70 }])',
    )
  })

  it('$match · $group · $sort', () => {
    expect(
      value(
        "db.orders.aggregate([{ $group: { _id: '$uid', sum: { $sum: '$total' }, n: { $sum: 1 } } }, { $sort: { sum: -1 } }])",
      ),
    ).toEqual([
      { _id: 1, sum: 150, n: 2 },
      { _id: 2, sum: 70, n: 1 },
    ])
    expect(value("db.users.aggregate([{ $match: { team: 'data' } }, { $count: 'n' }])")).toEqual([{ n: 2 }])
    expect(sh('db.users.aggregate([{ $bogus: 1 }])')).toMatch(/^MongoServerError: /)
  })

  it('$lookup 으로 다른 컬렉션 붙이기, $unwind, $project', () => {
    expect(
      value(
        "db.users.aggregate([{ $lookup: { from: 'orders', localField: '_id', foreignField: 'uid', as: 'o' } }, { $project: { name: 1, orders: { $size: '$o' } } }])",
      ),
    ).toEqual([
      { _id: 1, name: 'kim', orders: 2 },
      { _id: 2, name: 'lee', orders: 1 },
      { _id: 3, name: 'park', orders: 0 },
    ])
    expect(value("db.users.aggregate([{ $unwind: '$tags' }, { $project: { _id: 0, tags: 1 } }])")).toEqual([
      { tags: 'kafka' },
      { tags: 'redis' },
    ])
  })

  it('$out 은 결과를 새 컬렉션에 쓴다 (스키마 이관)', () => {
    expect(
      sh("db.users.aggregate([{ $project: { name: 1, profile: { team: '$team' } } }, { $out: 'users_v2' }])"),
    ).toBe('')
    expect(value('db.users_v2.findOne({ _id: 3 })')).toEqual({ _id: 3, name: 'park', profile: { team: 'data' } })
  })

  it('$merge 는 _id 가 같으면 합치고 없으면 넣으며, 다른 문서는 남긴다', () => {
    sh("db.totals.insertMany([{ _id: 1, note: '그대로', n: 0 }, { _id: 9, n: 5 }])")
    const run =
      "db.users.aggregate([{ $match: { _id: { $lte: 2 } } }, { $project: { n: '$_id' } }, { $merge: 'totals' }])"
    expect(sh(run)).toBe('')
    sh(run) // 다시 돌려도 같다
    expect(value('db.totals.find().sort({ _id: 1 })')).toEqual([
      { _id: 1, note: '그대로', n: 1 },
      { _id: 2, n: 2 },
      { _id: 9, n: 5 },
    ])
    sh(
      "db.users.aggregate([{ $project: { n: 'x' } }, { $merge: { into: 'totals', whenMatched: 'keepExisting', whenNotMatched: 'discard' } }])",
    )
    expect(value('db.totals.countDocuments({})')).toBe(3)
    expect(value('db.totals.findOne({ _id: 2 })')).toEqual({ _id: 2, n: 2 })
    expect(sh("db.users.aggregate([{ $merge: 'x' }, { $limit: 1 }])")).toMatch(/final stage/)
  })

  it('aggregate 뒤에 .toArray() · .pretty() 를 붙여도 된다', () => {
    expect(value('db.users.aggregate([{ $limit: 1 }, { $project: { _id: 1 } }]).toArray()')).toEqual([{ _id: 1 }])
    expect(value('db.users.aggregate([{ $limit: 1 }, { $project: { _id: 1 } }]).pretty()')).toEqual([{ _id: 1 }])
  })

  it('배열 한 칸만 고치기: items.$ 와 arrayFilters', () => {
    sh("db.baskets.insertOne({ _id: 1, items: [{ sku: 'a', s: 0 }, { sku: 'b', s: 0 }, { sku: 'c', s: 0 }] })")
    sh("db.baskets.updateOne({ _id: 1, 'items.sku': 'b' }, { $set: { 'items.$.s': 1 } })")
    sh("db.baskets.updateOne({ _id: 1 }, { $set: { 'items.$[x].s': 2 } }, { arrayFilters: [{ 'x.sku': 'c' }] })")
    expect(value('db.baskets.findOne({ _id: 1 })')).toEqual({
      _id: 1,
      items: [
        { sku: 'a', s: 0 },
        { sku: 'b', s: 1 },
        { sku: 'c', s: 2 },
      ],
    })
  })
})

describe('인덱스와 explain', () => {
  beforeEach(() => {
    sh(
      `db.logs.insertMany([${Array.from({ length: 50 }, (_, i) => `{ _id: ${i}, user: 'u${i % 10}', level: ${i % 3} }`).join(', ')}])`,
    )
  })

  it('인덱스 없이는 COLLSCAN 으로 전부 훑는다', () => {
    const e = value("db.logs.find({ user: 'u3' }).explain('executionStats')") as {
      queryPlanner: { winningPlan: { stage: string } }
      executionStats: { nReturned: number; totalDocsExamined: number; totalKeysExamined: number }
    }
    expect(e.queryPlanner.winningPlan.stage).toBe('COLLSCAN')
    expect(e.executionStats).toMatchObject({ nReturned: 5, totalDocsExamined: 50, totalKeysExamined: 0 })
  })

  it('인덱스를 만들면 IXSCAN, 읽는 문서가 줄어든다', () => {
    expect(sh('db.logs.createIndex({ user: 1 })')).toBe('user_1')
    expect(sh('db.logs.createIndex({ user: 1 })')).toBe('user_1') // already there
    const e = value("db.logs.find({ user: 'u3' }).explain('executionStats')") as {
      queryPlanner: { winningPlan: { stage: string; inputStage: { stage: string; indexName: string } } }
      executionStats: { nReturned: number; totalDocsExamined: number; totalKeysExamined: number }
    }
    expect(e.queryPlanner.winningPlan).toMatchObject({
      stage: 'FETCH',
      inputStage: { stage: 'IXSCAN', indexName: 'user_1' },
    })
    expect(e.executionStats).toMatchObject({ nReturned: 5, totalDocsExamined: 5, totalKeysExamined: 5 })
    // A filter that cannot use it ($ne) is still a full scan.
    expect(sh("db.logs.find({ user: { $ne: 'u3' } }).explain().queryPlanner.winningPlan.stage")).toBe('COLLSCAN')
    // The default verbosity has no executionStats.
    expect(sh("db.logs.find({ user: 'u3' }).explain().executionStats")).toBe('')
  })

  it('복합 인덱스는 앞 필드부터, 인덱스 안 쓰는 정렬은 SORT 단계', () => {
    sh('db.logs.createIndex({ user: 1, level: -1 })')
    expect(sh("db.logs.find({ user: 'u1', level: 1 }).explain().queryPlanner.winningPlan.inputStage.indexName")).toBe(
      'user_1_level_-1',
    )
    expect(sh('db.logs.find({ level: 1 }).explain().queryPlanner.winningPlan.stage')).toBe('COLLSCAN')
    expect(sh("db.logs.find({ user: 'u1' }).sort({ _id: -1 }).explain().queryPlanner.winningPlan.stage")).toBe('SORT')
  })

  it('같다 조건 + 정렬 필드 순서(ESR) 인덱스는 SORT 없이 limit 만큼만 읽는다', () => {
    sh('db.logs.createIndex({ user: 1 })')
    const q = "db.logs.find({ user: 'u1' }).sort({ level: -1 }).limit(2).explain('executionStats')"
    expect(sh(`${q}.queryPlanner.winningPlan.inputStage.stage`)).toBe('SORT')
    expect(sh(`${q}.executionStats.totalDocsExamined`)).toBe('5')
    sh('db.logs.createIndex({ user: 1, level: 1 })')
    expect(sh(`${q}.queryPlanner.winningPlan.inputStage.stage`)).toBe('FETCH')
    expect(sh(`${q}.queryPlanner.winningPlan.inputStage.inputStage.indexName`)).toBe('user_1_level_1')
    expect(sh(`${q}.queryPlanner.winningPlan.inputStage.inputStage.direction`)).toBe('backward')
    expect(sh(`${q}.executionStats.totalDocsExamined`)).toBe('2')
  })

  it('getIndexes · dropIndex · _id 인덱스는 못 지운다', () => {
    sh('db.logs.createIndex({ level: 1 }, { name: "by_level" })')
    expect(value('db.logs.getIndexes()')).toEqual([
      { v: 2, key: { _id: 1 }, name: '_id_' },
      { v: 2, key: { level: 1 }, name: 'by_level' },
    ])
    expect(sh("db.logs.dropIndex('_id_')")).toBe('MongoServerError: cannot drop _id index')
    expect(sh("db.logs.dropIndex('nope')")).toBe('MongoServerError: index not found with name [nope]')
    expect(sh('db.logs.dropIndex({ level: 1 })')).toBe('{ nIndexesWas: 2, ok: 1 }')
  })

  it('unique 인덱스: 중복이 있으면 못 만들고, 만든 뒤엔 중복을 막는다 (없는 필드도 null 로 하나)', () => {
    expect(sh('db.logs.createIndex({ user: 1 }, { unique: true })')).toMatch(
      /^MongoServerError: E11000 duplicate key error collection: test\.logs index: user_1 dup key: \{ user: "u0" \}$/,
    )
    sh("db.members.insertOne({ email: 'a@x.io' })")
    expect(sh('db.members.createIndex({ email: 1 }, { unique: true })')).toBe('email_1')
    expect(sh("db.members.insertOne({ email: 'a@x.io' })")).toMatch(
      /E11000 .* index: email_1 dup key: \{ email: "a@x.io" \}/,
    )
    sh('db.members.insertOne({ name: "no email" })')
    expect(sh('db.members.insertOne({ name: "also none" })')).toMatch(/dup key: \{ email: null \}/)
    expect(sh("db.members.updateOne({ email: 'a@x.io' }, { $set: { email: null } })")).toMatch(/E11000/)
    expect(sh("db.members.createIndex({ bio: 'text' })")).toMatch(/'text' 인덱스는 지원하지 않아요/)
  })
})

describe('저장 · 터미널 · 앱', () => {
  let t = testWorkspace(freshDisk())
  async function term(line: string): Promise<string> {
    const from = t.output.length
    await t.shell.run(line)
    return plainText(t.output.slice(from).join('')).trimEnd()
  }
  beforeEach(() => {
    t = testWorkspace(freshDisk())
  })

  it('ObjectId · 날짜 · 정규식 · 인덱스가 디스크에 남는다', async () => {
    const session = newMongoSession('shop')
    await runMongoLine(
      t.ws.disk,
      "db.orders.insertOne({ at: ISODate('2026-03-02T09:00:00Z'), re: /a+/i, ref: ObjectId('65a1b2c3d4e5f60718293a4b') })",
      session,
    )
    await runMongoLine(t.ws.disk, 'db.orders.createIndex({ at: -1 }, { unique: true })', session)
    expect(await t.ws.disk.exists(MONGO_DATA)).toBe(true)
    const docs = await withMongo(t.ws.disk, (x) => x.docs('shop', 'orders'))
    expect(docs[0]!.at).toBeInstanceOf(Date)
    expect(docs[0]!.re).toBeInstanceOf(RegExp)
    expect(docs[0]!.ref).toBeInstanceOf(ObjectId)
    expect(
      await runMongoLine(t.ws.disk, "db.orders.find({ ref: ObjectId('65a1b2c3d4e5f60718293a4b') }).count()", session),
    ).toEqual(['1'])
    expect(await withMongo(t.ws.disk, (x) => x.indexes('shop', 'orders').map((i) => i.name))).toEqual(['_id_', 'at_-1'])
  })

  it('터미널 mongosh --eval 은 같은 서버', async () => {
    expect(await term('mongosh shop --eval "db.items.insertOne({ _id: 1, name: \'pen\' })"')).toBe(
      '{ acknowledged: true, insertedId: 1 }',
    )
    expect(await term('mongosh mongodb://localhost:27017/shop --quiet --eval "db.items.findOne()"')).toBe(
      "{ _id: 1, name: 'pen' }",
    )
    expect(await term('mongosh --eval "db.items.countDocuments()"')).toBe('0') // the test db
    expect(await term('mongosh')).toMatch(/대화형 모드는 지원하지 않아요/)
    expect(await term('mongosh mongodb://db.prod:27017/shop --eval "1"')).toMatch(/^MongoNetworkError/)
  })

  it('Mongo 쓰기만 헛손질로 세고, 앱은 주니어부터', () => {
    expect(isAttempt('db.users.deleteMany({})', 'mongo')).toBe(true)
    expect(isAttempt('db.users.createIndex({ a: 1 })', 'mongo')).toBe(true)
    expect(isAttempt('db.users.aggregate([{ $out: "b" }])', 'mongo')).toBe(true)
    expect(isAttempt('db.users.find({ a: 1 }).explain()', 'mongo')).toBe(false)
    expect(isAttempt('db.users.countDocuments()', 'mongo')).toBe(false)
    expect(isAttempt(`mongosh shop --eval 'db.users.updateMany({}, { $set: { a: 1 } })'`, 'shell')).toBe(true)
    expect(isAttempt(`mongosh shop --eval 'db.users.getIndexes()'`, 'shell')).toBe(false)
    expect(appsFor('intern').map((a) => a.id)).not.toContain('mongo')
    expect(appsFor('junior').map((a) => a.id)).toContain('mongo')
  })
})

describe('컬렉션 탐색기(GUI)가 쓰는 API', () => {
  const seeded = () => {
    const m = new Mongo(() => 1_700_000_000_000)
    m.seed(
      'shop',
      'orders',
      Array.from({ length: 30 }, (_, i) => ({ _id: i + 1, status: i % 3 ? 'paid' : 'new', total: i * 10 })),
    )
    return m
  }

  it('입력칸의 값은 셸과 같은 문법으로 읽고, 비면 기본값', () => {
    const m = seeded()
    expect(m.value("{ status: 'paid', total: { $gt: 100 } }")).toEqual({ status: 'paid', total: { $gt: 100 } })
    expect(m.value('[1, 2]')).toEqual([1, 2])
    expect(m.value('   ')).toEqual({})
    expect(m.value('', null)).toBeNull()
    expect(m.value("ObjectId('65a1b2c3d4e5f60718293a4b')")).toBeInstanceOf(ObjectId)
    expect(() => m.value('{ a: 1 }; { b: 2 }')).toThrow(/one value/)
  })

  it('쿼리바: 필터 · 프로젝션 · 정렬 · 건너뛰기 · 최대', () => {
    const m = seeded()
    const got = m.findDocs('shop', 'orders', {
      filter: { status: 'new' },
      projection: { _id: 1 },
      sort: { total: -1 },
      skip: 1,
      limit: 3,
    })
    expect(got).toEqual([{ _id: 25 }, { _id: 22 }, { _id: 19 }])
    expect(m.findDocs('shop', 'orders', {})).toHaveLength(30)
  })

  it('Explain: 인덱스 전에는 COLLSCAN, 후에는 IXSCAN', () => {
    const m = seeded()
    const before = m.explainFind('shop', 'orders', { filter: { status: 'new' } })
    expect((before.queryPlanner as { winningPlan: { stage: string } }).winningPlan.stage).toBe('COLLSCAN')
    expect(before.executionStats).toMatchObject({ nReturned: 10, totalDocsExamined: 30, totalKeysExamined: 0 })
    m.callColl('shop', 'orders', 'createIndex', [{ status: 1 }])
    const after = m.explainFind('shop', 'orders', { filter: { status: 'new' } })
    expect(after.queryPlanner).toMatchObject({
      winningPlan: { stage: 'FETCH', inputStage: { stage: 'IXSCAN', indexName: 'status_1' } },
    })
    expect(after.executionStats).toMatchObject({ nReturned: 10, totalDocsExamined: 10, totalKeysExamined: 10 })
  })

  it('수정 · 삭제 · 집계 $out 은 셸 메서드 그대로 (오류도 같음)', () => {
    const m = seeded()
    m.callColl('shop', 'orders', 'replaceOne', [{ _id: 1 }, { status: 'refunded', total: 0 }])
    expect(m.findDocs('shop', 'orders', { filter: { _id: 1 } })).toEqual([{ _id: 1, status: 'refunded', total: 0 }])
    m.callColl('shop', 'orders', 'deleteOne', [{ _id: 2 }])
    expect(m.docs('shop', 'orders')).toHaveLength(29)
    expect(() => m.callColl('shop', 'orders', 'insertOne', [{ _id: 3 }])).toThrow(/E11000 duplicate key/)
    expect(() => m.callColl('shop', 'orders', 'fnd', [])).toThrow(/db.orders.fnd is not a function/)
    m.callColl('shop', 'orders', 'aggregate', [[{ $group: { _id: '$status', n: { $sum: 1 } } }, { $out: 'by_status' }]])
    expect(m.collections('shop')).toContain('by_status')
    expect(m.findDocs('shop', 'by_status', { sort: { _id: 1 } })).toEqual([
      { _id: 'new', n: 9 },
      { _id: 'paid', n: 19 },
      { _id: 'refunded', n: 1 },
    ])
  })
})
