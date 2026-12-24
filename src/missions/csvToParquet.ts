import { filesUnder, readState, saveState, seedDirs, seedFile } from '../hdfs/engine'
import { forgetTable, keyOf, readMetastore, readQueryLog, saveMetastore } from '../hive/engine'
import { parquetFiles, parseParquet } from '../parquet/inspect'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { perDeal } from './dealt'
import type { MissionDef } from './types'

/**
 * 미들 업무 (데이터 플랫폼, docs/GAPS_PLAN.md G-11a-3): the Hive table `air_readings` keeps a week of
 * air readings as CSV, and the daily station report reads the whole day's files for two columns.
 * Bring the folder down from HDFS, turn it into Parquet split by dt with the practice Spark, put it back
 * beside the old one, make an external table STORED AS PARQUET over it, and run the report on the new
 * table: the same numbers for far fewer bytes. Judged by the local files, HDFS, the metastore, the
 * Hive query log and the saved result.
 */
export const CSV_DIR = '/warehouse/air_readings'
export const PQ_DIR = '/warehouse/air_readings_pq'
export const TABLE = 'air_readings'
export const PQ_TABLE = 'air_readings_pq'
export const WORK = `${HOME}/air`
export const LOCAL_CSV = `${WORK}/csv`
export const LOCAL_PQ = `${WORK}/parquet`
export const CONVERT_PY = `${WORK}/convert.py`
export const CREATE_SQL = `${WORK}/create_pq.sql`
export const REPORT_SQL = `${WORK}/daily_pm10.sql`
export const RESULT = `${WORK}/pm10_0315.csv`
export const DAYS = ['2026-03-09', '2026-03-10', '2026-03-11', '2026-03-12', '2026-03-13', '2026-03-14', '2026-03-15']
export const REPORT_DAY = '2026-03-15'
export const PER_DAY = 1200
const STATIONS = ['강남구', '마포구', '송파구', '은평구', '종로구', '중구']

export interface Reading {
  station: string
  measured_at: string
  pm10: number
  pm25: number
  o3: number
  no2: number
  memo: string
}

export function dayRows(day: string): Reading[] {
  const d = DAYS.indexOf(day)
  return Array.from({ length: PER_DAY }, (_, i) => {
    const minute = i * 7
    return {
      station: STATIONS[i % STATIONS.length]!,
      measured_at: `${day} ${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`,
      pm10: 20 + ((i * perDeal(31, 37, 41, 43) + d * 17) % 120),
      pm25: 8 + ((i * 13 + d * 5) % 60),
      o3: Math.round((0.01 + ((i * 7) % 50) / 1000) * 1000) / 1000,
      no2: Math.round((0.005 + ((i * 11) % 40) / 1000) * 1000) / 1000,
      memo: '자동 측정 · 장비 정상 · 환경부 보정 적용',
    }
  })
}

const COLS = ['station', 'measured_at', 'pm10', 'pm25', 'o3', 'no2', 'memo'] as const

export function dayCsv(day: string): string {
  return [COLS.join(','), ...dayRows(day).map((r) => COLS.map((c) => r[c]).join(','))].join('\n') + '\n'
}

/** station → average pm10 on the report day, rounded to one decimal (what the report shows). */
export function expectedReport(): Map<string, number> {
  const m = new Map<string, number[]>()
  for (const r of dayRows(REPORT_DAY)) m.set(r.station, [...(m.get(r.station) ?? []), r.pm10])
  return new Map([...m].map(([k, v]) => [k, Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10]))
}

const README = `# 미세먼지 원본을 Parquet 로 (서지윤)

air_readings 는 일주일치 측정값 CSV 예요 (Hive 외부 표, dt 파티션).
매일 아침 리포트 (daily_pm10.sql) 는 열 두 개만 쓰는데 그날 CSV 를 통째로 읽어요.
열이 늘면 더 나빠져요. Parquet 로 옮겨 주세요. 원본 CSV 는 지우지 말고 옆에 둬요.

1. HDFS 에서 내려받기:   hdfs dfs -get ${CSV_DIR} ${LOCAL_CSV.replace(HOME, '~')}
2. Spark 로 변환:        convert.py 의 TODO (dt 폴더 · 폴더마다 파일 하나)
3. HDFS 에 올리기:       hdfs dfs -put ${LOCAL_PQ.replace(HOME, '~')} ${PQ_DIR}
4. 새 표:               create_pq.sql 을 Parquet 표로 고쳐서 beeline -f, 그리고 MSCK REPAIR
5. 리포트를 새 표로 돌려 ${RESULT.replace(HOME, '~')} 에 (--silent=true --outputformat=csv2)
   두 표 결과가 같은지, INFO 줄의 읽은 양이 얼마나 줄었는지 봐 주세요.
`

