import { kafkaTheory, redisTheory } from './theory'
import { airflowHard, kafkaHard, mongoHard, sparkHard } from './hard'
import { ANSWER, numbered, rand, sum, top } from './kit'
import type { Spec } from './kit'
import type { BankCheck, BankSetup } from './types'

/**
 * Data-platform problems: Redis keys under daily:*, the Mongo database `daily`, Kafka topics
 * daily-*, and CSV files read with DuckDB.
 */

// ── Redis ───────────────────────────────────────────────────────────────────

const R = (...cmds: string[][]): BankSetup => ({ redis: cmds })
const BASE = [
  ['SET', 'daily:config:theme', 'light'],
  ['SET', 'daily:banner:old', '설 연휴 운행 안내'],
  ['SET', 'daily:banner:new', '3월 노선 개편'],
  ['SET', 'daily:visits', '41'],
  ['SET', 'daily:session:u101', '{"user":101}'],
  ['SET', 'daily:session:u102', '{"user":102}'],
  ['SET', 'daily:session:u103', '{"user":103}'],
  ['SET', 'daily:cache:map:1', '{}'],
  ['SET', 'daily:cache:map:2', '{}'],
  ['SET', 'daily:cache:map:3', '{}'],
  ['SET', 'daily:cache:bus:1', '{}'],
  ['HSET', 'daily:user:7', 'name', '김하늘', 'grade', 'silver', 'points', '1200'],
  ['HSET', 'daily:user:8', 'name', '이도윤', 'grade', 'gold', 'points', '300'],
  ['ZADD', 'daily:walk:rank', '8200', 'user:3', '12000', 'user:5', '9100', 'user:7'],
  ['SADD', 'daily:blocked:ips', '10.0.0.9', '10.0.0.13'],
  ['RPUSH', 'daily:jobs', 'report:0301', 'report:0302'],
]
const has = (key: string, exists = true): BankCheck => ({ redis: { key, exists } })
const cmd = (c: string[], reply: string): BankCheck => ({ redisCmd: { cmd: c, reply } })
const sh = (s: string) => ({ sh: s })

function redis(
  level: 1 | 2 | 3,
  title: string,
  text: string,
  hint: string,
  check: BankCheck[],
  solve: string[],
  extra: string[][] = [],
): Spec {
  return { level, title, text, hint, setup: [R(...BASE, ...extra)], check, solve: solve.map(sh) }
}

