import { ANSWER } from './kit'
import type { Spec } from './kit'
import type { BankCheck, BankSetup } from './types'

/**
 * Harder data-platform problems: Kafka consumer groups, MongoDB beyond one-line updates, and
 * Spark · Airflow code to repair (given in the 분석 SQL stack, which opens at 시니어, after both
 * basic trainings). The Spark · Airflow ones ship a test that must pass unchanged; it checks what
 * the code did (rows, files, task states), not how it was written.
 */
const sh = (s: string) => ({ sh: s })

// ── Kafka ───────────────────────────────────────────────────────────────────

const KG = 'kafka-consumer-groups.sh --bootstrap-server localhost:9092'
const KCC = 'kafka-console-consumer.sh --bootstrap-server localhost:9092'
const KCF = 'kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics'

/** `sizes[p]` records in partition p, and a stopped group that has read up to `offsets[p]`. */
const stream = (topic: string, sizes: number[], groups: { id: string; offsets: number[] }[] = []): BankSetup => ({
  kafka: {
    topic,
    partitions: sizes.length,
    records: sizes.flatMap((n, p) =>
      Array.from({ length: n }, (_, i) => ({ key: `s${p}-${i % 3}`, value: `{"p":${p},"n":${i}}`, partition: p })),
    ),
    groups,
  },
})
const offsets = (group: string, topic: string, want: number[]): BankCheck => ({
  kafkaGroup: { group, topic, offsets: want },
})

/** 40 taps: gate A7 sends more than half of them, so its partition is the busy one. */
const GATES = Array.from({ length: 40 }, (_, i) => (i % 9 < 5 ? 'A7' : `B${i % 4}`))

