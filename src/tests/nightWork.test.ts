import { describe, expect, it } from 'vitest'
import { runsOf } from '../airflow/state'
import { DAG_FILE, DAG_ID, DIR, airflowHolidays as job } from '../missions/airflowHolidays'
import { toolsNight } from '../missions/black/toolsNight'
import { plainText } from '../terminal/io'
import { playDeal } from './blackPlay'
import { freshDisk, testWorkspace } from './helpers'

describe('Airflow 의 분기 · 규칙 · XCom', { timeout: 60_000 }, () => {
  it('trigger_rule 대로 돌고, 실행의 색은 맨 끝 작업이 정한다', async () => {
    const t = testWorkspace(freshDisk())
    await t.ws.disk.mkdirp('/home/intern/airflow/dags')
    await t.ws.disk.writeText(
      '/home/intern/airflow/dags/rules.py',
      `from airflow import DAG
from airflow.exceptions import AirflowSkipException
from airflow.operators.python import PythonOperator, ShortCircuitOperator

def ok(ti, ds):
    print('앞에서', ti.xcom_pull(task_ids='give'))
    return 7
def bad(): raise ValueError('x')
def skip(): raise AirflowSkipException('오늘은 쉼')
def told(context): print('알림', context['ds'], context['exception'])

with DAG('green') as a:
    t = PythonOperator(task_id='bad', python_callable=bad, on_failure_callback=told)
    t >> PythonOperator(task_id='after', python_callable=ok) >> PythonOperator(task_id='tidy', python_callable=ok, trigger_rule='all_done')
with DAG('skips') as b:
    s = PythonOperator(task_id='skip', python_callable=skip)
    s >> PythonOperator(task_id='usual', python_callable=ok)
    s >> PythonOperator(task_id='fine', python_callable=ok, trigger_rule='none_failed')
    s >> PythonOperator(task_id='alert', python_callable=ok, trigger_rule='one_failed')
with DAG('xcom') as c:
    g = PythonOperator(task_id='give', python_callable=lambda: {'rows': 3})
    stop = ShortCircuitOperator(task_id='stop', python_callable=lambda: False)
    g >> PythonOperator(task_id='take', python_callable=ok) >> stop >> PythonOperator(task_id='one', python_callable=ok) >> PythonOperator(task_id='two', python_callable=ok, trigger_rule='all_done')
`,
    )
    for (const d of ['green', 'skips', 'xcom']) await t.shell.run(`airflow dags test ${d} 2026-03-01`)
    const of = async (d: string) => (await runsOf(t.ws.disk, d))['2026-03-01']!
    const states = (r: Awaited<ReturnType<typeof of>>) =>
      Object.fromEntries(Object.entries(r.tasks).map(([k, v]) => [k, v.state]))
    const green = await of('green')
    expect(states(green)).toEqual({ bad: 'failed', after: 'upstream_failed', tidy: 'success' })
    expect(green.state).toBe('success')
    expect(green.tasks.bad!.log).toContain('알림 2026-03-01 x')
    expect(states(await of('skips'))).toEqual({ skip: 'skipped', usual: 'skipped', fine: 'success', alert: 'skipped' })
    const x = await of('xcom')
    expect(states(x)).toEqual({ give: 'success', take: 'success', stop: 'success', one: 'skipped', two: 'skipped' })
    expect(x.tasks.take!.log).toContain("앞에서 {'rows': 3}")
  })
})

