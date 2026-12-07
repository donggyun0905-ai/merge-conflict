import type { RefEntry } from './types'

/**
 * MongoDB: the shell methods used every day, run as `mongosh 데이터베이스 --eval '…'` in the
 * terminal (the Mongo shell app takes the same `db.…` lines). Examples start from an empty server
 * and put a few documents in first.
 */
const m = (db: string, js: string) => `mongosh ${db} --eval '${js}'`

const MEMBERS = m(
  'shop',
  'db.members.insertMany([{ _id: 1, name: "김하늘", grade: "gold", points: 1200, city: "seoul" }, { _id: 2, name: "이서준", grade: "basic", points: 300, city: "busan" }, { _id: 3, name: "박유나", grade: "gold", points: 800, city: "seoul" }, { _id: 4, name: "최도윤", grade: "silver", points: 450 }])',
)
const ORDERS = m(
  'shop',
  'db.orders.insertMany([{ _id: 1, user: 1, amount: 12000, status: "paid" }, { _id: 2, user: 2, amount: 5000, status: "paid" }, { _id: 3, user: 1, amount: 30000, status: "refunded" }, { _id: 4, user: 3, amount: 8000, status: "paid" }, { _id: 5, user: 1, amount: 4000, status: "paid" }])',
)
const call = (method: string) => new RegExp(`\\.(${method})\\s*\\(`)

