import { describe, expect, it } from 'vitest'
import { dataPlatformMissions, rankTrack } from '../data/campaign'
import { missionById } from '../missions'
import {
  AQE_LINE,
  APP,
  CACHED_LINE,
  GOAL_MS,
  JOB_DIR,
  JOB_PY,
  JOINED_LINE,
  RUN_FAST,
  RUN_SH,
  RUN_SLOW,
  expected,
  sparkSlowJoin as job,
  totalMs,
} from '../missions/sparkSlowJoin'
import { appsNamed } from '../spark/history'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await job.setup(t.ws.disk)
  t.ws.cwd = JOB_DIR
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
  const last = async () => (await appsNamed(t.ws.disk, APP))[0]!
  return { ...t, run, edit, last }
}

describe('업무 spark-slow-join (G-11b-2)', { timeout: 120_000 }, () => {
  it('시니어 순번 · 데이터 플랫폼 일, 정답 데이터', () => {
    // With its questions put in (missions/deeper), so not the very same object.
    expect(missionById[job.id]).toMatchObject({ title: job.title, rank: job.rank })
    expect(rankTrack.senior).toContain(job.id)
    expect(dataPlatformMissions).toContain(job.id)
    expect(expected().byDay.size).toBe(7)
  })

  it('4분 → cache · AQE · 실행기 하나씩, 셋 다 켜야 30초 안', async () => {
    const t = await ready()
    expect(await t.run('bash run.sh')).toContain('정산 건수: 30000')
    const slow = totalMs(await t.last())
    expect(slow).toBeGreaterThan(3.5 * 60_000)
    expect(await passedSteps(job, t.ws)).toBe(1)

    await t.edit(JOB_PY, JOINED_LINE, CACHED_LINE)
    await t.run('bash run.sh')
    const cached = totalMs(await t.last())
    expect(cached).toBeLessThan(slow)
    expect(await passedSteps(job, t.ws)).toBe(2)

    // Broadcast is against the rules: caught, and it does not count as the AQE step.
    const text = await t.ws.disk.readText(JOB_PY)
    await t.ws.disk.writeText(
      JOB_PY,
      text.replace('autoBroadcastJoinThreshold", -1', 'autoBroadcastJoinThreshold", 10485760'),
    )
    await t.run('bash run.sh')
    expect(await job.steps[2]!.stuck!(t.ws)).toContain('broadcast')
    expect(await passedSteps(job, t.ws)).toBe(2)
    await t.ws.disk.writeText(JOB_PY, text)

    await t.edit(
      JOB_PY,
      'spark.conf.set("spark.sql.autoBroadcastJoinThreshold", -1)\n',
      `spark.conf.set("spark.sql.autoBroadcastJoinThreshold", -1)\n${AQE_LINE}\n`,
    )
    await t.run('bash run.sh')
    expect(totalMs(await t.last())).toBeGreaterThan(GOAL_MS)
    expect(await passedSteps(job, t.ws)).toBe(3)

    // More than the queue allows.
    await t.edit(
      RUN_SH,
      RUN_SLOW,
      RUN_SLOW.replace('--num-executors 2 --executor-cores 1', '--num-executors 16 --executor-cores 4'),
    )
    await t.run('bash run.sh')
    expect(await job.steps[3]!.stuck!(t.ws)).toContain('64')
    expect(await passedSteps(job, t.ws)).toBe(3)

    await t.ws.disk.writeText(RUN_SH, (await t.ws.disk.readText(RUN_SH)).replace(/spark-submit .*/, RUN_FAST))
    await t.run('bash run.sh')
    const fast = await t.last()
    expect(totalMs(fast)).toBeLessThanOrEqual(GOAL_MS)
    expect([fast.jobs[0]!.executors, fast.jobs[0]!.cores]).toEqual([8, 4])
    expect(await passedSteps(job, t.ws)).toBe(5)
  })
})
