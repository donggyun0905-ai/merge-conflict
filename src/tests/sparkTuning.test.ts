import { describe, expect, it } from 'vitest'
import { durationText, readSparkApps } from '../spark/history'
import type { SparkJob } from '../spark/history'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

/** Spark tuning in the practice Spark (G-11b-1): task times on slots, AQE, cache. */

async function setup() {
  const disk = freshDisk()
  await disk.mkdirp(`${HOME}/tune`)
  const t = testWorkspace(disk)
  t.ws.cwd = `${HOME}/tune`
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join(''))
  }
  /** Jobs of the newest run of the app. */
  const jobs = async (name: string): Promise<SparkJob[]> =>
    (await readSparkApps(disk)).find((a) => a.name === name)!.jobs
  return { ...t, disk, run, jobs }
}

/** 12,000 orders, 60% from one user; 400 users, one row each. */
const DATA = `from pyspark.sql import SparkSession, functions as F
import sys

spark = SparkSession.builder.appName(sys.argv[1]).getOrCreate()
orders = spark.createDataFrame([("hot" if i % 10 < 6 else "u%d" % (i % 400), i % 50) for i in range(12000)], "user_id string, amount int")
users = spark.createDataFrame([("hot" if i == 0 else "u%d" % i, "p%d" % (i % 3)) for i in range(400)], "user_id string, plan string")
`

describe('Spark 튜닝 엔진 (연습용 Spark)', { timeout: 120_000 }, () => {
  it('태스크 시간은 동시 슬롯 (실행기 × 코어) 에 따라 줄어든다', async () => {
    const { run, disk, jobs } = await setup()
    await disk.writeText(`${HOME}/tune/slots.py`, `${DATA}print("n", orders.groupBy("user_id").count().count())\n`)
    await run('spark-submit --num-executors 1 --executor-cores 1 slots.py slow')
    await run('spark-submit --num-executors 4 --executor-cores 4 slots.py fast')
    const [slow] = await jobs('slow')
    const [fast] = await jobs('fast')
    expect([slow!.executors, slow!.cores, fast!.executors, fast!.cores]).toEqual([1, 1, 4, 4])
    expect(fast!.ms!).toBeLessThan(slow!.ms! / 4)
    expect(slow!.stages[1]!.taskMs).toHaveLength(200)
    expect(durationText(61_000)).toBe('1분 1초')
  })

  it('AQE: 셔플 뒤 작은 파티션 합치기 · 쏠린 조인 파티션 나누기, 결과는 같다', async () => {
    const { run, disk, jobs } = await setup()
    const app = `${DATA}spark.conf.set("spark.sql.autoBroadcastJoinThreshold", "-1")
print("by_user", orders.groupBy("user_id").count().count())
print("joined", orders.join(users, "user_id").count())
`
    await disk.writeText(`${HOME}/tune/aqe.py`, app)
    const off = await run('spark-submit aqe.py off')
    const on = await run('spark-submit --conf spark.sql.adaptive.enabled=true aqe.py on')
    expect(off).toContain('by_user 161')
    expect(on).toContain('by_user 161')
    expect(on).toContain('joined 12000')
    expect(off).toContain('joined 12000')

    const [groupOff, joinOff] = await jobs('off')
    const [groupOn, joinOn] = await jobs('on')
    expect(groupOff!.stages[1]!.tasks).toHaveLength(200)
    expect(groupOn!.stages[1]!.name).toMatch(/AQE 파티션 합치기 \(200 → \d+\)/)
    expect(groupOn!.stages[1]!.tasks.length).toBeLessThan(200)
    // The hot user's partition is split into many tasks: the biggest task shrinks.
    const last = (j: SparkJob) => j.stages.at(-1)!
    expect(last(joinOn!).name).toContain('AQE 쏠림 나누기')
    expect(Math.max(...last(joinOn!).tasks)).toBeLessThan(Math.max(...last(joinOff!).tasks) / 5)
  })

  it('cache: 첫 액션이 계산해 저장하고, 다음 액션은 메모리에서 (unpersist 면 다시 계산)', async () => {
    const { run, disk, jobs } = await setup()
    const app = `${DATA}rich = orders.groupBy("user_id").agg(F.sum("amount").alias("total")).cache()
print("users", rich.count())
print("big", rich.filter(F.col("total") > 1000).count())
rich.unpersist()
print("again", rich.count())
`
    await disk.writeText(`${HOME}/tune/cache.py`, app)
    const out = await run('spark-submit cache.py cached')
    expect(out).toContain('users 161')
    const [first, second, third] = await jobs('cached')
    const names = (j: SparkJob) => j.stages.map((s) => s.name)
    expect(names(first!).join(' | ')).toContain('InMemoryRelation (캐시에 저장)')
    expect(names(second!)).toHaveLength(1)
    expect(names(second!)[0]).toMatch(/^InMemoryTableScan → Filter/)
    expect(names(third!).join(' | ')).toContain('Scan ExistingRDD')
    expect(second!.ms!).toBeLessThan(first!.ms!)
  })
})