const redisProblems: Spec[] = [
  redis(
    1,
    '지난 배너 지우기',
    '연휴가 끝났어요. daily:banner:old 키만 지워 주세요(새 배너는 남겨요).',
    'redis-cli DEL 키',
    [has('daily:banner:old', false), has('daily:banner:new')],
    ['redis-cli DEL daily:banner:old'],
  ),
  redis(
    1,
    '오늘 공지 넣기',
    'daily:notice:today 키에 "10시 점검" 을 넣어 주세요.',
    'redis-cli SET 키 "값" (띄어쓰기가 있으면 따옴표).',
    [{ redis: { key: 'daily:notice:today', value: '10시 점검' } }],
    ['redis-cli SET daily:notice:today "10시 점검"'],
  ),
  redis(
    1,
    '인증번호는 3분만',
    'daily:otp:1042 에 인증번호 583920 을 넣고 180초 뒤 사라지게 해 주세요.',
    'SET 키 값 EX 초',
    [{ redis: { key: 'daily:otp:1042', value: '583920', ttlMax: 180 } }],
    ['redis-cli SET daily:otp:1042 583920 EX 180'],
  ),
  redis(
    1,
    '세션 하나 만료',
    'daily:session:u101 이 10분(600초) 뒤 만료되게 해 주세요.',
    'EXPIRE 키 초',
    [{ redis: { key: 'daily:session:u101', ttlMax: 600 } }, { redis: { key: 'daily:session:u102', persist: true } }],
    ['redis-cli EXPIRE daily:session:u101 600'],
  ),
  redis(
    1,
    '설정은 만료 없이',
    'daily:config:theme 에 실수로 만료가 걸렸어요. 만료를 없애 주세요(값은 그대로).',
    'PERSIST 키 는 TTL 을 지워요. TTL 로 -1 인지 확인해요.',
    [{ redis: { key: 'daily:config:theme', value: 'light', persist: true } }],
    ['redis-cli PERSIST daily:config:theme'],
    [['EXPIRE', 'daily:config:theme', '30']],
  ),
  redis(
    1,
    '방문 수 하나 올리기',
    '방문 수 daily:visits 를 1 올려 주세요.',
    'INCR 키 는 숫자를 1 올려요(읽고 쓰는 사이에 다른 요청이 끼지 않아요).',
    [{ redis: { key: 'daily:visits', value: '42' } }],
    ['redis-cli INCR daily:visits'],
  ),
  redis(
    2,
    '포인트 적립',
    'daily:user:7 의 points 에 500 을 더해 주세요.',
    'HINCRBY 키 필드 수',
    [cmd(['HGET', 'daily:user:7', 'points'], '1700'), cmd(['HGET', 'daily:user:7', 'grade'], 'silver')],
    ['redis-cli HINCRBY daily:user:7 points 500'],
  ),
  redis(
    2,
    '등급 올리기',
    'daily:user:7 의 grade 를 gold 로 바꿔 주세요. 다른 필드는 그대로예요.',
    'HSET 키 필드 값 (해시 전체를 SET 으로 덮으면 다른 필드가 사라져요).',
    [cmd(['HGET', 'daily:user:7', 'grade'], 'gold'), cmd(['HGET', 'daily:user:7', 'points'], '1200')],
    ['redis-cli HSET daily:user:7 grade gold'],
  ),
  redis(
    2,
    '걸음 수 더하기',
    '걷기 랭킹 daily:walk:rank 에서 user:3 의 점수에 오늘 걸음 4000 을 더해 주세요.',
    'ZINCRBY 키 더할수 멤버',
    [cmd(['ZSCORE', 'daily:walk:rank', 'user:3'], '12200')],
    ['redis-cli ZINCRBY daily:walk:rank 4000 user:3'],
  ),
  redis(
    2,
    '랭킹 1등 점수',
    `걷기 랭킹 daily:walk:rank 의 1등 점수를 ${ANSWER} 에 적어 주세요.`,
    'ZREVRANGE 키 0 0 WITHSCORES 로 1등을 보고, ZSCORE 로 점수만 꺼내요.',
    [{ answer: '12000' }],
    [`redis-cli ZSCORE daily:walk:rank user:5 > ${ANSWER}`],
  ),
  redis(
    2,
    'IP 차단 추가',
    '공격하는 IP 10.0.0.21 을 차단 목록 daily:blocked:ips(집합)에 넣어 주세요.',
    'SADD 키 멤버',
    [cmd(['SISMEMBER', 'daily:blocked:ips', '10.0.0.21'], '1'), cmd(['SCARD', 'daily:blocked:ips'], '3')],
    ['redis-cli SADD daily:blocked:ips 10.0.0.21'],
  ),
  redis(
    2,
    'IP 차단 풀기',
    '10.0.0.9 는 사내 VPN 이었어요. 차단 목록에서 빼 주세요.',
    'SREM 키 멤버',
    [cmd(['SISMEMBER', 'daily:blocked:ips', '10.0.0.9'], '0'), cmd(['SCARD', 'daily:blocked:ips'], '1')],
    ['redis-cli SREM daily:blocked:ips 10.0.0.9'],
  ),
  redis(
    2,
    '작업 큐에 넣기',
    '작업 큐 daily:jobs(리스트) 맨 뒤에 report:0303 을 넣어 주세요.',
    'RPUSH 는 뒤에, LPUSH 는 앞에 넣어요. LRANGE 키 0 -1 로 확인.',
    [cmd(['LRANGE', 'daily:jobs', '0', '-1'], 'report:0301\nreport:0302\nreport:0303')],
    ['redis-cli RPUSH daily:jobs report:0303'],
  ),
  redis(
    2,
    '지도 캐시만 비우기',
    '지도 캐시(daily:cache:map:*)만 모두 지워 주세요. 버스 캐시는 남겨요.',
    '--scan --pattern 으로 찾아 xargs 로 DEL',
    [
      has('daily:cache:map:1', false),
      has('daily:cache:map:2', false),
      has('daily:cache:map:3', false),
      has('daily:cache:bus:1'),
    ],
    ['redis-cli --scan --pattern "daily:cache:map:*" | xargs -I{} redis-cli DEL {}'],
  ),
  redis(
    3,
    '세션 모두 만료 걸기',
    '로그인 세션(daily:session:*) 모두가 30분(1800초) 안에 만료되게 해 주세요. 설정 키는 그대로.',
    '--scan 으로 세션 키만 찾아 xargs 로 EXPIRE 키 1800',
    [
      { redis: { key: 'daily:session:u101', ttlMax: 1800 } },
      { redis: { key: 'daily:session:u102', ttlMax: 1800 } },
      { redis: { key: 'daily:session:u103', ttlMax: 1800 } },
      { redis: { key: 'daily:config:theme', persist: true } },
    ],
    ['redis-cli --scan --pattern "daily:session:*" | xargs -I{} redis-cli EXPIRE {} 1800'],
  ),
  redis(
    2,
    '키 이름 바꾸기',
    'daily:banner:new 를 daily:banner:current 로 이름을 바꿔 주세요.',
    'RENAME 옛키 새키',
    [has('daily:banner:new', false), { redis: { key: 'daily:banner:current', value: '3월 노선 개편' } }],
    ['redis-cli RENAME daily:banner:new daily:banner:current'],
  ),
  redis(
    1,
    '세션 몇 개',
    `로그인 세션 키(daily:session:*)가 몇 개인지 ${ANSWER} 에 적어 주세요.`,
    'KEYS 대신 --scan --pattern 을 쓰고 wc -l 로 세요.',
    [{ answer: '3' }],
    [`redis-cli --scan --pattern "daily:session:*" | wc -l > ${ANSWER}`],
  ),
  redis(
    3,
    '포인트 옮기기',
    'daily:user:7 의 포인트 200 을 daily:user:8 로 옮겨 주세요(한쪽에서 빼고 다른 쪽에 더하기).',
    'HINCRBY 는 음수도 더할 수 있어요.',
    [cmd(['HGET', 'daily:user:7', 'points'], '1000'), cmd(['HGET', 'daily:user:8', 'points'], '500')],
    ['redis-cli HINCRBY daily:user:7 points -200', 'redis-cli HINCRBY daily:user:8 points 200'],
  ),
  redis(
    2,
    '없을 때만 넣기',
    '배포 잠금 키 daily:lock:deploy 가 없을 때만 값 me 로 만들어 주세요(이미 있으면 건드리지 않음). 지금은 없어요.',
    'SET 키 값 NX 는 키가 없을 때만 넣어요.',
    [{ redis: { key: 'daily:lock:deploy', value: 'me' } }],
    ['redis-cli SET daily:lock:deploy me NX'],
  ),
  redis(
    3,
    '잠금은 꼭 만료와 같이',
    '배포 잠금 daily:lock:deploy 를 값 me 로, 없을 때만, 60초 뒤 자동으로 풀리게 한 번에 걸어 주세요.',
    'SET 키 값 NX EX 초 를 한 명령으로. 따로 하면 그사이 죽었을 때 잠금이 영원히 남아요.',
    [{ redis: { key: 'daily:lock:deploy', value: 'me', ttlMax: 60 } }],
    ['redis-cli SET daily:lock:deploy me NX EX 60'],
  ),
]

