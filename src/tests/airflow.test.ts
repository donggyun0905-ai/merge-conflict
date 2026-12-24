import { describe, expect, it } from 'vitest'
import { dataPlatformMissions, rankTrack, trainingBefore } from '../data/campaign'
import { loadDags, readAirflowState, runsOf } from '../airflow/state'
import { missionById } from '../missions'
import {
  DAG_FILE as SETTLE_DAG,
  DAILY,
  FAILED_DAYS,
  OUT_FIND,
  OUT_FIX,
  RETRIES_FIND,
  RETRIES_FIX,
  airflowSettlement as job,
} from '../missions/airflowSettlement'
import { DAG_FILE, ORDER_LINE, TODO_LINE, airflowTraining as edu } from '../missions/training/airflow'
import type { MissionDef } from '../missions/types'
import { appsFor } from '../os/windows'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready(def?: MissionDef) {
  const t = testWorkspace(freshDisk())
  await def?.setup(t.ws.disk)
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join(''))
  }
  return { ...t, run }
}

async function edit(disk: ReturnType<typeof freshDisk>, file: string, find: string, replace: string) {
  const text = await disk.readText(file)
  expect(text).toContain(find)
  await disk.writeText(file, text.replace(find, replace))
}

describe('연습용 Airflow 엔진', { timeout: 120_000 }, () => {
  it('DAG 파일을 읽고, 순서대로 돌리고, 재시도 · upstream_failed · clear · backfill · 불러오기 오류', async () => {
    const t = await ready()
    await t.ws.disk.mkdirp(`${HOME}/airflow/dags`)
    await t.ws.disk.writeText(
      `${HOME}/airflow/dags/demo.py`,
      `from datetime import datetime
import os
from airflow import DAG
from airflow.operators.python import PythonOperator
from airflow.operators.bash import BashOperator

def flaky(ds):
    if os.environ["AIRFLOW_CTX_TRY_NUMBER"] == "1":
        raise TimeoutError("first try")

def write(path):
    open(path, "w").write("ok")

with DAG("demo", start_date=datetime(2026, 3, 1), schedule="@daily", default_args={"retries": 1}) as dag:
    a = PythonOperator(task_id="a", python_callable=flaky)
    b = PythonOperator(task_id="b", python_callable=write, op_kwargs={"path": "/home/intern/airflow/out_{{ ds_nodash }}"})
    c = BashOperator(task_id="c", bash_command="echo done {{ ds }}", retries=0)
    a >> b >> c
`,
    )
    await t.ws.disk.writeText(`${HOME}/airflow/dags/broken.py`, 'from airflow import DAG\nx = (\n')
    expect(await t.run('airflow dags list')).toMatch(/demo\s+\| dags\/demo.py\s+\| @daily/)
    expect(await t.run('airflow dags list-import-errors')).toContain("SyntaxError: '(' was never closed")
    expect(await t.run('airflow dags backfill demo -s 2026-03-01 -e 2026-03-02')).toContain(
      'DagRun demo 2026-03-02: success',
    )
    const runs = await runsOf(t.ws.disk, 'demo')
    expect(runs['2026-03-01']!.tasks.a).toMatchObject({ state: 'success', try_number: 2 })
    expect(runs['2026-03-01']!.tasks.a!.log).toContain('UP_FOR_RETRY')
    expect(runs['2026-03-01']!.tasks.c!.log).toContain('done 2026-03-01')
    expect(runs['2026-03-01']!.graph!.b!.upstream).toEqual(['a'])
    expect(await t.ws.disk.exists(`${HOME}/airflow/out_20260302`)).toBe(true)
    // Backfill skips what succeeded; trigger refuses a date that has a run.
    expect(await t.run('airflow dags backfill demo -s 2026-03-01 -e 2026-03-01')).toContain('이미 성공')
    expect(await t.run('airflow dags trigger demo -e 2026-03-01')).toContain('tasks clear demo')
    // No retries: the first try fails and the rest never run.
    await edit(t.ws.disk, `${HOME}/airflow/dags/demo.py`, '{"retries": 1}', '{"retries": 0}')
    expect(await t.run('airflow dags trigger demo -e 2026-03-03')).toMatch(/failed .*\n +\w+Error/)
    const r3 = (await runsOf(t.ws.disk, 'demo'))['2026-03-03']!
    expect([r3.state, r3.tasks.a!.state, r3.tasks.b!.state]).toEqual(['failed', 'failed', 'upstream_failed'])
    expect(r3.tasks.a!.log).toContain(`File "${HOME}/airflow/dags/demo.py"`)
    expect(r3.tasks.a!.log).not.toContain('/opt/mc/airflow')
    // Clear with downstream after the fix.
    await edit(t.ws.disk, `${HOME}/airflow/dags/demo.py`, '{"retries": 0}', '{"retries": 1}')
    expect(await t.run('airflow tasks clear demo -s 2026-03-03 -e 2026-03-03 -t ^a$ -d -y')).toContain(
      'DagRun demo 2026-03-03: success',
    )
    expect(await t.run('airflow tasks test demo c 2026-03-09')).toContain('done 2026-03-09')
    const { dags, errors } = await loadDags(t.ws.disk)
    expect(dags.map((d) => d.dag_id)).toEqual(['demo'])
    expect(dags[0]!.tasks.map((x) => x.task_id)).toEqual(['a', 'b', 'c'])
    expect(Object.keys(errors)).toEqual(['broken.py'])
  })

  it('Airflow 앱은 시니어부터 있다', () => {
    expect(appsFor('mid').map((a) => a.id)).not.toContain('airflow')
    expect(appsFor('senior').map((a) => a.id)).toContain('airflow')
  })
})

