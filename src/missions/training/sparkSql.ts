import { forgetApps, readCsvOutput } from '../../spark/history'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · Spark SQL (미들, before `csv-to-parquet`): name a DataFrame with a temp view and ask it
 * in SQL, keep the latest row per user with row_number, and put yesterday next to today with lag.
 * Each step fills in one query of a small app; judged by the rows in the output folder, so the
 * terminal, the notebook, SQL and the DataFrame API all count.
 */
export const EDU_SPARK_SQL_DIR = `${HOME}/edu-spark-sql`
export const RIDES = `${EDU_SPARK_SQL_DIR}/rides.csv`
const APPS = ['edu-sql-line', 'edu-sql-latest', 'edu-sql-daily']

export interface Ride {
  ride_id: number
  user_id: number
  line: string
  fare: number
  ts: string
}

const LINES = ['2호선', '9호선', '신분당선', '경의중앙선']
const pad = (n: number) => String(n).padStart(2, '0')

/** 600 rides of 40 users over 6 days. Ride ids are shuffled: the biggest id is not the latest ride. */
export function rideRows(): Ride[] {
  return Array.from({ length: 600 }, (_, i) => {
    // Later days have more rides on some days and fewer on others: the difference goes up and down.
    const day = [1, 2, 2, 3, 4, 4, 4, 5, 6, 6][i % 10]!
    const minute = (i * 7 + Math.floor(i / 10)) % 1080
    return {
      ride_id: 1 + ((i * 181) % 600),
      user_id: 1 + ((i * 13 + Math.floor(i / 40)) % 40),
      line: LINES[(i * 3 + Math.floor(i / 7)) % LINES.length]!,
      fare: 1400 + 100 * ((i * 11) % 9),
      ts: `2026-04-${pad(day)} ${pad(5 + Math.floor(minute / 60))}:${pad(minute % 60)}:${pad(i % 60)}`,
    }
  })
}

/** line → [rides, total fare] */
export function lineTotals() {
  const m = new Map<string, [number, number]>()
  for (const r of rideRows()) {
    const [n, t] = m.get(r.line) ?? [0, 0]
    m.set(r.line, [n + 1, t + r.fare])
  }
  return m
}

/** user → the ride_id of the latest ride */
export function latestRides() {
  const best = new Map<number, Ride>()
  for (const r of rideRows()) {
    const b = best.get(r.user_id)
    if (!b || r.ts > b.ts) best.set(r.user_id, r)
  }
  return new Map([...best].map(([u, r]) => [u, r.ride_id]))
}

/** day → [total fare, the difference from the day before (null on the first)] */
export function dailyTotals() {
  const total = new Map<string, number>()
  for (const r of rideRows()) total.set(r.ts.slice(0, 10), (total.get(r.ts.slice(0, 10)) ?? 0) + r.fare)
  const days = [...total].sort(([a], [b]) => (a < b ? -1 : 1))
  return new Map(days.map(([d, t], i) => [d, [t, i ? t - days[i - 1]![1] : null] as const]))
}

const app = (
  doc: string,
  file: string,
  name: string,
  out: string,
  query: string,
) => `"""${doc} 실행: spark-submit ${file}"""
from pyspark.sql import SparkSession

spark = SparkSession.builder.appName("${name}").getOrCreate()
rides = spark.read.csv("rides.csv", header=True, inferSchema=True)

# DataFrame 에 이름을 붙이면 SQL 에서 표처럼 불러요 (데이터를 복사하지 않아요)
rides.createOrReplaceTempView("rides")

result = spark.sql("""
${query}
""")

result.show(8)
result.coalesce(1).write.mode("overwrite").csv("${out}", header=True)
spark.stop()
`

export const LINE_TODO = 'SELECT * FROM rides  -- TODO: 노선(line)마다 한 줄로'
export const LINE_DONE = `SELECT line, count(*) AS rides, sum(fare) AS total
FROM rides
GROUP BY line
ORDER BY total DESC`
export const LATEST_TODO = 'ORDER BY ride_id) AS rn'
export const LATEST_DONE = 'ORDER BY ts DESC) AS rn'
const LATEST_WHERE_TODO = '-- TODO: 번호가 1 인 줄만'
const LATEST_WHERE_DONE = 'WHERE rn = 1'
export const DAILY_TODO = 'SELECT day, total FROM daily  -- TODO: 어제와의 차이 diff'
export const DAILY_DONE = `SELECT day, total,
       total - lag(total) OVER (ORDER BY day) AS diff
FROM daily`