describe('업무 airflow-holiday-branch', { timeout: 60_000 }, () => {
  it('규칙을 안 바꾸면 report 가 같이 건너뛰고, 늘 도는 알림은 쉬는 날에도 울린다', async () => {
    const t = testWorkspace(freshDisk())
    await job.setup(t.ws.disk)
    const edits = job.solution.flatMap((s) => (s.edit ? [s.edit] : []))
    const put = async (n: number, change = (s: string) => s) => {
      const e = edits[n]!
      const src = await t.ws.disk.readText(DAG_FILE)
      expect(src).toContain(e.find)
      await t.ws.disk.writeText(DAG_FILE, change(src.replace(e.find as string, () => e.replace)))
    }
    const clear = (d: string) => t.shell.run(`airflow tasks clear ${DAG_ID} -s ${d} -e ${d} -y`)
    await put(0)
    await put(1)
    expect(await job.steps[0]!.stuck!(t.ws)).toContain('clear')
    await clear('2026-04-18')
    expect(await job.steps[0]!.check(t.ws)).toBe(true)
    expect(await job.steps[1]!.check(t.ws)).toBe(false)
    expect(await job.steps[1]!.stuck!(t.ws)).toContain('trigger_rule')
    await put(2)
    await put(3, (s) => s.replace('"one_failed"', '"all_done"'))
    await clear('2026-04-18')
    expect(await job.steps[2]!.check(t.ws)).toBe(false)
    expect(await job.steps[2]!.stuck!(t.ws)).toContain('쉬는 날')
    expect(await t.ws.disk.readText(`${DIR}/alerts.log`)).toContain('2026-04-18')
  })
})

describe('dbt 증분 모델', { timeout: 60_000 }, () => {
  it('처음엔 전부, 다음부터는 조건에 맞는 줄만. unique_key 가 있으면 바꿔 넣고 없으면 쌓인다', async () => {
    const t = testWorkspace(freshDisk())
    const dir = '/home/intern/inc'
    const model = (key: string) =>
      `{{ config(materialized='incremental'${key}) }}\nselect id, v, at from {{ source('app', 'inc_src') }}\n{% if is_incremental() %}\nwhere at > (select max(at) from {{ this }})\n{% endif %}\n`
    await t.ws.disk.mkdirp(`${dir}/models`)
    await t.ws.disk.writeText(`${dir}/dbt_project.yml`, 'name: inc\n')
    await t.ws.disk.writeText(
      `${dir}/models/s.yml`,
      'sources:\n  - name: app\n    schema: public\n    tables:\n      - name: inc_src\n',
    )
    await t.ws.db.exec(
      'CREATE TABLE inc_src (id int, v int, at int); INSERT INTO inc_src VALUES (1, 10, 1), (2, 20, 2)',
    )
    t.ws.cwd = dir
    const run = async (l: string) => {
      const n = t.output.length
      await t.shell.run(l)
      return plainText(t.output.slice(n).join(''))
    }
    const rows = async () =>
      (await t.ws.db.query<{ id: number; v: number }>('SELECT id, v FROM analytics.inc ORDER BY id, v')).map((r) =>
        [r.id, r.v].join(':'),
      )
    await t.ws.disk.writeText(`${dir}/models/inc.sql`, model(''))
    expect(await run('dbt run')).toContain('[SELECT 2 in')
    await t.ws.db.exec('UPDATE inc_src SET v = 11, at = 3 WHERE id = 1')
    expect(await run('dbt run')).toContain('[INSERT 0 1 in')
    expect(await rows()).toEqual(['1:10', '1:11', '2:20'])
    await t.ws.disk.writeText(`${dir}/models/inc.sql`, model(", unique_key='id'"))
    await run('dbt run --full-refresh')
    expect(await rows()).toEqual(['1:11', '2:20'])
    await t.ws.db.exec('UPDATE inc_src SET v = 12, at = 4 WHERE id = 1; INSERT INTO inc_src VALUES (3, 30, 5)')
    expect(await run('dbt run')).toContain('[INSERT 0 2 in')
    expect(await rows()).toEqual(['1:12', '2:20', '3:30'])
    await t.ws.disk.writeText(`${dir}/models/inc.sql`, '{% for x in y %} select 1 {% endfor %}')
    expect(await run('dbt run')).toContain('모르는 태그')
  })
})

for (const d of [0, 1, 2, 3])
  describe(`하드 Airflow · dbt, 판 ${d}`, { timeout: 60_000 }, () => playDeal(d, toolsNight))