// ── Mongo ───────────────────────────────────────────────────────────────────

const rm = rand(404)
const LINES = ['2호선', '1호선', '5호선', '신분당선']
const TRIPS = Array.from({ length: 30 }, (_, i) => ({
  tripId: 9000 + i,
  userId: 100 + (i % 6),
  line: i % 4 === 0 ? '2호선' : rm.pick(LINES),
  minutes: 5 + rm.int(0, 50),
  status: i % 9 === 4 ? 'test' : 'done',
  ...(i % 5 === 1 ? { legacy: true } : {}),
  tags: i % 3 === 0 ? ['commute'] : [],
}))
const USERS = [
  { userId: 100, name: '김하늘', grade: 'basic', points: 300 },
  { userId: 101, name: '이도윤', grade: 'gold', points: 2100 },
  { userId: 102, name: '박서연', grade: 'basic', points: 800 },
  { userId: 103, name: '최지호', grade: 'silver', points: 1200 },
  { userId: 104, name: '정민서', grade: 'basic', points: 50 },
  { userId: 105, name: '강예준', grade: 'silver', points: 900 },
]
const mongoSetup: BankSetup[] = [{ mongo: { coll: 'trips', docs: TRIPS } }, { mongo: { coll: 'users', docs: USERS } }]
const m = (q: string) => ({ sh: `mongosh daily --eval '${q}'` })
const count = (coll: string, filter: Record<string, unknown>, n: number): BankCheck => ({
  mongo: { coll, filter, count: n },
})
const TRIP_N = TRIPS.length

function mongo(level: 1 | 2 | 3, title: string, text: string, hint: string, check: BankCheck[], solve: string[]): Spec {
  return {
    level,
    title,
    text: `${text} (daily DB: trips · users)`,
    hint: `mongosh daily --eval '…' 로 실행해요. ${hint}`,
    setup: mongoSetup,
    check,
    solve: solve.map(m),
  }
}

