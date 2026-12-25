import { DAGS_DIR, readAirflowState, runsOf, STATE_FILE } from '../airflow/state'
import type { DagRun, TaskState } from '../airflow/state'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { dealtMission, perDeal } from './dealt'
import type { MissionDef } from './types'

/**
 * 시니어, some weeks after `airflow-night-settlement`: a bank reconciliation DAG that is red every day the bank is
 * shut, so nobody saw the one red that was real. Branch the closed days away (skipped, not failed), let the report
 * run where the two ways meet again (trigger_rule), tell people only of real failures (one_failed), then fix the day
 * that was hidden. Judged by the runs and by what the tasks wrote.
 */
export const DAG_ID = 'bank_recon'
export const DAG_FILE = `${DAGS_DIR}/bank_recon.py`
export const WORK_FILE = `${DAGS_DIR}/bank_work.py`
export const DIR = `${HOME}/recon`
const DAYS = ['2026-04-13', '2026-04-14', '2026-04-15', '2026-04-16', '2026-04-17', '2026-04-18', '2026-04-19']

const facts = () => {
  /** The bank's own day off this week (besides Saturday and Sunday), and the day whose file came broken. */
  const off = perDeal(2, 3, 1)
  const broken = perDeal(3, 1, 4)
  return {
    off: DAYS[off]!,
    broken: DAYS[broken]!,
    closed: [DAYS[off]!, DAYS[5]!, DAYS[6]!],
    unit: perDeal(1200, 900, 1500),
  }
}
const isClosed = (d: string) => facts().closed.includes(d)
const amounts = (d: string) => {
  const n = Number(d.slice(8))
  return Array.from({ length: 6 + (n % 4) }, (_, i) => facts().unit * (1 + ((i * 7 + n) % 13)))
}
const bankCsv = (d: string, bad = false) =>
  'tx_id,amount\n' +
  amounts(d)
    .map((a, i) => `${d.slice(5).replace('-', '')}-${i + 1},${bad && i === 3 ? 'ERR#REF' : a}`)
    .join('\n') +
  '\n'
const total = (d: string) => amounts(d).reduce((a, b) => a + b, 0)

const IMPORTS = 'from airflow.operators.python import PythonOperator\n'
const IMPORTS_FIX = 'from airflow.operators.python import BranchPythonOperator, PythonOperator\n'
const TASKS = `    fetch = PythonOperator(task_id="fetch_bank", python_callable=work.fetch_bank)
    recon = PythonOperator(task_id="reconcile", python_callable=work.reconcile)
    report = PythonOperator(task_id="report", python_callable=work.report)
    fetch >> recon >> report
`
const BRANCHED = `    day = BranchPythonOperator(task_id="check_day", python_callable=work.choose)
    fetch = PythonOperator(task_id="fetch_bank", python_callable=work.fetch_bank)
    closed = PythonOperator(task_id="bank_closed", python_callable=work.bank_closed)
    recon = PythonOperator(task_id="reconcile", python_callable=work.reconcile)
    report = PythonOperator(task_id="report", python_callable=work.report)
    day >> [fetch, closed]
    fetch >> recon
    [recon, closed] >> report
`
const REPORT = 'task_id="report", python_callable=work.report)'
const REPORT_FIX =
  'task_id="report", python_callable=work.report,\n                            trigger_rule="none_failed_min_one_success")'
const JOIN = '    [recon, closed] >> report\n'
const ALERT = `${JOIN}    alert = PythonOperator(task_id="alert", python_callable=work.alert, trigger_rule="one_failed")
    [fetch, recon] >> alert
`

const DAG_SRC = `"""은행 대사: 매일 06:00, 은행이 준 입금 파일과 우리 장부를 맞춰 본다."""
from datetime import datetime

from airflow import DAG
${IMPORTS}
import bank_work as work

with DAG("${DAG_ID}", start_date=datetime(2026, 4, 1), schedule="0 6 * * *", catchup=False,
         tags=["정산"]) as dag:
${TASKS}`

