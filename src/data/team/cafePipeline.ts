import { DAGS_DIR } from '../../airflow/state'
import { withKafka } from '../../kafka/engine'
import { HOME } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import { removeTree, standupStep } from './common'
import type { TeamBranch, TeamCard, TeamCheck, TeamProject, TeamRole, TeamStep } from './types'

/**
 * The fourth team project (TP-6, from 시니어): a data pipeline for the company cafe. Three roles,
 * each on one tool the player met in the big-data courses: 수집 (Kafka: orders into a topic, a
 * consumer group writes them to the lake), 처리 (Spark: totals per menu), 스케줄 (Airflow: the
 * daily DAG that checks the Spark output and publishes the report). The player picks one; the
 * other two are done by coworkers, and at the end the whole pipeline runs on main.
 */
export const REPO = 'cafe-pipeline'
const DIR = `~/team/${REPO}`
const FOLDER = `${HOME}/team/${REPO}`
export const TOPIC = 'cafe-orders'
export const GROUP = 'cafe-loader'
const BS = '--bootstrap-server localhost:9092'
export const DAG_ID = 'cafe_daily'
export const DAY = '2026-03-06'
const REPORT = `/srv/cafe/report_${DAY}.csv`

const ORDERS: [string, string, number][] = [
  ['u1', '아메리카노', 3000],
  ['u2', '라떼', 4000],
  ['u3', '아메리카노', 3000],
  ['u1', '모카', 4500],
  ['u4', '라떼', 4000],
  ['u2', '아메리카노', 3000],
  ['u5', '녹차', 3500],
  ['u3', '라떼', 4000],
]
const ORDERS_TXT = ORDERS.map(([u, m, p]) => `${u}:${m},${p}\n`).join('')
const SAMPLE: [string, number][] = [
  ['아메리카노', 3000],
  ['아메리카노', 3000],
  ['라떼', 4000],
]
const SAMPLE_CSV = 'menu,price\n' + SAMPLE.map(([m, p]) => `${m},${p}\n`).join('')

function totals(rows: [string, number][]) {
  const m: Record<string, string> = {}
  for (const [menu, price] of rows) m[menu] = String(Number(m[menu] ?? 0) + price)
  return m
}
const ALL = totals(ORDERS.map(([, m, p]) => [m, p]))
export const REPORT_LINES = [
  'menu,total',
  ...Object.entries(ALL)
    .sort((a, b) => Number(b[1]) - Number(a[1]) || a[0].localeCompare(b[0]))
    .map(([m, t]) => `${m},${t}`),
]

const SPEC = `# 사내 카페 주문 집계 파이프라인 (팀 프로젝트 4)

대표님 지시: "카페 주문이 하루에 몇 잔인지, 무엇이 잘 팔리는지 매일 아침 보고 싶어요."

## 흐름
주문 (orders.txt) → Kafka 토픽 ${TOPIC} → 레이크 lake/orders.csv → Spark 집계 out/by_menu → Airflow DAG ${DAG_ID} → ${REPORT.replace(DAY, '<날짜>')}

## 카드
- P-1 수집 (collect.sh) · Kafka: 토픽 (파티션 3) 에 주문을 넣고, 그룹 ${GROUP} 으로 읽어 레이크에 저장
- P-2 처리 (job.py) · Spark: 메뉴별 매출 합계 total 과 잔 수 orders, 결과는 파일 하나 (coalesce(1))
- P-3 스케줄 (dags/${DAG_ID}.py) · Airflow: 매일 (@daily) spark (job.py) → check → load

## 무엇이 언제 도나
- 수집 (collect.sh) 은 주문이 들어올 때마다 Kafka 를 읽어 레이크에 쌓는 쪽이에요. 하루 한 번이 아니라 늘 돌아요.
- 처리 · 보고서는 Airflow 가 매일 해요. DAG 가 job.py 를 돌리고 (spark), 결과를 확인하고 (check), 보고서를 내요 (load).

## 팀 규칙
- 데이터 (lake/ · out/) 는 저장소에 넣지 않아요 (.gitignore). 로컬에서는 sample/orders.csv 로 시험해요.
- 머지 전에 최신 main 을 받아 (git merge main) 다시 push 해요.
- 모든 카드가 모이면 main 에서 bash pipeline.sh 로 처음부터 끝까지 돌려요.
`