const mongoProblems: Spec[] = [
  mongo(
    1,
    '시험 기록 지우기',
    'trips 에서 status 가 "test" 인 기록을 모두 지워 주세요.',
    'deleteMany({조건})',
    [count('trips', { status: 'test' }, 0), count('trips', {}, TRIPS.filter((t) => t.status !== 'test').length)],
    ['db.trips.deleteMany({status: "test"})'],
  ),
  mongo(
    1,
    '2호선 이용 건수',
    `trips 에서 line 이 "2호선" 인 문서 수를 ${ANSWER} 에 적어 주세요.`,
    'countDocuments({조건}) 결과를 > 로 저장해요.',
    [{ answer: String(TRIPS.filter((t) => t.line === '2호선').length) }],
    [`db.trips.countDocuments({line: "2호선"})' > '${ANSWER}`],
  ),
  mongo(
    1,
    '회원 등급 바꾸기',
    'users 에서 userId 104 의 grade 를 "silver" 로 바꿔 주세요.',
    'updateOne({조건}, {$set: {필드: 값}})',
    [count('users', { userId: 104, grade: 'silver' }, 1), count('users', { grade: 'basic' }, 2)],
    ['db.users.updateOne({userId: 104}, {$set: {grade: "silver"}})'],
  ),
  mongo(
    1,
    '새 회원 넣기',
    'users 에 { userId: 106, name: "조하은", grade: "basic", points: 0 } 을 넣어 주세요.',
    'insertOne({…})',
    [count('users', { userId: 106, name: '조하은' }, 1), count('users', {}, USERS.length + 1)],
    ['db.users.insertOne({userId: 106, name: "조하은", grade: "basic", points: 0})'],
  ),
  mongo(
    2,
    '이벤트 포인트',
    'basic 등급 회원 모두에게 points 를 100 씩 더해 주세요.',
    'updateMany({조건}, {$inc: {points: 100}})',
    [
      count('users', { userId: 100, points: 400 }, 1),
      count('users', { userId: 102, points: 900 }, 1),
      count('users', { userId: 101, points: 2100 }, 1),
    ],
    ['db.users.updateMany({grade: "basic"}, {$inc: {points: 100}})'],
  ),
  mongo(
    2,
    '옛 필드 정리',
    'trips 의 legacy 필드는 더 안 써요. 모든 문서에서 legacy 필드를 지워 주세요.',
    'updateMany({}, {$unset: {legacy: ""}})',
    [count('trips', { legacy: { $exists: true } }, 0), count('trips', {}, TRIP_N)],
    ['db.trips.updateMany({}, {$unset: {legacy: ""}})'],
  ),
  mongo(
    2,
    '회원별 조회 인덱스',
    'trips 를 userId 로 자주 찾아요. userId 인덱스를 만들어 주세요.',
    'createIndex({userId: 1})',
    [{ mongoIndex: { coll: 'trips', fields: ['userId'] } }],
    ['db.trips.createIndex({userId: 1})'],
  ),
  mongo(
    2,
    '회원의 최근 이용 인덱스',
    'find({userId: 102}).sort({tripId: -1}) 조회가 느려요. 이 조회에 맞는 복합 인덱스를 만들어 주세요.',
    '같음 조건 다음 정렬: createIndex({userId: 1, tripId: -1})',
    [{ mongoIndex: { coll: 'trips', fields: ['userId', 'tripId'] } }],
    ['db.trips.createIndex({userId: 1, tripId: -1})'],
  ),
  mongo(
    2,
    '노선 몇 개',
    `trips 에 나오는 노선(line)은 서로 다른 것이 몇 개인지 ${ANSWER} 에 적어 주세요.`,
    'distinct("line").length',
    [{ answer: String(new Set(TRIPS.map((t) => t.line)).size) }],
    [`db.trips.distinct("line").length' > '${ANSWER}`],
  ),
  mongo(
    2,
    '포인트 1000 넘는 사람',
    `users 에서 points 가 1000 보다 많은 회원 수를 ${ANSWER} 에 적어 주세요.`,
    'countDocuments({points: {$gt: 1000}})',
    [{ answer: String(USERS.filter((u) => u.points > 1000).length) }],
    [`db.users.countDocuments({points: {$gt: 1000}})' > '${ANSWER}`],
  ),
  mongo(
    2,
    '태그 붙이기',
    'tripId 9001 기록의 tags 배열에 "late" 를 넣어 주세요.',
    'updateOne({tripId: 9001}, {$push: {tags: "late"}})',
    [count('trips', { tripId: 9001, tags: 'late' }, 1)],
    ['db.trips.updateOne({tripId: 9001}, {$push: {tags: "late"}})'],
  ),
  mongo(
    3,
    '태그 모두 빼기',
    '모든 trips 의 tags 배열에서 "commute" 를 빼 주세요.',
    'updateMany({}, {$pull: {tags: "commute"}})',
    [count('trips', { tags: 'commute' }, 0), count('trips', {}, TRIP_N)],
    ['db.trips.updateMany({}, {$pull: {tags: "commute"}})'],
  ),
  mongo(
    2,
    '여러 회원 한 번에',
    'userId 100, 102, 104 회원의 grade 를 모두 "silver" 로 바꿔 주세요.',
    '$in: updateMany({userId: {$in: [100, 102, 104]}}, …)',
    [count('users', { grade: 'silver' }, 5), count('users', { grade: 'basic' }, 0)],
    ['db.users.updateMany({userId: {$in: [100, 102, 104]}}, {$set: {grade: "silver"}})'],
  ),
  mongo(
    2,
    '필드 이름 바꾸기',
    'trips 의 minutes 필드 이름을 durationMin 으로 바꿔 주세요.',
    'updateMany({}, {$rename: {옛이름: "새이름"}})',
    [count('trips', { minutes: { $exists: true } }, 0), count('trips', { durationMin: { $exists: true } }, TRIP_N)],
    ['db.trips.updateMany({}, {$rename: {minutes: "durationMin"}})'],
  ),
  mongo(
    1,
    '긴 이용 하나',
    `trips 에서 minutes 가 50 보다 큰 기록이 몇 건인지 ${ANSWER} 에 적어 주세요.`,
    'countDocuments({minutes: {$gt: 50}})',
    [{ answer: String(TRIPS.filter((t) => t.minutes > 50).length) }],
    [`db.trips.countDocuments({minutes: {$gt: 50}})' > '${ANSWER}`],
  ),
  mongo(
    3,
    '기록 정리 한 번에',
    'trips 에서 status "test" 는 지우고, 남은 기록 중 2호선은 tags 에 "line2" 를 넣어 주세요.',
    'deleteMany 다음 updateMany 를 두 번 실행해요.',
    [
      count('trips', { status: 'test' }, 0),
      count(
        'trips',
        { line: '2호선', tags: 'line2' },
        TRIPS.filter((t) => t.line === '2호선' && t.status !== 'test').length,
      ),
      count('trips', { line: { $ne: '2호선' }, tags: 'line2' }, 0),
    ],
    ['db.trips.deleteMany({status: "test"})', 'db.trips.updateMany({line: "2호선"}, {$push: {tags: "line2"}})'],
  ),
]