const WORK_SRC = `"""은행 대사 DAG 가 하는 일. DAG 파일 (bank_recon.py) 에서 작업으로 만들어 써요."""
import csv
import os
from datetime import date

BANK = "/srv/bank"
OUT = "${DIR}"


def is_closed(ds):
    """은행이 쉬는 날인가: 주말, 그리고 ~/recon/holidays.txt 에 적힌 날."""
    holidays = open(f"{OUT}/holidays.txt", encoding="utf-8").read().split()
    return date.fromisoformat(ds).weekday() >= 5 or ds in holidays


def choose(ds):
    """그날 갈 길의 task_id 를 돌려준다."""
    return "bank_closed" if is_closed(ds) else "fetch_bank"


def fetch_bank(ds):
    rows = list(csv.DictReader(open(f"{BANK}/{ds}.csv", encoding="utf-8")))
    os.makedirs(f"{OUT}/raw", exist_ok=True)
    with open(f"{OUT}/raw/{ds}.txt", "w", encoding="utf-8") as f:
        f.write("\\n".join(r["amount"] for r in rows))
    print("받음", len(rows), "건")


def bank_closed(ds):
    os.makedirs(f"{OUT}/raw", exist_ok=True)
    with open(f"{OUT}/raw/{ds}.txt", "w", encoding="utf-8") as f:
        f.write("")
    print("은행 쉬는 날:", ds)


def reconcile(ds):
    amounts = [int(x) for x in open(f"{OUT}/raw/{ds}.txt", encoding="utf-8").read().split()]
    print("대사 끝", len(amounts), "건", sum(amounts), "원")


def report(ds):
    amounts = [int(x) for x in open(f"{OUT}/raw/{ds}.txt", encoding="utf-8").read().split()]
    os.makedirs(f"{OUT}/report", exist_ok=True)
    with open(f"{OUT}/report/{ds}.txt", "w", encoding="utf-8") as f:
        f.write(f"{ds} {len(amounts)}건 {sum(amounts)}원\\n" if amounts else f"{ds} 은행 쉬는 날\\n")


def alert(ds):
    with open(f"{OUT}/alerts.log", "a", encoding="utf-8") as f:
        f.write(f"{ds} 은행 대사 실패, 확인 필요\\n")
    print("재무팀에 알림:", ds)
`

const readme = () => `# 은행 대사 (bank_recon)

매일 06:00, 은행이 준 입금 파일 (/srv/bank/<날짜>.csv) 을 우리 장부와 맞춰 보고 report/<날짜>.txt 를 남겨요.

## 문제
- 은행이 쉬는 날에는 파일이 안 와요. 그래서 주말마다 빨강. 이제 빨강이 떠도 아무도 안 봐요.
- 재무팀: "지난주에 진짜로 틀린 날이 하루 있었다는데, 왜 안 알려 줬어요?"

## 바라는 모습
1. 쉬는 날은 실패가 아니라 **건너뜀** (check_day 가 길을 고른다)
2. 쉬는 날에도 report 는 남는다 ("은행 쉬는 날" 한 줄)
3. 진짜 실패한 날에만 alert 가 돈다 (alerts.log)
4. 지난주 (${DAYS[0]} ~ ${DAYS[6]}) 를 모두 다시 돌려 초록으로

일하는 함수는 \`~/airflow/dags/bank_work.py\` 에 다 있어요. 고칠 것은 \`bank_recon.py\` (작업과 순서) 예요.

## 쉬는 날
주말, 그리고 holidays.txt 의 날 (은행 전산 점검)

## 은행이 다시 보내 준 파일
/srv/bank/resend/
`

function seeded(): Record<string, DagRun> {
  const graph = {
    fetch_bank: { upstream: [], retries: 0 },
    reconcile: { upstream: ['fetch_bank'], retries: 0 },
    report: { upstream: ['reconcile'], retries: 0 },
  }
  const ti = (state: TaskState, log = '') => ({
    state,
    try_number: state === 'upstream_failed' ? 0 : 1,
    log,
    duration: 0.3,
  })
  const f = facts()
  return Object.fromEntries(
    DAYS.map((d): [string, DagRun] => {
      const err = (file: string, line: string) =>
        `[${d}, 06:00:02 UTC] {taskinstance.py} ERROR - Task failed with exception\nTraceback (most recent call last):\n  File "${WORK_FILE}", in ${file}\n${line}`
      const tasks: DagRun['tasks'] = isClosed(d)
        ? {
            fetch_bank: ti(
              'failed',
              err('fetch_bank', `FileNotFoundError: [Errno 2] No such file or directory: '/srv/bank/${d}.csv'`),
            ),
            reconcile: ti('upstream_failed', 'upstream 작업이 실패해서 실행하지 않았어요.'),
            report: ti('upstream_failed', 'upstream 작업이 실패해서 실행하지 않았어요.'),
          }
        : d === f.broken
          ? {
              fetch_bank: ti('success', `[${d}, 06:00:02 UTC] {logging_mixin.py} INFO - 받음 ${amounts(d).length} 건`),
              reconcile: ti(
                'failed',
                err('reconcile', "ValueError: invalid literal for int() with base 10: 'ERR#REF'"),
              ),
              report: ti('upstream_failed', 'upstream 작업이 실패해서 실행하지 않았어요.'),
            }
          : { fetch_bank: ti('success'), reconcile: ti('success'), report: ti('success') }
      const bad = isClosed(d) || d === f.broken
      return [
        d,
        {
          run_id: `scheduled__${d}T06:00:00+00:00`,
          run_type: 'scheduled',
          state: bad ? 'failed' : 'success',
          start: 0,
          graph,
          tasks,
        },
      ]
    }),
  )
}