// ── P-1 수집 (Kafka) ──
const COLLECT_HEAD = `# P-1 · 수집. 프로젝트 폴더에서: bash collect.sh
kafka-topics.sh ${BS} --create --if-not-exists --topic ${TOPIC} --partitions 3 --replication-factor 1
`
const PRODUCE_TODO = '# TODO: orders.txt 의 주문을 토픽에 넣기 (키:값 이라 parse.key=true · key.separator=:)\n'
const PRODUCE = `cat orders.txt | kafka-console-producer.sh ${BS} --topic ${TOPIC} --property parse.key=true --property key.separator=:\n`
const LAKE_HEAD = 'mkdir -p lake\necho "menu,price" > lake/orders.csv\n'
const CONSUME_TODO = `# TODO: 그룹 ${GROUP} 으로 처음부터 읽어 lake/orders.csv 에 덧붙이기 (>>)\n`
const CONSUME = `kafka-console-consumer.sh ${BS} --topic ${TOPIC} --group ${GROUP} --from-beginning >> lake/orders.csv\n`
const COLLECT = COLLECT_HEAD + PRODUCE_TODO + LAKE_HEAD + CONSUME_TODO
const COLLECT_DONE = COLLECT_HEAD + PRODUCE + LAKE_HEAD + CONSUME

// ── P-2 처리 (Spark) ──
const JOB_TODO = 'by_menu = orders  # TODO: 메뉴별 total (합계) · orders (잔 수)'
const JOB_DONE = 'by_menu = orders.groupBy("menu").agg(F.sum("price").alias("total"), F.count("*").alias("orders"))'
const WRITE_TODO = 'by_menu.write.mode("overwrite").csv("out/by_menu", header=True)  # TODO: 파일 하나로'
const WRITE_DONE = 'by_menu.coalesce(1).write.mode("overwrite").csv("out/by_menu", header=True)'
const job = (agg: string, write: string) => `"""P-2 · 처리. 실행: spark-submit job.py (lake/orders.csv → out/by_menu)"""
from pyspark.sql import SparkSession, functions as F

spark = SparkSession.builder.appName("cafe-by-menu").getOrCreate()
orders = spark.read.csv("lake/orders.csv", header=True, inferSchema=True)

${agg}

${write}
spark.stop()
`
const JOB = job(JOB_TODO, WRITE_TODO)
const JOB_DONE_SRC = job(JOB_DONE, WRITE_DONE)

