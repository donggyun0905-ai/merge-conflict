import { appsNamed, readCsvOutput, stageNames, stageStats } from '../spark/history'
import type { SparkAppLog } from '../spark/history'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * The nightly "clicks per user and plan" Spark job: auto broadcast was turned off years ago when
 * the users table was huge, so joining 10,000 clicks with 40 users is a sort-merge join that
 * shuffles both sides by user_id. One user has 40% of the clicks, so one task does most of the
 * work (the Spark UI shows it), and the 200 shuffle partitions leave dozens of tiny output files.
 * Fix: broadcast the small side (no shuffle, no skewed task) and write fewer files.
 */
export const JOB_DIR = `${HOME}/plan-job`
export const JOB_PY = `${JOB_DIR}/job.py`
export const JOB_MD = `${JOB_DIR}/job.md`
export const CLICKS = `${JOB_DIR}/data/clicks.csv`
export const USERS = `${JOB_DIR}/data/users.csv`
export const OUT = `${JOB_DIR}/out/plan_clicks`
export const APP = 'plan-clicks'
export const HOT = 7
export const MAX_FILES = 4

const PLANS = ['free', 'pro', 'team']
const planOf = (u: number) => PLANS[u % 3]!
const OTHERS = Array.from({ length: 40 }, (_, i) => i + 1).filter((u) => u !== HOT)

export function clickRows() {
  return Array.from({ length: 10000 }, (_, i) => ({
    event_id: i + 1,
    user_id: i % 5 < 2 ? HOT : OTHERS[(i * 7) % OTHERS.length]!,
    page: ['home', 'map', 'search', 'pay'][i % 4]!,
  }))
}

/** user → clicks. */
export function clicksPerUser(): Map<number, number> {
  const m = new Map<number, number>()
  for (const c of clickRows()) m.set(c.user_id, (m.get(c.user_id) ?? 0) + 1)
  return m
}

export const JOIN_LINE = 'joined = clicks.join(users, "user_id")'
export const BROADCAST_LINE = 'joined = clicks.join(F.broadcast(users), "user_id")'
export const WRITE_LINE = 'daily.write.mode("overwrite").csv("out/plan_clicks", header=True)'

const JOB_SRC = `"""요금제별 사용자 클릭 수 (매일 03:00). 실행: spark-submit job.py"""
from pyspark.sql import SparkSession, functions as F

spark = SparkSession.builder.appName("${APP}").getOrCreate()
# 2024-03 메모리 부족 장애 뒤로 자동 broadcast 를 꺼 뒀어요 (그때 users 는 2천만 줄이었어요)
spark.conf.set("spark.sql.autoBroadcastJoinThreshold", -1)

clicks = spark.read.csv("data/clicks.csv", header=True, inferSchema=True)
users = spark.read.csv("data/users.csv", header=True, inferSchema=True)

${JOIN_LINE}
daily = joined.groupBy("user_id", "plan").agg(F.count("*").alias("clicks"))

${WRITE_LINE}
spark.stop()
`

const JOB_DOC = `# 요금제별 클릭 집계 (매일 03:00, Spark)

입력: data/clicks.csv (event_id, user_id, page) · data/users.csv (user_id, plan)
출력: out/plan_clicks/ (user_id, plan, clicks)  ← 다음 단계(대시보드 적재)가 이 폴더를 읽어요

증상
- 태스크 대부분은 몇 초, 하나만 40분. 서버를 늘려도 그대로예요.
- 출력 폴더에 작은 파일이 수십 개. 적재 쪽이 "파일 목록 읽는 데만 한참" 이래요.
- users 는 작년에 B2B 계정만 남기면서 40줄이 됐어요.

할 일
1. 지금 잡을 한 번 돌리고 Spark UI 에서 오래 걸리는 스테이지 · 태스크 찾기
2. 큰 쪽(clicks)을 셔플하지 않는 조인으로 바꾸기. 결과는 같아야 해요
3. 출력 파일을 ${MAX_FILES}개 이하로
`

