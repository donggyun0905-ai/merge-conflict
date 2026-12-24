import { appsNamed, durationText, forgetApps, readCsvOutput } from '../spark/history'
import type { SparkAppLog, SparkJob } from '../spark/history'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 시니어 업무 (데이터 플랫폼, docs/GAPS_PLAN.md G-11b-2): the nightly settlement job joins a week of
 * orders with the merchants' daily fee rates. Broadcast is banned after a driver OOM, so it is a
 * sort-merge join, and one merchant has 60% of the orders: seven hot partitions. The joined result is
 * used by three actions and computed three times, AQE is off, and run.sh asks for 2 executors × 1 core
 * although the queue allows 32 cores. Tune it to under 30 seconds (the practice Spark's time model)
 * without broadcast and with the same numbers. Judged by the Spark event log and the output folders.
 */
export const JOB_DIR = `${HOME}/settle-job`
export const JOB_PY = `${JOB_DIR}/job.py`
export const RUN_SH = `${JOB_DIR}/run.sh`
export const ORDERS = `${JOB_DIR}/data/orders.csv`
export const FEES = `${JOB_DIR}/data/fees.csv`
export const OUT_MERCHANT = `${JOB_DIR}/out/by_merchant`
export const OUT_DAY = `${JOB_DIR}/out/by_day`
export const APP = 'settle-daily'
export const GOAL_MS = 30_000
export const QUEUE_CORES = 32
export const HOT = 'm001'
export const DAYS = ['2026-03-09', '2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13', '2026-03-14', '2026-03-15']
const MERCHANTS = 300
const ORDER_ROWS = 30_000

export function orderRows() {
  return Array.from({ length: ORDER_ROWS }, (_, i) => ({
    order_id: i + 1,
    merchant_id: i % 10 < 6 ? HOT : `m${String(2 + ((i * 7) % (MERCHANTS - 1))).padStart(3, '0')}`,
    day: DAYS[i % DAYS.length]!,
    amount: 1000 * (1 + (i % 37)),
  }))
}

const merchantId = (m: number) => `m${String(m).padStart(3, '0')}`
/** Fee rate of a merchant (the same every day of the week). */
export const feeRate = (m: number) => Math.round((0.01 + (m % 5) / 1000) * 1000) / 1000

export function feeRows() {
  const out: { merchant_id: string; day: string; fee_rate: number }[] = []
  for (let m = 1; m <= MERCHANTS; m++)
    for (const day of DAYS) out.push({ merchant_id: merchantId(m), day, fee_rate: feeRate(m) })
  return out
}

/** The fees per merchant and per day, in won (rounded), as the job writes them. */
export function expected() {
  const byMerchant = new Map<string, number>()
  const byDay = new Map<string, number>()
  for (const o of orderRows()) {
    const fee = o.amount * feeRate(Number(o.merchant_id.slice(1)))
    byMerchant.set(o.merchant_id, (byMerchant.get(o.merchant_id) ?? 0) + fee)
    byDay.set(o.day, (byDay.get(o.day) ?? 0) + fee)
  }
  const round = (m: Map<string, number>) => new Map([...m].map(([k, v]) => [k, Math.round(v)]))
  return { byMerchant: round(byMerchant), byDay: round(byDay) }
}

export const JOINED_LINE = `settled = orders.join(fees, ["merchant_id", "day"]).withColumn("fee", F.col("amount") * F.col("fee_rate"))`
export const CACHED_LINE = `settled = orders.join(fees, ["merchant_id", "day"]).withColumn("fee", F.col("amount") * F.col("fee_rate")).cache()`
export const AQE_LINE = 'spark.conf.set("spark.sql.adaptive.enabled", "true")'

const JOB_SRC = `"""가맹점 수수료 정산 (매일 02:00). 실행: bash run.sh"""
from pyspark.sql import SparkSession, functions as F

spark = SparkSession.builder.appName("${APP}").getOrCreate()
# 2025-11 드라이버 메모리 부족 장애 뒤로 broadcast 조인은 금지예요 (운영 규칙). 켜지 마세요.
spark.conf.set("spark.sql.autoBroadcastJoinThreshold", -1)

orders = spark.read.csv("data/orders.csv", header=True, inferSchema=True)
fees = spark.read.csv("data/fees.csv", header=True, inferSchema=True)

${JOINED_LINE}

print("정산 건수:", settled.count())
by_merchant = settled.groupBy("merchant_id").agg(F.sum("fee").alias("fee")).withColumn("fee", F.round("fee"))
by_merchant.coalesce(1).write.mode("overwrite").csv("out/by_merchant", header=True)
by_day = settled.groupBy("day").agg(F.sum("fee").alias("fee")).withColumn("fee", F.round("fee"))
by_day.coalesce(1).write.mode("overwrite").csv("out/by_day", header=True)
spark.stop()
`

export const RUN_SLOW = 'spark-submit --num-executors 2 --executor-cores 1 --executor-memory 4g job.py'
export const RUN_FAST = 'spark-submit --num-executors 8 --executor-cores 4 --executor-memory 4g job.py'

const RUN_SRC = `# 정산 잡 실행 (스케줄러가 매일 02:00 에 돌려요)
cd ~/settle-job
${RUN_SLOW}
`

const README = `# 정산 잡이 4분 걸려요 (윤성호)

02:00 에 시작해서 다음 배치 (02:05) 와 겹쳐요. 30초 안에 끝나게 해 주세요.

규칙
- broadcast 조인 금지 (job.py 맨 위 주석). autoBroadcastJoinThreshold 를 건드리지 마세요.
- 데이터 플랫폼 큐는 코어 ${QUEUE_CORES}개까지예요 (실행기 수 × 실행기 코어 ≤ ${QUEUE_CORES}).
- 결과 (out/by_merchant · out/by_day) 는 지금과 같아야 해요.

볼 것
1. bash run.sh 로 한 번 돌리고 Spark UI 에서 잡마다 시간 · 스테이지 보기
2. 같은 조인이 잡마다 다시 계산되나요? (cache)
3. 쏠린 태스크 · 200개 셔플 파티션 (spark.sql.adaptive.enabled)
4. 실행기 2개 × 코어 1개면 동시에 태스크 2개뿐이에요 (run.sh)
`

async function prepare(disk: Disk) {
  await disk.mkdirp(`${JOB_DIR}/data`)
  await disk.writeText(
    ORDERS,
    'order_id,merchant_id,day,amount\n' +
      orderRows()
        .map((o) => `${o.order_id},${o.merchant_id},${o.day},${o.amount}`)
        .join('\n') +
      '\n',
  )
  await disk.writeText(
    FEES,
    'merchant_id,day,fee_rate\n' +
      feeRows()
        .map((f) => `${f.merchant_id},${f.day},${f.fee_rate}`)
        .join('\n') +
      '\n',
  )
  await disk.writeText(JOB_PY, JOB_SRC)
  await disk.writeText(RUN_SH, RUN_SRC)
  await disk.writeText(`${JOB_DIR}/README.md`, README)
  for (const dir of [OUT_MERCHANT, OUT_DAY])
    if (await disk.isDir(dir)) {
      for (const f of await disk.pfs.readdir(dir)) await disk.pfs.unlink(`${dir}/${f}`)
      await disk.pfs.rmdir(dir)
    }
  await forgetApps(disk, [APP])
}

// ── what a run shows ─────────────────────────────────────────────────────────────────

const runs = (ws: Workspace) => appsNamed(ws.disk, APP)
const slots = (app: SparkAppLog) => (app.jobs[0]?.executors ?? 1) * (app.jobs[0]?.cores ?? 1)
export const totalMs = (app: SparkAppLog) => app.jobs.reduce((a, j) => a + (j.ms ?? 0), 0)
const stageNames = (j: SparkJob) => j.stages.map((s) => s.name)
const broadcasted = (app: SparkAppLog) =>
  app.jobs.some((j) => stageNames(j).some((n) => n.includes('BroadcastHashJoin')))
const cached = (app: SparkAppLog) =>
  app.jobs.some((j) => stageNames(j).some((n) => n.includes('InMemoryRelation'))) &&
  app.jobs.some((j) => stageNames(j)[0]?.startsWith('InMemoryTableScan'))
const skewSplit = (app: SparkAppLog) => app.jobs.some((j) => stageNames(j).some((n) => n.includes('AQE 쏠림 나누기')))
/** A whole run: the count and both writes. */
const whole = (app: SparkAppLog) => app.jobs.filter((j) => j.action.startsWith('write.')).length >= 2

/** Both output folders hold the expected numbers. */
async function sameNumbers(ws: Workspace) {
  const want = expected()
  const m = await readCsvOutput(ws.disk, OUT_MERCHANT)
  const d = await readCsvOutput(ws.disk, OUT_DAY)
  if (!m || !d) return false
  const ok = (rows: Record<string, string>[], key: string, map: Map<string, number>) =>
    rows.length === map.size && rows.every((r) => Math.abs(Number(r.fee) - (map.get(r[key] ?? '') ?? NaN)) <= 1)
  return ok(m.rows, 'merchant_id', want.byMerchant) && ok(d.rows, 'day', want.byDay)
}

const ranOnce = async (ws: Workspace) => (await runs(ws)).some(whole)
const usedCache = async (ws: Workspace) => (await runs(ws)).some((a) => whole(a) && cached(a) && !broadcasted(a))
const usedAqe = async (ws: Workspace) => (await runs(ws)).some((a) => whole(a) && skewSplit(a) && !broadcasted(a))
const moreSlots = async (ws: Workspace) =>
  (await runs(ws)).some((a) => whole(a) && slots(a) >= 16 && slots(a) <= QUEUE_CORES)

async function fastEnough(ws: Workspace) {
  const [last] = await runs(ws)
  if (!last || !whole(last) || broadcasted(last) || slots(last) > QUEUE_CORES) return false
  return totalMs(last) <= GOAL_MS && (await sameNumbers(ws))
}

const Q = 'bash run.sh'

export const sparkSlowJoin: MissionDef = {
  id: 'spark-slow-join',
  title: '정산 잡이 4분, 다음 배치와 겹친다',
  summary:
    '매일 밤 가맹점 수수료 정산 Spark 잡이 4분 걸려 다음 배치와 겹친다. ⟦broadcast 는 금지라 큰 조인이 셔플하고, 가맹점 하나가 주문의 60% 라 태스크가 쏠리고, 같은 조인을 액션마다 다시 계산하고, 실행기도 2개 × 1코어뿐이다. cache · AQE · 실행기 수로 30초¦broadcast 는 금지다. 어디서 시간이 가는지 찾아 30초⟧ 안에 끝내되 결과는 같아야 한다.',
  rank: '시니어',
  skill: 'Spark · Python',
  service: 'Dativus',
  from: 'angel',
  chapter: 'spark-jobs',
  names: ['~/settle-job/job.py', '~/settle-job/run.sh', '~/settle-job/out'],
  parSeconds: 720,
  parCommands: 10,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'measure',
      label: '지금 잡을 돌려 Spark UI 에서 시간 보기',
      hint: `\`cd ~/settle-job\` → \`cat README.md\` → \`${Q}\`. **Spark UI** 앱에서 ${APP} 의 잡 3개 시간을 봐요. 셋 다 조인 스테이지부터 다시 해요.`,
      check: ranOnce,
    },
    {
      id: 'cache',
      label: '⟦조인 결과를 한 번만 계산하기 (cache)¦같은 조인을 여러 번 계산하지 않게⟧',
      hint: `\`code job.py\` 에서 settled 줄 끝에 \`.cache()\` 를 붙이고 → \`${Q}\`. 둘째 · 셋째 잡의 첫 스테이지가 \`InMemoryTableScan\` 이 돼요.`,
      check: usedCache,
    },
    {
      id: 'aqe',
      label: '⟦AQE 로 쏠린 파티션 나누기 · 작은 파티션 합치기¦한 태스크만 오래 걸리고 나머지는 노는 것 풀기⟧',
      hint: `job.py 의 autoBroadcastJoinThreshold 줄 아래에 \`${AQE_LINE}\` (또는 run.sh 의 spark-submit 에 \`--conf spark.sql.adaptive.enabled=true\`) → \`${Q}\`. 조인 스테이지 이름에 \`AQE 쏠림 나누기\` 가 보여요.`,
      check: usedAqe,
      async stuck(ws) {
        const runsNow = await runs(ws)
        if (runsNow.some(broadcasted))
          return 'broadcast 조인이 보여요. 운영 규칙 위반이에요. autoBroadcastJoinThreshold 줄 (-1) 은 그대로 두고 AQE 로 쏠림을 나눠요.'
        return null
      },
    },
    {
      id: 'slots',
      label: `실행기 늘리기 (큐 한도 코어 ${QUEUE_CORES}개 안에서)`,
      hint: `\`code run.sh\` 에서 \`--num-executors 2 --executor-cores 1\` 을 \`--num-executors 8 --executor-cores 4\` 로 (실행기 × 코어 ≤ ${QUEUE_CORES}) → \`${Q}\`.`,
      check: moreSlots,
      async stuck(ws) {
        const [last] = await runs(ws)
        if (last && slots(last) > QUEUE_CORES)
          return `코어 ${slots(last)}개를 요청했어요. 큐 한도는 ${QUEUE_CORES}개라 실제로는 거절돼요. 실행기 수 × 코어를 ${QUEUE_CORES} 이하로 맞춰요.`
        return null
      },
    },
    {
      id: 'goal',
      label: `마지막 실행이 ${GOAL_MS / 1000}초 안, broadcast 없이, 결과는 같게`,
      hint: `cache · AQE · 실행기 셋을 다 켠 채로 \`${Q}\` → Spark UI 에서 잡 시간 합이 30초 아래인지, \`cat out/by_day/part-*\` 가 전과 같은지 봐요.`,
      check: fastEnough,
      async stuck(ws) {
        const [last] = await runs(ws)
        if (!last || !whole(last)) return null
        if (broadcasted(last)) return 'broadcast 조인은 금지예요. autoBroadcastJoinThreshold 를 -1 로 둬요.'
        if (totalMs(last) > GOAL_MS)
          return `마지막 실행이 ${durationText(totalMs(last))} 걸렸어요. cache · AQE · 실행기 수 중 빠진 게 있는지 봐요.`
        if (!(await sameNumbers(ws)))
          return '시간은 됐는데 결과가 전과 달라요. 조인 키 (merchant_id, day) 와 집계를 바꾸지 않았는지 봐요.'
        return null
      },
    },
  ],

  solution: [
    {
      title: '지금 얼마나',
      commands: ['cd ~/settle-job', 'cat README.md', 'cat run.sh', Q],
      text: '잡 3개가 모두 두 표를 읽고 셔플해서 조인부터 다시 한다. 조인 스테이지는 200개 태스크 중 일곱 개만 크다 (m001 의 하루치). 동시에 태스크 2개라 200개가 줄을 선다.',
    },
    {
      title: 'cache',
      edit: { file: JOB_PY, find: JOINED_LINE, replace: CACHED_LINE },
      text: '여러 액션이 같은 결과를 쓰면 처음 계산할 때 메모리에 둔다. 다 쓰면 unpersist() 로 풀어 준다.',
    },
    {
      title: 'cache 로 돌리기',
      commands: [Q],
      text: '둘째 · 셋째 잡은 InMemoryTableScan 에서 시작한다.',
    },
    {
      title: 'AQE',
      edit: {
        file: JOB_PY,
        find: 'spark.conf.set("spark.sql.autoBroadcastJoinThreshold", -1)\n',
        replace: `spark.conf.set("spark.sql.autoBroadcastJoinThreshold", -1)\n${AQE_LINE}\n`,
      },
      text: 'AQE 는 셔플이 끝난 뒤 실제 크기를 보고 작은 파티션을 합치고, 쏠린 조인 파티션을 쪼개 상대 쪽과 각각 조인한다. broadcast 없이 쏠림을 푼다.',
    },
    {
      title: 'AQE 로 돌리기',
      commands: [Q],
      text: '조인 스테이지에 AQE 쏠림 나누기, 집계 스테이지에 AQE 파티션 합치기.',
    },
    {
      title: '실행기',
      edit: { file: RUN_SH, find: RUN_SLOW, replace: RUN_FAST },
      text: '실행기 8개 × 코어 4개 = 동시에 태스크 32개, 큐 한도 안. 쪼갠 태스크가 동시에 돈다.',
    },
    {
      title: '마지막 실행',
      commands: [Q, 'cat out/by_day/part-*'],
      text: '잡 시간 합이 30초 아래, 결과는 같다. 순서가 중요하다: 실행기를 늘려도 태스크 하나가 크면 소용없고, 쏠림을 나눠도 슬롯이 2개면 줄을 선다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '성호 님이 정산 잡이 다음 배치랑 겹친대요. ~/settle-job/README.md 를 봐 주세요!',
      },
      {
        from: 'sungho',
        text: '02:00 정산이 4분이라 02:05 배치랑 겹쳐요. broadcast 는 장애 뒤로 금지라 그거 말고 방법을 찾아 주세요.',
      },
    ],
    steps: {
      measure: [{ from: 'sungho', text: '잡 세 개가 다 조인부터 다시 하네요. 같은 걸 세 번 계산하는 거죠?' }],
      aqe: [{ from: 'sungho', text: '쏠린 태스크가 잘게 나뉘었어요. 그런데 동시에 2개씩이라 아직 줄을 서요.' }],
      slots: [{ from: 'sungho', text: '큐 한도 안이죠? 좋아요. 셋 다 켠 채로 시간 재 봐요.' }],
    },
    complete: [
      { from: 'sungho', text: '30초 안! 결과도 같아요. 내일 밤부터 이걸로 돌릴게요.' },
      { from: 'angel', text: '하나씩 켜 보면서 Spark UI 로 확인한 게 좋았어요. 튜닝은 재고 바꾸고 다시 재는 거예요!' },
    ],
  },
}