// ── Kafka ───────────────────────────────────────────────────────────────────

const KT = 'kafka-topics.sh --bootstrap-server localhost:9092'
const KC = 'kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics'
const topic = (name: string, partitions = 3): BankSetup => ({
  kafka: {
    topic: name,
    partitions,
    records: Array.from({ length: 12 }, (_, i) => ({ key: `u${i % 4}`, value: `{"n":${i}}` })),
  },
})
function kafka(
  level: 1 | 2 | 3,
  title: string,
  text: string,
  hint: string,
  setup: BankSetup[],
  check: BankCheck[],
  solve: string[],
): Spec {
  return { level, title, text, hint, setup, check, solve: solve.map(sh) }
}

const kafkaProblems: Spec[] = [
  kafka(
    1,
    '토픽 만들기',
    '새 토픽 daily-gps 를 파티션 3개, 복제 3으로 만들어 주세요.',
    `${KT} --create --topic 이름 --partitions 3 --replication-factor 3`,
    [topic('daily-seed')],
    [{ kafka: { topic: 'daily-gps', partitions: 3 } }],
    [`${KT} --create --topic daily-gps --partitions 3 --replication-factor 3`],
  ),
  kafka(
    2,
    '파티션 넉넉한 토픽',
    '초당 메시지가 많은 daily-clicks 토픽을 파티션 6개로 만들어 주세요(복제 3).',
    '--partitions 6',
    [topic('daily-seed')],
    [{ kafka: { topic: 'daily-clicks', partitions: 6 } }],
    [`${KT} --create --topic daily-clicks --partitions 6 --replication-factor 3`],
  ),
  kafka(
    2,
    '파티션 늘리기',
    'daily-orders 의 컨슈머를 6개로 늘릴 거예요. 파티션을 3개에서 6개로 늘려 주세요.',
    `${KT} --alter --topic 이름 --partitions 6 (줄이는 건 안 돼요)`,
    [topic('daily-orders')],
    [{ kafka: { topic: 'daily-orders', partitions: 6 } }],
    [`${KT} --alter --topic daily-orders --partitions 6`],
  ),
  kafka(
    1,
    '테스트 토픽 지우기',
    '다 쓴 daily-tmp 토픽을 지워 주세요. daily-orders 는 남겨요.',
    `${KT} --delete --topic 이름`,
    [topic('daily-tmp'), topic('daily-orders')],
    [{ kafka: { topic: 'daily-tmp', absent: true } }, { kafka: { topic: 'daily-orders' } }],
    [`${KT} --delete --topic daily-tmp`],
  ),
  kafka(
    2,
    '보관 기간 하루',
    'daily-logs 토픽의 보관 기간을 하루(86400000ms)로 바꿔 주세요.',
    `${KC} --entity-name 토픽 --alter --add-config retention.ms=값`,
    [topic('daily-logs')],
    [{ kafka: { topic: 'daily-logs', config: 'retention.ms', value: '86400000' } }],
    [`${KC} --entity-name daily-logs --alter --add-config retention.ms=86400000`],
  ),
  kafka(
    2,
    '최신 값만 남기기',
    'daily-profiles 는 사용자별 최신 프로필만 있으면 돼요. cleanup.policy 를 compact 로 바꿔 주세요.',
    'cleanup.policy=compact 는 키마다 마지막 메시지만 남겨요.',
    [topic('daily-profiles')],
    [{ kafka: { topic: 'daily-profiles', config: 'cleanup.policy', value: 'compact' } }],
    [`${KC} --entity-name daily-profiles --alter --add-config cleanup.policy=compact`],
  ),
  kafka(
    2,
    '큰 메시지 허용',
    'daily-images 에 2MB 메시지가 들어와요. max.message.bytes 를 2097152 로 올려 주세요.',
    '--add-config max.message.bytes=2097152',
    [topic('daily-images')],
    [{ kafka: { topic: 'daily-images', config: 'max.message.bytes', value: '2097152' } }],
    [`${KC} --entity-name daily-images --alter --add-config max.message.bytes=2097152`],
  ),
  kafka(
    1,
    '파티션 몇 개',
    `daily-events 토픽의 파티션 수를 ${ANSWER} 에 적어 주세요.`,
    `${KT} --describe --topic 이름 의 첫 줄 PartitionCount 를 봐요. awk 로 여섯째 칸.`,
    [topic('daily-events', 4)],
    [{ answer: '4' }],
    [`${KT} --describe --topic daily-events | head -1 | awk '{print $6}' > ${ANSWER}`],
  ),
  kafka(
    2,
    'daily 토픽 몇 개',
    `이름이 daily- 로 시작하는 토픽이 몇 개인지 ${ANSWER} 에 적어 주세요.`,
    '--list 결과를 grep -c 로 세요.',
    [topic('daily-a'), topic('daily-b'), topic('daily-c')],
    [{ answer: '3' }],
    [`${KT} --list | grep -c daily- > ${ANSWER}`],
  ),
  kafka(
    3,
    '조인할 토픽 파티션 맞추기',
    'daily-orders(4개)와 daily-payments(2개)를 주문 id 키로 함께 처리하려면 파티션 수가 같아야 해요. daily-payments 를 4개로 맞춰 주세요.',
    `${KT} --describe 로 두 토픽의 PartitionCount 를 보고, --alter --partitions 로 적은 쪽을 늘려요.`,
    [topic('daily-orders', 4), topic('daily-payments', 2)],
    [{ kafka: { topic: 'daily-payments', partitions: 4 } }, { kafka: { topic: 'daily-orders', partitions: 4 } }],
    [`${KT} --alter --topic daily-payments --partitions 4`],
  ),
]

