import { describe, expect, it } from 'vitest'
import { trainingBefore } from '../data/campaign'
import { missionById } from '../missions'
import {
  DAYS,
  EDU_PQ_DIR,
  QUERY_PY,
  READ_DONE,
  READ_TODO,
  ROWS,
  TO_PQ_PY,
  WRITE_DONE,
  WRITE_ONE,
  WRITE_TODO,
  hotCount,
  lakeFiles,
  parquetTraining as edu,
} from '../missions/training/parquet'
import type { MissionDef } from '../missions/types'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready(def: MissionDef) {
  const t = testWorkspace(freshDisk())
  await def.setup(t.ws.disk)
  t.ws.cwd = EDU_PQ_DIR
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join(''))
  }
  return { ...t, run }
}

async function edit(t: Awaited<ReturnType<typeof ready>>, file: string, find: string, replace: string) {
  const text = await t.ws.disk.readText(file)
  expect(text).toContain(find)
  await t.ws.disk.writeText(file, text.replace(find, replace))
}

describe('기초 교육: Parquet (G-11a-2)', { timeout: 120_000 }, () => {
  it('HDFS 작은 파일 업무 앞에 오고 미션 목록에 있다', () => {
    expect(trainingBefore['hdfs-small-files']).toContain(edu.id)
    expect(missionById[edu.id]).toBe(edu)
    expect(hotCount()).toBeGreaterThan(0)
  })

  it('CSV → dt 폴더 Parquet → parquet meta → 폴더마다 하나 → 하루치만 읽기', async () => {
    const t = await ready(edu)
    expect(await passedSteps(edu, t.ws)).toBe(0)

    // Still CSV: the hint says so.
    await t.run('spark-submit to_parquet.py')
    expect(await edu.steps[0]!.stuck!(t.ws)).toContain('lake_csv')

    await edit(t, TO_PQ_PY, WRITE_TODO, WRITE_DONE)
    expect(await t.run('spark-submit to_parquet.py')).toContain('입력 파티션: 3')
    const lake = await lakeFiles(t.ws.disk)
    expect([...lake!.keys()]).toEqual(DAYS)
    expect([...lake!.values()].every((c) => c.length === 3)).toBe(true)
    expect(await passedSteps(edu, t.ws)).toBe(1)
    expect(await edu.steps[2]!.stuck!(t.ws)).toContain('파일이 3개')

    const meta = await t.run('parquet meta lake')
    expect(meta).toContain(`파일 18개 · ${ROWS}줄`)
    expect(await passedSteps(edu, t.ws)).toBe(2)

    await edit(t, TO_PQ_PY, WRITE_DONE, WRITE_ONE)
    await t.run('spark-submit to_parquet.py')
    expect(await passedSteps(edu, t.ws)).toBe(3)

    // The CSV read: one file of one, no row groups.
    await t.run('spark-submit query.py')
    expect(await edu.steps[3]!.stuck!(t.ws)).toContain('CSV')
    await edit(t, QUERY_PY, READ_TODO, READ_DONE)
    const out = await t.run('spark-submit query.py')
    expect(out).toContain(`고농도: ${hotCount()}`)
    expect(out).toContain('PartitionFilters: [isnotnull(dt), (dt = 2026-03-12)]')
    expect(await passedSteps(edu, t.ws)).toBe(4)
  })
})
