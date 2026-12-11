import { describe, expect, it } from 'vitest'
import { dataPlatformMissions, rankTrack, trainingBefore } from '../data/campaign'
import { missionById } from '../missions'
import {
  BY_CITY,
  BY_CITY_DONE,
  BY_CITY_PY,
  BY_CITY_TODO,
  CITIES,
  cityTotals,
  sparkTraining as edu,
} from '../missions/training/spark'
import { CLICKS, HOT, JOB_PY, OUT, clicksPerUser, sparkJoin as job } from '../missions/sparkJoin'
import { readCsvOutput, readSparkApps, stageStats } from '../spark/history'
import type { MissionDef } from '../missions/types'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready(def: MissionDef) {
  const t = testWorkspace(freshDisk())
  await def.setup(t.ws.disk)
  return t
}

async function edit(t: Awaited<ReturnType<typeof ready>>, file: string, find: string, replace: string) {
  const text = await t.ws.disk.readText(file)
  expect(text).toContain(find)
  await t.ws.disk.writeText(file, text.replace(find, replace))
}

describe('빅데이터 2b: Spark 기초 교육', { timeout: 120_000 }, () => {
  it('Spark 업무 (spark-broadcast-join) 앞에 오고, 업무는 미들 · 데이터 플랫폼 일이다', () => {
    expect(trainingBefore[job.id]).toEqual([edu.id])
    expect(missionById[edu.id]).toBe(edu)
    expect(rankTrack.mid).toContain(job.id)
    expect(dataPlatformMissions).toContain(job.id)
  })

  it('연습 데이터: 도시 6개, 2400줄', () => {
    const t = cityTotals()
    expect([...t.keys()].sort()).toEqual([...CITIES].sort())
    expect([...t.values()].reduce((a, [, n]) => a + n, 0)).toBe(2400)
  })

  it('groupBy 만 하면 파일이 여러 개, coalesce(1) 하면 하나', async () => {
    const t = await ready(edu)
    await t.shell.run('cd ~/edu-spark')
    await t.shell.run('spark-submit first.py')
    expect(await passedSteps(edu, t.ws)).toBe(1)
    // Not grouped yet: 2400 rows written, and the reason is said.
    await t.shell.run('spark-submit by_city.py')
    expect(await passedSteps(edu, t.ws)).toBe(1)
    expect(await edu.steps[1]!.stuck!(t.ws)).toContain('groupBy')
    await edit(t, BY_CITY_PY, BY_CITY_TODO, BY_CITY_DONE)
    await t.shell.run('spark-submit by_city.py')
    expect(await passedSteps(edu, t.ws)).toBe(2)
    const out = (await readCsvOutput(t.ws.disk, BY_CITY))!
    expect(out.files).toBeGreaterThan(1)
    expect(await edu.steps[2]!.stuck!(t.ws)).toContain(`파일이 ${out.files}개`)
    await t.shell.run('spark-submit --conf spark.sql.shuffle.partitions=1 by_city.py')
    expect(await passedSteps(edu, t.ws)).toBe(3)
  })

  it('다시 받으면 처음부터 (결과 폴더와 잡 기록이 지워진다)', async () => {
    const t = await ready(edu)
    await t.shell.run('cd ~/edu-spark')
    await t.shell.run('spark-submit first.py')
    expect(await passedSteps(edu, t.ws)).toBe(1)
    await edu.prepareWork!(t.ws.disk)
    expect(await passedSteps(edu, t.ws)).toBe(0)
  })
})

describe('빅데이터 2b: 쏠린 조인 업무', { timeout: 120_000 }, () => {
  it('데이터: 사용자 7 이 클릭의 40%', () => {
    expect(clicksPerUser().get(HOT)).toBe(4000)
    expect(clicksPerUser().size).toBe(40)
  })

  it('처음 잡: SortMergeJoin 스테이지가 쏠리고 파일이 많다', async () => {
    const t = await ready(job)
    await t.shell.run('cd ~/plan-job')
    await t.shell.run('spark-submit job.py')
    expect(await passedSteps(job, t.ws)).toBe(1)
    const [app] = await readSparkApps(t.ws.disk)
    const smj = app!.jobs.at(-1)!.stages.find((s) => s.name.includes('SortMergeJoin'))!
    expect(stageStats(smj)).toMatchObject({ skewed: true })
    expect(stageStats(smj).max).toBeGreaterThanOrEqual(4000)
    expect((await readCsvOutput(t.ws.disk, OUT))!.files).toBeGreaterThan(10)
    expect(await job.steps[1]!.stuck!(t.ws)).toContain('SortMergeJoin')
  })

  it('autoBroadcast 끈 줄을 지워도 broadcast 가 되고, shuffle.partitions 로 파일을 줄여도 된다', async () => {
    const t = await ready(job)
    await t.shell.run('cd ~/plan-job')
    await t.shell.run('spark-submit job.py')
    await edit(t, JOB_PY, 'spark.conf.set("spark.sql.autoBroadcastJoinThreshold", -1)', '')
    await t.shell.run('spark-submit job.py')
    expect(await passedSteps(job, t.ws)).toBe(2)
    expect(await job.steps[2]!.stuck!(t.ws)).toContain('coalesce')
    await t.shell.run('spark-submit --conf spark.sql.shuffle.partitions=4 job.py')
    expect(await passedSteps(job, t.ws)).toBe(3)
    // After the fix no stage is skewed: the groupBy pre-aggregates in each task.
    const [app] = await readSparkApps(t.ws.disk)
    for (const s of app!.jobs.flatMap((j) => j.stages)) expect(stageStats(s).skewed, s.name).toBe(false)
  })

  it('입력 파일은 업무를 다시 받아도 그대로', async () => {
    const t = await ready(job)
    const before = await t.ws.disk.readText(CLICKS)
    await job.prepareWork!(t.ws.disk)
    expect(await t.ws.disk.readText(CLICKS)).toBe(before)
  })
})