export const WRITE_TODO = 'air.write.mode("overwrite").csv("copy", header=True)  # TODO: Parquet 로'
export const WRITE_DONE = 'air.repartition("dt").write.mode("overwrite").partitionBy("dt").parquet("parquet")'

const CONVERT_SRC = `"""air_readings CSV 를 Parquet 로. 실행: cd ~/air && spark-submit convert.py"""
from pyspark.sql import SparkSession

spark = SparkSession.builder.appName("air-to-parquet").getOrCreate()
# csv/dt=2026-03-09/… 폴더째 읽으면 dt 가 열로 붙어요 (파티션 찾기)
air = spark.read.csv("csv", header=True, inferSchema=True)
print("rows", air.count(), "columns", air.columns)

${WRITE_TODO}
spark.stop()
`

/** The old table's DDL, to be turned into the Parquet one. */
export const CREATE_CSV_DDL = `-- 지금 표 (CSV) 를 만든 DDL 이에요. 이름 · 형식 · 위치를 바꿔 Parquet 표로 만들어요.
CREATE EXTERNAL TABLE air_readings_pq (
  station STRING,
  measured_at STRING,
  pm10 INT,
  pm25 INT,
  o3 DOUBLE,
  no2 DOUBLE,
  memo STRING
)
PARTITIONED BY (dt STRING)
ROW FORMAT DELIMITED FIELDS TERMINATED BY ','
STORED AS TEXTFILE
LOCATION '${CSV_DIR}'
TBLPROPERTIES ('skip.header.line.count'='1');
`

export const REPORT_SRC = `-- 측정소별 하루 평균 PM10 · 매일 아침 대시보드에 올려요
SELECT station, round(avg(pm10), 1) AS pm10
FROM ${TABLE}
WHERE dt = '${REPORT_DAY}'
GROUP BY station
ORDER BY station;
`

async function rmrf(disk: Disk, path: string) {
  if (!(await disk.exists(path))) return
  if (await disk.isDir(path)) {
    for (const f of await disk.pfs.readdir(path)) await rmrf(disk, `${path}/${f}`)
    await disk.pfs.rmdir(path)
  } else await disk.pfs.unlink(path)
}

async function prepare(disk: Disk) {
  const s = await readState(disk)
  for (const dir of [CSV_DIR, PQ_DIR]) {
    for (const p of Object.keys(s.files)) if (p.startsWith(dir + '/')) delete s.files[p]
    s.dirs = s.dirs.filter((d) => d !== dir && !d.startsWith(dir + '/'))
  }
  seedDirs(s, CSV_DIR)
  const now = Date.now()
  for (const day of DAYS) seedFile(s, `${CSV_DIR}/dt=${day}/part-00000.csv`, dayCsv(day), 3, now - 86_400_000)
  await saveState(disk, s)

  await forgetTable(disk, TABLE)
  await forgetTable(disk, PQ_TABLE)
  const m = await readMetastore(disk)
  m.tables[keyOf(TABLE)] = {
    db: 'default',
    name: TABLE,
    columns: [
      { name: 'station', type: 'string' },
      { name: 'measured_at', type: 'string' },
      { name: 'pm10', type: 'int' },
      { name: 'pm25', type: 'int' },
      { name: 'o3', type: 'double' },
      { name: 'no2', type: 'double' },
      { name: 'memo', type: 'string' },
    ],
    partitionKeys: [{ name: 'dt', type: 'string' }],
    location: CSV_DIR,
    delimiter: ',',
    header: true,
    partitions: DAYS.map((d) => `dt=${d}`),
  }
  await saveMetastore(disk, m)

  await rmrf(disk, LOCAL_CSV)
  await rmrf(disk, LOCAL_PQ)
  await rmrf(disk, `${WORK}/copy`)
  await rmrf(disk, RESULT)
  await disk.mkdirp(WORK)
  await disk.writeText(`${WORK}/README.md`, README)
  await disk.writeText(CONVERT_PY, CONVERT_SRC)
  await disk.writeText(CREATE_SQL, CREATE_CSV_DDL)
  await disk.writeText(REPORT_SQL, REPORT_SRC)
}