// ── P-3 스케줄 (Airflow) ──
const ORDER_TODO = '    # TODO: spark 가 끝나야 check, check 가 끝나야 load (>>)'
const ORDER_DONE = '    spark_task >> check_task >> load_task'
const SCHEDULE_TODO = 'schedule=None,  # TODO: 매일'
const SCHEDULE_DONE = 'schedule="@daily",'
const dag = (
  schedule: string,
  order: string,
) => `"""P-3 · 스케줄. 매일 Spark 를 돌리고, 결과를 확인하고, 보고서를 내요. 배포: bash deploy_dag.sh"""
import csv
import glob
import os
import runpy
from datetime import datetime

from airflow import DAG
from airflow.operators.python import PythonOperator

BASE = "${FOLDER}"


def spark(ds):
    # spark-submit job.py 와 같아요: 프로젝트 폴더에서 P-2 의 job.py 를 실행 (lake/orders.csv → out/by_menu)
    os.chdir(BASE)
    runpy.run_path("job.py", run_name="__main__")


def check(ds):
    files = glob.glob(f"{BASE}/out/by_menu/part-*.csv")
    assert files, "Spark 결과 (out/by_menu) 가 없어요"


def load(ds):
    files = glob.glob(f"{BASE}/out/by_menu/part-*.csv")
    rows = list(csv.DictReader(open(files[0], encoding="utf-8")))
    os.makedirs("/srv/cafe", exist_ok=True)
    with open(f"/srv/cafe/report_{ds}.csv", "w") as f:
        f.write("menu,total\\n")
        for r in sorted(rows, key=lambda r: (-int(r["total"]), r["menu"])):
            f.write(f"{r['menu']},{r['total']}\\n")


with DAG("${DAG_ID}", start_date=datetime(2026, 3, 1), ${schedule} catchup=False) as dag:
    spark_task = PythonOperator(task_id="spark", python_callable=spark)
    check_task = PythonOperator(task_id="check", python_callable=check)
    load_task = PythonOperator(task_id="load", python_callable=load)
${order}
`
const DAG = dag(SCHEDULE_TODO, ORDER_TODO)
const DAG_DONE = dag(SCHEDULE_DONE, ORDER_DONE)
const DEPLOY_DAG = `# DAG 배포: 저장소의 dags/ 를 Airflow 가 읽는 폴더로\nmkdir -p ~/airflow/dags\ncp dags/${DAG_ID}.py ~/airflow/dags/${DAG_ID}.py\nairflow dags list\n`

const PIPELINE = `# 처음부터 끝까지 (main 에서): bash pipeline.sh
bash collect.sh
# 처리 (spark) 와 보고서 (load) 는 Airflow 가 해요. 오늘은 손으로 한 번 실행, 내일부터는 @daily
bash deploy_dag.sh
airflow dags trigger ${DAG_ID} -e ${DAY}
cat ${REPORT}
`

// ── cards and roles ──

interface CardWork {
  card: TeamCard
  by: TeamCard['owner'] & string
  done: Record<string, string>
  work: TeamStep[]
  add: string[]
  committed: (b: string) => TeamCheck[]
}

const card = (id: string, title: string, role: string, branch: string, pr: number): TeamCard => ({
  id,
  title,
  role,
  owner: null,
  state: 'doing',
  branch,
  pr,
})

