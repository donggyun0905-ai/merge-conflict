import { describe, expect, it } from 'vitest'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { readYarn, saveYarn, seedApp, yarnCli } from '../yarn/engine'
import { freshDisk, testWorkspace } from './helpers'

/** YARN (G-11c-1): queues, applications, spark-submit --master yarn, container memory. */

async function setup() {
  const disk = freshDisk()
  await disk.mkdirp(`${HOME}/yarn`)
  const t = testWorkspace(disk)
  t.ws.cwd = `${HOME}/yarn`
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join(''))
  }
  return { ...t, disk, run }
}

/** 4,000 rows, 75% on one key: the groupBy's hot task holds 3,000 rows. */
const APP = `from pyspark.sql import SparkSession, functions as F
spark = SparkSession.builder.appName("hourly").getOrCreate()
df = spark.createDataFrame([("hot" if i % 4 else "k%d" % (i % 50), i) for i in range(4000)], "k string, v int")
print("groups", df.groupBy("k").agg(F.collect_list("v").alias("vs")).count())
spark.stop()
`
const SUBMIT =
  'spark-submit --master yarn --queue dataplatform --num-executors 4 --executor-cores 2 --executor-memory 4g'

describe('YARN (연습용)', { timeout: 120_000 }, () => {
  it('spark-submit --master yarn: 컨테이너 메모리 초과로 FAILED, yarn logs 에 이유, overhead 를 늘리면 성공', async () => {
    const { run, disk } = await setup()
    await disk.writeText(`${HOME}/yarn/app.py`, APP)
    const failed = await run(`${SUBMIT} app.py`)
    expect(failed).toContain('(state: RUNNING)')
    expect(failed).toContain('Container killed by YARN for exceeding physical memory limits')
    expect(failed).toContain('(state: FAILED)')
    const [app] = (await readYarn(disk)).apps
    expect(app).toMatchObject({ name: 'hourly', queue: 'dataplatform', state: 'FAILED', vcores: 9 })

    const list = await run('yarn application -list -appStates FAILED')
    expect(list).toContain(':1')
    expect(list).toContain(`${app!.id}\thourly\tSPARK\tintern\tdataplatform\tFAILED\tFAILED`)
    expect(await run(`yarn application -status ${app!.id}`)).toContain(
      'Consider boosting spark.executor.memoryOverhead',
    )
    expect(await run(`yarn logs -applicationId ${app!.id}`)).toContain('ERROR cluster.YarnScheduler: Lost executor')

    const ok = await run(`${SUBMIT} --conf spark.executor.memoryOverhead=1g app.py`)
    expect(ok).toContain('groups 26')
    expect(ok).toContain('(state: FINISHED)')
    expect((await readYarn(disk)).apps[1]).toMatchObject({ state: 'FINISHED', final: 'SUCCEEDED' })
  })

  it('큐가 차 있으면 ACCEPTED, 내 앱은 kill 할 수 있고 남의 앱은 못 한다', async () => {
    const { run, disk } = await setup()
    await disk.writeText(`${HOME}/yarn/app.py`, APP)
    const s = await readYarn(disk)
    const base = {
      type: 'SPARK',
      final: 'UNDEFINED' as const,
      memoryMb: 50_000,
      started: 0,
      finished: null,
      diagnostics: '',
      logs: '',
    }
    const mine = seedApp(s, {
      ...base,
      name: 'intern-notebook',
      user: 'intern',
      queue: 'dataplatform',
      state: 'RUNNING',
      vcores: 24,
    })
    const theirs = seedApp(s, {
      ...base,
      name: 'mart-hourly',
      user: 'jiyoon',
      queue: 'dataplatform',
      state: 'RUNNING',
      vcores: 4,
    })
    await saveYarn(disk, s)

    expect(await run(`${SUBMIT} --conf spark.executor.memoryOverhead=1g app.py`)).toContain('(state: ACCEPTED)')
    expect(await run('yarn queue -status dataplatform')).toContain('VCores : 사용 28 / 최대 32')
    expect(await run(`yarn application -kill ${theirs.id}`)).toContain('AccessControlException')
    expect(await run(`yarn application -kill ${mine.id}`)).toContain(`Killed application ${mine.id}`)
    expect(await run(`${SUBMIT} --conf spark.executor.memoryOverhead=1g app.py`)).toContain('(state: FINISHED)')
  })

  it('컨테이너 최대보다 큰 실행기 · 없는 큐는 바로 거절', async () => {
    const { run, disk } = await setup()
    await disk.writeText(`${HOME}/yarn/app.py`, APP)
    expect(await run('spark-submit --master yarn --executor-memory 16g app.py')).toContain(
      'above the max threshold (16384 MB)',
    )
    expect(await run('spark-submit --master yarn --queue nightly app.py')).toContain('unknown queue: nightly')
    expect((await yarnCli(disk, ['logs', '-applicationId', 'application_1_0001'])).code).toBe(255)
  })
})
