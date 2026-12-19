import { parquetFiles, parseParquet } from '../../parquet/inspect'
import { appsNamed, forgetApps } from '../../spark/history'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · Parquet (미들, docs/GAPS_PLAN.md G-11a, before `hdfs-small-files`): turn a CSV of air
 * readings into Parquet split into `dt=` folders with the practice Spark, look inside a file with
 * `parquet meta` (row groups, per-column min · max, sizes), see that one write made three files per
 * folder and fix it with `repartition("dt")`, then query one day and read in the Spark UI that only
 * one folder's two columns were read. Judged by the files on disk and the Spark event log.
 */
export const EDU_PQ_DIR = `${HOME}/edu-parquet`
export const READINGS = `${EDU_PQ_DIR}/readings.csv`
export const TO_PQ_PY = `${EDU_PQ_DIR}/to_parquet.py`
export const QUERY_PY = `${EDU_PQ_DIR}/query.py`
export const LAKE = `${EDU_PQ_DIR}/lake`
const APPS = ['edu-to-parquet', 'edu-pq-query']

export const DAYS = ['2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13', '2026-03-14', '2026-03-15']
export const STATIONS = ['종로구', '강남구', '마포구', '송파구', '은평구']
export const ROWS = 12_000
export const QUERY_DAY = '2026-03-12'

/** The readings, days interleaved (as a collector appends them), so every input split holds every day. */
export function readingRows() {
  return Array.from({ length: ROWS }, (_, i) => ({
    dt: DAYS[i % DAYS.length]!,
    station: STATIONS[Math.floor(i / DAYS.length) % STATIONS.length]!,
    pm10: (i * 37) % 180,
    memo: '정기 측정 · 장비 정상 · 보정값 적용',
  }))
}

/** Rows on the query day with pm10 >= 150 (what query.py should print). */
export const hotCount = () => readingRows().filter((r) => r.dt === QUERY_DAY && r.pm10 >= 150).length

export const WRITE_TODO = 'readings.write.mode("overwrite").csv("lake_csv", header=True)  # TODO: Parquet 로'
export const WRITE_DONE = 'readings.write.mode("overwrite").partitionBy("dt").parquet("lake")'
export const WRITE_ONE = 'readings.repartition("dt").write.mode("overwrite").partitionBy("dt").parquet("lake")'

const TO_PQ_SRC = `"""측정값 CSV 를 Parquet 로. 실행: spark-submit to_parquet.py"""
from pyspark.sql import SparkSession

spark = SparkSession.builder.appName("edu-to-parquet").getOrCreate()
readings = spark.read.csv("readings.csv", header=True, inferSchema=True)
print("입력 파티션:", readings.rdd.getNumPartitions())

# 날짜(dt)마다 폴더를 나눠 Parquet 로 써요: .partitionBy("dt").parquet("lake")
${WRITE_TODO}
spark.stop()
`

export const READ_TODO =
  'air = spark.read.csv("readings.csv", header=True, inferSchema=True)  # TODO: lake 를 Parquet 로'
export const READ_DONE = 'air = spark.read.parquet("lake")'

const QUERY_SRC = `"""하루치 고농도 측정소. 실행: spark-submit query.py"""
from pyspark.sql import SparkSession, functions as F

spark = SparkSession.builder.appName("edu-pq-query").getOrCreate()
${READ_TODO}

hot = air.filter((F.col("dt") == "${QUERY_DAY}") & (F.col("pm10") >= 150)).select("station", "pm10")
print("고농도:", hot.count())
hot.explain()
spark.stop()
`

async function rmrf(disk: Disk, path: string) {
  if (!(await disk.exists(path))) return
  if (await disk.isDir(path)) {
    for (const f of await disk.pfs.readdir(path)) await rmrf(disk, `${path}/${f}`)
    await disk.pfs.rmdir(path)
  } else await disk.pfs.unlink(path)
}

async function prepare(disk: Disk) {
  await disk.mkdirp(EDU_PQ_DIR)
  await disk.writeText(
    READINGS,
    'dt,station,pm10,memo\n' +
      readingRows()
        .map((r) => `${r.dt},${r.station},${r.pm10},${r.memo}`)
        .join('\n') +
      '\n',
  )
  await disk.writeText(TO_PQ_PY, TO_PQ_SRC)
  await disk.writeText(QUERY_PY, QUERY_SRC)
  await rmrf(disk, LAKE)
  await rmrf(disk, `${EDU_PQ_DIR}/lake_csv`)
  await forgetApps(disk, APPS)
}

/** lake/: day folder → its .parquet files' row counts, or null when it isn't a whole Parquet copy. */
export async function lakeFiles(disk: Disk): Promise<Map<string, number[]> | null> {
  if (!(await disk.isDir(LAKE))) return null
  const out = new Map<string, number[]>()
  let rows = 0
  for (const day of DAYS) {
    const dir = `${LAKE}/dt=${day}`
    if (!(await disk.isDir(dir))) return null
    const counts: number[] = []
    for (const p of await parquetFiles(disk, dir)) {
      const f = parseParquet(await disk.readText(p))
      if (typeof f === 'string') return null
      counts.push(f.num_rows)
      rows += f.num_rows
    }
    out.set(day, counts)
  }
  return rows === ROWS ? out : null
}