const WORK: CardWork[] = [
  {
    card: card('P-1', '수집 (collect.sh)', 'Kafka', 'feature/P-1-collect', 41),
    by: 'jiyoon',
    done: { 'collect.sh': COLLECT_DONE },
    work: [
      {
        label: `collect.sh 의 TODO 두 곳 (넣기 · 읽기) 을 채우고 bash collect.sh 로 토픽 → 레이크`,
        hint: `code collect.sh → ${PRODUCE.trim()} → ${CONSUME.trim()} → bash collect.sh → cat lake/orders.csv → kafka-consumer-groups.sh ${BS} --describe --group ${GROUP} (LAG 0)`,
        gui: `코드 앱에서 collect.sh 저장 → 터미널 앱에서 bash collect.sh → 바탕화면 Kafka 앱에서 ${TOPIC} 토픽 · ${GROUP} 그룹 보기`,
        teach:
          '수집 담당은 데이터가 들어오는 입구를 만들어요. 주문은 먼저 Kafka 토픽에 쌓이고, 컨슈머 그룹이 읽어 레이크 (파일) 에 저장해요. 그룹으로 읽으면 어디까지 읽었는지 (offset) 가 남아서, 다시 돌려도 같은 주문을 두 번 저장하지 않아요.',
        check: [
          { stream: { topic: TOPIC, partitions: 3, min: ORDERS.length, group: GROUP } },
          { file: 'lake/orders.csv', contains: 'menu,price\n' },
          { lines: { file: 'lake/orders.csv', equals: ['menu,price', ...ORDERS.map(([, m, p]) => `${m},${p}`)] } },
        ],
        solve: [
          { edit: { file: 'collect.sh', find: PRODUCE_TODO, replace: PRODUCE } },
          { edit: { file: 'collect.sh', find: CONSUME_TODO, replace: CONSUME } },
          { sh: 'bash collect.sh' },
          { sh: `kafka-consumer-groups.sh ${BS} --describe --group ${GROUP}` },
        ],
      },
    ],
    add: ['collect.sh'],
    committed: (b) => [{ gitHas: { ref: b, file: 'collect.sh', lacks: ['# TODO'], contains: [`--group ${GROUP}`] } }],
  },
  {
    card: card('P-2', '처리 (job.py)', 'Spark', 'feature/P-2-job', 42),
    by: 'haneul',
    done: { 'job.py': JOB_DONE_SRC },
    work: [
      {
        label: 'job.py 의 TODO 두 곳 (groupBy · coalesce) 을 채워 샘플 데이터로 spark-submit',
        hint: `mkdir -p lake → cp sample/orders.csv lake/orders.csv (로컬 시험용) → code job.py → ${JOB_DONE} · ${WRITE_DONE} → spark-submit job.py → ls out/by_menu (part 파일 하나)`,
        gui: '코드 앱에서 job.py 저장 → 터미널 앱에서 spark-submit job.py → 바탕화면 Spark UI 앱에서 잡 · 스테이지 보기',
        teach:
          '처리 담당은 쌓인 데이터를 쓸모 있는 숫자로 바꿔요. 아직 수집 카드가 머지되지 않았으니 sample/ 의 작은 데이터로 먼저 돌려 봐요. 회사에서도 운영 데이터 대신 샘플로 개발하고, 진짜 데이터는 파이프라인이 넣어요. 결과는 다음 단계가 읽기 쉽게 파일 하나로 써요.',
        check: [{ sparkOut: { dir: 'out/by_menu', key: 'menu', value: 'total', equals: totals(SAMPLE), files: 1 } }],
        solve: [
          { sh: 'mkdir -p lake' },
          { sh: 'cp sample/orders.csv lake/orders.csv' },
          { edit: { file: 'job.py', find: JOB_TODO, replace: JOB_DONE } },
          { edit: { file: 'job.py', find: WRITE_TODO, replace: WRITE_DONE } },
          { sh: 'spark-submit job.py' },
          { sh: 'ls out/by_menu' },
        ],
      },
    ],
    add: ['job.py'],
    committed: (b) => [{ gitHas: { ref: b, file: 'job.py', lacks: ['# TODO'], contains: ['coalesce(1)'] } }],
  },
  {
    card: card('P-3', `스케줄 (dags/${DAG_ID}.py)`, 'Airflow', 'feature/P-3-dag', 43),
    by: 'taesik',
    done: { [`dags/${DAG_ID}.py`]: DAG_DONE },
    work: [
      {
        label: `dags/${DAG_ID}.py 의 TODO (매일 · spark >> check >> load) 를 채우고 bash deploy_dag.sh 로 Airflow 에 올리기`,
        hint: `code dags/${DAG_ID}.py → ${SCHEDULE_DONE} 와 ${ORDER_DONE.trim()} → bash deploy_dag.sh (airflow dags list 에 ${DAG_ID} · @daily)`,
        gui: `코드 앱에서 dags/${DAG_ID}.py 저장 → 터미널 앱에서 bash deploy_dag.sh → 바탕화면 Airflow 앱에서 그래프 (spark → check → load) 보기`,
        teach:
          '스케줄 담당은 사람이 매일 손으로 돌리지 않게 해요. DAG 는 작업 (task) 과 순서 (>>) 의 그림이에요. spark 가 그날 레이크로 job.py 를 돌리고, check 가 결과가 있는지 보고, 있을 때만 load 가 보고서를 내요. 파일에 적은 순서가 아니라 >> 가 실행 순서예요.',
        check: [
          {
            dag: {
              id: DAG_ID,
              edges: [
                ['spark', 'check'],
                ['check', 'load'],
              ],
            },
          },
          { path: { file: `${DAGS_DIR}/${DAG_ID}.py`, contains: '"@daily"' } },
        ],
        solve: [
          { edit: { file: `dags/${DAG_ID}.py`, find: SCHEDULE_TODO, replace: SCHEDULE_DONE } },
          { edit: { file: `dags/${DAG_ID}.py`, find: ORDER_TODO, replace: ORDER_DONE } },
          { sh: 'bash deploy_dag.sh' },
        ],
      },
    ],
    add: [`dags/${DAG_ID}.py`],
    committed: (b) => [
      { gitHas: { ref: b, file: `dags/${DAG_ID}.py`, lacks: ['# TODO'], contains: [ORDER_DONE.trim()] } },
    ],
  },
]

