import { describe, expect, it } from 'vitest'
import { appsFor } from '../os/windows'
import { SPARK_EVENT_DIR } from '../python/pysparkShim'
import { readSparkApps, stageStats } from '../spark/history'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

/** The small PySpark: DataFrame API, shuffles, skew, broadcast joins, output files, event log, spark-submit. */

async function setup() {
  const disk = freshDisk()
  await disk.mkdirp(`${HOME}/spark`)
  const t = testWorkspace(disk)
  t.ws.cwd = `${HOME}/spark`
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join(''))
  }
  return { ...t, disk, run }
}

/** 70% of the orders come from one user: a skewed key. */
const ORDERS =
  [
    'user_id,amount',
    ...Array.from({ length: 3000 }, (_, i) => `${i % 10 < 7 ? 'hot' : `u${i % 30}`},${(i % 9) + 1}`),
  ].join('\n') + '\n'

const APP = `from pyspark.sql import SparkSession, functions as F

spark = SparkSession.builder.appName("orders").getOrCreate()
orders = spark.read.csv("orders.csv", header=True, inferSchema=True)
print("rows", orders.count(), "parts", orders.rdd.getNumPartitions())
orders.printSchema()
totals = orders.groupBy("user_id").agg(F.sum("amount").alias("total"), F.count("*").alias("n"))
print("shuffle parts", totals.rdd.getNumPartitions())
totals.orderBy(F.desc("n")).show(3)
totals.write.mode("overwrite").csv("out", header=True)
spark.stop()
`

async function events(disk: ReturnType<typeof freshDisk>) {
  const names = await disk.pfs.readdir(SPARK_EVENT_DIR)
  const lines = (await disk.readText(`${SPARK_EVENT_DIR}/${names.at(-1)}`)).trim().split('\n')
  return lines.map(
    (l) => JSON.parse(l) as { event: string; action?: string; stages?: { name: string; tasks: number[] }[] },
  )
}

describe('PySpark 연습 엔진', { timeout: 120_000 }, () => {
  it('NULL 은 세 값 논리: 조건 OR 참 = 참, 조건 AND 거짓 = 거짓, 나머지는 filter 가 버린다', async () => {
    const { run, disk } = await setup()
    await disk.writeText(
      `${HOME}/spark/nulls.py`,
      `from pyspark.sql import SparkSession, functions as F
spark = SparkSession.builder.getOrCreate()
df = spark.createDataFrame([{"id": 1, "g": "a"}, {"id": 2, "g": None}, {"id": 3, "g": "x"}])
ids = lambda c: [r["id"] for r in df.filter(c).collect()]
bad = F.col("g") == "x"
print(ids(~bad), ids(~bad | F.col("g").isNull()), ids(~(bad & (F.col("id") > 5))))
`,
    )
    expect(await run('spark-submit nulls.py')).toContain('[1] [1, 2] [1, 2, 3]')
  })

  it('spark-submit: 읽기 · 스키마 · groupBy 셔플 (200 파티션) · show · 파티션마다 파일', async () => {
    const { run, disk } = await setup()
    await disk.writeText(`${HOME}/spark/orders.csv`, ORDERS)
    await disk.writeText(`${HOME}/spark/app.py`, APP)
    const out = await run('spark-submit app.py')
    expect(out).toContain('rows 3000 parts 1')
    expect(out).toContain(' |-- amount: integer (nullable = true)')
    expect(out).toContain('shuffle parts 200')
    expect(out).toMatch(/\|\s*hot\|/)
    const files = (await disk.pfs.readdir(`${HOME}/spark/out`)).filter((f) => f.endsWith('.csv'))
    // One file per non-empty shuffle partition: 31 keys spread over up to 31 files, not 200.
    expect(files.length).toBeGreaterThan(5)
    expect(files.length).toBeLessThanOrEqual(31)
    const log = await events(disk)
    expect(log[0]!.event).toBe('app')
    const write = log.find((e) => e.action?.startsWith('write.csv'))!
    expect(write.stages!.map((s) => s.name)).toEqual([
      'Scan csv → HashAggregate (부분) → Exchange',
      'Exchange 읽기 → HashAggregate → write.csv (파일 ' + files.length + '개)',
    ])
  })

  it('--conf 로 셔플 파티션을 바꾸고, 쏠린 조인은 태스크 하나가 대부분을 맡는다', async () => {
    const { run, disk } = await setup()
    await disk.writeText(`${HOME}/spark/orders.csv`, ORDERS)
    await disk.writeText(
      `${HOME}/spark/join.py`,
      `from pyspark.sql import SparkSession, functions as F
spark = SparkSession.builder.appName("join").getOrCreate()
orders = spark.read.csv("orders.csv", header=True, inferSchema=True)
users = spark.createDataFrame([("hot", "판교")] + [("u%d" % i, "서울") for i in range(30)], ["user_id", "city"])
print("sort-merge", orders.join(users, "user_id").count())
print("broadcast", orders.join(F.broadcast(users), "user_id").count())
`,
    )
    const out = await run(
      'spark-submit --conf spark.sql.shuffle.partitions=8 --conf spark.sql.autoBroadcastJoinThreshold=-1 join.py',
    )
    expect(out).toContain('sort-merge 3000')
    expect(out).toContain('broadcast 3000')
    const jobs = (await events(disk)).filter((e) => e.event === 'job')
    const smj = jobs[0]!.stages!.at(-1)!
    expect(smj.tasks).toHaveLength(8)
    expect(Math.max(...smj.tasks)).toBeGreaterThanOrEqual(2100) // the hot key's task
    expect(stageStats(smj)).toMatchObject({ skewed: true })
    expect(jobs[1]!.stages!.at(-1)!.name).toContain('BroadcastHashJoin')
    expect(jobs[1]!.stages!).toHaveLength(1) // no shuffle
  })

  it('없는 열은 Spark 처럼 알려 주고, --version 은 배너를 보여 준다', async () => {
    const { run, disk } = await setup()
    await disk.writeText(`${HOME}/spark/orders.csv`, ORDERS)
    await disk.writeText(
      `${HOME}/spark/bad.py`,
      `from pyspark.sql import SparkSession\nspark = SparkSession.builder.getOrCreate()\nspark.read.csv("orders.csv", header=True).select("userid").show()\n`,
    )
    expect(await run('spark-submit bad.py')).toContain(
      'cannot be resolved. Did you mean one of the following? [`user_id`, `amount`]',
    )
    expect(await run('spark-submit --version')).toContain('version 3.5.3')
    expect(await run('spark-submit nope.py')).toContain("'nope.py' 파일을 열 수 없습니다")
  })
})