export const kafkaHard: Spec[] = [
  {
    level: 2,
    title: '처음부터 다시 정산',
    text: '정산 코드에 버그가 있어서 고쳤어요. 멈춰 둔 그룹 daily-settle 이 daily-pay 토픽을 처음부터 다시 읽게 해 주세요.',
    hint: `${KG} --group 그룹 --topic 토픽 --reset-offsets --to-earliest 로 먼저 보고, 맞으면 --execute 를 붙여요.`,
    setup: [stream('daily-pay', [8, 6, 7], [{ id: 'daily-settle', offsets: [8, 6, 7] }])],
    check: [offsets('daily-settle', 'daily-pay', [0, 0, 0])],
    solve: [sh(`${KG} --group daily-settle --topic daily-pay --reset-offsets --to-earliest --execute`)],
  },
  {
    level: 3,
    title: '못 읽는 메시지 하나 건너뛰기',
    text: '그룹 daily-alarm 이 daily-gps 의 파티션 1, 오프셋 4 에 있는 깨진 메시지에서 계속 죽어요. 그 메시지 하나만 건너뛰게 해 주세요. 다른 파티션의 위치는 그대로여야 해요.',
    hint: `--describe --group 으로 지금 위치를 보세요. 파티션 하나만 옮길 때는 --topic 토픽:번호, 앞으로 한 칸은 --shift-by 1.`,
    setup: [stream('daily-gps', [9, 9, 9], [{ id: 'daily-alarm', offsets: [7, 4, 9] }])],
    check: [offsets('daily-alarm', 'daily-gps', [7, 5, 9])],
    solve: [sh(`${KG} --group daily-alarm --topic daily-gps:1 --reset-offsets --shift-by 1 --execute`)],
  },
  {
    level: 3,
    title: '파티션마다 마지막 3개만 다시',
    text: 'daily-mart 가 마지막에 읽은 메시지들이 저장되지 않았어요. 그룹 daily-mart 가 daily-orders 의 모든 파티션에서 3개씩 되돌아가 다시 읽게 해 주세요.',
    hint: '--shift-by 에 음수를 주면 뒤로 가요. --dry-run 으로 NEW-OFFSET 을 먼저 확인해요.',
    setup: [stream('daily-orders', [10, 12, 8], [{ id: 'daily-mart', offsets: [9, 11, 6] }])],
    check: [offsets('daily-mart', 'daily-orders', [6, 8, 3])],
    solve: [sh(`${KG} --group daily-mart --topic daily-orders --reset-offsets --shift-by -3 --execute`)],
  },
  {
    level: 3,
    title: '가장 밀린 파티션',
    text: `그룹 daily-report 의 처리가 밀려요. daily-rides 에서 랙(LAG)이 가장 큰 파티션 번호를 ${ANSWER} 에 적어 주세요.`,
    hint: `${KG} --describe --group 그룹 의 LAG 칸이에요. 위치(CURRENT-OFFSET)가 가장 뒤인 파티션과 랙이 가장 큰 파티션은 다를 수 있어요.`,
    setup: [stream('daily-rides', [6, 20, 14, 9], [{ id: 'daily-report', offsets: [1, 15, 3, 8] }])],
    check: [{ answer: '2' }],
    solve: [
      sh(
        `${KG} --describe --group daily-report | grep daily-rides | sort -k6 -n -r | head -1 | awk '{print $3}' > ${ANSWER}`,
      ),
    ],
  },
  {
    level: 3,
    title: '쏠림을 만든 키 찾기',
    text: `daily-taps 의 파티션 하나에만 메시지가 몰려요. 메시지가 가장 많은 키를 찾아 ${ANSWER} 에 적어 주세요.`,
    hint: `${KCC} --topic 토픽 --from-beginning --property print.key=true 는 키와 값을 탭으로 나눠 보여 줘요. cut -f1 | sort | uniq -c | sort -rn 으로 세요.`,
    setup: [
      {
        kafka: {
          topic: 'daily-taps',
          partitions: 3,
          records: GATES.map((key, i) => ({ key, value: `{"card":${100 + i}}` })),
        },
      },
    ],
    check: [{ answer: 'A7' }],
    solve: [
      sh(
        `${KCC} --topic daily-taps --from-beginning --property print.key=true | grep card | cut -f1 | sort | uniq -c | sort -rn | head -1 | awk '{print $2}' > ${ANSWER}`,
      ),
    ],
  },
  {
    level: 3,
    title: '결제 토픽은 잃으면 안 돼요',
    text: 'daily-payments 를 안전하게 바꿔 주세요. 복제본 2대가 받아야 쓰기를 인정하고(min.insync.replicas=2), 30일(2592000000ms) 보관해요. 두 설정 모두 걸려야 해요.',
    hint: `${KCF} --entity-name 토픽 --alter --add-config a=1,b=2 처럼 쉼표로 여러 개를 한 번에 걸어요.`,
    setup: [
      {
        kafka: {
          topic: 'daily-payments',
          partitions: 3,
          configs: { 'min.insync.replicas': '1', 'retention.ms': '3600000' },
        },
      },
    ],
    check: [
      { kafka: { topic: 'daily-payments', config: 'min.insync.replicas', value: '2' } },
      { kafka: { topic: 'daily-payments', config: 'retention.ms', value: '2592000000' } },
    ],
    solve: [
      sh(`${KCF} --entity-name daily-payments --alter --add-config min.insync.replicas=2,retention.ms=2592000000`),
    ],
  },
  {
    level: 3,
    title: '안 쓰는 그룹만 지우기',
    text: 'daily-events 를 읽던 그룹이 둘이에요. 옛 그룹 daily-old 는 지우고, 새 그룹 daily-new 는 옛 그룹이 읽은 곳(파티션 0 · 1 · 2 = 5 · 7 · 4)부터 이어 읽게 해 주세요.',
    hint: '지우기 전에 옛 그룹의 위치를 적어 두세요. --topic 토픽:파티션 --to-offset 번호 를 파티션마다 한 번씩, 마지막에 --delete --group.',
    setup: [
      stream(
        'daily-events',
        [8, 9, 6],
        [
          { id: 'daily-old', offsets: [5, 7, 4] },
          { id: 'daily-new', offsets: [0, 0, 0] },
        ],
      ),
    ],
    check: [offsets('daily-new', 'daily-events', [5, 7, 4]), { kafkaGroup: { group: 'daily-old', absent: true } }],
    solve: [
      ...[5, 7, 4].map((o, p) =>
        sh(`${KG} --group daily-new --topic daily-events:${p} --reset-offsets --to-offset ${o} --execute`),
      ),
      sh(`${KG} --delete --group daily-old`),
    ],
  },
]

// ── MongoDB ─────────────────────────────────────────────────────────────────

const mongoFile = (js: string) => sh(`mongosh daily --eval '${js}'`)
const count = (coll: string, filter: Record<string, unknown>, n: number): BankCheck => ({
  mongo: { coll, filter, count: n },
})
const docs = (coll: string, list: Record<string, unknown>[]): BankSetup => ({ mongo: { coll, docs: list } })

