import { DAGS_DIR, STATE_FILE, runsOf } from '../airflow/state'
import type { AirflowState, DagRun } from '../airflow/state'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { readCsv } from './dataQuality'
import { perDeal } from './dealt'
import type { MissionDef } from './types'

/**
 * The nightly settlement DAG failed three nights in a row: the payment gateway drops the first
 * connection of the night (every first try times out) and the DAG has no retries. Behind it,
 * build_daily names its output by the day it runs (date.today()) and appends, so a rerun neither
 * lands on the right day nor gives the same file twice. Add retries, make the task idempotent
 * (ds, overwrite), clear one night, then backfill the rest.
 */
export const DAG_ID = 'daily_settlement'
export const DAG_FILE = `${DAGS_DIR}/settlement.py`
export const PG_FILE = `${DAGS_DIR}/pg_api.py`
export const SETTLE = `${HOME}/settle`
export const DAILY = `${SETTLE}/daily`
export const DONE_DAYS = ['2026-03-04', '2026-03-05', '2026-03-06']
export const FAILED_DAYS = ['2026-03-07', '2026-03-08', '2026-03-09']
const MERCHANTS = ['다티몰', '걷기챌린지', '프리미엄', '광고']

export function payments(ds: string) {
  const d = Number(ds.slice(8))
  return Array.from({ length: 12 }, (_, i) => ({
    payment_id: d * 100 + i,
    merchant: MERCHANTS[(i * 3 + d) % MERCHANTS.length]!,
    amount: 1000 * (3 + ((i * perDeal(7, 5, 9, 11) + d) % 17)),
  }))
}

/** merchant → total for one day. */
export function dailyTotals(ds: string): Map<string, number> {
  const m = new Map<string, number>()
  for (const p of payments(ds)) m.set(p.merchant, (m.get(p.merchant) ?? 0) + p.amount)
  return m
}

const dailyCsv = (ds: string) =>
  'merchant,total\n' +
  [...dailyTotals(ds)]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([m, t]) => `${m},${t}`)
    .join('\n') +
  '\n'

export const RETRIES_FIND = '    "retries": 0,'
export const RETRIES_FIX = '    "retries": 2,'
export const OUT_FIND =
  '    out = f"{DAILY}/{date.today()}.csv"  # 오늘 날짜로 저장\n    with open(out, "a", encoding="utf-8") as f:'
export const OUT_FIX =
  '    out = f"{DAILY}/{ds}.csv"  # 그날 치 (ds) 로, 덮어쓰기\n    with open(out, "w", encoding="utf-8") as f:'

const PG_SRC = `"""결제사 (PG) 정산 API 흉내. 새벽엔 커넥션 풀이 식어 있어서 매번 첫 연결이 끊겨요."""
import csv
import os


def fetch(ds):
    if os.environ.get("AIRFLOW_CTX_TRY_NUMBER", "1") == "1":
        raise TimeoutError("PG 정산 API 응답 없음 (30초). 같은 요청을 다시 하면 대개 돼요")
    return list(csv.DictReader(open(f"/srv/pg/payments_{ds}.csv", encoding="utf-8")))
`