// ── checks ──────────────────────────────────────────────────────────────────────────

const downloaded = async (ws: Workspace) => {
  for (const day of DAYS) if (!(await ws.disk.exists(`${LOCAL_CSV}/dt=${day}/part-00000.csv`))) return false
  return true
}

/** ~/air/parquet: rows per day folder (one file each), or a reason it isn't a whole copy yet. */
export async function localParquet(disk: Disk): Promise<{ ok: boolean; files: number; rows: number }> {
  let files = 0
  let rows = 0
  let one = true
  for (const day of DAYS) {
    const dir = `${LOCAL_PQ}/dt=${day}`
    if (!(await disk.isDir(dir))) return { ok: false, files, rows }
    const fs = await parquetFiles(disk, dir)
    if (fs.length !== 1) one = false
    for (const p of fs) {
      const f = parseParquet(await disk.readText(p))
      if (typeof f === 'string' || f.schema.some((c) => c.name === 'dt')) return { ok: false, files, rows }
      files++
      rows += f.num_rows
    }
  }
  return { ok: one && rows === DAYS.length * PER_DAY, files, rows }
}

const converted = async (ws: Workspace) => (await localParquet(ws.disk)).ok

const uploaded = async (ws: Workspace) => {
  const s = await readState(ws.disk)
  return DAYS.every((d) =>
    filesUnder(s, `${PQ_DIR}/dt=${d}`).some(
      (f) => f.endsWith('.parquet') && typeof parseParquet(s.files[f]!.text) !== 'string',
    ),
  )
}

const tableMade = async (ws: Workspace) => {
  const t = (await readMetastore(ws.disk)).tables[keyOf(PQ_TABLE)]
  return !!t && t.format === 'parquet' && t.location === PQ_DIR && DAYS.every((d) => t.partitions.includes(`dt=${d}`))
}

/** The report's numbers, read from a csv2 result file. */
export function parseResult(text: string): Map<string, number> {
  const out = new Map<string, number>()
  for (const line of text.trim().split('\n').slice(1)) {
    const [station, v] = line.split(',').map((x) => x.trim().replace(/^"|"$/g, ''))
    if (station && v !== undefined && v !== '') out.set(station, Number(v))
  }
  return out
}

async function reported(ws: Workspace) {
  if (!(await ws.disk.exists(RESULT))) return false
  const got = parseResult(await ws.disk.readText(RESULT))
  const want = expectedReport()
  const same = got.size === want.size && [...want].every(([k, v]) => Math.abs((got.get(k) ?? NaN) - v) < 0.051)
  if (!same) return false
  const log = await readQueryLog(ws.disk)
  return log.some((q) => q.ok && q.scans.some((sc) => sc.table === keyOf(PQ_TABLE) && sc.partitions === 1))
}

const Q = 'spark-submit'
const BEELINE = 'beeline -u jdbc:hive2://hive:10000'