const RIDERS = [
  { userId: 1, name: '김하늘', grade: 'gold' },
  { userId: 2, name: '이도윤', grade: 'basic' },
  { userId: 3, name: '박서연', grade: 'silver' },
  { userId: 4, name: '최지호', grade: 'basic' },
]
const LEGS = Array.from({ length: 24 }, (_, i) => ({
  rideId: 500 + i,
  userId: 1 + (i % 4),
  line: ['2호선', '9호선', '신분당선'][i % 3],
  fare: 1250 + ((i * 7) % 5) * 200,
  day: `2026-03-0${1 + (i % 6)}`,
  status: i % 8 === 5 ? 'canceled' : 'done',
}))
const farePer = (userId: number) =>
  LEGS.filter((l) => l.userId === userId && l.status === 'done').reduce((s, l) => s + l.fare, 0)
const gradeFare = new Map<string, number>()
for (const r of RIDERS) gradeFare.set(r.grade, (gradeFare.get(r.grade) ?? 0) + farePer(r.userId))
const topGrade = [...gradeFare].sort((a, b) => b[1] - a[1])[0]![0]

export const mongoHard: Spec[] = [
  {
    level: 3,
    title: '조건 셋에 맞는 인덱스 하나',
    text: 'daily DB 의 rides 에서 이 질문이 느려요: find({userId: 2, fare: {$gte: 1500}}).sort({day: -1}). 정렬까지 인덱스로 끝나는 복합 인덱스 하나를 만들어 주세요.',
    hint: '순서는 같은 값(=) → 정렬 → 범위예요 (ESR). fare 를 가운데 두면 day 순서가 끊겨서 다시 정렬해야 해요.',
    setup: [docs('rides', LEGS)],
    check: [{ mongoIndex: { coll: 'rides', fields: ['userId', 'day', 'fare'] } }],
    solve: [mongoFile('db.rides.createIndex({userId: 1, day: -1, fare: 1})')],
  },
  {
    level: 3,
    title: '등급별 매출 1등',
    text: `daily DB 의 rides(status 가 done 인 것만)와 riders 를 합쳐서, 요금(fare) 합계가 가장 큰 등급(grade)을 ${ANSWER} 에 적어 주세요.`,
    hint: '먼저 $match 와 userId 로 $group 해서 줄인 뒤 $lookup 을 하면 빨라요. 그다음 $unwind, grade 로 다시 $group, $sort.',
    setup: [docs('rides', LEGS), docs('riders', RIDERS)],
    check: [{ answer: topGrade }],
    solve: [
      sh(
        `mongosh daily --quiet --eval 'db.rides.aggregate([{$match: {status: "done"}}, {$group: {_id: "$userId", fare: {$sum: "$fare"}}}, {$lookup: {from: "riders", localField: "_id", foreignField: "userId", as: "r"}}, {$unwind: "$r"}, {$group: {_id: "$r.grade", fare: {$sum: "$fare"}}}, {$sort: {fare: -1}}, {$limit: 1}]).toArray()' | grep -oE "gold|silver|basic" > ${ANSWER}`,
      ),
    ],
  },
  {
    level: 3,
    title: '중복 쿠폰을 막는 인덱스',
    text: 'daily DB 의 coupons 에 같은 사람(userId)이 같은 행사(event) 쿠폰을 두 장 받은 기록이 있어요. issuedAt 이 늦은 것을 지우고, 다시는 생기지 않게 userId · event 순서의 유니크 인덱스를 만들어 주세요.',
    hint: '중복이 남아 있으면 유니크 인덱스가 만들어지지 않아요. $group 으로 두 번 이상인 짝을 찾고, 늦은 것을 deleteOne 한 뒤 createIndex({…}, {unique: true}).',
    setup: [
      docs('coupons', [
        { no: 1, userId: 7, event: 'spring', issuedAt: '09:00:01' },
        { no: 2, userId: 8, event: 'spring', issuedAt: '09:00:02' },
        { no: 3, userId: 7, event: 'spring', issuedAt: '09:00:03' },
        { no: 4, userId: 7, event: 'rain', issuedAt: '09:00:04' },
        { no: 5, userId: 9, event: 'spring', issuedAt: '09:00:09' },
        { no: 6, userId: 9, event: 'spring', issuedAt: '09:00:05' },
      ]),
    ],
    check: [
      count('coupons', {}, 4),
      count('coupons', { no: { $in: [1, 2, 4, 6] } }, 4),
      { mongoIndex: { coll: 'coupons', fields: ['userId', 'event'], unique: true } },
    ],
    solve: [
      mongoFile('db.coupons.deleteMany({no: {$in: [3, 5]}})'),
      mongoFile('db.coupons.createIndex({userId: 1, event: 1}, {unique: true})'),
    ],
  },
  {
    level: 3,
    title: '재고가 있을 때만 빼기',
    text: 'daily DB 의 stock 에서 umbrella 3개, raincoat 3개 주문이 왔어요. 남은 수량(left)이 주문보다 적으면 빼면 안 돼요. 조건과 빼기를 한 번의 update 로 해서 두 주문을 처리해 주세요.',
    hint: '조건을 filter 에 넣어요: updateOne({sku: …, left: {$gte: 3}}, {$inc: {left: -3}}). matchedCount 가 0 이면 재고가 모자란 거예요.',
    setup: [
      docs('stock', [
        { sku: 'umbrella', left: 10 },
        { sku: 'raincoat', left: 2 },
        { sku: 'boots', left: 5 },
      ]),
    ],
    check: [
      count('stock', { sku: 'umbrella', left: 7 }, 1),
      count('stock', { sku: 'raincoat', left: 2 }, 1),
      count('stock', { sku: 'boots', left: 5 }, 1),
    ],
    solve: ['umbrella', 'raincoat'].map((sku) =>
      mongoFile(`db.stock.updateOne({sku: "${sku}", left: {$gte: 3}}, {$inc: {left: -3}})`),
    ),
  },
  {
    level: 3,
    title: '배열 속 한 칸만 고치기',
    text: 'daily DB 의 orders 에서 주문 77 의 items 중 우산(sku: "umbrella") 한 칸만 state 를 "shipped" 로 바꿔 주세요. 다른 상품과 다른 주문은 그대로예요.',
    hint: 'filter 에 "items.sku" 를 넣고 {$set: {"items.$.state": …}} 를 써요. $ 는 조건에 맞은 칸이에요.',
    setup: [
      docs('orders', [
        {
          orderId: 77,
          items: [
            { sku: 'boots', state: 'ready' },
            { sku: 'umbrella', state: 'ready' },
          ],
        },
        { orderId: 78, items: [{ sku: 'umbrella', state: 'ready' }] },
      ]),
    ],
    check: [
      count('orders', { orderId: 77, 'items.1.state': 'shipped', 'items.0.state': 'ready' }, 1),
      count('orders', { orderId: 77, 'items.1.sku': 'umbrella', 'items.0.sku': 'boots' }, 1),
      count('orders', { orderId: 78, 'items.0.state': 'ready' }, 1),
    ],
    solve: [
      mongoFile('db.orders.updateOne({orderId: 77, "items.sku": "umbrella"}, {$set: {"items.$.state": "shipped"}})'),
    ],
  },
  {
    level: 3,
    title: '집계 결과를 표로 저장하기',
    text: 'daily DB 의 rides(status 가 done 인 것만)를 사용자별로 합쳐 user_fares 컬렉션에 저장해 주세요. _id 는 userId, total 은 fare 합계예요. 매일 다시 돌려도 줄이 늘지 않아야 해요.',
    hint: '마지막 단계에 {$merge: {into: "user_fares"}} 를 붙이면 _id 가 같은 줄은 덮어써요.',
    setup: [docs('rides', LEGS)],
    check: [
      count('user_fares', {}, 4),
      ...[1, 2, 3, 4].map((u) => count('user_fares', { _id: u, total: farePer(u) }, 1)),
    ],
    solve: [
      mongoFile(
        'db.rides.aggregate([{$match: {status: "done"}}, {$group: {_id: "$userId", total: {$sum: "$fare"}}}, {$merge: {into: "user_fares"}}])',
      ),
    ],
  },
]