const DAG_SRC = `"""매일 새벽 2시: 결제사 정산 내역을 받아 가맹점별 일 합계를 만든다."""
import csv
import os
from collections import defaultdict
from datetime import date, datetime, timedelta

from airflow import DAG
from airflow.operators.empty import EmptyOperator
from airflow.operators.python import PythonOperator

import pg_api

RAW = "${SETTLE}/raw"
DAILY = "${DAILY}"

default_args = {
    "owner": "data-platform",
${RETRIES_FIND}
    "retry_delay": timedelta(minutes=5),
}


def fetch_payments(ds):
    rows = pg_api.fetch(ds)
    os.makedirs(RAW, exist_ok=True)
    with open(f"{RAW}/{ds}.csv", "w", encoding="utf-8") as f:
        f.write("payment_id,merchant,amount\\n")
        for r in rows:
            f.write(f"{r['payment_id']},{r['merchant']},{r['amount']}\\n")
    print("결제", len(rows), "건")


def build_daily(ds):
    totals = defaultdict(int)
    for r in csv.DictReader(open(f"{RAW}/{ds}.csv", encoding="utf-8")):
        totals[r["merchant"]] += int(r["amount"])
    os.makedirs(DAILY, exist_ok=True)
${OUT_FIND}
        if f.tell() == 0:
            f.write("merchant,total\\n")
        for m, t in sorted(totals.items()):
            f.write(f"{m},{t}\\n")
    print("저장", out)


with DAG("${DAG_ID}", start_date=datetime(2026, 3, 1), schedule="0 2 * * *", catchup=False,
         default_args=default_args, tags=["정산"]) as dag:
    fetch = PythonOperator(task_id="fetch_payments", python_callable=fetch_payments)
    build = PythonOperator(task_id="build_daily", python_callable=build_daily)
    notify = EmptyOperator(task_id="notify_finance")
    fetch >> build >> notify
`

const RUNBOOK = `# 정산 배치 (daily_settlement) 당직 메모

- 매일 02:00 (logical date = 전날이 아니라 "그날 치" 로 보고 있어요, 연습용)
- 실패하면: Airflow 앱 그리드에서 검은 칸 → 로그 → 고치고 → 그 날짜 clear
- 며칠 밀리면: airflow dags backfill daily_settlement -s 시작 -e 끝
- 재무팀은 ~/settle/daily/<날짜>.csv 를 아침 9시에 가져가요 (가맹점별 total)
`

function seededState(): AirflowState {
  const graph = {
    fetch_payments: { upstream: [], retries: 0 },
    build_daily: { upstream: ['fetch_payments'], retries: 0 },
    notify_finance: { upstream: ['build_daily'], retries: 0 },
  }
  const ti = (state: DagRun['tasks'][string]['state'], log: string) => ({
    state,
    try_number: state === 'upstream_failed' ? 0 : 1,
    log,
    duration: 0.4,
  })
  const runs: Record<string, DagRun> = {}
  for (const ds of DONE_DAYS)
    runs[ds] = {
      run_id: `scheduled__${ds}T02:00:00+00:00`,
      run_type: 'scheduled',
      state: 'success',
      start: 0,
      graph,
      tasks: {
        fetch_payments: ti('success', `[${ds}, 02:00:03 UTC] {logging_mixin.py} INFO - 결제 12 건`),
        build_daily: ti('success', `[${ds}, 02:00:04 UTC] {logging_mixin.py} INFO - 저장 ${DAILY}/${ds}.csv`),
        notify_finance: ti('success', ''),
      },
    }
  for (const ds of FAILED_DAYS)
    runs[ds] = {
      run_id: `scheduled__${ds}T02:00:00+00:00`,
      run_type: 'scheduled',
      state: 'failed',
      start: 0,
      graph,
      tasks: {
        fetch_payments: ti(
          'failed',
          [
            `[${ds}, 02:00:01 UTC] {taskinstance.py} INFO - Starting attempt 1 of 1`,
            `[${ds}, 02:00:31 UTC] {taskinstance.py} ERROR - Task failed with exception`,
            'Traceback (most recent call last):',
            `  File "${DAG_FILE}", line 23, in fetch_payments`,
            '    rows = pg_api.fetch(ds)',
            `  File "${PG_FILE}", line 8, in fetch`,
            '    raise TimeoutError("PG 정산 API 응답 없음 (30초). 같은 요청을 다시 하면 대개 돼요")',
            'TimeoutError: PG 정산 API 응답 없음 (30초). 같은 요청을 다시 하면 대개 돼요',
            `[${ds}, 02:00:31 UTC] {taskinstance.py} INFO - Marking task as FAILED. dag_id=${DAG_ID}, task_id=fetch_payments, logical_date=${ds}`,
          ].join('\n'),
        ),
        build_daily: ti('upstream_failed', 'upstream 작업이 실패해서 실행하지 않았어요.'),
        notify_finance: ti('upstream_failed', 'upstream 작업이 실패해서 실행하지 않았어요.'),
      },
    }
  return { dags: { [DAG_ID]: { runs } } }
}