describe('Spark UI 기록', { timeout: 120_000 }, () => {
  it('앱 · 잡 · 스테이지를 읽고 쏠린 스테이지를 찾는다', async () => {
    const { run, disk } = await setup()
    await disk.writeText(`${HOME}/spark/orders.csv`, ORDERS)
    await disk.writeText(`${HOME}/spark/app.py`, APP)
    await run('spark-submit --conf spark.sql.shuffle.partitions=8 app.py')
    const [app] = await readSparkApps(disk)
    expect(app!.name).toBe('orders')
    expect(app!.jobs.map((j) => j.action)).toEqual([
      'count',
      'show',
      expect.stringMatching(/^write.csv \(파일 \d+개\)$/),
    ])
    // groupBy pre-aggregates in each task (partial aggregation): the hot user sends one row, no skew.
    const agg = app!.jobs[2]!.stages.at(-1)!
    expect(stageStats(agg).skewed).toBe(false)
    expect(stageStats(agg).max).toBeLessThan(10) // a few keys per task, one row each
    const scan = app!.jobs[0]!.stages[0]!
    expect(stageStats(scan)).toMatchObject({ min: 3000, max: 3000, skewed: false })
    expect(stageStats({ tasks: [10, 12, 9, 2400, 0, 0] })).toMatchObject({ skewed: true, empty: 2, median: 10 })
  })

  it('윈도 함수: 매장마다 마지막 한 줄 · 이어 더하기 · 앞 줄, partitionBy 는 셔플을 만든다', async () => {
    const { run, disk } = await setup()
    await disk.writeText(
      `${HOME}/spark/win.py`,
      `from pyspark.sql import SparkSession, Window, functions as F
spark = SparkSession.builder.appName("win").getOrCreate()
df = spark.createDataFrame([("a", 1, 10), ("a", 2, 20), ("a", 2, 5), ("b", 1, 7)], ["k", "t", "v"])
w = Window.partitionBy("k").orderBy(F.col("t").desc(), F.col("v").desc())
last = df.withColumn("rn", F.row_number().over(w)).filter(F.col("rn") == 1)
print(sorted((r["k"], r["v"]) for r in last.collect()))
o = Window.partitionBy("k").orderBy("t")
got = df.select("k", "v", F.sum("v").over(o).alias("run"), F.sum("v").over(o.rowsBetween(-1, 0)).alias("two"),
                F.lag("v").over(o).alias("before"), F.rank().over(o).alias("r"))
print(sorted(tuple(r.values()) for r in got.collect() if r["k"] == "a"))
try:
    df.filter(F.row_number().over(w) == 1)
except Exception as e:
    print(str(e)[:31])
spark.stop()
`,
    )
    expect((await run('spark-submit win.py')).trim().split('\n')).toEqual([
      "[('a', 20), ('b', 7)]",
      "[('a', 5, 35, 25, 20, 2), ('a', 10, 10, 10, None, 1), ('a', 20, 35, 30, 10, 2)]",
      '[WINDOW_FUNCTION_NOT_ALLOWED] 윈',
    ])
    expect((await events(disk)).flatMap((e) => e.stages ?? []).some((s) => s.name.includes('Window'))).toBe(true)
  })

  it('Spark UI 앱은 미들부터 있다', () => {
    expect(appsFor('junior').map((a) => a.id)).not.toContain('spark')
    expect(appsFor('mid').map((a) => a.id)).toContain('spark')
  })
})

it('이벤트 로그 폴더는 홈 아래 .spark-events', () => {
  expect(SPARK_EVENT_DIR).toBe(`${HOME}/.spark-events`)
})