// ── Spark ───────────────────────────────────────────────────────────────────

const TEST = 'test_job.py'

function job(
  level: 2 | 3,
  title: string,
  text: string,
  hint: string,
  code: string,
  tests: string,
  fixes: [find: string, replace: string][],
): Spec {
  return {
    level,
    title,
    text: `${text} job.py 를 고쳐서 python3 ${TEST} 를 통과시켜 주세요 (테스트 파일은 고치지 않아요).`,
    hint,
    files: { 'job.py': code, [TEST]: tests },
    check: [{ pythonPass: TEST }],
    solve: [...fixes.map(([find, replace]) => ({ edit: { file: 'job.py', find, replace } })), sh(`python3 ${TEST}`)],
  }
}

const SPARK_TEST = `import contextlib
import io
import os
import shutil

from pyspark.sql import SparkSession

import job

spark = SparkSession.builder.appName("daily-test").getOrCreate()
`

export const sparkHard: Spec[] = [
  job(
    2,
    'Spark: 작은 파일이 너무 많아요',
    '하루 결과가 작은 파일 여러 개로 흩어져서 읽는 쪽이 느려요. write_report() 가 파일 하나만 쓰게 해 주세요.',
    '쓰기 직전에 df.coalesce(1). 파티션 하나가 파일 하나예요. 결과가 아주 크면 1 로 줄이면 안 돼요.',
    `"""하루 이용 결과를 저장해요."""


def write_report(df, path):
    df.write.mode("overwrite").csv(path, header=True)
`,
    `${SPARK_TEST}
rides = spark.createDataFrame([{"id": i, "fare": 1250 + i} for i in range(40)]).repartition(8)
shutil.rmtree("out", ignore_errors=True)
job.write_report(rides, "out")
files = [f for f in os.listdir("out") if f.startswith("part-")]
assert len(files) == 1, f"파일이 {len(files)}개예요 (1개여야 해요)"
assert spark.read.csv("out", header=True).count() == 40, "줄 수가 달라졌어요"
print("OK")
`,
    [['    df.write', '    df.coalesce(1).write']],
  ),
  job(
    3,
    'Spark: 조인했더니 매출이 늘었어요',
    '이용 기록에 역 정보를 붙였더니 매출 합계가 실제보다 커졌어요. 역 표에 같은 역이 두 번 들어 있대요.',
    '조인 키가 오른쪽에 두 줄이면 왼쪽 줄도 두 배가 돼요. 조인 전에 dropDuplicates(["station"]).',
    `"""구별 매출: 이용 기록에 역 정보를 붙여 합쳐요."""
from pyspark.sql import functions as F


def by_district(rides, stations):
    joined = rides.join(stations, on="station", how="left")
    return joined.groupBy("district").agg(F.sum("fare").alias("total"))
`,
    `${SPARK_TEST}
rides = spark.createDataFrame([
    {"station": "강남", "fare": 1000}, {"station": "강남", "fare": 2000},
    {"station": "시청", "fare": 500}, {"station": "판교", "fare": 700},
])
stations = spark.createDataFrame([
    {"station": "강남", "district": "강남구"}, {"station": "강남", "district": "강남구"},
    {"station": "시청", "district": "중구"}, {"station": "판교", "district": "분당구"},
])
got = {r["district"]: r["total"] for r in job.by_district(rides, stations).collect()}
assert got == {"강남구": 3000, "중구": 500, "분당구": 700}, got
print("OK")
`,
    [['rides.join(stations, ', 'rides.join(stations.dropDuplicates(["station"]), ']],
  ),
  job(
    3,
    'Spark: 사라진 NULL 줄',
    '테스트 계정만 빼려고 했는데, 등급이 비어 있는(NULL) 손님까지 사라졌어요. 테스트 계정만 빠져야 해요.',
    'NULL 과 비교한 결과는 참도 거짓도 아니라 filter 가 버려요. (조건) | F.col("grade").isNull(). 괄호를 잊지 마세요.',
    `"""테스트 계정을 뺀 손님."""
from pyspark.sql import functions as F


def real_users(users):
    return users.filter(F.col("grade") != "test")
`,
    `${SPARK_TEST}
users = spark.createDataFrame([
    {"id": 1, "grade": "gold"}, {"id": 2, "grade": None}, {"id": 3, "grade": "test"}, {"id": 4, "grade": None},
])
got = sorted(r["id"] for r in job.real_users(users).collect())
assert got == [1, 2, 4], got
print("OK")
`,
    [['F.col("grade") != "test"', '(F.col("grade") != "test") | F.col("grade").isNull()']],
  ),
  job(
    3,
    'Spark: 평균의 평균',
    '노선별 평균 요금이 틀렸어요. 날마다 구한 평균을 다시 평균 내서, 손님이 1명인 날과 100명인 날이 똑같이 세어져요.',
    '평균은 다시 합칠 수 없지만 합계와 개수는 돼요. 날마다 sum 과 count 를 남기고, 마지막에 합계를 개수로 나눠요. 나누기는 agg 뒤에 .select("line", (F.col("s") / F.col("n")).alias("fare")).',
    `"""노선별 평균 요금: 날마다 먼저 줄이고, 노선으로 합쳐요."""
from pyspark.sql import functions as F


def average_fare(rides):
    daily = rides.groupBy("line", "day").agg(F.avg("fare").alias("fare"))
    return daily.groupBy("line").agg(F.avg("fare").alias("fare"))
`,
    `${SPARK_TEST}
rows = [{"line": "2호선", "day": "1", "fare": 1000}] + [{"line": "2호선", "day": "2", "fare": 2000}] * 9
rows += [{"line": "9호선", "day": "1", "fare": 1500}]
got = {r["line"]: r["fare"] for r in job.average_fare(spark.createDataFrame(rows)).collect()}
assert got == {"2호선": 1900, "9호선": 1500}, got
print("OK")
`,
    [
      ['F.avg("fare").alias("fare"))\n    return', 'F.sum("fare").alias("s"), F.count("fare").alias("n"))\n    return'],
      [
        'agg(F.avg("fare").alias("fare"))',
        'agg(F.sum("s").alias("s"), F.sum("n").alias("n")).select("line", (F.col("s") / F.col("n")).alias("fare"))',
      ],
    ],
  ),
  job(
    3,
    'Spark: 다시 돌리면 두 배',
    '하루치 배치가 중간에 죽어서 다시 돌렸더니 그날 매출이 두 배가 됐어요. 같은 날을 몇 번 돌려도 결과가 같고, 다른 날의 결과는 지워지지 않아야 해요.',
    'append 는 돌릴 때마다 쌓여요. 그날 폴더(day=…)만 overwrite 하면 다시 돌려도 같아요. path 전체를 덮으면 다른 날이 사라져요.',
    `"""하루 결과를 날짜 폴더에 저장해요."""


def save_day(df, path, day):
    df.write.mode("append").csv(f"{path}/day={day}", header=True)
`,
    `${SPARK_TEST}
shutil.rmtree("mart", ignore_errors=True)
one = spark.createDataFrame([{"id": i} for i in range(5)])
two = spark.createDataFrame([{"id": i} for i in range(3)])
job.save_day(one, "mart", "2026-03-01")
job.save_day(two, "mart", "2026-03-02")
job.save_day(two, "mart", "2026-03-02")  # 다시 돌리기
n = {d: spark.read.csv(f"mart/{d}", header=True).count() for d in sorted(os.listdir("mart")) if d.startswith("day=")}
assert n == {"day=2026-03-01": 5, "day=2026-03-02": 3}, n
print("OK")
`,
    [['mode("append")', 'mode("overwrite")']],
  ),
  job(
    3,
    'Spark: 큰 표를 옮기지 않는 조인',
    '큰 이용 기록과 아주 작은 노선 표를 조인하는데 양쪽을 모두 섞고(셔플) 있어요. 자동 브로드캐스트는 꺼져 있어요. 셔플 없이 조인하게 해 주세요.',
    '작은 쪽을 F.broadcast(…) 로 감싸요. 작은 표를 모든 작업에 복사하면 큰 표는 움직이지 않아도 돼요. explain() 으로 계획을 보세요.',
    `"""이용 기록에 노선 이름을 붙여요."""
from pyspark.sql import functions as F


def with_line(rides, lines):
    return rides.join(lines, on="line_id")
`,
    `${SPARK_TEST}
spark.conf.set("spark.sql.autoBroadcastJoinThreshold", "-1")
rides = spark.createDataFrame([{"line_id": i % 3, "fare": 1250} for i in range(60)])
lines = spark.createDataFrame([{"line_id": i, "name": n} for i, n in enumerate(["1호선", "2호선", "3호선"])])
df = job.with_line(rides, lines)
out = io.StringIO()
with contextlib.redirect_stdout(out):
    df.explain()
assert "BroadcastHashJoin" in out.getvalue(), "아직 셔플해요:\\n" + out.getvalue()
assert df.count() == 60, "줄 수가 달라졌어요"
print("OK")
`,
    [['rides.join(lines,', 'rides.join(F.broadcast(lines),']],
  ),
  job(
    3,
    'Spark: 소금 친 키 마무리',
    '가게 하나에 주문이 몰려서 키에 소금(salt)을 쳐 나눠 셌어요. 그런데 결과에 같은 가게가 여러 줄 나와요. 가게마다 한 줄이 되게 마무리해 주세요.',
    '소금은 두 번에 나눠 합치기예요. (shop, salt) 로 한 번 줄인 뒤, shop 으로 다시 합계를 내요. 두 번째는 줄이 몇 개뿐이라 쏠려도 괜찮아요.',
    `"""쏠린 가게도 고르게: 소금 (salt) 을 쳐서 두 번에 나눠 합쳐요."""
from pyspark.sql import functions as F

SALTS = 4


def total_by_shop(orders):
    salted = orders.withColumn("salt", F.col("id") % SALTS)
    partial = salted.groupBy("shop", "salt").agg(F.sum("amount").alias("total"))
    return partial.select("shop", "total")
`,
    `${SPARK_TEST}
rows = [{"id": i, "shop": "인기가게" if i % 10 else "동네가게", "amount": 100} for i in range(200)]
got = sorted((r["shop"], r["total"]) for r in job.total_by_shop(spark.createDataFrame(rows)).collect())
assert got == [("동네가게", 2000), ("인기가게", 18000)], got
print("OK")
`,
    [['partial.select("shop", "total")', 'partial.groupBy("shop").agg(F.sum("total").alias("total"))']],
  ),
]

