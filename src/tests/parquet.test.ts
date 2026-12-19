import { describe, expect, it } from 'vitest'
import { parquetCli, parseParquet } from '../parquet/inspect'
import { SPARK_EVENT_DIR } from '../python/pysparkShim'
import { readSparkApps } from '../spark/history'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

/** Parquet in the practice Spark: columnar files, partitionBy folders, pruning, and the parquet command. */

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

/** 4000 readings over 4 days, sorted by pm10 inside a day so row groups have narrow min · max. */
const CSV =
  [
    'dt,station,pm10,memo',
    ...Array.from({ length: 4000 }, (_, i) => {
      const day = Math.floor(i / 1000)
      return `2026-03-0${day + 1},s${i % 7},${i % 1000},측정소 정기 점검 기록이 붙은 긴 메모 칸`
    }),
  ].join('\n') + '\n'

const APP = `from pyspark.sql import SparkSession, functions as F

spark = SparkSession.builder.appName("pq").getOrCreate()
raw = spark.read.csv("air.csv", header=True, inferSchema=True)
raw.repartition(1).write.mode("overwrite").partitionBy("dt").parquet("lake/air")
raw.write.mode("overwrite").option("compression", "zstd").parquet("lake/air_flat")
air = spark.read.parquet("lake/air")
print("cols", air.columns)
hot = air.filter((F.col("dt") == "2026-03-02") & (F.col("pm10") >= 900)).select("station", "pm10")
print("hot", hot.count())
print("files", len(hot.inputFiles()))
hot.explain()
print("csv", raw.filter(F.col("pm10") >= 900).select("station").count())
spark.stop()
`

describe('Parquet (연습용 Spark)', { timeout: 120_000 }, () => {
  it('partitionBy 폴더 · 파티션 · 행 그룹 · 열 건너뛰기, 입력 크기가 UI 기록에', async () => {
    const { run, disk } = await setup()
    await disk.writeText(`${HOME}/spark/air.csv`, CSV)
    await disk.writeText(`${HOME}/spark/app.py`, APP)
    const out = await run('spark-submit app.py')
    expect(out).toContain("cols ['station', 'pm10', 'memo', 'dt']")
    expect(out).toContain('hot 100')
    expect(out).toContain('files 1')
    expect(out).toContain('PartitionFilters: [isnotnull(dt), (dt = 2026-03-02)]')
    expect(out).toContain('PushedFilters: [IsNotNull(pm10), GreaterThanOrEqual(pm10,900)]')
    expect(out).toContain('ReadSchema: struct<station,pm10>')

    const days = (await disk.pfs.readdir(`${HOME}/spark/lake/air`)).sort()
    expect(days).toEqual(['_SUCCESS', 'dt=2026-03-01', 'dt=2026-03-02', 'dt=2026-03-03', 'dt=2026-03-04'])
    const flat = await disk.pfs.readdir(`${HOME}/spark/lake/air_flat`)
    expect(flat.some((f) => f.endsWith('.zstd.parquet'))).toBe(true)

    const [app] = await readSparkApps(disk)
    const counts = app!.jobs.filter((j) => j.action === 'count').map((j) => j.stages.at(-1)!)
    const [pq, csv] = counts
    // One folder of four, the row group whose max reaches 900, two of four columns.
    expect(pq).toMatchObject({ files: 1, filesTotal: 4, rowGroups: 1, rowGroupsTotal: 1 })
    expect(csv).toMatchObject({ files: 1, filesTotal: 1 })
    expect(pq!.input!).toBeLessThan(csv!.input! / 20)
    expect(await disk.readText(`${SPARK_EVENT_DIR}/${app!.id}.jsonl`)).toContain('write.parquet (파일 4개, 폴더 4개)')
  })

  it('parquet meta · schema · head 명령, 연습용 형식이 아니면 알려 줌', async () => {
    const { run, disk } = await setup()
    await disk.writeText(`${HOME}/spark/air.csv`, CSV)
    await disk.writeText(
      `${HOME}/spark/w.py`,
      'from pyspark.sql import SparkSession\nspark = SparkSession.builder.getOrCreate()\n' +
        'spark.read.csv("air.csv", header=True, inferSchema=True).coalesce(1).write.parquet("one")\n',
    )
    await run('spark-submit w.py')
    const file = (await disk.pfs.readdir(`${HOME}/spark/one`)).find((f) => f.endsWith('.snappy.parquet'))!
    const meta = await run(`parquet meta one/${file}`)
    expect(meta).toContain('Rows:       4000')
    expect(meta).toContain('Codec:      SNAPPY')
    expect(meta).toContain('Row group 3:  count: 1000')
    expect(meta).toMatch(/pm10 .* 0 \/ 999/)
    expect(await run(`parquet schema one/${file}`)).toContain('optional int32 pm10;')
    expect((await run(`parquet head -n 2 one/${file}`)).trim().split('\n')).toHaveLength(2)
    expect(await run('parquet meta one')).toContain('Rows:       4000')

    await disk.writeText(`${HOME}/spark/real.parquet`, 'PAR1\u0015\u0004binary')
    const r = await parquetCli(disk, ['meta', 'real.parquet'], `${HOME}/spark`)
    expect(r.code).toBe(1)
    expect(r.err).toContain('duckdb')
    expect(typeof parseParquet('a,b\n')).toBe('string')
  })
})
