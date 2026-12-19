import { describe, expect, it } from 'vitest'
import { dataPlatformMissions } from '../data/campaign'
import { incidents } from '../data/incidents'
import { missionById } from '../missions'
import {
  APP,
  JOB_DIR,
  NOTEBOOK,
  OUT,
  RUN_FIXED,
  RUN_LINE,
  RUN_SH,
  perStation,
  recoverYarnOom,
  yarnContainerOom as job,
} from '../missions/yarnContainerOom'
import { plainText } from '../terminal/io'
import { readYarn } from '../yarn/engine'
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
  return { ...t, run }
}

const ids = async (disk: Parameters<typeof readYarn>[0], name: string) =>
  (await readYarn(disk)).apps.filter((a) => a.name === name).map((a) => a.id)

describe('긴급 yarn-container-oom (G-11c-2)', { timeout: 120_000 }, () => {
  it('긴급 · 데이터 플랫폼 일로 등록', () => {
    expect(missionById[job.id]).toBe(job)
    expect(dataPlatformMissions).toContain(job.id)
    const def = incidents.find((i) => i.missionId === job.id)!
    expect(def).toMatchObject({ app: 'spark', minRank: 'senior', after: 'spark-slow-join' })
  })

  it('그대로 다시 돌리면 또 컨테이너 초과, overhead 를 올리면 ACCEPTED, 노트북을 끄면 FINISHED', async () => {
    const t = await ready()
    const [, failed] = await ids(t.ws.disk, APP)
    expect(await t.run('yarn application -list -appStates FAILED')).toContain(failed!)
    expect(await t.run(`yarn logs -applicationId ${failed}`)).toContain(
      'Consider boosting spark.executor.memoryOverhead',
    )
    expect(await passedSteps(job, t.ws)).toBe(2)

    // The queue is full: any rerun waits, whatever its memory.
    expect(await t.run('bash run.sh')).toContain('ACCEPTED')
    expect(await job.steps[2]!.stuck!(t.ws)).toContain('memoryOverhead')

    // 지윤 님 앱은 못 끈다.
    const [mart] = await ids(t.ws.disk, 'mart-hourly')
    expect(await t.run(`yarn application -kill ${mart}`)).toContain('AccessControlException')
    const [nb] = await ids(t.ws.disk, NOTEBOOK)
    await t.run(`yarn application -kill ${nb}`)
    expect(await t.run('yarn queue -status dataplatform')).toContain('사용 4 / 최대 32')

    // Room now, but the same line: the 강남구 task still outgrows 409MB.
    expect(await t.run('bash run.sh')).toContain('Container killed by YARN')
    expect((await readYarn(t.ws.disk)).apps.at(-1)!.state).toBe('FAILED')
    expect(await job.steps[2]!.stuck!(t.ws)).toContain('2g')
    expect(await passedSteps(job, t.ws)).toBe(2)

    const text = await t.ws.disk.readText(RUN_SH)
    await t.ws.disk.writeText(RUN_SH, text.replace(RUN_LINE, RUN_FIXED))
    expect(await t.run('bash run.sh')).toContain('(state: FINISHED)')
    expect(await t.run(`cat ${OUT}/part-*`)).toContain('강남구,8000')
    expect(perStation().get('강남구')).toBe(8000)
    expect(await passedSteps(job, t.ws)).toBe(5)
  })

  it('시간이 끝나면 오태식이 고쳐 둔다 (run.sh 에 overhead, 노트북 KILLED)', async () => {
    const disk = freshDisk()
    await recoverYarnOom(disk)
    expect(await disk.readText(RUN_SH)).toContain('spark.executor.memoryOverhead=2g')
    expect((await readYarn(disk)).apps.find((a) => a.name === NOTEBOOK)!.state).toBe('KILLED')
  })
})