// ── DuckDB ──────────────────────────────────────────────────────────────────

const rd = rand(505)
const D_DAYS = ['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06']
const D_STATIONS: [string, string, string][] = [
  ['강남', '2호선', '강남구'],
  ['역삼', '2호선', '강남구'],
  ['선릉', '2호선', '강남구'],
  ['서울역', '1호선', '중구'],
  ['시청', '1호선', '중구'],
  ['여의도', '5호선', '영등포구'],
  ['광화문', '5호선', '종로구'],
  ['판교', '신분당선', '분당구'],
]
const RIDES = D_DAYS.flatMap((day, d) =>
  D_STATIONS.map(([station, line], s) => ({
    day,
    line,
    station,
    riders: 300 + s * 97 + rd.int(0, 400) + d * (s % 3 === 0 ? 60 : -10),
  })),
)
const RIDES_CSV =
  'day,line,station,riders\n' + RIDES.map((r) => `${r.day},${r.line},${r.station},${r.riders}`).join('\n') + '\n'
const STATIONS_CSV = 'station,district\n' + D_STATIONS.map(([s, , d]) => `${s},${d}`).join('\n') + '\n'
const files = { 'rides.csv': RIDES_CSV, 'stations.csv': STATIONS_CSV }
const totalBy = (key: (r: (typeof RIDES)[number]) => string) => {
  const t = new Map<string, number>()
  for (const r of RIDES) t.set(key(r), (t.get(key(r)) ?? 0) + r.riders)
  return t
}
const best = (t: Map<string, number>) => top([...t.keys()], (k) => t.get(k)!)
const districtOf = Object.fromEntries(D_STATIONS.map(([s, , d]) => [s, d]))
const growth = (line: string) => {
  const on = (day: string) => sum(RIDES.filter((r) => r.line === line && r.day === day).map((r) => r.riders))
  return on(D_DAYS.at(-1)!) - on(D_DAYS[0]!)
}