export const mongoEntries: RefEntry[] = [
  {
    id: 'mongo-insert',
    name: 'insertOne · insertMany',
    summary: '문서 넣기',
    syntax: ['db.컬렉션.insertOne({ … })', 'db.컬렉션.insertMany([{ … }, { … }])'],
    body: 'MongoDB 는 행 대신 **문서**(JSON 같은 객체)를 컬렉션에 넣어요. 컬렉션은 처음 넣을 때 저절로 생겨요. `_id` 를 안 주면 ObjectId 가 붙어요. 문서마다 필드가 달라도 되지만, 그래서 모양이 뒤섞이기 쉬워요.',
    options: [
      ['_id', '문서 고유 키 (같으면 오류)'],
      ['insertMany([...], { ordered: false })', '중간에 실패해도 나머지는 넣기'],
    ],
    examples: [
      {
        title: '하나 · 여러 개 넣기',
        steps: [
          {
            cmd: m('shop', 'db.members.insertOne({ _id: 1, name: "김하늘", grade: "gold" })'),
            out: '{ acknowledged: true, insertedId: 1 }',
          },
          {
            cmd: m(
              'shop',
              'db.members.insertMany([{ _id: 2, name: "이서준" }, { _id: 3, name: "박유나", tags: ["vip"] }])',
            ),
            out: "{ acknowledged: true, insertedIds: { '0': 2, '1': 3 } }",
          },
          {
            cmd: m('shop', 'db.members.insertOne({ _id: 1, name: "중복" })'),
            out: 'MongoServerError: E11000 duplicate key error collection: shop.members index: _id_ dup key: { _id: 1 }',
          },
        ],
      },
    ],
    cautions: ['`_id` 가 겹치면 그 문서는 안 들어가요(E11000 duplicate key).'],
    chapters: ['mongo-migration'],
    seeAlso: ['mongo-find', 'mongo-update'],
    pattern: call('insertOne|insertMany'),
  },
  {
    id: 'mongo-find',
    name: 'find · findOne',
    summary: '조건에 맞는 문서 찾기 (필드 고르기)',
    syntax: ['db.컬렉션.find(조건, 보여 줄 필드)', 'db.컬렉션.findOne(조건)'],
    body: '조건은 `{ 필드: 값 }` 모양이에요. 여러 필드를 적으면 AND. 두 번째 인자로 보여 줄 필드를 고르고(`{ name: 1 }`), `_id` 를 빼려면 `_id: 0`. `findOne` 은 첫 문서 하나만.',
    options: [
      ['{ a: 1, b: "x" }', 'a 가 1 이고 b 가 "x"'],
      ['{ "profile.name": "kim" }', '안쪽 문서 필드 (점 표기, 따옴표 필수)'],
      ['{ name: 1, _id: 0 }', '보여 줄 필드 (projection)'],
    ],
    examples: [
      {
        title: '골드 회원 이름만',
        setup: [MEMBERS],
        steps: [
          {
            cmd: m('shop', 'db.members.find({ grade: "gold" }, { name: 1, _id: 0 })'),
            out: "[ { name: '김하늘' }, { name: '박유나' } ]",
          },
          {
            cmd: m('shop', 'db.members.findOne({ city: "busan" })'),
            out: "{ _id: 2, name: '이서준', grade: 'basic', points: 300, city: 'busan' }",
          },
        ],
      },
    ],
    cautions: ['조건 없는 `find()` 는 컬렉션 전체예요. 문서가 많으면 `limit` 을 붙여요.'],
    chapters: ['mongo-index'],
    seeAlso: ['mongo-operators', 'mongo-sort'],
    pattern: call('find|findOne'),
  },
  {
    id: 'mongo-operators',
    name: '$gt · $in · $exists',
    summary: '비교 · 목록 · 필드가 있는지',
    syntax: [
      '{ 필드: { $gt: 값 } }',
      '{ 필드: { $in: [a, b] } }',
      '{ 필드: { $exists: false } }',
      '{ $or: [{ … }, { … }] }',
    ],
    body: '같다 말고 다른 조건은 `$` 로 시작하는 연산자로 적어요. `$exists` 는 스키마가 섞인 컬렉션에서 옛 모양 문서를 찾을 때 자주 써요.',
    options: [
      ['$gt · $gte · $lt · $lte · $ne', '크다 · 크거나 같다 · 작다 · 작거나 같다 · 다르다'],
      ['$in · $nin', '목록 중 하나 · 아님'],
      ['$exists', '필드가 있는지 (값이 null 이어도 있음)'],
      ['$or · $and', '조건 묶기'],
    ],
    examples: [
      {
        title: '포인트 많은 회원 · 도시가 없는 문서',
        setup: [MEMBERS],
        steps: [
          {
            cmd: m('shop', 'db.members.find({ points: { $gte: 800 } }, { name: 1 })'),
            out: "[ { _id: 1, name: '김하늘' }, { _id: 3, name: '박유나' } ]",
          },
          {
            cmd: m('shop', 'db.members.find({ grade: { $in: ["silver", "basic"] } }, { name: 1, _id: 0 })'),
            out: "[ { name: '이서준' }, { name: '최도윤' } ]",
          },
          { cmd: m('shop', 'db.members.countDocuments({ city: { $exists: false } })'), out: '1' },
        ],
      },
    ],
    cautions: ["셸에서 `--eval '…'` 로 쓸 땐 바깥은 작은따옴표, 안의 글자는 큰따옴표로 감싸요."],
    chapters: ['mongo-migration'],
    seeAlso: ['mongo-find', 'mongo-count'],
    pattern: /\$(gt|gte|lt|lte|in|exists|or)\b/,
  },
  {
    id: 'mongo-sort',
    name: 'sort · limit · skip',
    summary: '정렬하고 일부만',
    syntax: ['db.컬렉션.find(…).sort({ 필드: -1 }).limit(n)', '.skip(n)'],
    body: '`sort` 의 1 은 오름차순, -1 은 내림차순. "최근 20개" 는 `sort({ sentAt: -1 }).limit(20)`. 정렬 필드에 맞는 인덱스가 없으면 전부 읽어 메모리에서 정렬해요(explain 의 SORT 단계).',
    options: [
      ['sort({ a: 1, b: -1 })', 'a 오름차순, 같으면 b 내림차순'],
      ['limit(n)', 'n 개만'],
      ['skip(n)', '앞의 n 개 건너뛰기 (페이지)'],
    ],
    examples: [
      {
        title: '포인트 높은 순 두 명',
        setup: [MEMBERS],
        steps: [
          {
            cmd: m('shop', 'db.members.find({}, { name: 1, points: 1 }).sort({ points: -1 }).limit(2)'),
            out: "[\n  { _id: 1, name: '김하늘', points: 1200 },\n  { _id: 3, name: '박유나', points: 800 }\n]",
          },
        ],
      },
    ],
    cautions: ['`skip` 이 크면 그만큼 읽고 버려서 느려요. 큰 페이지는 마지막 값 다음부터 찾는 방식으로.'],
    chapters: ['mongo-index'],
    seeAlso: ['mongo-index', 'mongo-explain'],
    pattern: call('sort|limit|skip'),
  },
  {
    id: 'mongo-update',
    name: 'updateOne · updateMany',
    summary: '문서 고치기 ($set · $inc · $unset · $rename)',
    syntax: [
      'db.컬렉션.updateOne(조건, { $set: { … } })',
      'db.컬렉션.updateMany(조건, { $inc: { … }, $unset: { … } })',
    ],
    body: '두 번째 인자는 **무엇을 어떻게 바꿀지** 연산자로 적어요. `$set` 없이 객체만 주면 오류예요(문서를 통째로 바꾸는 건 replaceOne). 스키마 이관은 `$rename` 으로 필드 이름 · 위치를 옮겨요.',
    options: [
      ['$set · $unset', '필드 값 쓰기 · 필드 지우기'],
      ['$inc', '숫자 더하기'],
      ['$rename', '필드 이름 바꾸기 (점 표기로 안쪽 문서로 옮기기도)'],
      ['$push · $addToSet', '배열에 넣기 · 없을 때만 넣기'],
      ['{ upsert: true }', '맞는 문서가 없으면 새로 넣기'],
    ],
    examples: [
      {
        title: '등급 올리고 포인트 더하기',
        setup: [MEMBERS],
        steps: [
          {
            cmd: m('shop', 'db.members.updateOne({ _id: 2 }, { $set: { grade: "silver" }, $inc: { points: 500 } })'),
            out: '{\n  acknowledged: true,\n  insertedId: null,\n  matchedCount: 1,\n  modifiedCount: 1,\n  upsertedCount: 0\n}',
          },
          {
            cmd: m('shop', 'db.members.findOne({ _id: 2 })'),
            out: "{ _id: 2, name: '이서준', grade: 'silver', points: 800, city: 'busan' }",
          },
        ],
      },
      {
        title: '이관: 필드를 안쪽 문서로 옮기기',
        setup: [MEMBERS],
        steps: [
          {
            cmd: m(
              'shop',
              'db.members.updateMany({ grade: "gold" }, { $rename: { name: "profile.name" }, $set: { schemaVersion: 2 } })',
            ),
            out: '{\n  acknowledged: true,\n  insertedId: null,\n  matchedCount: 2,\n  modifiedCount: 2,\n  upsertedCount: 0\n}',
          },
          {
            cmd: m('shop', 'db.members.findOne({ _id: 1 })'),
            out: "{\n  _id: 1,\n  grade: 'gold',\n  points: 1200,\n  city: 'seoul',\n  profile: { name: '김하늘' },\n  schemaVersion: 2\n}",
          },
        ],
      },
    ],
    cautions: ['`updateMany({}, …)` 은 전부 바꿔요. 같은 조건으로 `countDocuments` 를 먼저 해 봐요.'],
    danger: '이관 전에는 `aggregate([{ $out: "백업이름" }])` 으로 컬렉션을 통째로 백업해요. 되돌릴 곳이 먼저예요.',
    chapters: ['mongo-migration'],
    seeAlso: ['mongo-aggregate', 'mongo-delete'],
    pattern: call('updateOne|updateMany'),
  },
  {
    id: 'mongo-delete',
    name: 'deleteOne · deleteMany',
    summary: '문서 지우기',
    syntax: ['db.컬렉션.deleteOne(조건)', 'db.컬렉션.deleteMany(조건)'],
    body: '조건에 맞는 문서를 지워요. 결과의 `deletedCount` 가 지운 개수예요. 되돌릴 수 없으니 같은 조건으로 먼저 세 보고 지워요.',
    options: [
      ['deleteOne', '맞는 첫 문서 하나'],
      ['deleteMany', '맞는 문서 전부'],
    ],
    examples: [
      {
        title: '세고 나서 지우기',
        setup: [ORDERS],
        steps: [
          { cmd: m('shop', 'db.orders.countDocuments({ status: "refunded" })'), out: '1' },
          {
            cmd: m('shop', 'db.orders.deleteMany({ status: "refunded" })'),
            out: '{ acknowledged: true, deletedCount: 1 }',
          },
          { cmd: m('shop', 'db.orders.countDocuments()'), out: '4' },
        ],
      },
    ],
    cautions: ['`deleteMany({})` 는 컬렉션의 모든 문서를 지워요.'],
    danger: '운영 DB 에서 지우기 전엔 백업(`$out`)과 같은 조건의 `countDocuments` 를 먼저.',
    chapters: ['mongo-migration'],
    seeAlso: ['mongo-count', 'mongo-update'],
    pattern: call('deleteOne|deleteMany'),
  },
  {
    id: 'mongo-count',
    name: 'countDocuments · distinct',
    summary: '개수 · 서로 다른 값',
    syntax: ['db.컬렉션.countDocuments(조건)', 'db.컬렉션.distinct(필드, 조건)'],
    body: '바꾸기 전 · 후에 개수를 세는 게 데이터 작업의 기본이에요. `distinct` 는 필드에 어떤 값들이 있는지 보여 줘서 이상한 값(오타 · 옛 값)을 찾기 좋아요.',
    options: [
      ['countDocuments()', '전부'],
      ['countDocuments(조건)', '조건에 맞는 것만'],
      ['distinct("필드")', '서로 다른 값 목록'],
    ],
    examples: [
      {
        title: '등급 종류와 개수',
        setup: [MEMBERS],
        steps: [
          { cmd: m('shop', 'db.members.distinct("grade")'), out: "[ 'basic', 'gold', 'silver' ]" },
          { cmd: m('shop', 'db.members.countDocuments({ grade: "gold" })'), out: '2' },
        ],
      },
    ],
    cautions: ['`count()` 는 옛 방식이에요. `countDocuments` 를 써요.'],
    chapters: ['mongo-migration'],
    seeAlso: ['mongo-aggregate', 'mongo-operators'],
    pattern: call('countDocuments|distinct'),
  },
  {
    id: 'mongo-aggregate',
    name: 'aggregate ($match · $group · $out)',
    summary: '단계별로 모으고 계산하기',
    syntax: ['db.컬렉션.aggregate([{ $match: … }, { $group: { _id: "$필드", n: { $sum: 1 } } }, { $sort: … }])'],
    body: '문서가 단계(stage)를 차례로 지나며 걸러지고 묶여요. SQL 의 WHERE → GROUP BY → ORDER BY 와 비슷해요. 마지막에 `$out` 을 두면 결과를 새 컬렉션에 써요(백업에도 써요).',
    options: [
      ['$match', '거르기 (find 의 조건과 같음, 맨 앞에 두면 빠름)'],
      ['$group', '묶기: `_id` 가 묶는 기준, `$sum` · `$avg` · `$max`'],
      ['$sort · $limit · $project', '정렬 · 개수 · 필드 고르기'],
      ['$out', '결과를 컬렉션에 쓰기 (있으면 덮어씀)'],
    ],
    examples: [
      {
        title: '회원별 결제 합계',
        setup: [ORDERS],
        steps: [
          {
            cmd: m(
              'shop',
              'db.orders.aggregate([{ $match: { status: "paid" } }, { $group: { _id: "$user", total: { $sum: "$amount" }, n: { $sum: 1 } } }, { $sort: { total: -1 } }])',
            ),
            out: '[\n  { _id: 1, total: 16000, n: 2 },\n  { _id: 3, total: 8000, n: 1 },\n  { _id: 2, total: 5000, n: 1 }\n]',
          },
        ],
      },
      {
        title: '컬렉션 통째로 백업',
        setup: [ORDERS],
        steps: [
          { cmd: m('shop', 'db.orders.aggregate([{ $out: "orders_backup_0306" }])'), out: '' },
          { cmd: m('shop', 'db.orders_backup_0306.countDocuments()'), out: '5' },
        ],
      },
    ],
    cautions: ['필드 값을 가리킬 땐 `"$amount"` 처럼 `$` 를 붙인 글자로 적어요.'],
    chapters: ['mongo-migration'],
    seeAlso: ['mongo-count', 'mongo-update'],
    pattern: call('aggregate'),
  },
  {
    id: 'mongo-index',
    name: 'createIndex · getIndexes · dropIndex',
    summary: '인덱스 만들기 · 보기 · 지우기',
    syntax: ['db.컬렉션.createIndex({ 필드: 1, 필드: -1 })', 'db.컬렉션.getIndexes()', 'db.컬렉션.dropIndex("이름")'],
    body: '인덱스는 필드 순서가 전부예요. 복합 인덱스는 **ESR**: 같다(Equality) 조건 필드 → 정렬(Sort) 필드 → 범위(Range) 필드. 앞부분만 같은 인덱스(`{ userId: 1 }`)는 새 복합 인덱스가 대신하니 지워요.',
    options: [
      ['{ a: 1 } · { a: -1 }', '오름차순 · 내림차순'],
      ['{ unique: true }', '같은 값 금지'],
      ['{ name: "이름" }', '인덱스 이름 정하기 (기본은 a_1_b_-1)'],
    ],
    examples: [
      {
        title: '만들고 지우기',
        setup: [ORDERS],
        steps: [
          { cmd: m('shop', 'db.orders.createIndex({ user: 1 })'), out: 'user_1' },
          { cmd: m('shop', 'db.orders.createIndex({ user: 1, amount: -1 })'), out: 'user_1_amount_-1' },
          { cmd: m('shop', 'db.orders.dropIndex("user_1")'), out: '{ nIndexesWas: 3, ok: 1 }' },
          {
            cmd: m('shop', 'db.orders.getIndexes()'),
            out: "[\n  { v: 2, key: { _id: 1 }, name: '_id_' },\n  { v: 2, key: { user: 1, amount: -1 }, name: 'user_1_amount_-1' }\n]",
          },
        ],
      },
    ],
    cautions: ['인덱스는 쓰기마다 같이 갱신돼요. 안 쓰는 인덱스는 비용만 들어요.', '`_id_` 인덱스는 지울 수 없어요.'],
    chapters: ['mongo-index'],
    seeAlso: ['mongo-explain', 'mongo-sort'],
    pattern: call('createIndex|getIndexes|dropIndex'),
  },
  {
    id: 'mongo-explain',
    name: 'explain("executionStats")',
    summary: '쿼리가 어떻게 실행됐는지 (느린 쿼리 원인)',
    syntax: ['db.컬렉션.find(…).sort(…).explain("executionStats")'],
    body: '`winningPlan` 에서 **COLLSCAN**(전부 훑음) · **IXSCAN**(인덱스) · **SORT**(메모리 정렬)를 보고, `executionStats` 에서 돌려준 수(nReturned)와 읽은 수(totalDocsExamined)를 비교해요. 20개 보려고 1200개 읽었다면 인덱스가 맞지 않는 거예요.',
    options: [
      ['queryPlanner.winningPlan', '고른 실행 계획 (단계가 안쪽으로 겹쳐 있음)'],
      ['executionStats', 'nReturned · totalKeysExamined · totalDocsExamined'],
      ['"queryPlanner"', '실행하지 않고 계획만'],
    ],
    examples: [
      {
        title: '인덱스 전후',
        setup: [ORDERS],
        steps: [
          {
            cmd: m('shop', 'db.orders.find({ user: 1 }).explain("executionStats").executionStats'),
            out: '{\n  executionSuccess: true,\n  nReturned: 3,\n  executionTimeMillis: 0,\n  totalKeysExamined: 0,\n  totalDocsExamined: 5\n}',
          },
          { cmd: m('shop', 'db.orders.createIndex({ user: 1 })'), out: 'user_1' },
          {
            cmd: m('shop', 'db.orders.find({ user: 1 }).explain("executionStats").queryPlanner.winningPlan'),
            out: "{\n  stage: 'FETCH',\n  inputStage: {\n    stage: 'IXSCAN',\n    keyPattern: { user: 1 },\n    indexName: 'user_1',\n    direction: 'forward'\n  }\n}",
          },
          {
            cmd: m('shop', 'db.orders.find({ user: 1 }).explain("executionStats").executionStats'),
            out: '{\n  executionSuccess: true,\n  nReturned: 3,\n  executionTimeMillis: 0,\n  totalKeysExamined: 3,\n  totalDocsExamined: 3\n}',
          },
        ],
      },
    ],
    cautions: ['`$ne` · `$nin` 처럼 "아닌 것" 조건은 인덱스를 잘 못 써요.'],
    chapters: ['mongo-index'],
    seeAlso: ['mongo-index', 'mongo-sort'],
    pattern: call('explain'),
  },
  {
    id: 'mongo-validation',
    name: '$jsonSchema 검증',
    summary: '컬렉션에 들어올 문서 모양 정하기',
    syntax: [
      'db.createCollection("이름", { validator: { $jsonSchema: { … } } })',
      'db.runCommand({ collMod: "이름", validator: { … }, validationAction: "error" })',
    ],
    body: '스키마가 자유로운 대신 모양이 뒤섞이기 쉬워요. **validator** 를 걸면 쓰기마다 서버가 검사해서 어긋난 문서는 `Document failed validation` 으로 거절해요. 이미 있는 컬렉션에는 `collMod` 로 걸고, 지금 규칙은 `db.getCollectionInfos()` 로 봐요.',
    options: [
      ['required: ["a", "b"]', '꼭 있어야 하는 필드'],
      ['properties: { a: { bsonType: "int", minimum: 0 } }', '필드마다 타입 · 범위 · 길이 · 패턴'],
      ['enum: ["paid", "refunded"]', '정해진 값만'],
      ['additionalProperties: false', '정한 필드 말고는 못 넣음 (_id 는 됨)'],
      ['validationAction: "warn"', '거절하지 않고 기록만 (옮기는 중일 때)'],
    ],
    examples: [
      {
        title: '규칙을 걸고 어긋난 문서 넣어 보기',
        steps: [
          {
            cmd: m(
              'shop',
              'db.createCollection("payments", { validator: { $jsonSchema: { required: ["user", "amount"], properties: { amount: { bsonType: "int", minimum: 1 }, status: { enum: ["paid", "refunded"] } } } } })',
            ),
            out: '{ ok: 1 }',
          },
          {
            cmd: m('shop', 'db.payments.insertOne({ _id: 1, user: 1, amount: 12000, status: "paid" })'),
            out: '{ acknowledged: true, insertedId: 1 }',
          },
          {
            cmd: m('shop', 'db.payments.insertOne({ _id: 2, user: 2, amount: 0 })'),
            out: "MongoServerError: Document failed validation\nAdditional information: { failingDocumentId: 2, reason: 'amount 는 1 이상이어야 해요 (지금 0)' }",
          },
        ],
      },
    ],
    cautions: [
      '규칙을 새로 걸어도 이미 있는 문서는 그대로예요. 그 문서를 고칠 때 규칙에 맞춰야 해요.',
      '숫자를 그냥 쓰면 int 로 들어가요. 소수가 섞이면 bsonType 을 "number" 로 두세요.',
    ],
    chapters: ['mongo-migration'],
    seeAlso: ['mongo-insert', 'mongo-index'],
    pattern: /\$jsonSchema|collMod|getCollectionInfos/,
  },
  {
    id: 'mongo-ttl',
    name: 'TTL · sparse · partial 인덱스',
    summary: '오래된 문서 자동 삭제, 일부 문서만 담는 인덱스',
    syntax: [
      'db.컬렉션.createIndex({ 날짜필드: 1 }, { expireAfterSeconds: 초 })',
      'db.컬렉션.createIndex({ 필드: 1 }, { unique: true, partialFilterExpression: { … } })',
    ],
    body: '**TTL** 인덱스는 날짜 필드가 정한 초보다 오래된 문서를 서버가 알아서 지워요 (세션 · 인증 코드 · 로그). **sparse** 는 필드가 없는 문서를 빼고, **partial** 은 필터에 맞는 문서만 인덱스에 넣어요. unique 와 같이 쓰면 "활성 회원끼리만 이메일이 겹치면 안 됨" 같은 규칙이 돼요.',
    options: [
      ['expireAfterSeconds: 3600', '한 시간 지난 문서 삭제 (필드 하나짜리 인덱스만)'],
      ['sparse: true', '필드가 없는 문서는 인덱스에서 빠짐'],
      ['partialFilterExpression: { active: true }', '맞는 문서만 인덱스에 (sparse 와 같이 못 씀)'],
    ],
    examples: [
      {
        title: '활성 회원끼리만 이메일이 겹치지 않게',
        steps: [
          {
            cmd: m(
              'shop',
              'db.members.createIndex({ email: 1 }, { unique: true, partialFilterExpression: { active: true } })',
            ),
            out: 'email_1',
          },
          {
            cmd: m(
              'shop',
              'db.members.insertMany([{ _id: 1, email: "a@x.kr", active: false }, { _id: 2, email: "a@x.kr", active: true }])',
            ),
            out: "{ acknowledged: true, insertedIds: { '0': 1, '1': 2 } }",
          },
          {
            cmd: m('shop', 'db.members.insertOne({ _id: 3, email: "a@x.kr", active: true })'),
            out: 'MongoServerError: E11000 duplicate key error collection: shop.members index: email_1 dup key: { email: "a@x.kr" }',
          },
        ],
      },
      {
        title: '세션은 30분 뒤 지우기',
        steps: [
          {
            cmd: m('shop', 'db.sessions.createIndex({ createdAt: 1 }, { expireAfterSeconds: 1800 })'),
            out: 'createdAt_1',
          },
        ],
      },
    ],
    cautions: [
      'TTL 은 날짜(Date) 값에만 걸려요. 문자열 날짜는 영원히 안 지워져요.',
      '진짜 서버는 60초마다 지우니 시간이 지나도 잠깐 남아 있을 수 있어요.',
    ],
    chapters: ['mongo-index'],
    seeAlso: ['mongo-index', 'mongo-validation'],
    pattern: /expireAfterSeconds|partialFilterExpression|sparse/,
  },
]