async function prepare(disk: Disk) {
  if (await disk.exists(`${DIR}/README.md`)) return
  const f = facts()
  await disk.mkdirp(DAGS_DIR)
  await disk.writeText(DAG_FILE, DAG_SRC)
  await disk.writeText(WORK_FILE, WORK_SRC)
  await disk.mkdirp(`${DIR}/report`)
  await disk.mkdirp(`${DIR}/raw`)
  await disk.writeText(`${DIR}/README.md`, readme())
  await disk.writeText(`${DIR}/holidays.txt`, `${f.off}\n`)
  await disk.mkdirp('/srv/bank/resend')
  for (const d of DAYS) {
    if (isClosed(d)) continue
    await disk.writeText(`/srv/bank/${d}.csv`, bankCsv(d, d === f.broken))
    if (d === f.broken) await disk.writeText(`/srv/bank/resend/${d}.csv`, bankCsv(d))
    else await disk.writeText(`${DIR}/report/${d}.txt`, `${d} ${amounts(d).length}건 ${total(d)}원\n`)
  }
  const st = await readAirflowState(disk)
  st.dags[DAG_ID] = { runs: seeded() }
  await disk.writeText(STATE_FILE, JSON.stringify(st))
}

// ── checks ──────────────────────────────────────────────────────────────────────────

const runs = (ws: Workspace) => runsOf(ws.disk, DAG_ID)
const text = (ws: Workspace, path: string): Promise<string> => ws.disk.readText(path).catch(() => '')

/** A closed day whose bank tasks were skipped instead of failing. */
const skippedDay = (r: Record<string, DagRun>) =>
  facts().closed.find((d) => r[d]?.tasks.fetch_bank?.state === 'skipped')
const branched = async (ws: Workspace) => !!skippedDay(await runs(ws))

async function joined(ws: Workspace) {
  const r = await runs(ws)
  for (const d of facts().closed)
    if (
      r[d]?.tasks.fetch_bank?.state === 'skipped' &&
      r[d]?.tasks.report?.state === 'success' &&
      (await text(ws, `${DIR}/report/${d}.txt`)).includes('쉬는 날')
    )
      return true
  return false
}

async function alerted(ws: Workspace) {
  if (!(await joined(ws))) return false
  const log = await text(ws, `${DIR}/alerts.log`)
  const r = await runs(ws)
  // The alert was seen working on the broken day, and it stays quiet on a closed one.
  return (
    log.includes(facts().broken) &&
    !facts().closed.some((d) => log.includes(d)) &&
    facts().closed.some((d) => r[d]?.tasks.alert?.state === 'skipped')
  )
}

async function allGreen(ws: Workspace) {
  if (!(await alerted(ws))) return false
  const r = await runs(ws)
  for (const d of DAYS) {
    if (r[d]?.state !== 'success' || r[d]?.tasks.report?.state !== 'success') return false
    const said = await text(ws, `${DIR}/report/${d}.txt`)
    if (isClosed(d) ? !said.includes('쉬는 날') : !said.includes(`${total(d)}원`)) return false
  }
  return true
}

const A = 'airflow'