export const csvToParquet: MissionDef = {
  id: 'csv-to-parquet',
  title: '열 두 개 보려고 CSV 를 통째로 읽는다',
  summary:
    'Hive 표 air_readings (일주일치 미세먼지 CSV, dt 파티션) 의 아침 리포트는 열 두 개만 쓰는데 그날 파일을 다 읽는다. HDFS 에서 내려받아 연습용 Spark 로 dt 폴더 Parquet 로 바꾸고, HDFS 에 옆으로 올리고, STORED AS PARQUET 외부 표를 만들어 리포트를 새 표로 돌린다. 숫자는 같고 읽는 양은 훨씬 적어야 한다.',
  rank: '미들',
  skill: 'Spark · Hive · Python',
  service: 'Dativus',
  from: 'angel',
  chapter: 'columnar-storage',
  names: ['~/air/convert.py', '~/air/create_pq.sql', '~/air/daily_pm10.sql', '~/air/pm10_0315.csv', '~/air/parquet'],
  parSeconds: 720,
  parCommands: 12,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'get',
      label: 'HDFS 의 air_readings 폴더를 ~/air/csv 로 내려받기',
      hint: `\`cat ~/air/README.md\` → \`hdfs dfs -ls ${CSV_DIR}\` → \`hdfs dfs -get ${CSV_DIR} ~/air/csv\` → \`ls ~/air/csv\` (dt= 폴더 7개).`,
      check: downloaded,
    },
    {
      id: 'convert',
      label: 'Spark 로 dt 폴더 Parquet 만들기 (~/air/parquet, 폴더마다 파일 하나)',
      hint: `\`cd ~/air\` → \`code convert.py\` 에서 TODO 줄을 \`${WRITE_DONE}\` 로 → \`${Q} convert.py\` → \`parquet meta parquet\`.`,
      check: converted,
      async stuck(ws) {
        if (!(await ws.disk.isDir(LOCAL_PQ)))
          return (await ws.disk.isDir(`${WORK}/copy`))
            ? '아직 CSV 로 복사만 해요 (copy 폴더). 쓰기 줄을 `.partitionBy("dt").parquet("parquet")` 로 바꿔요.'
            : null
        const r = await localParquet(ws.disk)
        if (!(await ws.disk.isDir(`${LOCAL_PQ}/dt=${DAYS[0]}`)))
          return 'parquet 폴더에 dt= 폴더가 없어요. `.parquet("parquet")` 앞에 `.partitionBy("dt")` 를 넣어요.'
        if (r.rows === DAYS.length * PER_DAY && !r.ok)
          return `파일이 ${r.files}개예요. 폴더마다 하나가 되게 쓰기 전에 \`repartition("dt")\` 를 넣어요.`
        return null
      },
    },
    {
      id: 'put',
      label: `HDFS ${PQ_DIR} 로 올리기 (원본 CSV 는 그대로)`,
      hint: `\`hdfs dfs -put ~/air/parquet ${PQ_DIR}\` → \`hdfs dfs -ls -R ${PQ_DIR}\` → \`hdfs dfs -du -s -h ${CSV_DIR} ${PQ_DIR}\` 로 크기 비교.`,
      check: uploaded,
    },
    {
      id: 'table',
      label: 'STORED AS PARQUET 외부 표 air_readings_pq 만들고 파티션 등록',
      hint: `\`code ~/air/create_pq.sql\` 에서 \`ROW FORMAT …\` 줄과 \`TBLPROPERTIES …\` 를 지우고 \`STORED AS PARQUET\`, \`LOCATION '${PQ_DIR}'\` 로 → \`${BEELINE} -f ~/air/create_pq.sql\` → \`${BEELINE} -e 'MSCK REPAIR TABLE ${PQ_TABLE}'\`.`,
      check: tableMade,
      async stuck(ws) {
        const t = (await readMetastore(ws.disk)).tables[keyOf(PQ_TABLE)]
        if (!t) return null
        if (t.format !== 'parquet' || t.location !== PQ_DIR)
          return `air_readings_pq 가 ${t.format === 'parquet' ? '' : 'TEXTFILE 로, '}${t.location} 를 가리켜요. \`DROP TABLE ${PQ_TABLE}\` 하고 STORED AS PARQUET · LOCATION '${PQ_DIR}' 로 다시 만들어요.`
        return t.partitions.length < DAYS.length
          ? `파티션이 ${t.partitions.length}개예요. MSCK REPAIR TABLE ${PQ_TABLE} 로 폴더를 등록해요.`
          : null
      },
    },
    {
      id: 'report',
      label: `리포트를 새 표로 돌려 ~/air/pm10_0315.csv 에 (숫자는 그대로)`,
      hint: `\`code ~/air/daily_pm10.sql\` 에서 \`FROM ${TABLE}\` 를 \`FROM ${PQ_TABLE}\` 로 → \`cd ~/air\` → \`${BEELINE} --silent=true --outputformat=csv2 -f daily_pm10.sql > pm10_0315.csv\`. 옛 표로도 돌려 INFO 줄의 읽은 양을 비교해 봐요.`,
      check: reported,
      async stuck(ws) {
        if (!(await ws.disk.exists(RESULT))) return null
        const log = await readQueryLog(ws.disk)
        if (!log.some((q) => q.ok && q.scans.some((sc) => sc.table === keyOf(PQ_TABLE))))
          return `결과가 아직 옛 표 (${TABLE}) 에서 나왔어요. daily_pm10.sql 의 FROM 을 ${PQ_TABLE} 로 바꿔요.`
        const got = parseResult(await ws.disk.readText(RESULT))
        return got.size !== expectedReport().size
          ? `결과에 측정소가 ${got.size}곳이에요. ${expectedReport().size}곳이어야 해요. 새 표의 파티션 등록과 변환한 줄 수를 봐요.`
          : null
      },
    },
  ],

  solution: [
    {
      title: '내려받기',
      commands: [
        'cat ~/air/README.md',
        `hdfs dfs -ls ${CSV_DIR}`,
        `hdfs dfs -get ${CSV_DIR} ~/air/csv`,
        'ls ~/air/csv',
      ],
      text: '폴더째 받으면 dt= 폴더 구조가 그대로 온다. Spark 는 그 폴더 이름을 dt 열로 읽는다.',
    },
    {
      title: '변환 코드',
      commands: ['cd ~/air', 'cat convert.py'],
      edit: { file: CONVERT_PY, find: WRITE_TODO, replace: WRITE_DONE },
      text: 'repartition("dt") 로 같은 날을 한 태스크에 모으고, partitionBy("dt") 로 날마다 폴더 하나 · 파일 하나를 쓴다.',
    },
    {
      title: '변환',
      commands: [`${Q} convert.py`, 'parquet meta parquet'],
      text: '파일 7개. memo 처럼 같은 값이 반복되는 열은 사전 압축으로 거의 공짜다.',
    },
    {
      title: '올리기',
      commands: [`hdfs dfs -put ~/air/parquet ${PQ_DIR}`, `hdfs dfs -du -s -h ${CSV_DIR} ${PQ_DIR}`],
      text: '원본은 그대로 두고 옆에 올린다. 문제가 생기면 옛 표로 바로 돌아갈 수 있다.',
    },
    {
      title: '새 표 DDL',
      commands: ['cat create_pq.sql'],
      edit: {
        file: CREATE_SQL,
        find: `ROW FORMAT DELIMITED FIELDS TERMINATED BY ','\nSTORED AS TEXTFILE\nLOCATION '${CSV_DIR}'\nTBLPROPERTIES ('skip.header.line.count'='1');`,
        replace: `STORED AS PARQUET\nLOCATION '${PQ_DIR}';`,
      },
      text: 'Parquet 는 파일 안에 스키마가 있어서 구분자 · 머리줄 설정이 필요 없다.',
    },
    {
      title: '표 만들고 등록',
      commands: [`${BEELINE} -f create_pq.sql`, `${BEELINE} -e 'MSCK REPAIR TABLE ${PQ_TABLE}'`],
      text: '외부 표는 폴더를 가리키기만 한다. 파티션 폴더는 MSCK 로 등록한다.',
    },
    {
      title: '리포트를 새 표로',
      commands: [`${BEELINE} -f daily_pm10.sql`],
      edit: { file: REPORT_SQL, find: `FROM ${TABLE}\n`, replace: `FROM ${PQ_TABLE}\n` },
      text: '먼저 옛 표로 한 번 돌려 INFO 줄의 읽은 양을 본다.',
    },
    {
      title: '결과 저장',
      commands: [`${BEELINE} --silent=true --outputformat=csv2 -f daily_pm10.sql > pm10_0315.csv`, 'cat pm10_0315.csv'],
      text: '숫자는 같고, 새 표는 station · pm10 두 열만 읽어서 읽은 양이 크게 준다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '지윤 님이 미세먼지 원본을 Parquet 로 옮겨 달래요. ~/air/README.md 에 순서가 있어요!',
      },
      {
        from: 'jiyoon',
        text: '아침 리포트가 열 두 개 보려고 CSV 를 통째로 읽어요. 원본은 그대로 두고 Parquet 표를 옆에 만들어 주세요.',
      },
    ],
    steps: {
      convert: [{ from: 'jiyoon', text: '파일 7개, 폴더마다 하나. 좋아요. 이제 HDFS 에 옆으로 올려요.' }],
      put: [
        {
          from: 'jiyoon',
          text: '`du` 로 보면 크기부터 다르죠? 이제 표를 만들어요. Parquet 는 구분자 설정이 필요 없어요.',
        },
      ],
      table: [{ from: 'haneul', text: '새 표 생겼네요! 리포트를 거기로 돌려 보고 숫자가 같은지 알려 주세요.' }],
    },
    complete: [
      { from: 'haneul', text: '숫자 똑같고, 읽은 양은 확 줄었어요. 대시보드 쿼리도 새 표로 바꿀게요.' },
      { from: 'jiyoon', text: '원본은 한 달 두고 지울게요. 다음부터 적재 배치가 처음부터 Parquet 로 쓰게 바꿔요.' },
    ],
  },
}
