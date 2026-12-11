import { appsNamed, forgetApps, readCsvOutput } from '../../spark/history'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · Spark (미들, before `spark-broadcast-join`): run a first PySpark app with spark-submit
 * (a session, a lazy read, an action), group by city and write a folder of part files (a shuffle,
 * one file per partition), then write one file with coalesce(1). Judged by the event log the small
 * Spark writes (python/pysparkShim.ts) and the files in the output folder, so the terminal and the
 * Python app's notebook both count.
 */
export const EDU_SPARK_DIR = `${HOME}/edu-spark`
export const ORDERS = `${EDU_SPARK_DIR}/orders.csv`
export const FIRST_PY = `${EDU_SPARK_DIR}/first.py`
export const BY_CITY_PY = `${EDU_SPARK_DIR}/by_city.py`
export const BY_CITY = `${EDU_SPARK_DIR}/by_city`
const APPS = ['edu-first', 'edu-by-city']

export const CITIES = ['서울', '부산', '대구', '인천', '광주', '대전']

export function orderRows() {
  return Array.from({ length: 2400 }, (_, i) => ({
    order_id: i + 1,
    city: CITIES[(i * 7 + Math.floor(i / 11)) % CITIES.length]!,
    amount: 1000 * (1 + ((i * 13) % 20)),
  }))
}

/** city → [total, orders]. */
export function cityTotals(): Map<string, [number, number]> {
  const m = new Map<string, [number, number]>()
  for (const o of orderRows()) {
    const [t, n] = m.get(o.city) ?? [0, 0]
    m.set(o.city, [t + o.amount, n + 1])
  }
  return m
}

const FIRST_SRC = `"""첫 Spark 앱. 실행: spark-submit first.py"""
from pyspark.sql import SparkSession

spark = SparkSession.builder.appName("edu-first").getOrCreate()

# 변환: 아직 아무것도 계산하지 않아요 (무엇을 할지 계획만 세워요)
orders = spark.read.csv("orders.csv", header=True, inferSchema=True)
orders.printSchema()

# 액션: 여기서 잡(job)이 돌아요. Spark UI 앱에 잡이 하나씩 생겨요
print("주문 수:", orders.count())
print("파티션 수:", orders.rdd.getNumPartitions())
orders.show(5)
spark.stop()
`

export const BY_CITY_TODO = 'by_city = orders  # TODO'
export const BY_CITY_DONE =
  'by_city = orders.groupBy("city").agg(F.sum("amount").alias("total"), F.count("*").alias("orders"))'

const BY_CITY_SRC = `"""도시별 매출. 실행: spark-submit by_city.py"""
from pyspark.sql import SparkSession, functions as F

spark = SparkSession.builder.appName("edu-by-city").getOrCreate()
orders = spark.read.csv("orders.csv", header=True, inferSchema=True)

# 도시(city)별로 묶어 매출 합계 total 과 주문 수 orders 를 구해요
${BY_CITY_TODO}

by_city.write.mode("overwrite").csv("by_city", header=True)
spark.stop()
`

async function prepare(disk: Disk) {
  await disk.mkdirp(EDU_SPARK_DIR)
  await disk.writeText(
    ORDERS,
    'order_id,city,amount\n' +
      orderRows()
        .map((o) => `${o.order_id},${o.city},${o.amount}`)
        .join('\n') +
      '\n',
  )
  await disk.writeText(FIRST_PY, FIRST_SRC)
  await disk.writeText(BY_CITY_PY, BY_CITY_SRC)
  if (await disk.isDir(BY_CITY)) {
    for (const f of await disk.pfs.readdir(BY_CITY)) await disk.pfs.unlink(`${BY_CITY}/${f}`)
    await disk.pfs.rmdir(BY_CITY)
  }
  await forgetApps(disk, APPS)
}

const ranFirst = async (ws: Workspace) =>
  (await appsNamed(ws.disk, 'edu-first')).some((a) => a.jobs.some((j) => j.action === 'count'))

/** by_city/ holds one row per city with the right total (and orders, if written). */
async function byCity(ws: Workspace) {
  const out = await readCsvOutput(ws.disk, BY_CITY)
  if (!out) return null
  const want = cityTotals()
  const ok =
    out.rows.length === want.size &&
    out.rows.every((r) => {
      const w = want.get(r.city ?? '')
      return !!w && Number(r.total) === w[0] && (r.orders === undefined || Number(r.orders) === w[1])
    })
  return { ...out, ok }
}

const grouped = async (ws: Workspace) => !!(await byCity(ws))?.ok
const oneFile = async (ws: Workspace) => {
  const out = await byCity(ws)
  return !!out?.ok && out.files === 1
}

const Q = 'spark-submit'

