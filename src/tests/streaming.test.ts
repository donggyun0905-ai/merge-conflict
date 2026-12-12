import { describe, expect, it } from 'vitest'
import { DUST_TOPIC, seedDust } from '../kafka/dust'
import { withKafka } from '../kafka/engine'
import { APP as LIVE_APP, CHK_V1, JOBS, lateEventsWatermark as job } from '../missions/lateEvents'
import { streamingTraining } from '../missions/training/streaming'
import { trainingBefore, rankTrack } from '../data/campaign'
import { readStreamRuns } from '../spark/streams'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

/** Structured Streaming in the small PySpark: Kafka source, windows, watermark, sinks, checkpoints. */

async function setup() {
  const disk = freshDisk()
  await disk.mkdirp(`${HOME}/stream`)
  await seedDust(disk)
  const t = testWorkspace(disk)
  t.ws.cwd = `${HOME}/stream`
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join(''))
  }
  return { ...t, disk, run }
}

const app = (opts: {
  watermark?: boolean
  sink: string
  mode?: string
  limit?: number
}) => `from pyspark.sql import SparkSession, functions as F

spark = SparkSession.builder.appName("dust").getOrCreate()
raw = (spark.readStream.format("kafka")
       .option("kafka.bootstrap.servers", "kafka-1:9092")
       .option("subscribe", "${DUST_TOPIC}")
       .option("startingOffsets", "earliest")
       ${opts.limit ? `.option("maxOffsetsPerTrigger", ${opts.limit})` : ''}
       .load())
schema = "station STRING, pm10 INT, ts TIMESTAMP"
events = raw.select(F.from_json(F.col("value").cast("string"), schema).alias("e")).select("e.*")
${opts.watermark ? 'events = events.withWatermark("ts", "10 minutes")' : ''}
counts = events.groupBy(F.window("ts", "10 minutes"), "station").agg(F.count("*").alias("n"), F.max("pm10").alias("top"))
${opts.sink}
q.awaitTermination()
p = q.lastProgress
print("last batch", p["batchId"] if p else "none")
print("total dropped", sum(x["stateOperators"][0]["numRowsDroppedByWatermark"] for x in q.recentProgress))
`

const CONSOLE = (mode: string) =>
  `q = counts.writeStream.outputMode("${mode}").format("console").option("truncate", False).trigger(availableNow=True).start()`
const CSV = `q = (counts.select(F.col("window.start").alias("start"), "station", "n", "top")
     .writeStream.outputMode("append").format("csv").option("header", True)
     .option("path", "out").option("checkpointLocation", "chk").trigger(availableNow=True).start())`