async function prepare(disk: Disk) {
  if (await disk.exists(JOB_MD)) return
  await disk.mkdirp(`${JOB_DIR}/data`)
  await disk.writeText(JOB_MD, JOB_DOC)
  await disk.writeText(JOB_PY, JOB_SRC)
  await disk.writeText(
    CLICKS,
    'event_id,user_id,page\n' +
      clickRows()
        .map((c) => `${c.event_id},${c.user_id},${c.page}`)
        .join('\n') +
      '\n',
  )
  await disk.writeText(
    USERS,
    'user_id,plan\n' +
      [HOT, ...OTHERS]
        .sort((a, b) => a - b)
        .map((u) => `${u},${planOf(u)}`)
        .join('\n') +
      '\n',
  )
}

/** A run that joined by shuffling both sides, with one task far bigger than the rest. */
const skewedJoin = (app: SparkAppLog) =>
  app.jobs.some((j) => j.stages.some((s) => s.name.includes('SortMergeJoin') && stageStats(s).skewed))

const broadcastRun = (app: SparkAppLog | undefined) =>
  !!app &&
  stageNames(app).some((n) => n.includes('BroadcastHashJoin')) &&
  !stageNames(app).some((n) => n.includes('SortMergeJoin'))

async function output(ws: Workspace) {
  const out = await readCsvOutput(ws.disk, OUT)
  if (!out) return null
  const want = clicksPerUser()
  const ok =
    out.rows.length === want.size &&
    out.rows.every((r) => want.get(Number(r.user_id)) === Number(r.clicks) && r.plan === planOf(Number(r.user_id)))
  return { ...out, ok }
}

const latest = async (ws: Workspace) => (await appsNamed(ws.disk, APP))[0]

async function broadcastOk(ws: Workspace) {
  return broadcastRun(await latest(ws)) && !!(await output(ws))?.ok
}

const S = 'spark-submit'