export const sparkTraining: MissionDef = {
  id: 'edu-spark-basics',
  title: '기초 교육: Spark 첫 잡과 파티션',
  summary:
    '연습 폴더 ~/edu-spark 에서 PySpark 앱을 spark-submit 으로 돌려 보고, 도시별 매출을 groupBy 로 집계해 by_city 폴더에 쓴 다음, 파일이 파티션마다 하나씩 생기는 것을 보고 coalesce(1) 로 한 파일로 쓴다.',
  rank: '미들',
  skill: 'Spark · Python',
  service: '기초 교육',
  from: 'angel',
  chapter: 'spark-jobs',
  names: ['~/edu-spark/first.py', '~/edu-spark/by_city.py', '~/edu-spark/by_city'],
  parSeconds: 420,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'first',
      label: '첫 Spark 앱 ~/edu-spark/first.py 실행 (잡이 Spark UI 에 생기게)',
      hint: `\`cd ~/edu-spark\` → \`cat first.py\` 로 읽고 \`${Q} first.py\`. 읽기(read)는 계획만 세우고, count() 같은 **액션**에서 잡이 돌아요.`,
      gui: `바탕화면 **Python** 앱 → \`노트북\` 탭 → 파일 칸에 \`~/edu-spark/first.py\` → \`열기\` → \`모두 실행\`. 그다음 **Spark UI** 앱에서 edu-first 앱의 잡을 눌러 봐요.`,
      check: ranFirst,
    },
    {
      id: 'group',
      label: '도시별 매출 합계를 ~/edu-spark/by_city 폴더에 (groupBy · agg)',
      hint: `\`code by_city.py\` 에서 TODO 줄을 \`${BY_CITY_DONE}\` 로 바꾸고 저장 → \`${Q} by_city.py\` → \`ls by_city\`. 파일이 여러 개 생겨요.`,
      gui: `Python 앱 노트북 파일 칸에 \`~/edu-spark/by_city.py\` → \`열기\` → TODO 줄을 groupBy 줄로 고치고 \`.py 로 저장\` → \`모두 실행\`. **Spark UI** 앱 마지막 잡 이름 \`write.csv (파일 N개)\` 에서 파일 수를 봐요.`,
      check: grouped,
      async stuck(ws) {
        const out = await readCsvOutput(ws.disk, BY_CITY)
        if (!out) return null
        if (out.rows.length > CITIES.length)
          return `by_city 에 ${out.rows.length}줄이 있어요. 아직 묶지 않았어요: \`orders.groupBy("city").agg(...)\` 로 도시마다 한 줄이 되게 해요.`
        if (!('total' in (out.rows[0] ?? {})))
          return '합계 열 이름이 total 이어야 해요. `F.sum("amount").alias("total")` 처럼 alias 로 이름을 붙여요.'
        return null
      },
    },
    {
      id: 'one',
      label: '같은 결과를 파일 하나로 (coalesce(1))',
      hint: `\`code by_city.py\` 에서 쓰기 줄을 \`by_city.coalesce(1).write.mode("overwrite").csv("by_city", header=True)\` 로 → \`${Q} by_city.py\` → \`ls by_city\`. 셔플 뒤 파티션은 기본 200개라 파일이 파티션마다 생겨요.`,
      gui: `노트북에서 쓰기 줄 앞에 \`.coalesce(1)\` 을 넣고 \`.py 로 저장\` → \`모두 실행\`. Spark UI 에서 마지막 스테이지 이름에 Coalesce 가 보여요.`,
      check: oneFile,
      async stuck(ws) {
        const out = await byCity(ws)
        if (!out?.ok || out.files === 1) return null
        return `by_city 에 파일이 ${out.files}개예요. groupBy 뒤에는 파티션이 200개라 비어 있지 않은 파티션마다 파일이 생겨요. 쓰기 전에 \`coalesce(1)\` 로 하나로 모아요.`
      },
    },
  ],

  solution: [
    {
      title: '첫 잡',
      commands: ['cd ~/edu-spark', 'cat first.py', `${Q} first.py`],
      text: '세션을 만들고, 읽기를 계획하고, count() 에서 잡이 돈다. 2400줄이 파티션 하나에 들어간다 (파일 하나는 크기만큼 나뉜다).',
    },
    {
      title: 'groupBy 로 고치기',
      commands: ['cat by_city.py'],
      edit: { file: BY_CITY_PY, find: BY_CITY_TODO, replace: BY_CITY_DONE },
      text: 'groupBy 는 같은 도시를 한 곳에 모아야 해서 셔플(Exchange)이 생기고, 거기서 스테이지가 나뉜다.',
    },
    {
      title: '실행하고 파일 보기',
      commands: [`${Q} by_city.py`, 'ls by_city'],
      text: '파일이 파티션마다 하나씩 생긴다. 도시 6개가 200개 파티션 중 몇 곳에 흩어져 그만큼 파일이 된다.',
    },
    {
      title: 'coalesce(1)',
      edit: {
        file: BY_CITY_PY,
        find: 'by_city.write.mode',
        replace: 'by_city.coalesce(1).write.mode',
      },
      text: 'coalesce 는 셔플 없이 이웃 파티션을 붙인다. 작은 결과를 한 파일로 쓸 때 쓴다.',
    },
    {
      title: '다시 실행',
      commands: [`${Q} by_city.py`, 'ls by_city', 'cat by_city/part-00000*'],
      text: '이제 part 파일 하나와 _SUCCESS. 큰 데이터를 coalesce(1) 하면 태스크 하나가 다 쓰니, 크기를 보고 정한다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: 'Spark 로 도는 배치 일이 오기 전에 Spark 기초 교육이 있어요. {{haneul}} 님이 해 줄 거예요!',
      },
      {
        from: 'haneul',
        text: `회사 Spark 클러스터랑 같은 코드가 이 PC 에서도 돌아요. \`cd ~/edu-spark\` 하고 \`${Q} first.py\` 부터!`,
      },
    ],
    steps: {
      first: [
        {
          from: 'haneul',
          text: 'Spark UI 앱 열어 봐요. 액션마다 잡이 하나씩 있죠? 이제 by_city.py 의 TODO 를 groupBy 로 채워서 돌려 봐요.',
        },
      ],
      group: [
        {
          from: 'haneul',
          text: '`ls by_city` 해 보면 파일이 여러 개죠. 셔플 뒤 파티션마다 하나씩이라서예요. 쓰기 전에 coalesce(1) 해서 하나로!',
        },
      ],
    },
    complete: [
      {
        from: 'haneul',
        text: 'Spark 기초 끝! 변환은 계획, 액션에서 잡, 셔플에서 스테이지가 나뉘고, 파일은 파티션마다 하나. 이 네 개만 알면 Spark UI 가 읽혀요.',
      },
    ],
  },
}