function duck(level: 1 | 2 | 3, title: string, text: string, hint: string, sql: string, answer: string | number): Spec {
  return {
    level,
    title,
    text: `${text} 답은 ${ANSWER} 에 적어 주세요. (rides.csv: day,line,station,riders · stations.csv: station,district)`,
    hint: `duckdb -csv -c "SQL" > ${ANSWER} 처럼 써요. 파일은 FROM 'rides.csv' 로 바로 읽어요. ${hint}`,
    files,
    check: [{ answer: String(answer) }],
    solve: [{ sh: `duckdb -csv -c "${sql}" > ${ANSWER}` }],
  }
}

const lineTotals = totalBy((r) => r.line)
const duckProblems: Spec[] = [
  duck(
    1,
    '기록 줄 수',
    'rides.csv 에 기록(머리줄 제외)이 몇 줄인가요?',
    'count(*)',
    "SELECT count(*) FROM 'rides.csv'",
    RIDES.length,
  ),
  duck(
    1,
    '전체 이용객',
    '5일 동안 이용객(riders)을 모두 더하면?',
    'sum(riders)',
    "SELECT sum(riders) FROM 'rides.csv'",
    sum(RIDES.map((r) => r.riders)),
  ),
  duck(
    1,
    '하루 최대 이용객',
    '한 역의 하루 이용객 중 가장 큰 값은?',
    'max(riders)',
    "SELECT max(riders) FROM 'rides.csv'",
    Math.max(...RIDES.map((r) => r.riders)),
  ),
  duck(
    2,
    '가장 붐빈 역',
    '5일 합계로 이용객이 가장 많은 역은?',
    'GROUP BY station ORDER BY sum(riders) DESC LIMIT 1',
    "SELECT station FROM 'rides.csv' GROUP BY station ORDER BY sum(riders) DESC LIMIT 1",
    best(totalBy((r) => r.station)),
  ),
  duck(
    2,
    '가장 붐빈 노선',
    '5일 합계로 이용객이 가장 많은 노선은?',
    'GROUP BY line',
    "SELECT line FROM 'rides.csv' GROUP BY line ORDER BY sum(riders) DESC LIMIT 1",
    best(lineTotals),
  ),
  duck(
    2,
    '가장 붐빈 날',
    '전체 이용객이 가장 많았던 날짜는?',
    'GROUP BY day',
    "SELECT day FROM 'rides.csv' GROUP BY day ORDER BY sum(riders) DESC LIMIT 1",
    best(totalBy((r) => r.day)),
  ),
  duck(
    2,
    '평균 이용객',
    '기록 한 줄당 평균 이용객(정수로 반올림)은?',
    'CAST(round(avg(riders)) AS INTEGER)',
    "SELECT CAST(round(avg(riders)) AS INTEGER) FROM 'rides.csv'",
    Math.round(sum(RIDES.map((r) => r.riders)) / RIDES.length),
  ),
  duck(
    1,
    '역 수',
    'rides.csv 에 나오는 서로 다른 역은 몇 개인가요?',
    'count(DISTINCT station)',
    "SELECT count(DISTINCT station) FROM 'rides.csv'",
    D_STATIONS.length,
  ),
  duck(
    2,
    '첫날 가장 한산한 역',
    `${D_DAYS[0]} 에 이용객이 가장 적었던 역은?`,
    "WHERE day = '…' ORDER BY riders LIMIT 1",
    `SELECT station FROM 'rides.csv' WHERE day = '${D_DAYS[0]}' ORDER BY riders LIMIT 1`,
    top(
      RIDES.filter((r) => r.day === D_DAYS[0]),
      (r) => -r.riders,
    ).station,
  ),
  duck(
    2,
    '1000명 넘은 기록',
    '하루 이용객이 1000명을 넘은 기록은 몇 줄인가요?',
    'WHERE riders > 1000',
    "SELECT count(*) FROM 'rides.csv' WHERE riders > 1000",
    RIDES.filter((r) => r.riders > 1000).length,
  ),
  duck(
    3,
    '하루 최고 기록의 역',
    '하루 이용객이 가장 많았던 기록의 역은?',
    'ORDER BY riders DESC LIMIT 1',
    "SELECT station FROM 'rides.csv' ORDER BY riders DESC LIMIT 1",
    top(RIDES, (r) => r.riders).station,
  ),
  duck(
    3,
    '가장 많이 는 노선',
    `첫날(${D_DAYS[0]})보다 마지막 날(${D_DAYS.at(-1)}) 이용객이 가장 많이 는 노선은?`,
    "sum(CASE WHEN day = '…' THEN riders ELSE 0 END) 로 두 날을 나란히 놓고 빼요.",
    `SELECT line FROM 'rides.csv' GROUP BY line ORDER BY sum(CASE WHEN day = '${D_DAYS.at(-1)}' THEN riders ELSE 0 END) - sum(CASE WHEN day = '${D_DAYS[0]}' THEN riders ELSE 0 END) DESC LIMIT 1`,
    top([...lineTotals.keys()], growth),
  ),
  duck(
    3,
    '구별 이용객 1위',
    'stations.csv 와 합쳐서, 5일 합계 이용객이 가장 많은 구(district)는?',
    "FROM 'rides.csv' r JOIN 'stations.csv' s USING (station)",
    "SELECT s.district FROM 'rides.csv' r JOIN 'stations.csv' s USING (station) GROUP BY s.district ORDER BY sum(r.riders) DESC LIMIT 1",
    best(totalBy((r) => districtOf[r.station]!)),
  ),
  duck(
    2,
    '노선 수',
    'rides.csv 에 나오는 노선은 몇 개인가요?',
    'count(DISTINCT line)',
    "SELECT count(DISTINCT line) FROM 'rides.csv'",
    new Set(RIDES.map((r) => r.line)).size,
  ),
  duck(
    2,
    '판교 5일 합계',
    '판교역의 5일 이용객 합계는?',
    "WHERE station = '판교'",
    "SELECT sum(riders) FROM 'rides.csv' WHERE station = '판교'",
    sum(RIDES.filter((r) => r.station === '판교').map((r) => r.riders)),
  ),
  duck(
    3,
    '2호선 비중',
    '전체 이용객 중 2호선 비율(%, 소수 첫째 자리 반올림)은?',
    'round(sum(CASE WHEN line = … THEN riders END) * 100.0 / sum(riders), 1)',
    "SELECT round(sum(CASE WHEN line = '2호선' THEN riders ELSE 0 END) * 100.0 / sum(riders), 1) FROM 'rides.csv'",
    (Math.round((lineTotals.get('2호선')! * 1000) / sum(RIDES.map((r) => r.riders))) / 10).toFixed(1),
  ),
  duck(
    2,
    '강남구 역 수',
    'stations.csv 에서 강남구에 있는 역은 몇 개인가요?',
    "FROM 'stations.csv' WHERE district = '강남구'",
    "SELECT count(*) FROM 'stations.csv' WHERE district = '강남구'",
    D_STATIONS.filter((s) => s[2] === '강남구').length,
  ),
  duck(
    3,
    '가장 꾸준한 역',
    '5일 중 가장 적은 날과 가장 많은 날의 차이(max - min)가 가장 작은 역은?',
    'GROUP BY station ORDER BY max(riders) - min(riders) LIMIT 1',
    "SELECT station FROM 'rides.csv' GROUP BY station ORDER BY max(riders) - min(riders) LIMIT 1",
    top(
      D_STATIONS.map((s) => s[0]),
      (st) => {
        const xs = RIDES.filter((r) => r.station === st).map((r) => r.riders)
        return -(Math.max(...xs) - Math.min(...xs))
      },
    ),
  ),
]

export const redisBank = numbered('redis', [...redisProblems, ...redisTheory])
export const mongoBank = numbered('mongo', [...mongoProblems, ...mongoHard])
export const kafkaBank = numbered('kafka', [...kafkaProblems, ...kafkaHard, ...kafkaTheory])
export const duckBank = numbered('duck', [...duckProblems, ...sparkHard, ...airflowHard])