export const airflowHolidays: MissionDef = dealtMission(() => {
  const f = facts()
  const SAT = DAYS[5]!
  return {
    id: 'airflow-holiday-branch',
    title: '쉬는 날마다 빨간 배치',
    summary:
      '은행이 쉬는 날마다 대사 배치가 실패로 뜬다. 다들 빨강에 익숙해져서 진짜 실패를 놓쳤다. ⟦쉬는 날은 건너뛰게 길을 나누고, 진짜 실패만 알리게 고친 뒤, 지난주를 다시 돌린다.¦빨강이 다시 뜻을 갖게 만든다.⟧',
    rank: '시니어',
    skill: 'Python · Airflow',
    service: 'Dativus',
    from: 'devil',
    chapter: 'airflow-dags',
    names: ['~/airflow/dags/bank_recon.py', 'check_day', 'bank_closed', 'alert', '~/recon/alerts.log'],
    parSeconds: 1200,
    parCommands: 12,

    setup: prepare,
    prepareWork: prepare,

    steps: [
      {
        id: 'branch',
        label: `쉬는 날은 fetch_bank 가 실패가 아니라 건너뜀이 되게 길 나누기 (check_day), ${SAT} 를 다시 돌려 보기`,
        hint: `\`cat ~/recon/README.md ~/airflow/dags/bank_work.py\`. \`code ~/airflow/dags/bank_recon.py\` 에서 \`BranchPythonOperator\` 를 import 하고, \`day = BranchPythonOperator(task_id="check_day", python_callable=work.choose)\` 와 \`closed = PythonOperator(task_id="bank_closed", python_callable=work.bank_closed)\` 를 만들어요. 순서는 \`day >> [fetch, closed]\`, \`fetch >> recon\`, \`[recon, closed] >> report\`. 저장하고 \`${A} tasks clear ${DAG_ID} -s ${SAT} -e ${SAT} -y\`.`,
        gui: `**코드** 앱에서 ~/airflow/dags/bank_recon.py 를 고치고 저장. **Airflow** 앱에서 ${DAG_ID} 를 고르고 날짜 ${SAT.slice(5)} 을 눌러 \`이 날 전체 다시 실행 (Clear)\`.`,
        check: branched,
        async stuck(ws) {
          const src = await text(ws, DAG_FILE)
          if (!src.includes('check_day')) return null
          const r = (await runs(ws))[SAT]
          if (!r?.graph?.check_day) return `DAG 파일은 고쳤네요. 이제 ${SAT} 를 clear 해서 다시 돌려 봐요.`
          if (r.tasks.check_day?.state === 'failed')
            return 'check_day 가 실패했어요. choose 가 돌려주는 이름 (`fetch_bank` · `bank_closed`) 과 똑같은 task_id 의 작업이 DAG 에 있어야 해요.'
          if (r.tasks.fetch_bank?.state === 'failed')
            return 'fetch_bank 가 여전히 돌았어요. `check_day >> [fetch, closed]` 처럼 갈라지는 화살표가 이어져 있는지 봐요.'
          return null
        },
      },
      {
        id: 'join',
        label: '쉬는 날에도 report 는 남게 하기 (두 길이 다시 만나는 작업)',
        hint: `지금은 앞의 reconcile 이 건너뛰어서 report 도 같이 건너뛰어요. report 에 \`trigger_rule="none_failed_min_one_success"\` (실패가 없고 하나는 성공) 를 달고, \`${A} tasks clear ${DAG_ID} -s ${SAT} -e ${SAT} -y\` → \`cat ~/recon/report/${SAT}.txt\`.`,
        gui: `**코드** 앱에서 report 작업에 \`trigger_rule="none_failed_min_one_success"\` 를 더해 저장하고, **Airflow** 앱에서 날짜 ${SAT.slice(5)} 을 눌러 다시 \`Clear\`.`,
        check: joined,
        async stuck(ws) {
          const r = (await runs(ws))[SAT]
          if (r?.tasks.report?.state === 'skipped')
            return 'report 가 같이 건너뛰어졌어요. 기본 규칙 (all_success) 은 앞이 하나라도 건너뛰면 같이 건너뛰어요. report 의 trigger_rule 을 바꿔요.'
          return null
        },
      },
      {
        id: 'alert',
        label: `실패한 날에만 도는 alert 를 달고, 쉬는 날과 진짜 실패한 날을 하나씩 돌려 확인`,
        hint: `\`alert = PythonOperator(task_id="alert", python_callable=work.alert, trigger_rule="one_failed")\` 와 \`[fetch, recon] >> alert\`. 지난주 실패 가운데 쉬는 날이 아닌 날은 reconcile 이 실패한 날이에요 (\`${A} tasks states-for-dag-run ${DAG_ID} <날짜>\`, 또는 Airflow 앱의 칸). 그날과 ${SAT} 를 clear 하고 \`cat ~/recon/alerts.log\`.`,
        gui: `**코드** 앱에서 alert 작업과 화살표를 더해 저장. **Airflow** 앱에서 ${SAT} 와 reconcile 이 실패한 날을 하나씩 날짜를 눌러 \`Clear\`. 쉬는 날은 alert 가 건너뜀이어야 해요.`,
        check: alerted,
        async stuck(ws) {
          const log = await text(ws, `${DIR}/alerts.log`)
          if (facts().closed.some((d) => log.includes(d)))
            return 'alerts.log 에 쉬는 날이 들어 있어요. alert 는 `one_failed` 일 때만 돌아야 해요. 고친 뒤 alerts.log 를 지우고 (`rm ~/recon/alerts.log`) 다시 돌려요.'
          const r = await runs(ws)
          if (log.includes(facts().broken) && !facts().closed.some((d) => r[d]?.tasks.alert))
            return '진짜 실패는 알렸어요. 쉬는 날에는 조용한지도 봐요: 쉬는 날 하나를 clear 해요.'
          if (!log && facts().closed.some((d) => r[d]?.tasks.alert?.state === 'skipped'))
            return '쉬는 날에는 조용해요. 이제 진짜로 실패한 날을 clear 해서 알림이 오는지 봐요. 파일은 왔는데 reconcile 이 실패한 날이에요.'
          return null
        },
      },
      {
        id: 'week',
        label: `틀린 파일을 은행이 다시 보낸 것으로 바꾸고, 지난주 7일을 모두 초록으로`,
        hint: `reconcile 로그에 \`ERR#REF\` 가 있어요. \`ls /srv/bank/resend\` → \`cp /srv/bank/resend/${f.broken}.csv /srv/bank/${f.broken}.csv\` → 그날은 처음부터 \`${A} tasks clear ${DAG_ID} -s ${f.broken} -e ${f.broken} -y\` → 나머지는 \`${A} dags backfill ${DAG_ID} -s ${DAYS[0]} -e ${DAYS[6]} --reset-dagruns\`.`,
        gui: `터미널이 빨라요: \`cp /srv/bank/resend/${f.broken}.csv /srv/bank/${f.broken}.csv\`. 그다음 **Airflow** 앱에서 그날을 \`Clear\` 하고, 백필에 ${DAYS[0]} ~ ${DAYS[6]} 을 넣고 \`성공한 날도 다시\` 를 켜서 돌려요.`,
        check: allGreen,
        async stuck(ws) {
          const r = (await runs(ws))[facts().broken]
          if (r?.tasks.reconcile?.state === 'failed') {
            const now = await text(ws, `/srv/bank/${facts().broken}.csv`)
            if (!now.includes('ERR#REF'))
              return '파일은 바꿨는데 raw/ 에는 옛 값이 남아 있어요. reconcile 만이 아니라 fetch_bank 부터 다시 돌려요 (그 날짜 전체를 clear).'
          }
          return null
        },
      },
    ],

    solution: [
      {
        title: '무엇이 빨간가',
        commands: [
          'cat ~/recon/README.md',
          'cat ~/airflow/dags/bank_work.py',
          `${A} tasks states-for-dag-run ${DAG_ID} ${SAT}`,
        ],
        edit: { file: DAG_FILE, find: IMPORTS, replace: IMPORTS_FIX },
        text: '쉬는 날에는 파일이 없어서 fetch_bank 가 실패한다. 없는 것이 당연한 날과 있어야 하는데 없는 날을 같은 색으로 칠하고 있었다.',
      },
      {
        title: '길 나누기',
        edit: { file: DAG_FILE, find: TASKS, replace: BRANCHED },
        text: 'BranchPythonOperator 는 함수가 돌려준 task_id 의 길로만 간다. 고르지 않은 길은 실패가 아니라 건너뜀이 된다.',
      },
      {
        title: '쉬는 날 하나로 확인',
        commands: [
          `${A} tasks clear ${DAG_ID} -s ${SAT} -e ${SAT} -y`,
          `${A} tasks states-for-dag-run ${DAG_ID} ${SAT}`,
        ],
        text: 'fetch_bank 와 reconcile 이 skipped. 그런데 report 도 skipped 다. 기본 규칙 all_success 는 건너뛴 앞 작업을 따라 건너뛴다.',
      },
      {
        title: '두 길이 만나는 곳',
        edit: { file: DAG_FILE, find: REPORT, replace: REPORT_FIX },
        text: 'none_failed_min_one_success: 실패가 없고, 하나는 성공했으면 돈다. 갈라진 길이 다시 만나는 작업에 쓴다.',
      },
      {
        title: '다시 확인',
        commands: [`${A} tasks clear ${DAG_ID} -s ${SAT} -e ${SAT} -y`, `cat ~/recon/report/${SAT}.txt`],
        text: '쉬는 날에도 기록이 남는다. "안 온 것" 과 "안 돌린 것" 을 나중에 구별할 수 있다.',
      },
      {
        title: '실패만 알리기',
        edit: { file: DAG_FILE, find: JOIN, replace: ALERT },
        text: 'one_failed 는 앞에서 하나라도 실패하면 돈다. 성공한 날과 쉬는 날에는 건너뛴다.',
      },
      {
        title: '진짜 실패한 날',
        commands: [
          `${A} tasks clear ${DAG_ID} -s ${SAT} -e ${SAT} -y`,
          `${A} tasks clear ${DAG_ID} -s ${f.broken} -e ${f.broken} -y`,
          'cat ~/recon/alerts.log',
        ],
        text: `알림이 온 날은 ${f.broken} 하루. 금액 칸에 ERR#REF 가 들어 있었다. 그동안 주말 빨강에 묻혀 있던 날이다.`,
      },
      {
        title: '다시 받은 파일로, 한 주 전체',
        commands: [
          'ls /srv/bank/resend',
          `cp /srv/bank/resend/${f.broken}.csv /srv/bank/${f.broken}.csv`,
          `${A} dags backfill ${DAG_ID} -s ${DAYS[0]} -e ${DAYS[6]} --reset-dagruns`,
        ],
        text: '7일 모두 초록이다. 이제 이 DAG 의 빨강은 누가 봐야 하는 일이라는 뜻이다.',
      },
    ],

    story: {
      assign: [
        {
          from: 'devil',
          text: '재무팀이 화났다. 은행 대사가 하루 틀렸는데 아무도 말 안 해 줬다고. 우리 화면엔 늘 빨강이니까 다들 안 본 거다. ~/recon/README.md 읽고 고쳐.',
          prompt: 'd-af-holiday',
        },
        {
          from: 'haneul',
          text: '지난번에 말한 실패 알림이 드디어 왔네요. 먼저 "쉬는 날" 을 실패에서 빼요. 안 그러면 알림도 매주 울려서 또 아무도 안 봐요.',
        },
      ],
      steps: {
        branch: [
          {
            from: 'haneul',
            text: '빨강이 건너뜀으로 바뀌었어요! 그런데 report 까지 같이 건너뛰었죠? 길이 다시 만나는 작업은 규칙이 달라야 해요.',
          },
        ],
        join: [
          {
            from: 'haneul',
            text: '이제 진짜 실패만 알려 봐요. 지난주에 빨강이 여럿인데, 쉬는 날이 아닌 게 딱 하나 있어요.',
          },
        ],
        alert: [{ from: 'devil', text: '이거였군. 은행에는 말해 뒀다. 다시 보낸 파일이 와 있을 거다.' }],
      },
      complete: [
        { from: 'devil', text: '재무팀에 알렸다. 이제 빨강 뜨면 바로 본다고 했으니까, 헛빨강 없게 관리해.' },
        {
          from: 'haneul',
          text: '알림의 값은 "울리면 진짜다" 에서 나와요. 분기, 만나는 곳의 규칙, one_failed. 이 셋이면 웬만한 DAG 는 다 돼요.',
        },
      ],
      prompts: {
        'd-af-holiday': [
          {
            text: '쉬는 날을 실패에서 빼고, 진짜 실패만 알리게 하겠습니다.',
            effects: { devil: 5 },
            reactions: [{ from: 'devil', text: '그래. 알림이 많으면 없는 거랑 같다.' }],
          },
          {
            text: '빨강이 뜰 때마다 재무팀에 메일이 가게 할까요?',
            effects: { devil: -3 },
            reactions: [{ from: 'devil', text: '주말마다? 한 달이면 스팸함이지.' }],
          },
        ],
      },
    },
  }
})