async function prepare(disk: Disk) {
  if (await disk.exists(DAG_FILE)) return
  await disk.mkdirp(DAGS_DIR)
  await disk.writeText(DAG_FILE, DAG_SRC)
  await disk.writeText(PG_FILE, PG_SRC)
  await disk.mkdirp(SETTLE)
  await disk.writeText(`${SETTLE}/RUNBOOK.md`, RUNBOOK)
  await disk.mkdirp('/srv/pg')
  for (const ds of [...DONE_DAYS, ...FAILED_DAYS])
    await disk.writeText(
      `/srv/pg/payments_${ds}.csv`,
      'payment_id,merchant,amount\n' +
        payments(ds)
          .map((p) => `${p.payment_id},${p.merchant},${p.amount}`)
          .join('\n') +
        '\n',
    )
  await disk.mkdirp(DAILY)
  for (const ds of DONE_DAYS) await disk.writeText(`${DAILY}/${ds}.csv`, dailyCsv(ds))
  const text: unknown = await disk.readText(STATE_FILE).catch(() => null)
  let st: AirflowState = { dags: {} }
  if (typeof text === 'string')
    try {
      st = JSON.parse(text) as AirflowState
    } catch {
      // start over
    }
  st.dags[DAG_ID] = seededState().dags[DAG_ID]!
  await disk.writeText(STATE_FILE, JSON.stringify(st))
}

/** ~/settle/daily/<ds>.csv: one line per merchant with the day's total (no duplicates). */
async function dailyOk(ws: Workspace, ds: string) {
  const text = await ws.disk.readText(`${DAILY}/${ds}.csv`).catch(() => null)
  if (!text) return false
  const rows = readCsv(text)
  const want = dailyTotals(ds)
  return rows.length === want.size && rows.every((r) => want.get(r.merchant ?? '') === Number(r.total))
}

/** A failed night whose fetch now succeeded after a retry. */
async function retried(ws: Workspace) {
  const runs = await runsOf(ws.disk, DAG_ID)
  return FAILED_DAYS.some(
    (ds) => runs[ds]?.tasks.fetch_payments?.state === 'success' && (runs[ds]?.graph?.fetch_payments?.retries ?? 0) >= 1,
  )
}

async function idempotent(ws: Workspace) {
  for (const ds of FAILED_DAYS) if (await dailyOk(ws, ds)) return true
  return false
}

async function allBack(ws: Workspace) {
  const runs = await runsOf(ws.disk, DAG_ID)
  for (const ds of FAILED_DAYS) if (runs[ds]?.state !== 'success' || !(await dailyOk(ws, ds))) return false
  return true
}

/** Files in ~/settle/daily that are not a settlement day (written by date.today()). */
async function strays(ws: Workspace) {
  const names: string[] = await ws.disk.pfs.readdir(DAILY).catch(() => [])
  return names.filter((n) => !/^2026-03-0\d\.csv$/.test(n))
}

const A = 'airflow'