const branchOf = (w: CardWork): TeamBranch => ({
  card: w.card.id,
  by: w.by,
  commits: [{ message: `feat: ${w.card.id} ${w.card.title}`, files: w.done }],
})

function roleSteps(mine: CardWork): TeamStep[] {
  const [first, second] = WORK.filter((w) => w !== mine) as [CardWork, CardWork]
  const b = mine.card.branch
  const id = mine.card.id
  return [
    {
      label: `요구사항을 읽고, 팀 보드에서 내 카드 ${id} 가져오기`,
      hint: `cd ${DIR} → cat SPEC.md → board → board take ${id}`,
      gui: `팀 보드 앱 → ${id} 카드의 "내가 할게요"`,
      teach: `이번엔 데이터 파이프라인이에요. 한 사람이 만든 결과를 다음 사람이 읽어요: 수집 → 처리 → 스케줄. 내 카드는 ${mine.card.role} 자리예요. SPEC 의 흐름에서 내 앞과 뒤가 누구인지 먼저 봐요.`,
      check: [{ card: { id, owner: 'me', state: 'doing' } }],
      solve: [{ sh: 'cat SPEC.md' }, { sh: `board take ${id}` }],
    },
    standupStep(id),
    {
      label: `카드 브랜치 ${b} 만들기`,
      hint: `git switch -c ${b}`,
      gui: `소스 제어 앱 → 저장소 탭에서 ${DIR} 열기 → 브랜치 탭 → ${b} 만들고 이동`,
      teach:
        '늘 그렇듯 main 이 아니라 카드 브랜치에서 일해요. 데이터 파일 (lake/ · out/) 은 .gitignore 에 있어서 커밋에 안 들어가요.',
      check: [{ gitRef: { ref: b } }],
      solve: [{ sh: `git switch -c ${b}` }],
    },
    ...mine.work,
    {
      label: '내 코드만 커밋 (데이터 파일은 빼고), feat: 로',
      hint: `git status (lake/ · out/ 은 안 보여요) → git add ${mine.add.join(' ')} → git commit -m "feat: ${id} …"`,
      gui: '소스 제어 앱 변경 사항 탭 → 코드 파일만 스테이징 → feat: 메시지로 커밋',
      teach:
        '코드는 저장소에, 데이터는 레이크에. 데이터를 저장소에 넣으면 저장소가 금방 무거워지고, 개인 정보가 섞여 들어갈 수도 있어요.',
      check: [...mine.committed(b), { gitRef: { ref: b, contains: 'feat' } }],
      solve: [
        { sh: 'git status' },
        { sh: `git add ${mine.add.join(' ')}` },
        { sh: `git commit -m "feat: ${id} ${mine.card.title}"` },
      ],
      then: [
        { merge: { card: first.card.id } },
        {
          say: { from: first.by, text: `${first.card.id} (${first.card.role}) 머지했어요. main 이 앞서 있을 거예요.` },
        },
      ],
    },
    {
      label: 'push 하고 PR 열기',
      hint: `git push origin ${b} → board pr ${id}`,
      gui: '소스 제어 앱 브랜치 탭 "push" → 팀 보드 앱 "PR 열기"',
      teach: 'push 하고 PR 을 열어요. 보드가 "main 보다 뒤처져 있어요" 라고 하면 다음 단계에서 최신 main 을 받아요.',
      check: [{ pushed: { branch: b } }, { card: { id, state: 'review' } }],
      solve: [{ sh: `git push origin ${b}` }, { sh: `board pr ${id}` }],
    },
    {
      label: '최신 main 을 받아 (git merge main) 다시 push',
      hint: `git merge main (다른 파일이라 충돌 없이 합쳐져요) → git log --oneline → git push origin ${b}`,
      gui: '소스 제어 앱 브랜치 탭 → main "합치기" → "push"',
      teach: `${first.card.id} 가 먼저 들어가서 main 이 바뀌었어요. 다른 파일이라 충돌은 없지만, 머지 전에 최신 main 을 받아 같이 돌아가는지 보는 게 팀 규칙이에요.`,
      check: [{ upToDate: { branch: b } }, { pushed: { branch: b } }],
      solve: [{ sh: 'git merge main' }, { sh: `git push origin ${b}` }],
    },
    {
      label: '리뷰 승인을 받고 PR 머지',
      hint: `board merge ${id}`,
      gui: `팀 보드 앱 ${id} 카드 → "머지"`,
      teach: '승인과 최신 push 가 있으면 머지돼요.',
      check: [{ card: { id, state: 'done' } }],
      solve: [{ sh: `board merge ${id}` }],
      then: [
        { merge: { card: second.card.id } },
        {
          say: {
            from: 'angel',
            text: `${second.card.id} 도 머지됐어요. 세 카드가 main 에 모였으니 파이프라인을 처음부터 끝까지 돌려 봐요.`,
          },
        },
      ],
    },
    {
      label: `main 에서 bash pipeline.sh 로 수집하고 DAG (처리 → 보고서) 를 돌려 ${DAY} 보고서 만들기`,
      hint: `git switch main → cat pipeline.sh → bash pipeline.sh → cat ${REPORT} → airflow dags list`,
      gui: '소스 제어 앱 → main 이동 → 터미널 앱에서 bash pipeline.sh → Airflow 앱에서 실행 기록 보기',
      teach:
        '각자 만든 조각을 이어 붙이는 날이에요. 내 카드만 잘 돌아도, 앞사람의 결과 모양 (열 이름 · 파일 위치) 이 내 기대와 다르면 파이프라인은 멈춰요. 이번엔 진짜 주문 데이터 (orders.txt) 가 토픽부터 흘러가요.',
      check: [
        { dagRun: { id: DAG_ID, date: DAY } },
        { path: { file: REPORT, contains: REPORT_LINES.join('\n') + '\n' } },
      ],
      solve: [{ sh: 'git switch main' }, { sh: 'bash pipeline.sh' }],
    },
    {
      label: '대표님 앞에서 데모 (질문 3개)',
      hint: '포털의 팀 프로젝트 카드 → "데모 시작"',
      gui: '포털의 팀 프로젝트 카드 → "데모 시작"',
      teach: '데모예요. 숫자가 어디서 와서 어디로 가는지 설명할 수 있으면 돼요.',
      check: [{ demo: true }],
      solve: [{ demo: true }],
    },
  ]
}