const written = async (ws: Workspace) => !!(await lakeFiles(ws.disk))
const looked = async (ws: Workspace) => ranCommand(ws, ['shell'], /^\s*parquet\s+(meta|schema|head)\b/)
const oneEach = async (ws: Workspace) => {
  const lake = await lakeFiles(ws.disk)
  return !!lake && [...lake.values()].every((c) => c.length === 1)
}

/** The query's count job read one day folder of six, from Parquet. */
async function pruned(ws: Workspace) {
  for (const app of await appsNamed(ws.disk, 'edu-pq-query'))
    for (const job of app.jobs)
      if (
        job.action === 'count' &&
        job.stages.some((s) => s.files === 1 && s.filesTotal! >= DAYS.length && s.rowGroupsTotal)
      )
        return true
  return false
}

const Q = 'spark-submit'

export const parquetTraining: MissionDef = {
  id: 'edu-parquet-basics',
  title: '기초 교육: Parquet 와 파티션 폴더',
  summary:
    '연습 폴더 ~/edu-parquet 에서 미세먼지 측정값 CSV 를 dt 폴더로 나눈 Parquet 로 바꾸고, parquet meta 로 파일 안 (행 그룹 · 열마다 min/max · 크기) 을 본 다음, 폴더마다 파일이 여러 개 생긴 것을 repartition("dt") 로 하나로 줄이고, 하루치를 조회해 Spark UI 에서 폴더 하나 · 열 두 개만 읽은 것을 확인한다.',
  rank: '미들',
  skill: 'Spark · Python',
  service: '기초 교육',
  from: 'angel',
  chapter: 'columnar-storage',
  names: ['~/edu-parquet/to_parquet.py', '~/edu-parquet/query.py', '~/edu-parquet/lake'],
  parSeconds: 480,
  parCommands: 9,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'write',
      label: '측정값을 dt 폴더로 나눈 Parquet 로 (~/edu-parquet/lake)',
      hint: `\`cd ~/edu-parquet\` → \`code to_parquet.py\` 에서 TODO 줄을 \`${WRITE_DONE}\` 로 → \`${Q} to_parquet.py\` → \`ls lake\`. 날짜마다 \`dt=…\` 폴더가 생겨요.`,
      gui: `바탕화면 **Python** 앱 → \`노트북\` 탭 → 파일 칸에 \`~/edu-parquet/to_parquet.py\` → \`열기\` → TODO 줄을 고치고 \`.py 로 저장\` → \`모두 실행\`.`,
      check: written,
      async stuck(ws) {
        if (await ws.disk.isDir(`${EDU_PQ_DIR}/lake_csv`))
          if (!(await ws.disk.isDir(LAKE)))
            return '아직 CSV 로 써요 (lake_csv). 쓰기 줄을 `.partitionBy("dt").parquet("lake")` 로 바꿔요.'
        if ((await ws.disk.isDir(LAKE)) && !(await ws.disk.isDir(`${LAKE}/dt=${DAYS[0]}`)))
          return 'lake 에 dt= 폴더가 없어요. `.parquet("lake")` 앞에 `.partitionBy("dt")` 를 넣어요.'
        return null
      },
    },
    {
      id: 'look',
      label: 'parquet meta 로 파일 안 보기',
      hint: '`ls lake/dt=2026-03-12` → `parquet meta lake/dt=2026-03-12/part-…` (Tab 으로 이름 채우기). 행 그룹마다 열의 min · max · 크기가 있어요. 폴더째 `parquet meta lake` 도 돼요.',
      gui: '바탕화면 **Spark UI** 앱 → 위쪽 `Parquet 보기` → 경로 칸에 `~/edu-parquet/lake` → `parquet meta`. 폴더면 파일 목록, 파일 경로를 넣으면 행 그룹과 열마다 크기 · min/max 가 나와요.',
      check: looked,
    },
    {
      id: 'one',
      label: '폴더마다 파일 하나로 (repartition("dt"))',
      hint: `\`parquet meta lake\` 를 보면 폴더마다 파일이 3개예요 (입력 파티션 3개 × 날짜). \`code to_parquet.py\` 에서 쓰기 줄을 \`${WRITE_ONE}\` 로 → \`${Q} to_parquet.py\`.`,
      gui: `노트북에서 쓰기 줄 \`readings\` 뒤에 \`.repartition("dt")\` 를 넣고 \`.py 로 저장\` → \`모두 실행\`. Spark UI 마지막 잡 이름 \`write.parquet (파일 N개, 폴더 6개)\` 에서 파일 수를 봐요.`,
      check: oneEach,
      async stuck(ws) {
        const lake = await lakeFiles(ws.disk)
        if (!lake) return null
        const most = Math.max(...[...lake.values()].map((c) => c.length))
        return most > 1
          ? `폴더 하나에 파일이 ${most}개 있어요. 태스크마다 · 폴더마다 파일이 하나씩 생겨서예요. 같은 날짜를 한 태스크로 모으면 (\`repartition("dt")\`) 폴더마다 하나가 돼요.`
          : null
      },
    },
    {
      id: 'query',
      label: '하루치를 조회해서 폴더 하나만 읽기 (query.py)',
      hint: `\`code query.py\` 에서 읽기 줄을 \`${READ_DONE}\` 로 → \`${Q} query.py\`. explain 의 PartitionFilters · ReadSchema 를 보고, **Spark UI** 에서 입력 · 파일 1 / 6 을 봐요.`,
      gui: `노트북 파일 칸에 \`~/edu-parquet/query.py\` → \`열기\` → 읽기 줄을 고치고 \`.py 로 저장\` → \`모두 실행\` → **Spark UI** 앱 edu-pq-query 의 count 잡.`,
      check: pruned,
      async stuck(ws) {
        for (const app of await appsNamed(ws.disk, 'edu-pq-query'))
          if (app.jobs.some((j) => j.stages.some((s) => s.filesTotal === 1 && !s.rowGroupsTotal)))
            return '아직 CSV 를 읽어요 (파일 1 / 1, 행 그룹 없음). 읽기 줄을 `spark.read.parquet("lake")` 로 바꿔요.'
        return null
      },
    },
  ],

  solution: [
    {
      title: 'Parquet 로 쓰기 줄 고치기',
      commands: ['cd ~/edu-parquet', 'head -3 readings.csv', 'cat to_parquet.py'],
      edit: { file: TO_PQ_PY, find: WRITE_TODO, replace: WRITE_DONE },
      text: 'partitionBy("dt") 는 날짜마다 dt=… 폴더를 만들고, 그 열은 파일 안에서 빠진다 (폴더 이름이 값이다).',
    },
    {
      title: '실행하고 폴더 보기',
      commands: [`${Q} to_parquet.py`, 'ls lake', `ls lake/dt=${QUERY_DAY}`],
      text: '입력 파티션이 3개라 폴더마다 part 파일이 3개 생긴다. 태스크마다 · 폴더마다 파일 하나: 이게 작은 파일 문제의 출발점이다.',
    },
    {
      title: 'parquet meta',
      commands: ['parquet meta lake'],
      text: '폴더마다 파일이 3개, 모두 18개다. 파일 하나를 parquet meta 로 열면 열마다 크기와 min · max 가 따로 있고, memo 처럼 값이 늘 같은 열은 사전 압축으로 아주 작아진다.',
    },
    {
      title: 'repartition("dt")',
      edit: { file: TO_PQ_PY, find: WRITE_DONE, replace: WRITE_ONE },
      text: '같은 날짜를 한 태스크로 모으면 (셔플) 폴더마다 파일이 하나가 된다.',
    },
    {
      title: '다시 쓰기',
      commands: [`${Q} to_parquet.py`, 'parquet meta lake'],
      text: '이제 파일 6개, 폴더마다 하나.',
    },
    {
      title: 'Parquet 로 읽기',
      commands: ['cat query.py'],
      edit: { file: QUERY_PY, find: READ_TODO, replace: READ_DONE },
      text: 'dt 조건은 폴더를 고르고 (PartitionFilters), pm10 조건은 행 그룹의 min · max 로 거르고 (PushedFilters), select 한 두 열만 읽는다 (ReadSchema).',
    },
    {
      title: '조회',
      commands: [`${Q} query.py`],
      text: 'Spark UI 의 count 잡 스테이지: 파일 1 / 6, 입력이 CSV 전체보다 훨씬 작다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: 'HDFS 작은 파일 일 전에 Parquet 교육부터요. {{haneul}} 님이 해 줄 거예요!',
      },
      {
        from: 'haneul',
        text: `측정값이 CSV 로만 쌓여서 하루치만 봐도 전부 읽어요. \`cd ~/edu-parquet\` 하고 to_parquet.py 의 TODO 를 Parquet 쓰기로 바꿔서 \`${Q} to_parquet.py\` 해 봐요.`,
      },
    ],
    steps: {
      write: [
        {
          from: 'haneul',
          text: '`ls lake` 하면 dt= 폴더가 6개죠. 이제 `parquet meta` 로 파일 안을 열어 봐요. 열마다 따로 적혀 있어요.',
        },
      ],
      look: [
        {
          from: 'haneul',
          text: '그런데 폴더마다 파일이 3개예요. 하루 2000줄을 3개로 쪼개면 HDFS 가 힘들어해요. repartition("dt") 로 하나씩!',
        },
      ],
      one: [
        {
          from: 'haneul',
          text: '좋아요. 이제 query.py 를 Parquet 로 읽게 바꿔서 3월 12일 고농도만 뽑아 봐요. Spark UI 에서 읽은 양도 보고요.',
        },
      ],
    },
    complete: [
      {
        from: 'haneul',
        text: 'Parquet 기초 끝! 열 저장이라 필요한 열만, 폴더로 나눠서 필요한 날만, 행 그룹 통계로 필요한 조각만 읽어요. 그리고 파일 수는 쓰기 전에 정해요.',
      },
    ],
  },
}