export const LINE_PY = `${EDU_SPARK_SQL_DIR}/by_line.py`
export const LATEST_PY = `${EDU_SPARK_SQL_DIR}/latest.py`
export const DAILY_PY = `${EDU_SPARK_SQL_DIR}/daily.py`

const LATEST_QUERY = `SELECT user_id, ride_id, line, ts
FROM (
  SELECT *, row_number() OVER (PARTITION BY user_id ${LATEST_TODO}
  FROM rides
)
${LATEST_WHERE_TODO}
ORDER BY user_id`

const DAILY_QUERY = `WITH daily AS (
  SELECT to_date(ts) AS day, sum(fare) AS total
  FROM rides
  GROUP BY to_date(ts)
)
${DAILY_TODO}
ORDER BY day`

async function prepare(disk: Disk) {
  await disk.mkdirp(EDU_SPARK_SQL_DIR)
  await disk.writeText(
    RIDES,
    'ride_id,user_id,line,fare,ts\n' +
      rideRows()
        .map((r) => `${r.ride_id},${r.user_id},${r.line},${r.fare},${r.ts}`)
        .join('\n') +
      '\n',
  )
  await disk.writeText(LINE_PY, app('노선별 승차 수와 요금.', 'by_line.py', APPS[0]!, 'by_line', LINE_TODO))
  await disk.writeText(LATEST_PY, app('사용자마다 가장 최근 승차 하나.', 'latest.py', APPS[1]!, 'latest', LATEST_QUERY))
  await disk.writeText(DAILY_PY, app('하루 요금과 어제와의 차이.', 'daily.py', APPS[2]!, 'daily', DAILY_QUERY))
  for (const out of ['by_line', 'latest', 'daily']) {
    const dir = `${EDU_SPARK_SQL_DIR}/${out}`
    if (!(await disk.isDir(dir))) continue
    for (const f of await disk.pfs.readdir(dir)) await disk.pfs.unlink(`${dir}/${f}`)
    await disk.pfs.rmdir(dir)
  }
  await forgetApps(disk, APPS)
}

const rowsOf = async (ws: Workspace, out: string) =>
  (await readCsvOutput(ws.disk, `${EDU_SPARK_SQL_DIR}/${out}`))?.rows ?? null

async function lineOk(ws: Workspace) {
  const rows = await rowsOf(ws, 'by_line')
  const want = lineTotals()
  return (
    rows?.length === want.size &&
    rows.every((r) => {
      const w = want.get(r.line ?? '')
      return !!w && Number(r.rides) === w[0] && Number(r.total) === w[1]
    })
  )
}

async function latestOk(ws: Workspace) {
  const rows = await rowsOf(ws, 'latest')
  const want = latestRides()
  return rows?.length === want.size && rows.every((r) => want.get(Number(r.user_id)) === Number(r.ride_id))
}

async function dailyOk(ws: Workspace) {
  const rows = await rowsOf(ws, 'daily')
  const want = dailyTotals()
  return (
    rows?.length === want.size &&
    rows.every((r) => {
      const w = want.get(r.day ?? '')
      if (!w || Number(r.total) !== w[0] || r.diff === undefined) return false
      return w[1] === null ? r.diff === '' : r.diff !== '' && Number(r.diff) === w[1]
    })
  )
}

const Q = 'spark-submit'
const NOTE = (file: string) =>
  `**Python** 앱 → \`노트북\` 탭 → 파일 칸에 \`~/edu-spark-sql/${file}\` → \`열기\` → SQL 을 고치고 \`.py 로 저장\` → \`모두 실행\`.`