export const airflowSettlement: MissionDef = {
  id: 'airflow-night-settlement',
  title: '사흘째 새벽 정산 배치 실패',
  summary:
    '매일 새벽 정산 DAG 가 사흘 연속 실패했다. ⟦결제사 API 가 새벽 첫 연결을 끊는데 재시도가 0 이고, 일 합계 작업은 오늘 날짜로 파일을 이어 써서 다시 돌려도 그날 파일이 생기지 않는다. 재시도를 걸고, 작업을 멱등하게 고치고, 한 날짜를 clear 한 뒤 나머지를 백필한다.¦다시 돌려도 그날 파일이 생기지 않는다. 까닭을 찾아 고치고, 밀린 날을 모두 채운다.⟧',
  rank: '시니어',
  skill: 'Python · Airflow · 장애 대응',
  service: 'Dativus',
  from: 'devil',
  chapter: 'airflow-dags',
  names: ['~/airflow/dags/settlement.py', '~/settle/daily'],
  parSeconds: 900,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'retries',
      label:
        '⟦결제사 타임아웃은 재시도로 넘기기 (retries) 그리고 실패한 밤 하나를 clear¦결제사가 잠깐 늦어도 배치가 안 죽게 고치고, 실패한 밤 하나를 다시 돌리기⟧',
      hint: `\`cat ~/settle/RUNBOOK.md\`, Airflow 앱 (또는 \`${A} tasks states-for-dag-run ${DAG_ID} ${FAILED_DAYS[0]}\`) 에서 fetch_payments 로그를 봐요. \`code ~/airflow/dags/settlement.py\` 에서 \`"retries": 0\` 을 2 로 → \`${A} tasks clear ${DAG_ID} -s ${FAILED_DAYS[0]} -e ${FAILED_DAYS[0]} -y\``,
      check: retried,
      async stuck(ws) {
        const run = (await runsOf(ws.disk, DAG_ID))[FAILED_DAYS[0]!]
        if (!run || (run.graph?.fetch_payments?.retries ?? 0) >= 1) return null
        return 'clear 해도 첫 시도가 또 끊겼어요. 이 결제사는 첫 연결만 끊으니 default_args 의 retries 를 1 이상으로 올려요.'
      },
    },
    {
      id: 'idempotent',
      label: '일 합계를 그날 치 파일로 (~/settle/daily/<ds>.csv, 덮어쓰기)',
      hint: `build_daily 가 \`date.today()\` 로 파일 이름을 정하고 \`"a"\` (이어 쓰기) 로 열어요. \`out = f"{DAILY}/{ds}.csv"\` · \`open(out, "w", …)\` 로 고치고 \`${A} tasks clear ${DAG_ID} -s ${FAILED_DAYS[0]} -e ${FAILED_DAYS[0]} -t build_daily -d -y\`. 잘못 생긴 오늘 날짜 파일은 지워요.`,
      check: idempotent,
      async stuck(ws) {
        const bad = await strays(ws)
        if (bad.length)
          return `~/settle/daily 에 ${bad.join(', ')} 가 있어요. 오늘 날짜로 써서 생긴 파일이에요. 작업은 실행 날짜가 아니라 ds (그날 치) 로 파일을 정해야 다시 돌려도 같은 곳에 써요. 이 파일은 지워요.`
        for (const ds of FAILED_DAYS) {
          const text = await ws.disk.readText(`${DAILY}/${ds}.csv`).catch(() => null)
          if (text && readCsv(text).length > dailyTotals(ds).size)
            return `${ds}.csv 에 같은 가맹점이 두 번 있어요. "a" (이어 쓰기) 로 열면 다시 돌릴 때마다 줄이 늘어요. "w" 로 덮어써요.`
        }
        return null
      },
    },
    {
      id: 'backfill',
      label: `밀린 밤 (${FAILED_DAYS[0]} ~ ${FAILED_DAYS[2]}) 을 모두 성공으로`,
      hint: `\`${A} dags backfill ${DAG_ID} -s ${FAILED_DAYS[0]} -e ${FAILED_DAYS[2]}\` → \`ls ~/settle/daily\`. 이미 성공한 날은 건너뛰고 실패한 날만 다시 돌려요.`,
      check: allBack,
    },
  ],

  solution: [
    {
      title: '실패한 로그 보기',
      commands: [
        'cat ~/settle/RUNBOOK.md',
        `${A} dags list`,
        `${A} tasks states-for-dag-run ${DAG_ID} ${FAILED_DAYS[0]}`,
        'cat ~/airflow/dags/pg_api.py',
      ],
      edit: { file: DAG_FILE, find: RETRIES_FIND, replace: RETRIES_FIX },
      text: '사흘 다 fetch_payments 의 첫 시도에서 TimeoutError. 결제사가 새벽 첫 연결을 끊는다. 재시도 0 이라 바로 실패했다.',
    },
    {
      title: '한 밤 clear',
      commands: [`${A} tasks clear ${DAG_ID} -s ${FAILED_DAYS[0]} -e ${FAILED_DAYS[0]} -y`, 'ls ~/settle/daily'],
      edit: { file: DAG_FILE, find: OUT_FIND, replace: OUT_FIX },
      text: '이제 fetch 는 두 번째 시도에 된다. 그런데 일 합계 파일이 3월 7일이 아니라 오늘 날짜로 생겼다. 날짜는 실행한 날이 아니라 ds 로 정해야 한다.',
    },
    {
      title: '멱등하게 다시',
      commands: [
        'rm -f ~/settle/daily/2026-1*.csv ~/settle/daily/2027-*.csv',
        `${A} tasks clear ${DAG_ID} -s ${FAILED_DAYS[0]} -e ${FAILED_DAYS[0]} -t build_daily -d -y`,
        `cat ~/settle/daily/${FAILED_DAYS[0]}.csv`,
      ],
      text: 'ds 로 정한 파일을 덮어쓰니 몇 번 다시 돌려도 결과가 같다. 백필 · clear 가 안전해진다.',
    },
    {
      title: '백필',
      commands: [`${A} dags backfill ${DAG_ID} -s ${FAILED_DAYS[0]} -e ${FAILED_DAYS[2]}`, 'ls ~/settle/daily'],
      text: '성공한 3월 7일은 건너뛰고 8 · 9일만 돈다. 재무팀이 가져갈 파일이 날짜마다 하나씩 생겼다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '재무팀이 사흘째 정산 파일이 없단다. 새벽 배치가 계속 실패했다는데 아무도 몰랐어. 오늘 안에 7 · 8 · 9일 전부 채워. ~/settle/RUNBOOK.md',
        prompt: 'd-af-settle',
      },
      {
        from: 'haneul',
        text: 'Airflow 앱 그리드에서 검은 칸부터 눌러 로그를 봐요. 고치고 나면 그 날짜만 clear, 밀린 건 backfill!',
      },
    ],
    steps: {
      retries: [
        {
          from: 'haneul',
          text: 'fetch 는 됐는데 ~/settle/daily 를 봐요. 3월 7일 파일이 아니라 오늘 날짜 파일이 생겼죠? build_daily 가 date.today() 로 쓰고 있어요.',
        },
      ],
      idempotent: [{ from: 'devil', text: '하나 됐군. 나머지 이틀도.' }],
    },
    complete: [
      { from: 'devil', text: '재무팀이 받았다. 다음부턴 실패하면 아침에 알림이 오게 해 둬.' },
      {
        from: 'haneul',
        text: '외부 API 는 재시도, 작업은 ds 로 덮어쓰기. 그래야 clear · backfill 이 겁나지 않아요. 실패 알림 (on_failure_callback) 은 다음 일로!',
      },
    ],
    prompts: {
      'd-af-settle': [
        {
          text: '실패한 작업 로그부터 보고, 고친 뒤 날짜별로 다시 돌리겠습니다.',
          effects: { devil: 4 },
          reactions: [{ from: 'devil', text: '그래. 9시 전에 7일 치는 먼저.' }],
        },
        {
          text: '사흘 치를 손으로 계산해서 파일을 만들어 드릴까요?',
          effects: { devil: -2 },
          reactions: [{ from: 'devil', text: '내일 또 실패하면 또 손으로 할 건가? 배치를 고쳐.' }],
        },
      ],
    },
  },
}
