import { DAGS_DIR, readAirflowState, runsOf, STATE_FILE } from '../../airflow/state'
import type { DagRun, TaskState } from '../../airflow/state'
import { loadProject } from '../../dbt/engine'
import { HOME } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { ANSWERS, csv, edit, fixCode, job, lookUp, range, repo, saveWork, sh, sum, two } from './parts'

/** 도구를 진짜로 만지는 일, 밤에 도는 것들 (2026-12-25 보완점 3): Airflow 의 초록 실행, dbt 의 증분 모델. */

// ── 1. Airflow: 가운데가 죽어도 초록 ──

export const greenTidy = job((pick) => {
  const ID = 'black-green-tidy'
  const DIR = `${HOME}/black/${ID}`
  const DAG = 'black_tidy'
  const month = pick('2026-05', '2026-06', '2026-08', '2026-09')
  const from = pick(11, 8, 17, 14)
  const days = range(8).map((i) => `${month}-${two(from + i)}`)
  /** Two days whose amounts are written `1,200` (load dies), one with lines sent twice (verify dies). */
  const comma = pick([1, 5], [2, 6], [0, 4], [3, 6])
  const twice = pick(3, 4, 6, 1)
  const unit = pick(1300, 1700, 900, 2100)
  const amounts = (i: number) => range(6 + (i % 3)).map((k) => unit * (1 + ((i * 5 + k * 3) % 12)))
  const total = (i: number) => sum(amounts(i))
  const idOf = (i: number, k: number) => `${days[i]!.slice(5).replace('-', '')}-${k + 1}`
  const file = (i: number) => {
    const rows = amounts(i).map((a, k): [string, string | number] => [
      idOf(i, k),
      comma.includes(i) ? `"${a.toLocaleString('en-US')}"` : a,
    ])
    return csv('id,amount', i === twice ? [...rows, rows[1]!, rows[2]!] : rows)
  }
  const bad = [...comma.map((i): [number, string] => [i, 'load']), [twice, 'verify'] as [number, string]].sort(
    (a, b) => a[0] - b[0],
  )

  const PARSE_BUG = `def parse(rows):
    return [int(r["amount"]) for r in rows]
`
  const PARSE_FIX = `def parse(rows):
    seen = {r["id"]: int(r["amount"].replace(",", "")) for r in rows}
    return list(seen.values())
`
  const TIDY = `    tidy = PythonOperator(task_id="tidy", python_callable=work.tidy, trigger_rule="all_done")
    extract >> load >> verify >> tidy
`
  const WATCHED = `${TIDY}    watcher = PythonOperator(task_id="watcher", python_callable=work.watcher, trigger_rule="one_failed")
    [extract, load, verify] >> watcher
`
  const DAG_SRC = `"""밤 정산. 매일 01:00: 받고, 더하고, 견주고, 치운다."""
from datetime import datetime

from airflow import DAG
from airflow.operators.python import PythonOperator

import black_tidy_work as work

with DAG("${DAG}", start_date=datetime(2026, 1, 1), schedule="0 1 * * *", catchup=False) as dag:
    extract = PythonOperator(task_id="extract", python_callable=work.extract)
    load = PythonOperator(task_id="load", python_callable=work.load)
    verify = PythonOperator(task_id="verify", python_callable=work.verify)
${TIDY}`
  const WORK_HEAD = `"""밤 정산이 하는 일. ds 는 그날 날짜."""
import csv
import os
import shutil

BASE = '${DIR}'


`
  const WORK_SRC = `${WORK_HEAD}${PARSE_BUG}

def extract(ds):
    os.makedirs(f'{BASE}/tmp', exist_ok=True)
    shutil.copy(f'{BASE}/src/{ds}.csv', f'{BASE}/tmp/{ds}.csv')


def load(ds):
    amounts = parse(list(csv.DictReader(open(f'{BASE}/tmp/{ds}.csv', encoding='utf-8'))))
    os.makedirs(f'{BASE}/daily', exist_ok=True)
    open(f'{BASE}/daily/{ds}.txt', 'w').write(f'{sum(amounts)}\\n')
    print('저장', ds, sum(amounts))


def verify(ds):
    """제휴사가 따로 알려 준 합계 (control/) 와 견준다."""
    ours = int(open(f'{BASE}/daily/{ds}.txt').read())
    theirs = int(open(f'{BASE}/control/{ds}.txt').read())
    if ours != theirs:
        raise ValueError(f'{ds} 합계가 달라요: 우리 {ours}, 제휴사 {theirs}')


def tidy(ds):
    """앞이 어떻게 됐든 임시 파일은 치운다."""
    path = f'{BASE}/tmp/{ds}.csv'
    if os.path.exists(path):
        os.remove(path)


def watcher(ds):
    """앞에서 하나라도 실패했을 때만 돌게 달아 두면, 실행 전체를 빨갛게 만든다."""
    raise RuntimeError(f'{ds} 앞 작업이 실패했어요')
`
  const WORKERS = ['extract', 'load', 'verify']
  /** Some last task that the failure of any worker reaches: not the tidy one, which runs whatever happened. */
  const honest = (run?: DagRun) => {
    const g = run?.graph
    if (!g) return false
    const rule = (t: string) => g[t]?.trigger_rule ?? 'all_success'
    const over = (t: string, seen = new Set<string>()): Set<string> => {
      for (const u of g[t]?.upstream ?? [])
        if (!seen.has(u)) {
          seen.add(u)
          over(u, seen)
        }
      return seen
    }
    const last = Object.keys(g).filter((t) => !Object.values(g).some((x) => x.upstream.includes(t)))
    return last.some((t) => {
      if (['all_done', 'always'].includes(rule(t))) return false
      // one_failed looks at its own upstream only; the usual rule hears of it through the chain.
      const hears = rule(t) === 'one_failed' ? new Set(g[t]!.upstream) : over(t).add(t)
      return WORKERS.every((w) => hears.has(w) || (rule(t) === 'one_failed' && w !== 'verify' && hears.has('verify')))
    })
  }
  const runs = (ws: Workspace) => runsOf(ws.disk, DAG)
  const first = days[bad[0]![0]]!
  const clear = (i: number) => `airflow tasks clear ${DAG} -s ${days[i]} -e ${days[i]} -y`

  return {
    id: ID,
    title: '가운데가 죽어도 초록',
    summary:
      '밤 정산이 여드레째 모두 초록이다. 그런데 재무에 간 숫자가 사흘은 없거나 틀리다. ⟦실패한 날과 작업을 찾고, 실패하면 빨개지게 고친 다음, 원인을 없애고 다시 돌린다.¦왜 초록인지부터 밝힌다.⟧',
    rank: 'senior',
    skill: 'Airflow · Python',
    chapter: 'airflow-dags',
    culture: '초록은 "끝났다" 가 아니라 "맞다" 일 때만 켠다',
    names: ['dags/black_tidy.py', 'dags/black_tidy_work.py', '~/airflow/dags', 'daily/', 'control/'],
    order: '여드레 연속 초록이야. 이 정도면 액자에 걸어야지. 숫자가 좀 비는 건 재무가 눈이 나쁜 거고.',
    advice:
      'Airflow 는 맨 끝 작업들만 보고 실행의 색을 정해요. 맨 끝이 "무슨 일이 있어도 치우기" 하나면, 치우기만 성공하면 초록이에요. 치우기는 그대로 두고, 실패를 들을 끝 작업을 하나 더 다는 거예요.',
    done: [
      '초록이 여드레… 닷새였다고? 액자 값 물어내. …아니, 빨강도 걸어. 우리 회사 색이잖아.',
      '치우기는 여전히 늘 돌고, 실패는 이제 숨지 못해요. 다음에 빨강이 뜨면 그날 바로 알 수 있어요.',
    ],
    files: {
      ...ANSWERS,
      'test_parse.py': `"""black_tidy_work.py 의 parse 테스트. 실행: python3 test_parse.py (테스트는 고치지 마세요)"""
import sys

sys.path.insert(0, 'dags')
from black_tidy_work import parse

assert parse([{'id': 'a', 'amount': '1200'}, {'id': 'b', 'amount': '300'}]) == [1200, 300]
assert parse([{'id': 'a', 'amount': '1,200'}, {'id': 'b', 'amount': '12,300'}]) == [1200, 12300], '1,200 은 천이백'
assert parse([{'id': 'a', 'amount': '500'}, {'id': 'b', 'amount': '500'}]) == [500, 500], '금액이 같아도 다른 거래'
assert parse([{'id': 'a', 'amount': '500'}, {'id': 'b', 'amount': '70'}, {'id': 'a', 'amount': '500'}]) == [500, 70], \\
    '같은 id 가 두 번 오면 한 번만'
print('OK — parse')
`,
    },
    setup: [
      repo('feat: 밤 정산', {
        '.gitignore': 'src/\ncontrol/\ndaily/\ntmp/\nanswers/\n__pycache__/\n',
        'dags/black_tidy.py': DAG_SRC,
        'dags/black_tidy_work.py': WORK_SRC,
      }),
      {
        prepare: async (disk, dir) => {
          for (const d of ['src', 'control', 'daily']) await disk.mkdirp(`${dir}/${d}`)
          for (const i of range(8)) {
            await disk.writeText(`${dir}/src/${days[i]}.csv`, file(i))
            await disk.writeText(`${dir}/control/${days[i]}.txt`, `${total(i)}\n`)
            if (!comma.includes(i))
              await disk.writeText(
                `${dir}/daily/${days[i]}.txt`,
                `${total(i) + (i === twice ? amounts(i)[1]! + amounts(i)[2]! : 0)}\n`,
              )
          }
          await disk.mkdirp(DAGS_DIR)
          await disk.writeText(`${DAGS_DIR}/black_tidy.py`, DAG_SRC)
          await disk.writeText(`${DAGS_DIR}/black_tidy_work.py`, WORK_SRC)
          const graph = {
            extract: { upstream: [], retries: 0, trigger_rule: 'all_success' },
            load: { upstream: ['extract'], retries: 0, trigger_rule: 'all_success' },
            verify: { upstream: ['load'], retries: 0, trigger_rule: 'all_success' },
            tidy: { upstream: ['verify'], retries: 0, trigger_rule: 'all_done' },
          }
          const ti = (state: TaskState, log = '') => ({
            state,
            try_number: state === 'upstream_failed' ? 0 : 1,
            log,
            duration: 0.4,
          })
          const all: Record<string, DagRun> = {}
          const at = Date.now() / 1000
          for (const i of range(8)) {
            const d = days[i]!
            const fell = bad.find(([x]) => x === i)?.[1]
            const why =
              fell === 'load'
                ? `ValueError: invalid literal for int() with base 10: '${amounts(i)[0]!.toLocaleString('en-US')}'`
                : `ValueError: ${d} 합계가 달라요: 우리 ${total(i) + amounts(i)[1]! + amounts(i)[2]!}, 제휴사 ${total(i)}`
            const failed = ti(
              'failed',
              `[${d}, 01:00:04 UTC] {taskinstance.py} ERROR - Task failed with exception\n${why}`,
            )
            all[d] = {
              run_id: `scheduled__${d}T01:00:00+00:00`,
              run_type: 'scheduled',
              state: 'success',
              start: at - 86_400 * (8 - i),
              end: at - 86_400 * (8 - i) + 4,
              graph,
              tasks: {
                extract: ti('success'),
                load: fell === 'load' ? failed : ti('success'),
                verify: fell === 'load' ? ti('upstream_failed') : fell === 'verify' ? failed : ti('success'),
                tidy: ti('success'),
              },
            }
          }
          const st = await readAirflowState(disk)
          st.dags[DAG] = { runs: all }
          await disk.writeText(STATE_FILE, JSON.stringify(st))
        },
      },
    ],
    steps: [
      lookUp(
        `초록 실행 (${days[0]} ~ ${days[7]}) 가운데 실제로는 작업이 실패한 날과 그 작업, \`날짜 작업\` 모양으로 날짜순`,
        'failed.txt',
        bad.map(([i, t]) => `${days[i]} ${t}`),
        {
          sh: [`airflow tasks states-for-dag-run ${DAG} ${first}`],
          hint: `\`airflow tasks states-for-dag-run ${DAG} ${days[0]}\` 를 날짜마다, 또는 Airflow 앱에서 칸을 하나씩. failed 인 작업을 적어요 (upstream_failed 는 그 뒤에 못 돈 것). \`${days[0]} extract\` 같은 모양이에요.`,
        },
        '실행은 초록인데 그 안의 작업은 빨갛다. 목록 화면만 보면 절대 모른다.',
      ),
      {
        label: `⟦실패하면 실행도 빨개지게: 앞 세 작업에 watcher (one_failed) 를 달아¦작업이 하나라도 실패하면 실행도 빨개지게 고쳐 (치우기는 지금처럼 늘 돌고)⟧ ~/airflow/dags 에 놓고, 1번의 첫 날을 다시 돌려 빨간지 보기`,
        hint: `dags/black_tidy.py 끝에 \`watcher = PythonOperator(task_id="watcher", python_callable=work.watcher, trigger_rule="one_failed")\` 와 \`[extract, load, verify] >> watcher\`. \`cp dags/*.py ~/airflow/dags/\` 다음 \`${clear(bad[0]![0])}\``,
        check: [
          {
            state: async (ws) => {
              const r = (await runs(ws))[first]
              if (!honest(r) || r?.tasks.tidy?.state !== 'success') return false
              return r.state === 'failed' || r.tasks.verify?.state === 'success'
            },
          },
        ],
        solve: [
          edit('dags/black_tidy.py', TIDY, WATCHED),
          sh('cp dags/*.py ~/airflow/dags/'),
          sh(clear(bad[0]![0])),
          sh(`airflow tasks states-for-dag-run ${DAG} ${first}`),
        ],
        note: 'tidy 의 all_done 을 빼면 실패한 날의 임시 파일이 쌓인다. 규칙이 다른 두 끝을 둔 것이다.',
      },
      fixCode(
        '⟦천 단위 쉼표를 읽고, 같은 id 가 두 번 오면 한 번만¦실패한 까닭 둘을 없애기⟧',
        'dags/black_tidy_work.py',
        'test_parse.py',
        PARSE_BUG,
        PARSE_FIX,
        `로그는 Airflow 앱의 빨간 칸이나 \`airflow tasks test ${DAG} load ${days[comma[0]!]}\`. \`head -4 src/${days[comma[0]!]}.csv\` 는 금액이 "1,200" 이고, \`sort src/${days[twice]}.csv | uniq -d\` 는 두 번 온 줄이에요. id 로 하나씩만 남기고 쉼표를 떼요.`,
        '금액이 같다고 지우면 진짜 거래까지 사라진다. 같은 것인지는 id 가 정한다.',
      ),
      {
        label: `실패했던 사흘을 처음부터 다시 돌려, 여드레의 daily/ 가 모두 control/ 과 같고 실행도 초록`,
        hint: `\`cp dags/*.py ~/airflow/dags/\` 다음 ${bad.map(([i]) => `\`${clear(i)}\``).join(' · ')}. tmp/ 는 치워졌으니 load 부터가 아니라 extract 부터 (날짜 전체를 clear).`,
        check: [
          {
            state: async (ws) => {
              const all = await runs(ws)
              for (const i of range(8)) {
                const got = await ws.disk.readText(`${DIR}/daily/${days[i]}.txt`).catch(() => '')
                if (Number(got.trim() || NaN) !== total(i)) return false
                const r = all[days[i]!]
                if (r?.state !== 'success' || WORKERS.some((w) => r.tasks[w]?.state !== 'success')) return false
              }
              return bad.every(([i]) => honest(all[days[i]!]))
            },
          },
        ],
        solve: [sh('cp dags/*.py ~/airflow/dags/'), ...bad.map(([i]) => sh(clear(i))), sh('grep -H "" daily/*.txt')],
        note: '이번 초록은 뜻이 다르다. 세 작업이 모두 성공했고, 제휴사가 알려 준 합계와 같다.',
      },
      lookUp(
        '재무에 다시 보낼 사흘의 바른 합계를 모두 더한 값',
        'resend.txt',
        [sum(bad.map(([i]) => total(i)))],
        { sh: [`cat ${bad.map(([i]) => `daily/${days[i]}.txt`).join(' ')} | jq -s add`] },
        '배치를 고친 것으로 끝이 아니다. 틀린 숫자를 이미 받아 간 사람에게 바른 숫자를 다시 보낸다.',
      ),
      saveWork(
        ['dags/black_tidy.py', 'dags/black_tidy_work.py'],
        'fix: 실패하면 실행도 빨갛게',
        'Airflow 폴더에만 고치면 다음 배포 때 사라진다.',
      ),
    ],
  }
})

// ── 2. dbt: 증분 모델이 빠뜨린 주문 ──

export const lateRows = job((pick) => {
  const month = pick('2026-05', '2026-06', '2026-07', '2026-09')
  const unit = pick(1200, 1500, 1800, 2400)
  const base = pick(5100, 6200, 7300, 8400)
  const lateN = pick(5, 4, 6, 3)
  const fixedN = pick(3, 4, 2, 5)
  const n = pick(48, 54, 42, 60)
  const SRC = 'black_shop_orders'
  const FCT = 'black_fct_orders'
  const DAILY = 'black_daily_sales'
  const STG = 'black_stg_orders'
  type Row = { id: number; amount: number; ordered: string; updated: string }
  const at = (day: number, i: number) => `${month}-${two(day)} ${two(9 + (i % 12))}:${two((i * 7) % 60)}`
  // Six days of orders. What came late has an old ordered_at and a new updated_at.
  const early: Row[] = range(n).map((i) => {
    const day = 1 + Math.floor((i * 6) / n)
    return { id: base + i, amount: unit * (1 + ((i * 5) % 9)), ordered: at(day, i), updated: at(day, i) }
  })
  const late: Row[] = range(lateN).map((i) => ({
    id: base + 500 + i,
    amount: unit * (2 + ((i * 3) % 5)),
    ordered: at(2 + (i % 3), i),
    updated: `${month}-06 23:${two(10 + i)}`,
  }))
  const refunds = range(fixedN).map((i) => early[4 + i * 7]!)
  const source: Row[] = [
    ...early.map((r) =>
      refunds.includes(r)
        ? { ...r, amount: r.amount - unit / 2, updated: `${month}-06 23:${two(30 + refunds.indexOf(r))}` }
        : r,
    ),
    ...late,
  ]
  const values = (rows: Row[]) => rows.map((r) => `(${r.id}, ${r.amount}, '${r.ordered}', '${r.updated}')`).join(', ')
  const nightRows: Row[] = range(3).map((i) => ({
    id: base + 600 + i,
    amount: unit * (3 + i),
    ordered: at(3 + i, i + 2),
    updated: `${month}-07 22:0${i}`,
  }))
  const NIGHT = `-- 7일 밤에 들어온 것: 매장 단말기가 늦게 보낸 주문 셋, 부분 환불 둘
INSERT INTO ${SRC} (id, amount, ordered_at, updated_at) VALUES
  ${nightRows.map((r) => `(${r.id}, ${r.amount}, '${r.ordered}', '${r.updated}')`).join(',\n  ')}
ON CONFLICT (id) DO NOTHING;
UPDATE ${SRC} SET amount = ${unit}, updated_at = '${month}-07 22:30' WHERE id IN (${base + 1}, ${base + 9});
`
  const FCT_BUG = `{{ config(materialized='incremental') }}

select id, amount, ordered_at, updated_at
from {{ ref('${STG}') }}
{% if is_incremental() %}
where ordered_at > (select max(ordered_at) from {{ this }})
{% endif %}
`
  const FCT_FIX = `{{ config(materialized='incremental', unique_key='id') }}

select id, amount, ordered_at, updated_at
from {{ ref('${STG}') }}
{% if is_incremental() %}
where updated_at > (select max(updated_at) from {{ this }})
{% endif %}
`
  const DAILY_SQL = (from: string) => `select ordered_at::date as day, count(*) as orders, sum(amount) as total
from ${from}
group by 1
`
  const YML = `version: 2

models:
  - name: ${STG}
    columns:
      - name: id
        data_tests: [not_null]

exposures:
  - name: boss_dashboard
    type: dashboard
    owner:
      name: 마도진 실장
    depends_on:
      - ref('${DAILY}')
`
  const TESTED = YML.replace(
    '\nexposures:',
    `  - name: ${FCT}
    columns:
      - name: id
        data_tests: [not_null, unique]

exposures:`,
  )
  const count = async (ws: Workspace, q: string) => (await ws.db.query<{ n: number }>(q).catch(() => []))[0]?.n ?? -1
  /** The mart is the source, row for row, and the daily table is its sum. */
  const same = async (ws: Workspace) =>
    (await count(
      ws,
      `SELECT (SELECT count(*) FROM (SELECT id, amount FROM ${SRC} EXCEPT ALL SELECT id, amount FROM analytics.${FCT}) a)::int
         + (SELECT count(*) FROM (SELECT id, amount FROM analytics.${FCT} EXCEPT ALL SELECT id, amount FROM ${SRC}) b)::int
         + (SELECT count(*) FROM (SELECT ordered_at::date AS day, sum(amount) AS total FROM ${SRC} GROUP BY 1 EXCEPT ALL SELECT day, total FROM analytics.${DAILY}) c)::int AS n`,
    )) === 0
  const project = (ws: Workspace, dir: string) => loadProject(ws.disk, dir).catch(() => null)
  const model = async (ws: Workspace, dir: string, name: string) =>
    (await project(ws, dir))?.models.find((m) => m.name === name)
  const stillAdds = async (ws: Workspace, dir: string) => {
    const m = await model(ws, dir, FCT)
    return m?.materialized === 'incremental' && m.uniqueKey.join() === 'id'
  }
  const lastRun = async (ws: Workspace, dir: string) => {
    try {
      return JSON.parse(await ws.disk.readText(`${dir}/target/run_results.json`)) as {
        args: { which: string; full_refresh?: boolean }
        results: { unique_id: string; status: string }[]
      }
    } catch {
      return null
    }
  }
  const COMPARE = `SELECT count(*) FILTER (WHERE f.id IS NULL) AS missing, count(*) FILTER (WHERE f.amount <> o.amount) AS old_amount FROM ${SRC} o LEFT JOIN analytics.${FCT} f USING (id)`

  return {
    id: 'black-late-rows',
    title: '증분 모델이 빠뜨린 주문',
    summary:
      'dbt 가 매일 밤 새 주문만 더한다. 빠르고, 늘 성공한다. 그런데 매장에서 늦게 온 주문과 환불이 대시보드에 없다. ⟦무엇을 새 줄로 볼지 고치고, 한 번 다시 만들고, 다음 밤에도 맞는지 본다.¦다음 밤에도 맞게 고친다.⟧',
    rank: 'senior',
    skill: 'dbt · SQL',
    chapter: 'dbt',
    culture: '"새로 온 것" 은 일어난 시각이 아니라 들어온 시각으로 센다',
    names: [`models/marts/${FCT}.sql`, `models/marts/${DAILY}.sql`, 'models/schema.yml', 'night.sql', SRC],
    order: '새 주문만 더한다. 천재적이지? 늦게 온 주문? 늦게 온 놈이 잘못이지. 지각은 결석이야.',
    advice:
      'is_incremental() 안의 조건 한 줄이 전부예요. 주문한 시각으로 자르면 늦게 도착한 것은 영영 "옛날 것" 이에요. 그리고 unique_key 가 없으면 고쳐진 주문이 한 줄 더 생겨요. 오늘 맞는 것 말고, 다음 밤에도 맞는지까지 봐요.',
    done: [
      '매출이 늘었네? 지각생들이 돈을 들고 왔구먼. 그럼 지각은 봐준다. 직원 말고 주문만.',
      '전체를 다시 만들면 오늘은 맞아요. 조건을 고쳐야 내일도 맞고요. 둘 다 했으니 이제 믿어도 돼요.',
    ],
    files: { ...ANSWERS, 'night.sql': NIGHT },
    setup: [
      repo('feat: 매출 마트를 증분으로', {
        '.gitignore': 'answers/\ntarget/\nnight.sql\n',
        'dbt_project.yml': `name: black_shop
version: '1.0.0'
profile: black

models:
  black_shop:
    staging:
      +materialized: view
    marts:
      +materialized: table
`,
        'models/staging/sources.yml': `version: 2

sources:
  - name: shop
    schema: public
    tables:
      - name: ${SRC}
`,
        [`models/staging/${STG}.sql`]: `select id, amount, ordered_at, updated_at
from {{ source('shop', '${SRC}') }}
`,
        [`models/marts/${FCT}.sql`]: FCT_BUG,
        [`models/marts/${DAILY}.sql`]: DAILY_SQL(`analytics.${FCT}`),
        'models/schema.yml': YML,
        'README.md': `# 매출 마트

- ${SRC}: 주문 원천. ordered_at 은 주문한 시각, updated_at 은 이 줄이 들어오거나 고쳐진 시각
  - 매장 단말기는 인터넷이 끊기면 며칠 뒤에 한꺼번에 보낸다
  - 부분 환불은 같은 줄의 amount 를 고친다
- ${FCT}: 매일 밤 새 줄만 더하는 증분 모델 (주문이 많아서 매일 처음부터 만들 수 없다)
- ${DAILY}: 날짜별 합계. 실장 대시보드 (boss_dashboard) 가 읽는다
`,
      }),
      {
        sql: `CREATE SCHEMA IF NOT EXISTS analytics;
DROP TABLE IF EXISTS ${SRC} CASCADE;
CREATE TABLE ${SRC} (id integer PRIMARY KEY, amount integer NOT NULL, ordered_at timestamp NOT NULL, updated_at timestamp NOT NULL);
INSERT INTO ${SRC} VALUES ${values(source)};
DROP TABLE IF EXISTS analytics.${FCT} CASCADE;
CREATE TABLE analytics.${FCT} AS SELECT * FROM ${SRC} WHERE false;
INSERT INTO analytics.${FCT} VALUES ${values(early)};
DROP TABLE IF EXISTS analytics.${DAILY} CASCADE;
CREATE TABLE analytics.${DAILY} AS SELECT ordered_at::date AS day, count(*) AS orders, sum(amount) AS total FROM analytics.${FCT} WHERE ordered_at < '${month}-06' GROUP BY 1;`,
      },
    ],
    steps: [
      lookUp(
        `원천 (${SRC}) 에는 있는데 마트 (analytics.${FCT}) 에 없는 주문 수, 그리고 금액이 옛날 그대로인 주문 수`,
        'gap.txt',
        [lateN, fixedN],
        { sql: COMPARE, hint: `\`${COMPARE}\` 를 DB 앱이나 \`psql -c\` 로. 앞이 빠진 주문, 뒤가 옛 금액이에요.` },
        '늦게 도착한 주문과 환불이다. dbt 는 여섯 밤 내내 성공이라고 했다. 거짓말은 아니다. 시킨 대로 했을 뿐이다.',
      ),
      {
        label: `⟦${DAILY} 가 표 이름을 직접 적은 것을 ref 로 바꾸기¦${DAILY} 가 늘 하루 늦는 까닭을 고치기⟧ (\`dbt ls -s ${FCT}+\` 에 ${DAILY} 와 boss_dashboard 가 보이게)`,
        hint: `models/marts/${DAILY}.sql 의 \`from analytics.${FCT}\` 를 \`from {{ ref('${FCT}') }}\` 로. dbt 는 ref 로만 순서를 알아요. 지금은 ${DAILY} 가 먼저 만들어져서 어제의 ${FCT} 를 읽어요.`,
        check: [
          {
            state: async (ws, dir) => {
              const m = await model(ws, dir, DAILY)
              return !!m?.refs.includes(FCT) && !/analytics\./.test(m.sql)
            },
          },
        ],
        solve: [
          sh(`dbt ls -s ${FCT}+`),
          edit(`models/marts/${DAILY}.sql`, `analytics.${FCT}`, `{{ ref('${FCT}') }}`),
          sh(`dbt ls -s ${FCT}+`),
        ],
        note: '이름을 직접 적어도 돌아간다. 그래서 더 늦게 들킨다. 리니지에서도 빠져 있어서 바꿀 때 아무도 몰랐다.',
      },
      {
        label: `${FCT} 를 증분인 채로 고치고 (⟦들어온 시각으로 자르기, unique_key='id'¦늦게 온 것도, 고쳐진 것도 한 줄로⟧) 한 번만 처음부터 다시 만들어 원천과 같게`,
        hint: `config 에 \`unique_key='id'\`, 조건은 \`updated_at > (select max(updated_at) from {{ this }})\`. 이미 놓친 줄은 조건을 고쳐도 안 돌아와요: \`dbt run --full-refresh\`.`,
        check: [{ state: async (ws, dir) => (await stillAdds(ws, dir)) && (await same(ws)) }],
        solve: [edit(`models/marts/${FCT}.sql`, FCT_BUG, FCT_FIX), sh('dbt run --full-refresh')],
        note: '처음부터 만드는 것은 오늘 한 번뿐이다. 매일 밤 할 수 있었으면 증분으로 만들 까닭이 없었다.',
      },
      {
        label: `다음 밤을 흉내 내기: \`psql -f night.sql\` 로 새 줄을 넣고, full-refresh **없이** 돌려 원천과 같은지`,
        hint: `\`cat night.sql\` → \`psql -f night.sql\` → \`dbt run\`. 같지 않으면: 빠진 줄이 있으면 조건이 아직 ordered_at 이고, 줄이 더 많으면 unique_key 가 없는 거예요. 고친 다음 \`dbt run --full-refresh\` 로 맞추고 한 번 더 \`dbt run\`.`,
        check: [
          {
            state: async (ws, dir) => {
              const r = await lastRun(ws, dir)
              return (
                (await count(ws, `SELECT count(*)::int AS n FROM ${SRC} WHERE id >= ${base + 600}`)) === 3 &&
                !!r &&
                r.args.which !== 'test' &&
                !r.args.full_refresh &&
                /updated_at\s*>/.test((await model(ws, dir, FCT))?.sql ?? '') &&
                (await stillAdds(ws, dir)) &&
                (await same(ws))
              )
            },
          },
        ],
        solve: [sh('psql -f night.sql'), sh('dbt run')],
        note: 'INSERT 0 5: 새 주문 셋과 환불 둘만 지나갔다. 환불은 옛 줄을 지우고 새 줄로 들어갔다.',
      },
      {
        label: `schema.yml 에 ${FCT}.id 의 not_null · unique 테스트를 달고 \`dbt build\` 가 모두 통과`,
        hint: `models 아래에 \`- name: ${FCT}\` / \`columns:\` / \`- name: id\` / \`data_tests: [not_null, unique]\` (${STG} 와 같은 모양). 그다음 \`dbt build\``,
        check: [
          {
            state: async (ws, dir) => {
              const p = await project(ws, dir)
              const r = await lastRun(ws, dir)
              const passed = (kind: string) =>
                !!p?.tests.some((t) => t.model === FCT && t.column === 'id' && t.kind === kind) &&
                !!r?.results.some((x) => x.unique_id === `test.black_shop.${kind}_${FCT}_id` && x.status === 'pass')
              return (
                passed('not_null') &&
                passed('unique') &&
                r!.results.every((x) => x.status === 'success' || x.status === 'pass') &&
                (await same(ws))
              )
            },
          },
        ],
        solve: [edit('models/schema.yml', YML, TESTED), sh('dbt build')],
        note: 'unique_key 를 누가 빼면 그날 밤 unique 테스트가 먼저 안다.',
      },
      saveWork(
        [`models/marts/${FCT}.sql`, `models/marts/${DAILY}.sql`, 'models/schema.yml'],
        'fix: 늦게 온 주문과 환불도 증분에',
        '조건 한 줄이 바뀐 까닭을 커밋에 남긴다. 다음 사람이 "주문 시각이 더 자연스러운데?" 하고 되돌리지 않게.',
      ),
    ],
  }
})

export const toolsNight = [greenTidy, lateRows]