export const sparkJoin: MissionDef = {
  id: 'spark-broadcast-join',
  title: '조인 태스크 하나만 40분, 파일은 수십 개',
  summary:
    '요금제별 클릭 집계 Spark 잡에서 조인 태스크 하나만 오래 걸리고 출력 파일이 수십 개 생긴다. 예전에 꺼 둔 자동 broadcast 때문에 40줄짜리 users 와 조인하면서 큰 쪽을 셔플하고, 한 사용자에게 몰린 키가 한 태스크에 모인다. Spark UI 로 원인을 보고, broadcast 조인과 coalesce 로 고친다.',
  rank: '미들',
  skill: 'Spark · Python · 데이터 쏠림',
  service: 'Dativus',
  from: 'devil',
  chapter: 'spark-jobs',
  names: ['~/plan-job/job.py', '~/plan-job/out/plan_clicks'],
  parSeconds: 600,
  parCommands: 6,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'run',
      label: '지금 잡을 돌려 Spark UI 에서 쏠린 스테이지 보기',
      hint: `\`cd ~/plan-job\` → \`cat job.md\` → \`${S} job.py\`. 바탕화면 **Spark UI** 앱에서 ${APP} 를 고르면 SortMergeJoin 스테이지에 쏠림 표시가 보여요.`,
      check: async (ws) => (await appsNamed(ws.disk, APP)).some(skewedJoin),
    },
    {
      id: 'broadcast',
      label: 'users 를 broadcast 해서 셔플 없는 조인으로 (~/plan-job/job.py)',
      hint: `\`code job.py\` 에서 조인 줄을 \`${BROADCAST_LINE}\` 로 바꾸고 \`${S} job.py\`. 작은 표를 태스크마다 복사하니 clicks 는 제자리에서 조인돼요. autoBroadcast 를 끈 줄을 지워도 돼요 (users 가 10MB 보다 작으니 Spark 가 알아서 broadcast).`,
      check: broadcastOk,
      async stuck(ws) {
        const app = await latest(ws)
        if (!app || broadcastRun(app))
          return (await output(ws))?.ok === false
            ? '조인 결과가 원래와 달라요. 조인 키 (user_id) 와 how (inner) 는 그대로 둬요.'
            : null
        return '마지막 실행도 SortMergeJoin 이에요. `F.broadcast(users)` 로 감싸거나, autoBroadcastJoinThreshold 를 -1 로 끈 줄을 지워요.'
      },
    },
    {
      id: 'files',
      label: `출력 파일을 ${MAX_FILES}개 이하로 (~/plan-job/out/plan_clicks)`,
      hint: `쓰기 줄 앞에 \`daily.coalesce(1)\` 처럼 파티션을 줄여요: \`daily.coalesce(1).write.mode("overwrite").csv("out/plan_clicks", header=True)\`. 또는 \`spark.conf.set("spark.sql.shuffle.partitions", 4)\`. 그다음 \`${S} job.py\` · \`ls out/plan_clicks\`.`,
      check: async (ws) => {
        const out = await output(ws)
        return (await broadcastOk(ws)) && !!out?.ok && out.files <= MAX_FILES
      },
      async stuck(ws) {
        const out = await output(ws)
        if (!out?.ok || out.files <= MAX_FILES) return null
        return `out/plan_clicks 에 파일이 ${out.files}개예요. groupBy 뒤 파티션이 200개라 사용자가 흩어진 만큼 파일이 생겨요. 쓰기 전에 coalesce 로 모아요.`
      },
    },
  ],

  solution: [
    {
      title: '지금 잡 돌려 보기',
      commands: ['cd ~/plan-job', 'cat job.md', `${S} job.py`, 'ls out/plan_clicks'],
      text: 'Spark UI 에서 SortMergeJoin 스테이지의 태스크 하나가 4000줄 넘게, 나머지는 150줄 안팎이다. 같은 user_id 는 같은 태스크로 가니 user 7 의 클릭이 한 태스크에 모인다. 출력 파일도 수십 개.',
    },
    {
      title: 'broadcast 조인',
      edit: { file: JOB_PY, find: JOIN_LINE, replace: BROADCAST_LINE },
      text: '40줄은 태스크마다 복사해도 싸다. clicks 는 셔플 없이 제자리에서 조인되고, 몰린 키도 문제가 안 된다.',
    },
    {
      title: '다시 돌리기',
      commands: [`${S} job.py`],
      text: 'SortMergeJoin 이 BroadcastHashJoin 으로 바뀌고 Exchange 하나가 사라졌다. groupBy 셔플은 남지만, 태스크마다 먼저 부분 집계를 해서 몰린 키도 한 줄씩만 보낸다.',
    },
    {
      title: '파일 수 줄이기',
      edit: { file: JOB_PY, find: WRITE_LINE, replace: WRITE_LINE.replace('daily.write', 'daily.coalesce(1).write') },
      text: '결과는 40줄이라 파일 하나면 충분하다. 데이터가 크면 coalesce 수를 파일 하나가 수백 MB 쯤 되게 정한다.',
    },
    {
      title: '마지막 실행',
      commands: [`${S} job.py`, 'ls out/plan_clicks'],
      text: 'part 파일 하나와 _SUCCESS. 서버를 늘리지 않고 설정 한 줄과 조인 방식으로 고쳤다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '요금제별 클릭 집계가 또 아침에 끝났다. 태스크 하나만 40분, 파일은 수십 개. Spark 로 돌린다면서 왜 느려? ~/plan-job/job.md',
        prompt: 'd-spark-join',
      },
      {
        from: 'jiyoon',
        text: 'Spark UI 부터 봐요! 스테이지마다 태스크 크기가 나와요. 하나만 크면 쏠림, 조인 스테이지면 조인 방식부터 의심해요.',
      },
    ],
    steps: {
      run: [
        {
          from: 'jiyoon',
          text: '보이죠? SortMergeJoin 이 양쪽을 다 셔플해요. 그런데 users 가 40줄이면 셔플할 필요가 있을까요?',
        },
      ],
      broadcast: [{ from: 'devil', text: '조인 스테이지가 아예 없어졌네. 파일 수십 개는 아직이다.' }],
    },
    complete: [
      { from: 'devil', text: '40분이 1분이 됐다. 2년 전에 꺼 둔 설정 한 줄이 범인이었군.' },
      {
        from: 'jiyoon',
        text: '설정을 끌 때는 이유를 주석으로 남기고, 데이터가 바뀌면 다시 봐요. 작은 표는 broadcast, 파일은 적당히!',
      },
    ],
    prompts: {
      'd-spark-join': [
        {
          text: 'Spark UI 에서 어느 스테이지가 오래 걸리는지부터 보겠습니다.',
          effects: { devil: 4 },
          reactions: [{ from: 'devil', text: '그래. 짐작 말고 숫자로.' }],
        },
        {
          text: '익스큐터를 두 배로 늘려 볼까요?',
          effects: { devil: -2 },
          reactions: [{ from: 'devil', text: '태스크 하나가 40분이다. 서버를 늘려도 그 하나는 한 서버에서 돈다.' }],
        },
      ],
    },
  },
}