export const sparkSqlTraining: MissionDef = {
  id: 'edu-spark-sql',
  title: '기초 교육: Spark SQL 과 윈도 함수',
  summary:
    '연습 폴더 ~/edu-spark-sql 에서 DataFrame 에 이름을 붙여 spark.sql 로 묻는다. 노선별로 묶고, row_number 로 사용자마다 최근 승차 하나를 고르고, lag 로 어제와의 차이를 붙인다.',
  rank: '미들',
  skill: 'Spark · Python',
  service: '기초 교육',
  from: 'angel',
  chapter: 'spark-jobs',
  names: ['~/edu-spark-sql/by_line.py', '~/edu-spark-sql/latest.py', '~/edu-spark-sql/daily.py'],
  parSeconds: 540,
  parCommands: 9,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'line',
      label: 'spark.sql 로 노선(line)별 승차 수 rides 와 요금 합계 total 을 ~/edu-spark-sql/by_line 에',
      hint: `\`cd ~/edu-spark-sql\` → \`code by_line.py\` 에서 TODO 줄을 \`SELECT line, count(*) AS rides, sum(fare) AS total FROM rides GROUP BY line ORDER BY total DESC\` 로 바꾸고 저장 → \`${Q} by_line.py\`.`,
      gui: `${NOTE('by_line.py')} 그다음 **Spark UI** 앱에서 edu-sql-line 을 눌러 봐요: SQL 로 써도 groupBy 와 똑같이 Exchange (셔플) 가 생겨요.`,
      check: lineOk,
      async stuck(ws) {
        const rows = await rowsOf(ws, 'by_line')
        if (!rows) return null
        if (rows.length > lineTotals().size)
          return `by_line 에 ${rows.length}줄이 있어요. 아직 묶지 않았어요: \`GROUP BY line\` 으로 노선마다 한 줄이 되게 해요.`
        if (!('rides' in (rows[0] ?? {})) || !('total' in (rows[0] ?? {})))
          return '열 이름이 line · rides · total 이어야 해요. `count(*) AS rides`, `sum(fare) AS total` 처럼 AS 로 붙여요.'
        return null
      },
    },
    {
      id: 'latest',
      label: '사용자마다 가장 최근 승차 한 줄만 ~/edu-spark-sql/latest 에 (row_number)',
      hint: `\`code latest.py\` 에서 두 곳: OVER 안의 \`ORDER BY ride_id\` 를 \`ORDER BY ts DESC\` 로 (늦은 시각이 1번), TODO 줄을 \`WHERE rn = 1\` 로 → \`${Q} latest.py\`.`,
      gui: NOTE('latest.py'),
      check: latestOk,
      async stuck(ws) {
        const rows = await rowsOf(ws, 'latest')
        if (!rows) return null
        const users = new Set(rows.map((r) => r.user_id)).size
        if (rows.length > users)
          return `latest 에 한 사용자가 여러 줄이에요 (${rows.length}줄). row_number() 는 번호만 붙여요. 바깥 SELECT 에서 \`WHERE rn = 1\` 로 첫 줄만 남겨요.`
        return '사용자마다 한 줄인데 가장 최근 승차가 아니에요. ride_id 는 시간 순서가 아니에요. OVER 안을 `ORDER BY ts DESC` 로 해요.'
      },
    },
    {
      id: 'daily',
      label: '날마다 요금 합계 옆에 어제와의 차이 diff 를 붙여 ~/edu-spark-sql/daily 에 (lag)',
      hint: `\`code daily.py\` 에서 TODO 줄을 \`SELECT day, total, total - lag(total) OVER (ORDER BY day) AS diff FROM daily\` 로 → \`${Q} daily.py\`. 첫날은 어제가 없어서 NULL 이에요.`,
      gui: NOTE('daily.py'),
      check: dailyOk,
      async stuck(ws) {
        const rows = await rowsOf(ws, 'daily')
        if (!rows?.length) return null
        if (!('diff' in rows[0]!))
          return '차이 열 이름이 diff 여야 해요. `total - lag(total) OVER (ORDER BY day) AS diff` 처럼 AS 로 붙여요.'
        if (rows.some((r) => r.day === [...dailyTotals().keys()][0] && r.diff !== ''))
          return '첫날의 diff 는 비어 있어야 해요 (어제가 없으니 NULL). 0 으로 채우면 "변화 없음" 과 구별이 안 돼요.'
        return 'diff 값이 달라요. 오늘에서 어제를 빼요: `total - lag(total) OVER (ORDER BY day)`. lead 는 내일 값이에요.'
      },
    },
  ],

  solution: [
    {
      title: 'DataFrame 에 이름 붙이고 SQL 로 묻기',
      commands: ['cd ~/edu-spark-sql', 'cat by_line.py'],
      edit: { file: LINE_PY, find: LINE_TODO, replace: LINE_DONE },
      text: 'createOrReplaceTempView("rides") 는 데이터를 복사하지 않고 이름만 붙인다. 그 이름은 이 앱이 끝나면 사라진다.',
    },
    {
      title: '실행하고 결과 보기',
      commands: [`${Q} by_line.py`, 'cat by_line/part-00000*'],
      text: 'SQL 도 DataFrame 코드와 똑같은 계획이 된다. Spark UI 를 보면 GROUP BY 자리에 Exchange (셔플) 가 있다. 어느 쪽이 더 빠른 게 아니라, 읽기 쉬운 쪽을 쓴다.',
    },
    {
      title: '최근 것이 1번이 되게',
      commands: ['cat latest.py'],
      edit: { file: LATEST_PY, find: LATEST_TODO, replace: LATEST_DONE },
      text: 'PARTITION BY user_id 가 사용자마다 창을 나누고, ORDER BY 가 그 안의 순서를 정한다. ride_id 는 시간 순서가 아니라서 ts 로 정렬한다.',
    },
    {
      title: '1번만 남기기',
      edit: { file: LATEST_PY, find: LATEST_WHERE_TODO, replace: LATEST_WHERE_DONE },
      text: '윈도 함수는 WHERE 다음에 계산돼서 같은 SELECT 의 WHERE 에는 못 쓴다. 그래서 서브쿼리로 감싸고 바깥에서 rn = 1 을 거른다.',
    },
    {
      title: '실행',
      commands: [`${Q} latest.py`, 'cat latest/part-00000*'],
      text: '사용자 40명, 40줄. 중복 지우기 · 최신 상태 고르기에 늘 쓰는 모양이다.',
    },
    {
      title: '어제 값을 오늘 옆에 (lag)',
      commands: ['cat daily.py'],
      edit: { file: DAILY_PY, find: DAILY_TODO, replace: DAILY_DONE },
      text: 'WITH 로 하루 합계를 먼저 만들고, lag(total) 로 바로 앞 줄의 값을 가져와 뺀다.',
    },
    {
      title: '실행',
      commands: [`${Q} daily.py`, 'cat daily/part-00000*'],
      text: '첫날은 NULL. PARTITION BY 없는 OVER 는 모든 줄이 태스크 하나로 모인다. 하루 한 줄이라 괜찮지만, 큰 표에 그대로 쓰면 그 태스크가 터진다.',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '표 옮기는 일이 오기 전에 Spark 2부 교육이에요. 이번에도 {{haneul}} 님이 해 줄 거예요!' },
      {
        from: 'haneul',
        text: `지난번엔 groupBy 를 파이썬으로 썼죠? Spark 는 SQL 로도 물을 수 있어요. \`cd ~/edu-spark-sql\` 하고 \`cat by_line.py\` 부터 봐요. TODO 한 줄만 채우면 돼요.`,
      },
    ],
    steps: {
      line: [
        {
          from: 'haneul',
          text: 'Spark UI 도 한번 봐요. SQL 로 썼는데 지난번 groupBy 랑 스테이지가 똑같죠? 다음은 latest.py, 사용자마다 최근 승차 하나씩이에요.',
        },
      ],
      latest: [
        {
          from: 'haneul',
          text: '40명 40줄, 딱 맞아요. 마지막은 daily.py. 회의에서 늘 "어제보다 늘었어요?" 를 물어보거든요. lag 로 어제 값을 옆에 놔요.',
        },
      ],
    },
    complete: [
      {
        from: 'haneul',
        text: 'Spark SQL 끝! 이름 붙이기(temp view), 최근 하나(row_number), 어제와 비교(lag). 배치 SQL 의 절반은 이 세 가지예요.',
      },
    ],
  },
}