const roles: TeamRole[] = WORK.map((mine) => ({
  card: mine.card.id,
  name: mine.card.role,
  helper: mine.by,
  steps: roleSteps(mine),
  branches: WORK.filter((w) => w !== mine).map(branchOf),
  cards: WORK.map((w) => ({ ...w.card, owner: w === mine ? null : w.by, state: w === mine ? 'todo' : 'doing' })),
}))

/** Laying out again: the topic and group, the deployed DAG and the report go. */
async function reset(ws: Workspace) {
  await withKafka(ws.disk, (k) => {
    if (k.d.groups[GROUP]) k.deleteGroup(GROUP)
    if (k.d.topics[TOPIC]) k.deleteTopic(TOPIC)
  })
  await removeTree(ws.disk, `${DAGS_DIR}/${DAG_ID}.py`)
  await removeTree(ws.disk, '/srv/cafe')
}

const base = roles[1]!
export const cafePipeline: TeamProject = {
  id: 'cafe-pipeline',
  title: '사내 카페 주문 집계 파이프라인',
  rank: 'senior',
  from: 'ceo',
  mentor: 'angel',
  edu: false,
  brief:
    '카페 주문이 하루에 몇 잔인지, 무엇이 잘 팔리는지 매일 아침 보고 싶어요. 역할을 골라요: 수집 (Kafka) · 처리 (Spark) · 스케줄 (Airflow). 나머지는 서지윤 · 김하늘 · 오태식 님이 맡아요.',
  repo: REPO,
  files: {
    'SPEC.md': SPEC,
    'README.md': `# cafe-pipeline\n\n사내 카페 주문 집계. 요구사항은 SPEC.md, 전체 실행은 bash pipeline.sh.\n`,
    'orders.txt': ORDERS_TXT,
    'sample/orders.csv': SAMPLE_CSV,
    'collect.sh': COLLECT,
    'job.py': JOB,
    [`dags/${DAG_ID}.py`]: DAG,
    'deploy_dag.sh': DEPLOY_DAG,
    'pipeline.sh': PIPELINE,
    '.gitignore': 'lake/\nout/\n__pycache__/\n',
  },
  reset,
  cards: base.cards,
  branches: base.branches,
  mine: base.card,
  steps: base.steps,
  roles,
  demo: [
    {
      q: '왜 주문을 바로 파일에 쓰지 않고 Kafka 토픽을 거쳤죠?',
      options: [
        '주문이 몰려도 토픽에 쌓아 두고, 읽는 쪽은 자기 속도로 읽을 수 있어서요 (어디까지 읽었는지 offset 이 남아요)',
        'Kafka 가 파일보다 항상 빨라서요',
        '파일은 회사에서 쓰면 안 돼서요',
      ],
      answer: 0,
      why: '토픽은 넣는 쪽과 읽는 쪽 사이의 완충지대예요. 그룹 offset 덕에 다시 돌려도 같은 주문을 두 번 처리하지 않아요.',
    },
    {
      q: 'lake/ 와 out/ 을 저장소에 넣지 않은 이유는요?',
      options: [
        '용량이 아까워서요',
        '데이터는 매일 바뀌고 커지며 개인 정보가 섞일 수 있어서, 저장소에는 코드만 둬요',
        'Git 이 CSV 를 못 읽어서요',
      ],
      answer: 1,
      why: '코드는 저장소, 데이터는 레이크 · 창고. 로컬 개발은 sample/ 같은 작은 샘플로 해요.',
    },
    {
      q: '내일 아침에도 보고서가 나오려면 무엇이 필요하죠?',
      options: [
        '누군가 매일 아침 bash pipeline.sh 를 친다',
        '대표님이 직접 Spark UI 를 본다',
        '수집은 늘 레이크에 쌓고, DAG 를 @daily 로 두어 날짜 (ds) 마다 spark → check → load 가 그날 돌게 한다',
      ],
      answer: 2,
      why: '스케줄러가 날짜마다 같은 DAG 를 돌려요. 이 DAG 는 Spark 부터 보고서까지 해요. 빠진 날은 backfill 로 채워요.',
    },
  ],
  prize: 2_500_000,
  done: '내일 아침부터 카페 앞 화면에 어제 순위를 띄울게요. 각자 다른 도구를 맡았는데 한 줄로 이어졌네요. 다음엔 실시간으로도 볼 수 있을까요?',
}