describe('빅데이터 4: Airflow 교육', { timeout: 120_000 }, () => {
  it('정산 배치 업무 앞에 오고, 업무는 시니어 · 데이터 플랫폼 일이다', () => {
    expect(trainingBefore[job.id]).toEqual([edu.id])
    expect(missionById[edu.id]).toBe(edu)
    expect(rankTrack.senior).toContain(job.id)
    expect(dataPlatformMissions).toContain(job.id)
  })

  it('화살표 없이 돌리면 load 가 먼저 실패하고, 이유를 알려 준다', async () => {
    const t = await ready(edu)
    await t.run('airflow dags trigger edu_visits -e 2026-03-01')
    expect(await passedSteps(edu, t.ws)).toBe(1)
    const run = (await runsOf(t.ws.disk, 'edu_visits'))['2026-03-01']!
    expect(run.tasks.load!.state).toBe('failed')
    expect(await edu.steps[1]!.stuck!(t.ws)).toBeNull() // the teacher already says why
    await t.run('airflow tasks clear edu_visits -s 2026-03-01 -e 2026-03-01 -y')
    expect(await edu.steps[1]!.stuck!(t.ws)).toContain('화살표')
    await edit(t.ws.disk, DAG_FILE, TODO_LINE, ORDER_LINE)
    await t.run('airflow tasks clear edu_visits -s 2026-03-01 -e 2026-03-01 -y')
    expect(await passedSteps(edu, t.ws)).toBe(2)
  })

  it('다시 받으면 처음부터', async () => {
    const t = await ready(edu)
    await t.run('airflow dags trigger edu_visits -e 2026-03-01')
    await edu.prepareWork!(t.ws.disk)
    expect(await passedSteps(edu, t.ws)).toBe(0)
    expect((await readAirflowState(t.ws.disk)).dags.edu_visits).toBeUndefined()
  })
})

describe('빅데이터 4: 새벽 정산 배치 업무', { timeout: 120_000 }, () => {
  it('재시도 없이 clear 하면 또 실패, 고친 뒤에도 오늘 날짜 파일 · 이어 쓰기는 막힌다', async () => {
    const t = await ready(job)
    expect(Object.keys(await runsOf(t.ws.disk, 'daily_settlement'))).toHaveLength(6)
    await t.run(`airflow tasks clear daily_settlement -s ${FAILED_DAYS[0]} -e ${FAILED_DAYS[0]} -y`)
    expect(await passedSteps(job, t.ws)).toBe(0)
    expect(await job.steps[0]!.stuck!(t.ws)).toContain('retries')
    await edit(t.ws.disk, SETTLE_DAG, RETRIES_FIND, RETRIES_FIX)
    await t.run(`airflow tasks clear daily_settlement -s ${FAILED_DAYS[0]} -e ${FAILED_DAYS[0]} -y`)
    expect(await passedSteps(job, t.ws)).toBe(1)
    expect(await job.steps[1]!.stuck!(t.ws)).toContain('오늘 날짜')
    // ds, but still appending: a second run doubles the lines.
    await edit(t.ws.disk, SETTLE_DAG, OUT_FIND, OUT_FIX.replace('"w"', '"a"'))
    for (let i = 0; i < 2; i++)
      await t.run(`airflow tasks clear daily_settlement -s ${FAILED_DAYS[0]} -e ${FAILED_DAYS[0]} -t build_daily -y`)
    for (const f of await t.ws.disk.pfs.readdir(DAILY))
      if (!f.startsWith('2026-03')) await t.ws.disk.pfs.unlink(`${DAILY}/${f}`)
    expect(await passedSteps(job, t.ws)).toBe(1)
    expect(await job.steps[1]!.stuck!(t.ws)).toContain('"w"')
  })
})