// ── Airflow ─────────────────────────────────────────────────────────────────

const DAG_TEST = `import contextlib
import io
import os
import shutil

from airflow.cli import run_dag

import job


def run(ds, state=None):
    """DAG 를 그 날짜로 한 번 돌리고, 작업마다의 상태를 돌려줘요."""
    state = state or {"dags": {}}
    with contextlib.redirect_stdout(io.StringIO()):
        run_dag(state, job.dag, ds, reset=True)
    return {t: ti["state"] for t, ti in state["dags"][job.dag.dag_id]["runs"][ds]["tasks"].items()}


shutil.rmtree("out", ignore_errors=True)
`

export const airflowHard: Spec[] = [
  job(
    2,
    'Airflow: 둘 다 끝난 뒤에 합치기',
    '주문과 결제를 받아 합치는 DAG 인데, 결제가 도착하기 전에 합치기가 먼저 돌아 가끔 실패해요.',
    '[a, b] >> c 라고 쓰면 c 는 둘 다 성공한 뒤에 돌아요.',
    `"""주문과 결제를 받아 합쳐요."""
from datetime import datetime

from airflow import DAG
from airflow.operators.python import PythonOperator

box = {}


def get_orders():
    box["orders"] = 10


def get_payments():
    box["payments"] = 9


def merge():
    box["missing"] = box["orders"] - box["payments"]


with DAG("daily_merge", start_date=datetime(2026, 3, 1), schedule="@daily", catchup=False) as dag:
    merge_task = PythonOperator(task_id="merge", python_callable=merge)
    orders = PythonOperator(task_id="orders", python_callable=get_orders)
    payments = PythonOperator(task_id="payments", python_callable=get_payments)
    orders >> merge_task
`,
    `${DAG_TEST}
up = sorted(job.dag.tasks["merge"].upstream_task_ids)
assert up == ["orders", "payments"], f"merge 앞에 있는 작업: {up}"
assert set(run("2026-03-01").values()) == {"success"}
assert job.box["missing"] == 1
print("OK")
`,
    [['    orders >> merge_task', '    [orders, payments] >> merge_task']],
  ),
  job(
    3,
    'Airflow: 다시 돌려도 같은 결과',
    '실패한 날을 clear 로 다시 돌렸더니 그날 결과가 두 번 들어갔어요. 몇 번을 돌려도 결과가 같게 해 주세요.',
    '파일을 "a"(덧붙이기)로 열면 돌릴 때마다 쌓여요. 날짜마다 파일 하나를 "w"(새로 쓰기)로.',
    `"""하루 방문 수를 저장해요."""
import os
from datetime import datetime

from airflow import DAG
from airflow.operators.python import PythonOperator


def load(ds):
    os.makedirs("out", exist_ok=True)
    with open(f"out/{ds}.csv", "a") as f:
        f.write("home,120\\nmap,80\\n")


with DAG("daily_visits", start_date=datetime(2026, 3, 1), schedule="@daily", catchup=False) as dag:
    PythonOperator(task_id="load", python_callable=load)
`,
    `${DAG_TEST}
run("2026-03-01")
run("2026-03-01")  # 다시 돌리기
run("2026-03-02")
assert sorted(os.listdir("out")) == ["2026-03-01.csv", "2026-03-02.csv"], os.listdir("out")
assert open("out/2026-03-01.csv").read() == "home,120\\nmap,80\\n", "같은 날이 두 번 들어갔어요"
print("OK")
`,
    [[', "a")', ', "w")']],
  ),
  job(
    3,
    'Airflow: 지난 날짜로 돌렸는데 오늘 파일이',
    '지난 3일을 backfill 했는데 결과가 모두 오늘 날짜 파일 하나에 써졌어요. 돌리는 날짜(logical date)의 파일에 써야 해요.',
    '함수가 ds 라는 인자를 받으면 Airflow 가 그 실행의 날짜(YYYY-MM-DD)를 넣어 줘요. date.today() 는 지금 시계예요.',
    `"""그날의 이용 수를 저장해요."""
import os
from datetime import date, datetime

from airflow import DAG
from airflow.operators.python import PythonOperator


def save():
    ds = date.today().isoformat()
    os.makedirs("out", exist_ok=True)
    with open(f"out/{ds}.txt", "w") as f:
        f.write(ds)


with DAG("daily_rides", start_date=datetime(2026, 3, 1), schedule="@daily", catchup=False) as dag:
    PythonOperator(task_id="save", python_callable=save)
`,
    `${DAG_TEST}
days = ["2026-03-01", "2026-03-02", "2026-03-03"]
for d in days:
    run(d)
assert sorted(os.listdir("out")) == [f"{d}.txt" for d in days], os.listdir("out")
assert open("out/2026-03-02.txt").read() == "2026-03-02"
print("OK")
`,
    [['def save():\n    ds = date.today().isoformat()\n', 'def save(ds):\n']],
  ),
  job(
    3,
    'Airflow: 다시 해 볼 실패, 바로 멈출 실패',
    '바깥 API 가 가끔 잠깐 끊겨요. 이럴 때는 3번까지 다시 시도하고(retries), 열쇠가 틀린 실패(PermissionError)는 다시 해도 소용없으니 바로 멈추게 해 주세요.',
    'PythonOperator(…, retries=3). 다시 하지 않을 실패는 except PermissionError 에서 raise AirflowFailException("…").',
    `"""바깥 API 에서 날씨를 받아요."""
from datetime import datetime

from airflow import DAG
from airflow.exceptions import AirflowFailException  # 이 예외는 다시 시도하지 않고 바로 실패해요
from airflow.operators.python import PythonOperator


def call_api():
    """테스트가 바꿔 끼우는 진짜 호출."""
    return "맑음"


def fetch():
    return call_api()


with DAG("daily_weather", start_date=datetime(2026, 3, 1), schedule="@daily", catchup=False) as dag:
    PythonOperator(task_id="fetch", python_callable=fetch)
`,
    `${DAG_TEST}
calls = []


def flaky():
    calls.append(1)
    if len(calls) < 4:
        raise ConnectionError("잠깐 끊김")
    return "맑음"


def denied():
    calls.append(1)
    raise PermissionError("열쇠가 틀려요")


job.call_api = flaky
assert run("2026-03-01")["fetch"] == "success", "잠깐 끊긴 것은 다시 시도하면 돼요"
calls.clear()
job.call_api = denied
assert run("2026-03-02")["fetch"] == "failed"
assert len(calls) == 1, f"열쇠가 틀린데 {len(calls)}번 불렀어요"
print("OK")
`,
    [
      [
        '    return call_api()\n',
        '    try:\n        return call_api()\n    except PermissionError as e:\n        raise AirflowFailException(str(e))\n',
      ],
      ['python_callable=fetch)', 'python_callable=fetch, retries=3)'],
    ],
  ),
  job(
    3,
    'Airflow: 빈 데이터가 어제 것을 덮었어요',
    '원본이 비어 온 날, 빈 결과가 대시보드의 표를 덮었어요. 받은 줄이 0 이면 check 작업이 실패해서 publish 가 돌지 않게 해 주세요.',
    '검사 작업은 return 이 아니라 예외를 내야 실패해요. 그리고 fetch >> check >> publish 로 사이에 끼워야 뒤가 멈춰요.',
    `"""받아서, 검사하고, 내보내요."""
from datetime import datetime

from airflow import DAG
from airflow.operators.python import PythonOperator

source = {"rows": [1, 2, 3]}
box = {"dashboard": "어제 표"}


def fetch():
    box["rows"] = list(source["rows"])


def check():
    if not box["rows"]:
        print("줄이 하나도 없어요")


def publish():
    box["dashboard"] = f"{len(box['rows'])}줄"


with DAG("daily_board", start_date=datetime(2026, 3, 1), schedule="@daily", catchup=False) as dag:
    t1 = PythonOperator(task_id="fetch", python_callable=fetch)
    t2 = PythonOperator(task_id="check", python_callable=check)
    t3 = PythonOperator(task_id="publish", python_callable=publish)
    t1 >> [t2, t3]
`,
    `${DAG_TEST}
job.source["rows"] = []
got = run("2026-03-01")
assert got["check"] == "failed", got
assert job.box["dashboard"] == "어제 표", "빈 결과가 대시보드를 덮었어요"
job.source["rows"] = [1, 2]
assert set(run("2026-03-02").values()) == {"success"}
assert job.box["dashboard"] == "2줄"
print("OK")
`,
    [
      ['        print("줄이 하나도 없어요")', '        raise ValueError("줄이 하나도 없어요")'],
      ['    t1 >> [t2, t3]', '    t1 >> t2 >> t3'],
    ],
  ),
]