describe('Structured Streaming 연습 엔진', { timeout: 120_000 }, () => {
  it('스트리밍 DataFrame 에 count() 하면 Spark 처럼 막아요', async () => {
    const { run, disk } = await setup()
    await disk.writeText(
      `${HOME}/stream/bad.py`,
      `from pyspark.sql import SparkSession
spark = SparkSession.builder.getOrCreate()
df = spark.readStream.format("kafka").option("kafka.bootstrap.servers", "kafka-1:9092").option("subscribe", "${DUST_TOPIC}").load()
print(df.isStreaming)
df.count()
`,
    )
    const out = await run('spark-submit bad.py')
    expect(out).toContain('True')
    expect(out).toContain('writeStream.start()')
  })

  it('워터마크가 없으면 늦게 온 데이터도 다 세요 (complete)', async () => {
    const { run, disk } = await setup()
    await disk.writeText(`${HOME}/stream/app.py`, app({ sink: CONSOLE('complete'), limit: 30 }))
    const out = await run('spark-submit app.py')
    expect(out).toContain('Batch: 0')
    expect(out).toContain('Batch: 3')
    expect(out).toContain('total dropped 0')
    expect(out).toMatch(/2026-03-06 08:40:00, 2026-03-06 08:50:00\}\|\s*mapo\|\s*3\|/)
  })

  it('워터마크 10분: 늦게 온 08:4x 데이터는 버리고, append 는 끝난 창만 써요', async () => {
    const { run, disk } = await setup()
    await disk.writeText(`${HOME}/stream/app.py`, app({ watermark: true, sink: CONSOLE('append'), limit: 30 }))
    const out = await run('spark-submit app.py')
    expect(out).toContain('total dropped 3')
    expect(out).not.toContain('08:40:00')
    expect(out).toMatch(/2026-03-06 09:00:00, 2026-03-06 09:10:00\}\|gangnam\s*\|10/)
  })

  it('append 에 워터마크가 없으면 Spark 의 오류를 내요', async () => {
    const { run, disk } = await setup()
    await disk.writeText(`${HOME}/stream/app.py`, app({ sink: CONSOLE('append') }))
    const out = await run('spark-submit app.py')
    expect(out).toContain('Append output mode not supported when there are streaming aggregations')
  })

  it('csv 싱크 + 체크포인트: 다시 돌리면 이어서 하고, 새 데이터만 처리해요', async () => {
    const { run, disk } = await setup()
    await disk.writeText(`${HOME}/stream/app.py`, app({ watermark: true, sink: CSV, limit: 30 }))
    await run('spark-submit app.py')
    expect(await disk.exists(`${HOME}/stream/chk/offsets/0`)).toBe(true)
    expect(await disk.exists(`${HOME}/stream/chk/commits/0`)).toBe(true)
    const files = (await disk.pfs.readdir(`${HOME}/stream/out`)).filter((f) => f.endsWith('.csv'))
    expect(files.length).toBeGreaterThan(0)
    const text = (await Promise.all(files.map((f) => disk.readText(`${HOME}/stream/out/${f}`)))).join('')
    expect(text).toContain('2026-03-06 09:00:00,jongno,10,')
    expect(text).not.toContain('08:40')

    const before = (await disk.pfs.readdir(`${HOME}/stream/chk/commits`)).length
    // Nothing new: the restarted query has nothing to do.
    const again = await run('spark-submit app.py')
    expect(again).not.toContain('Traceback')
    expect((await disk.pfs.readdir(`${HOME}/stream/chk/commits`)).length).toBe(before)

    // New readings at 09:45 close the 09:20 window: one more batch writes it.
    await withKafka(disk, (k) =>
      k.produce(DUST_TOPIC, [
        { key: 'jongno', value: JSON.stringify({ station: 'jongno', pm10: 40, ts: '2026-03-06 09:45:00' }) },
      ]),
    )
    await run('spark-submit app.py')
    expect((await disk.pfs.readdir(`${HOME}/stream/chk/commits`)).length).toBe(before + 1)
    const all = (await disk.pfs.readdir(`${HOME}/stream/out`)).filter((f) => f.endsWith('.csv'))
    const text2 = (await Promise.all(all.map((f) => disk.readText(`${HOME}/stream/out/${f}`)))).join('')
    expect(text2).toContain('2026-03-06 09:20:00,jongno,10,')
  })

  it('업무 late-events-watermark: 같은 체크포인트 · 너무 긴 워터마크는 stuck 이 알려 줘요', async () => {
    const disk = freshDisk()
    await job.setup(disk)
    const t = testWorkspace(disk)
    t.ws.cwd = JOBS
    await t.shell.run('spark-submit dust_live.py')
    expect(plainText(t.output.join(''))).toMatch(/dropped by watermark [1-9]/)
    const fix = job.steps.find((st) => st.id === 'fix')!
    const text = await disk.readText(LIVE_APP)
    await disk.writeText(LIVE_APP, text.replace('"5 minutes"', '"25 minutes"'))
    await t.shell.run('spark-submit dust_live.py')
    const runs = await readStreamRuns(disk)
    expect(runs[0]!.checkpoint).toBe(CHK_V1)
    expect(runs[0]!.resumed).not.toBeNull()
    expect(await fix.check(t.ws)).toBe(false)
    expect(await fix.stuck!(t.ws)).toContain('체크포인트가 이어져서')
    await disk.writeText(LIVE_APP, text.replace('"5 minutes"', '"3 hours"').replace(/dust_live"\)/g, 'dust_live_v3")'))
    await t.shell.run('spark-submit dust_live.py')
    expect(await fix.stuck!(t.ws)).toContain('너무 길어요')
  })

  it('교육은 시니어 업무 아침에 오고, 업무는 시니어 순번에 있어요', () => {
    expect(rankTrack.senior).toContain(job.id)
    expect(trainingBefore[job.id]).toEqual([streamingTraining.id])
  })
})
