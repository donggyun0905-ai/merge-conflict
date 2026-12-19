import { describe, expect, it } from 'vitest'
import { dataPlatformMissions, rankTrack } from '../data/campaign'
import { keyOf, readQueryLog, runHive } from '../hive/engine'
import { missionById } from '../missions'
import {
  CONVERT_PY,
  CREATE_SQL,
  CSV_DIR,
  PQ_DIR,
  PQ_TABLE,
  REPORT_SQL,
  TABLE,
  WORK,
  WRITE_DONE,
  WRITE_TODO,
  csvToParquet as job,
  expectedReport,
} from '../missions/csvToParquet'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await job.setup(t.ws.disk)
  t.ws.cwd = WORK
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join(''))
  }
  const edit = async (file: string, find: string, replace: string) => {
    const text = await t.ws.disk.readText(file)
    expect(text).toContain(find)
    await t.ws.disk.writeText(file, text.replace(find, replace))
  }
  return { ...t, run, edit }
}

const BEELINE = 'beeline -u jdbc:hive2://hive:10000'

describe('업무 csv-to-parquet (G-11a-3)', { timeout: 120_000 }, () => {
  it('미들 순번 hdfs-small-files 다음, 데이터 플랫폼 일', () => {
    expect(missionById[job.id]).toBe(job)
    const mid = rankTrack.mid!
    expect(mid.indexOf(job.id)).toBe(mid.indexOf('hdfs-small-files') + 1)
    expect(dataPlatformMissions).toContain(job.id)
    expect(expectedReport().size).toBe(6)
  })

  it('내려받기 → 변환 → 올리기 → Parquet 표 → 같은 숫자, 훨씬 적게 읽기', async () => {
    const t = await ready()
    expect(await t.run(`hdfs dfs -get ${CSV_DIR} csv`)).toBe('')
    expect(await passedSteps(job, t.ws)).toBe(1)

    // CSV copy first: the hint says so.
    await t.run('spark-submit convert.py')
    expect(await job.steps[1]!.stuck!(t.ws)).toContain('copy')
    await t.edit(CONVERT_PY, WRITE_TODO, WRITE_DONE)
    expect(await t.run('spark-submit convert.py')).toContain(
      "columns ['station', 'measured_at', 'pm10', 'pm25', 'o3', 'no2', 'memo', 'dt']",
    )
    expect(await passedSteps(job, t.ws)).toBe(2)

    await t.run(`hdfs dfs -put parquet ${PQ_DIR}`)
    expect(await t.run(`hdfs dfs -ls ${PQ_DIR}`)).toContain(`${PQ_DIR}/dt=2026-03-15`)
    const du = await t.run(`hdfs dfs -du -s ${CSV_DIR} ${PQ_DIR}`)
    const [csvSize, pqSize] = du.split('\n').map((l) => Number(l.trim().split(/\s+/)[0]))
    expect(pqSize!).toBeLessThan(csvSize! / 2)
    expect(await passedSteps(job, t.ws)).toBe(3)

    // A TEXTFILE table over the new folder is caught.
    await t.run(`${BEELINE} -f create_pq.sql`)
    expect(await job.steps[3]!.stuck!(t.ws)).toContain('TEXTFILE')
    await t.run(`${BEELINE} -e 'DROP TABLE ${PQ_TABLE}'`)
    await t.edit(
      CREATE_SQL,
      `ROW FORMAT DELIMITED FIELDS TERMINATED BY ','\nSTORED AS TEXTFILE\nLOCATION '${CSV_DIR}'\nTBLPROPERTIES ('skip.header.line.count'='1');`,
      `STORED AS PARQUET\nLOCATION '${PQ_DIR}';`,
    )
    await t.run(`${BEELINE} -f create_pq.sql`)
    await t.run(`${BEELINE} -e 'MSCK REPAIR TABLE ${PQ_TABLE}'`)
    expect(await passedSteps(job, t.ws)).toBe(4)
    const desc = await runHive(t.ws.disk, `DESCRIBE FORMATTED ${PQ_TABLE}`)
    expect(desc.rows.some((r) => r[1]?.includes('MapredParquetInputFormat'))).toBe(true)

    // The old table first, then the new one: same numbers, far fewer bytes.
    await t.run(`${BEELINE} --silent=true --outputformat=csv2 -f daily_pm10.sql > pm10_0315.csv`)
    expect(await job.steps[4]!.stuck!(t.ws)).toContain(PQ_TABLE)
    const before = await t.ws.disk.readText(`${WORK}/pm10_0315.csv`)
    await t.edit(REPORT_SQL, `FROM ${TABLE}\n`, `FROM ${PQ_TABLE}\n`)
    await t.run(`${BEELINE} --silent=true --outputformat=csv2 -f daily_pm10.sql > pm10_0315.csv`)
    expect(await t.ws.disk.readText(`${WORK}/pm10_0315.csv`)).toBe(before)
    expect(await passedSteps(job, t.ws)).toBe(5)

    const scans = (await readQueryLog(t.ws.disk)).flatMap((q) => q.scans)
    const csv = scans.find((s) => s.table === keyOf(TABLE))!
    const pq = scans.find((s) => s.table === keyOf(PQ_TABLE))!
    expect(csv.partitions).toBe(1)
    expect(pq.partitions).toBe(1)
    expect(pq.rows).toBe(csv.rows)
    expect(pq.bytes).toBeLessThan(csv.bytes / 10)
  })
})
