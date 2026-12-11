import { DAGS_DIR, runsOf } from '../../airflow/state'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { readCsv } from '../dataQuality'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · Airflow (시니어, before `airflow-night-settlement`): run a DAG for one logical date,
 * see that the order in the file is not the order of the run (tasks need `>>`), fix the order and
 * clear the failed run, then backfill three past dates. Judged by ~/airflow/state.json (the runs,
 * with each run's task graph) and the files the tasks write, so the terminal (`airflow …`) and the
 * Airflow app's buttons count the same.
 */
export const EDU_AF_DIR = `${HOME}/edu-airflow`
export const DAG_FILE = `${DAGS_DIR}/edu_visits.py`
export const DAG_ID = 'edu_visits'
export const FIRST_DAY = '2026-03-01'
export const BACKFILL = ['2026-03-02', '2026-03-03', '2026-03-04']
const PAGES = ['home', 'map', 'search']

/** Six visit rows a day. */
export function visitRows(ds: string) {
  const d = Number(ds.slice(8))
  return Array.from({ length: 6 }, (_, i) => ({ page: PAGES[(i + d) % 3]!, visits: 10 * d + ((i * 7) % 11) }))
}

export function totals(ds: string): Map<string, number> {
  const m = new Map<string, number>()
  for (const r of visitRows(ds)) m.set(r.page, (m.get(r.page) ?? 0) + r.visits)
  return m
}

export const TODO_LINE = '    # TODO: extract → transform → load 순서로 이어요'
export const ORDER_LINE = '    extract_task >> transform_task >> load_task'

const DAG_SRC = `"""기초 교육: 방문 수 집계 DAG. 날짜 (ds) 마다 raw → stage → out."""
import csv
import json
import os
from datetime import datetime

from airflow import DAG
from airflow.operators.python import PythonOperator

BASE = "${EDU_AF_DIR}"


def extract(ds):
    rows = list(csv.DictReader(open(f"{BASE}/raw/visits_{ds}.csv", encoding="utf-8")))
    os.makedirs(f"{BASE}/stage", exist_ok=True)
    json.dump(rows, open(f"{BASE}/stage/{ds}.json", "w"))
    print("읽은 줄", len(rows))


def transform(ds):
    rows = json.load(open(f"{BASE}/stage/{ds}.json"))
    totals = {}
    for r in rows:
        totals[r["page"]] = totals.get(r["page"], 0) + int(r["visits"])
    json.dump(totals, open(f"{BASE}/stage/{ds}_totals.json", "w"))


def load(ds):
    totals = json.load(open(f"{BASE}/stage/{ds}_totals.json"))
    os.makedirs(f"{BASE}/out", exist_ok=True)
    with open(f"{BASE}/out/{ds}.csv", "w") as f:  # 날짜마다 파일 하나, 덮어쓰기 (다시 돌려도 같음)
        f.write("page,visits\\n")
        for page, n in sorted(totals.items()):
            f.write(f"{page},{n}\\n")


with DAG("${DAG_ID}", start_date=datetime(2026, 3, 1), schedule="@daily", catchup=False) as dag:
    # 파일에 적힌 순서는 실행 순서가 아니에요
    load_task = PythonOperator(task_id="load", python_callable=load)
    transform_task = PythonOperator(task_id="transform", python_callable=transform)
    extract_task = PythonOperator(task_id="extract", python_callable=extract)
${TODO_LINE}
`

async function rmTree(disk: Disk, dir: string) {
  if (!(await disk.isDir(dir))) return
  for (const f of await disk.pfs.readdir(dir)) {
    const p = `${dir}/${f}`
    if (await disk.isDir(p)) await rmTree(disk, p)
    else await disk.pfs.unlink(p)
  }
  await disk.pfs.rmdir(dir)
}

async function prepare(disk: Disk) {
  await rmTree(disk, EDU_AF_DIR)
  await disk.mkdirp(`${EDU_AF_DIR}/raw`)
  for (const ds of [FIRST_DAY, ...BACKFILL])
    await disk.writeText(
      `${EDU_AF_DIR}/raw/visits_${ds}.csv`,
      'page,visits\n' +
        visitRows(ds)
          .map((r) => `${r.page},${r.visits}`)
          .join('\n') +
        '\n',
    )
  await disk.mkdirp(DAGS_DIR)
  await disk.writeText(DAG_FILE, DAG_SRC)
  // Taken again: no runs of this DAG left in the state file.
  const text: unknown = await disk.readText(`${HOME}/airflow/state.json`).catch(() => null)
  if (typeof text === 'string') {
    try {
      const st = JSON.parse(text) as { dags: Record<string, unknown> }
      delete st.dags[DAG_ID]
      await disk.writeText(`${HOME}/airflow/state.json`, JSON.stringify(st))
    } catch {
      // not ours to fix
    }
  }
}

/** out/<ds>.csv holds that day's totals. */
async function outOk(ws: Workspace, ds: string) {
  const text = await ws.disk.readText(`${EDU_AF_DIR}/out/${ds}.csv`).catch(() => null)
  if (!text) return false
  const rows = readCsv(text)
  const want = totals(ds)
  return rows.length === want.size && rows.every((r) => want.get(r.page ?? '') === Number(r.visits))
}

const chained = (g: Record<string, { upstream: string[] }> | undefined) =>
  !!g && g.transform?.upstream.includes('extract') && g.load?.upstream.includes('transform')

const ran = async (ws: Workspace) => FIRST_DAY in (await runsOf(ws.disk, DAG_ID))

async function ordered(ws: Workspace) {
  const run = (await runsOf(ws.disk, DAG_ID))[FIRST_DAY]
  return !!run && run.state === 'success' && chained(run.graph) && (await outOk(ws, FIRST_DAY))
}

async function backfilled(ws: Workspace) {
  const runs = await runsOf(ws.disk, DAG_ID)
  for (const ds of BACKFILL) if (runs[ds]?.state !== 'success' || !(await outOk(ws, ds))) return false
  return true
}

const A = 'airflow'

export const airflowTraining: MissionDef = {
  id: 'edu-airflow-basics',
  title: '기초 교육: Airflow DAG 와 실행 날짜',
  summary:
    '~/airflow/dags/edu_visits.py DAG 를 한 날짜로 실행해 보고, 작업 순서를 >> 로 이어 실패한 실행을 지우고 다시 돌린 뒤 (clear), 지난 사흘을 백필한다.',
  rank: '시니어',
  skill: 'Python · Airflow',
  service: '기초 교육',
  from: 'angel',
  chapter: 'airflow-dags',
  names: ['~/airflow/dags/edu_visits.py', '~/edu-airflow/out'],
  parSeconds: 480,
  parCommands: 7,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'trigger',
      label: `DAG edu_visits 를 ${FIRST_DAY} 로 실행 (trigger)`,
      hint: `\`${A} dags list\` 로 DAG 를 보고 \`${A} dags trigger ${DAG_ID} -e ${FIRST_DAY}\`. 날짜는 "언제 돌렸나" 가 아니라 "어느 날 치 데이터인가" (logical date, 코드에서는 ds) 예요.`,
      gui: `바탕화면 **Airflow** 앱 → DAG 에서 edu_visits → logical date 칸에 ${FIRST_DAY} → \`실행 (Trigger DAG)\`.`,
      check: ran,
    },
    {
      id: 'order',
      label: '작업 순서를 >> 로 잇고, 실패한 실행을 지우고 다시 (clear) 성공시키기',
      hint: `그리드에서 load 가 먼저 돌다 실패했어요 (stage 파일이 없음). \`code ~/airflow/dags/edu_visits.py\` 에서 TODO 줄을 \`extract_task >> transform_task >> load_task\` 로 → \`${A} tasks clear ${DAG_ID} -s ${FIRST_DAY} -e ${FIRST_DAY} -y\`.`,
      gui: `**코드** 앱에서 ~/airflow/dags/edu_visits.py 의 TODO 줄을 \`extract_task >> transform_task >> load_task\` 로 고쳐 저장 → Airflow 앱 \`DAG 다시 읽기\` → 그리드에서 ${FIRST_DAY.slice(5)} 의 extract 칸 → \`뒤 작업도\` 체크 → \`지우고 다시 실행 (Clear)\`.`,
      check: ordered,
      async stuck(ws) {
        const run = (await runsOf(ws.disk, DAG_ID))[FIRST_DAY]
        if (!run || run.state === 'success') return null
        // Only once the player has run it again: right after the first run the story says why.
        const again = Object.values(run.tasks).some((t) => t.try_number >= 2)
        if (!again) return null
        if (!chained(run.graph))
          return '마지막 실행에도 작업 사이 화살표가 없어요. 파일에서 `extract_task >> transform_task >> load_task` 를 쓰고 저장한 뒤 다시 실행해요.'
        return '순서는 맞아요. 실패한 작업 (그리드의 검은 칸) 을 뒤 작업과 함께 clear 해요.'
      },
    },
    {
      id: 'backfill',
      label: `지난 사흘 (${BACKFILL[0]} ~ ${BACKFILL[2]}) 을 백필`,
      hint: `\`${A} dags backfill ${DAG_ID} -s ${BACKFILL[0]} -e ${BACKFILL[2]}\` → \`ls ~/edu-airflow/out\`. 날짜마다 같은 DAG 가 그날 치 데이터로 돌아요.`,
      gui: `Airflow 앱 백필 칸에 ${BACKFILL[0]} ~ ${BACKFILL[2]} → \`백필 (Backfill)\`. 그리드에 날짜 열이 셋 더 생겨요.`,
      check: backfilled,
    },
  ],

  solution: [
    {
      title: '한 날짜로 실행',
      commands: [`${A} dags list`, `cat ~/airflow/dags/edu_visits.py`, `${A} dags trigger ${DAG_ID} -e ${FIRST_DAY}`],
      text: '화살표가 없으면 작업끼리 순서가 없다. 여기서는 load 가 먼저 돌아 stage 파일을 찾지 못하고 실패했다.',
    },
    {
      title: '순서 잇기',
      edit: { file: DAG_FILE, find: TODO_LINE, replace: ORDER_LINE },
      text: '`a >> b` 는 "a 가 성공해야 b". 순서는 파일 위치가 아니라 화살표가 정한다.',
    },
    {
      title: '지우고 다시',
      commands: [
        `${A} tasks clear ${DAG_ID} -s ${FIRST_DAY} -e ${FIRST_DAY} -y`,
        `${A} tasks states-for-dag-run ${DAG_ID} ${FIRST_DAY}`,
      ],
      text: '실행을 새로 만들지 않고 그 날짜의 작업 상태를 지우면 스케줄러가 다시 돌린다 (clear).',
    },
    {
      title: '백필',
      commands: [`${A} dags backfill ${DAG_ID} -s ${BACKFILL[0]} -e ${BACKFILL[2]}`, 'ls ~/edu-airflow/out'],
      text: '작업이 ds 로 파일을 정하고 덮어쓰니, 몇 번을 다시 돌려도 날짜마다 같은 결과다 (멱등).',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '밤 배치 일이 오기 전에 Airflow 교육이 있어요. {{haneul}} 님이 해 줄 거예요!' },
      {
        from: 'haneul',
        text: `Airflow 는 파이썬 파일 하나가 파이프라인 하나예요 (DAG). \`${A} dags list\` 하고, edu_visits 를 ${FIRST_DAY} 치로 돌려 봐요: \`${A} dags trigger ${DAG_ID} -e ${FIRST_DAY}\``,
      },
    ],
    steps: {
      trigger: [
        {
          from: 'haneul',
          text: 'Airflow 앱 그리드 봐요. load 가 제일 먼저 돌았죠? 화살표 (>>) 가 없어서예요. 파일 맨 아래 TODO 를 고치고 그 날짜를 clear!',
        },
      ],
      order: [
        {
          from: 'haneul',
          text: `이제 지난 날짜들. 하나씩 trigger 하지 말고 백필: \`${A} dags backfill ${DAG_ID} -s ${BACKFILL[0]} -e ${BACKFILL[2]}\``,
        },
      ],
    },
    complete: [
      {
        from: 'haneul',
        text: 'Airflow 기초 끝! DAG 는 순서, ds 는 그날 치 데이터, 실패는 clear, 지난 날은 backfill. 그래서 작업은 다시 돌려도 같은 결과여야 해요.',
      },
    ],
  },
}
