import { forgetTable, keyOf, prune, readMetastore, readQueryLog, saveMetastore } from '../hive/engine'
import { readState, saveState, seedDirs, seedFile } from '../hdfs/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { ranCommand } from '../terminal/workspace'
import { dealtMission, perDeal } from './dealt'
import type { MissionDef } from './types'

/**
 * 미들 업무 (데이터 플랫폼, docs/GAPS_PLAN.md G-6a): 김하늘's morning report on the year-long Hive
 * table `access_logs`. The monthly query wraps the partition key in a function
 * (`substr(dt, 1, 7) = '2026-02'`), so it reads all 364 days and fills the cluster queue; and the
 * daily error count says 0 because last night's folder `dt=2026-03-06` was loaded into HDFS but never
 * registered. Rewrite the condition so only February is read, register the new day, and send the
 * day's error count. Judged by the SQL file (what `prune` would read), the metastore, the engine's
 * query log and the saved result.
 */
export const LOGS = '/warehouse/access_logs'
export const TABLE = 'access_logs'
const KEY = keyOf(TABLE)
export const REPORT_DIR = `${HOME}/reports`
export const MONTHLY = `${REPORT_DIR}/monthly_active.sql`
export const DAILY = `${REPORT_DIR}/daily_errors.sql`
export const RESULT = `${REPORT_DIR}/errors_0306.csv`
export const LAST_DAY = '2026-03-06'

/** 2025-03-07 … 2026-03-06 (one year of days). */
export const LOG_DAYS: string[] = (() => {
  const out: string[] = []
  const end = Date.UTC(2026, 2, 6)
  for (let i = 364; i >= 0; i--) out.push(new Date(end - i * 86_400_000).toISOString().slice(0, 10))
  return out
})()
/** The month 김하늘 is counting: its name, and the first days of it and of the next. */
const month = () =>
  perDeal(
    { ym: '2026-02', name: '2월', next: '2026-03-01' },
    { ym: '2026-01', name: '1월', next: '2026-02-01' },
    { ym: '2025-12', name: '12월', next: '2026-01-01' },
    { ym: '2025-11', name: '11월', next: '2025-12-01' },
  )
const monthDays = () => LOG_DAYS.filter((d) => d.startsWith(month().ym))
const lastOf = () => monthDays().at(-1)!

/** One day of access logs: user_id,path,status,ts. The last day has a burst of 503s. */
export function logCsv(day: string): string {
  const d = LOG_DAYS.indexOf(day)
  const paths = ['/api/bus', '/api/dust', '/api/stations', '/api/favorites']
  const lines = ['user_id,path,status,ts']
  // Yesterday was busier: that many calls, and all but the first few failed.
  const [calls, fine] = day === LAST_DAY ? perDeal([4, 1], [7, 2], [9, 2], [8, 4]) : [4, 0]
  for (let i = 0; i < calls!; i++) {
    const status = day === LAST_DAY ? (i < fine! ? 200 : 503) : (i + d) % 4 === 0 ? 500 : 200
    lines.push(
      `${1 + ((i * 11 + d * 7) % 60)},${paths[(i + d) % 4]},${status},${day} ${String(7 + i).padStart(2, '0')}:1${i}:00`,
    )
  }
  return lines.join('\n') + '\n'
}

export const errorsOn = (day: string) =>
  logCsv(day)
    .split('\n')
    .slice(1)
    .filter((l) => /,5\d\d,/.test(l)).length

export const monthlySql = () => `-- 월간 활성 사용자 (MAU) · 김하늘
-- 매일 아침 beeline -f 로 돌려요. 요즘 40분씩 걸려서 클러스터 큐를 혼자 다 써요.
SELECT count(DISTINCT user_id) AS mau
FROM access_logs
WHERE substr(dt, 1, 7) = '${month().ym}';
`

export const DAILY_SQL = `-- 어제 5xx 오류 수 · 매일 아침 #ops 에 올려요
SELECT count(*) AS errors
FROM access_logs
WHERE dt = '${LAST_DAY}' AND status >= 500;
`

const readme = () => `# 아침 리포트 두 개가 이상해요 (김하늘)

1. monthly_active.sql: ${month().name} MAU 하나 구하는데 40분. 다른 팀 배치가 줄을 서요.
   EXPLAIN 으로 몇 개 파티션을 읽는지 봐 주세요. ${month().name}치 (${monthDays().length}일) 만 읽어야 해요.
2. daily_errors.sql: 어제 (3/6) 5xx 가 0 으로 나와요. 근데 #ops 에서는 503 이 터졌대요.
   야간 적재는 끝났어요: hdfs dfs -ls /warehouse/access_logs | tail -3
3. 고친 다음 어제 오류 수를 csv 로 남겨 주세요:
   beeline -u jdbc:hive2://hive:10000 --silent=true --outputformat=csv2 -f daily_errors.sql > errors_0306.csv
`

async function prepare(disk: Disk) {
  const s = await readState(disk)
  for (const p of Object.keys(s.files)) if (p.startsWith(LOGS + '/')) delete s.files[p]
  s.dirs = s.dirs.filter((d) => d !== LOGS && !d.startsWith(LOGS + '/'))
  seedDirs(s, LOGS)
  const now = Date.now()
  for (const day of LOG_DAYS) seedFile(s, `${LOGS}/dt=${day}/part-00000.csv`, logCsv(day), 3, now - 86_400_000)
  await saveState(disk, s)

  await forgetTable(disk, TABLE)
  const m = await readMetastore(disk)
  m.tables[KEY] = {
    db: 'default',
    name: TABLE,
    columns: [
      { name: 'user_id', type: 'int' },
      { name: 'path', type: 'string' },
      { name: 'status', type: 'int' },
      { name: 'ts', type: 'timestamp' },
    ],
    partitionKeys: [{ name: 'dt', type: 'string' }],
    location: LOGS,
    delimiter: ',',
    header: true,
    // Last night's folder is in HDFS but was never registered.
    partitions: LOG_DAYS.filter((d) => d !== LAST_DAY).map((d) => `dt=${d}`),
  }
  await saveMetastore(disk, m)

  await disk.mkdirp(REPORT_DIR)
  await disk.writeText(`${REPORT_DIR}/README.md`, readme())
  await disk.writeText(MONTHLY, monthlySql())
  await disk.writeText(DAILY, DAILY_SQL)
  if (await disk.exists(RESULT)) await disk.writeText(RESULT, '')
}

const scans = async (ws: Workspace) =>
  (await readQueryLog(ws.disk)).filter((q) => q.ok).flatMap((q) => q.scans.filter((sc) => sc.table === KEY))

/** What the monthly SQL file would read now. */
async function monthlyReads(ws: Workspace): Promise<string[] | null> {
  const t = (await readMetastore(ws.disk)).tables[KEY]
  if (!t || !(await ws.disk.exists(MONTHLY))) return null
  return prune(await ws.disk.readText(MONTHLY), t)
}

async function monthlyFixed(ws: Workspace): Promise<boolean> {
  const reads = await monthlyReads(ws)
  if (!reads || reads.length !== monthDays().length || !monthDays().every((d) => reads.includes(`dt=${d}`)))
    return false
  const text = await ws.disk.readText(MONTHLY)
  return (
    /count\s*\(\s*distinct\s+user_id\s*\)/i.test(text) &&
    (await scans(ws)).some((sc) => sc.partitions === monthDays().length)
  )
}

async function registered(ws: Workspace) {
  return !!(await readMetastore(ws.disk)).tables[KEY]?.partitions.includes(`dt=${LAST_DAY}`)
}

async function resultSaved(ws: Workspace) {
  if (!(await ws.disk.exists(RESULT))) return false
  const lines = (await ws.disk.readText(RESULT)).trim().split('\n')
  return lines.at(-1)?.trim() === String(errorsOn(LAST_DAY))
}

export const hivePartitionScan: MissionDef = dealtMission(() => ({
  id: 'hive-partition-scan',
  title: `${month().name} MAU 하나에 1년치를 읽는다`,
  summary: `Hive 표 access_logs (1년치, 날짜 파티션) 위의 아침 리포트 둘이 이상하다. 월간 쿼리는 dt 에 함수를 씌워 364일을 다 읽고, 어제 오류 수는 새 파티션이 등록되지 않아 0 이다. ${month().name}만 읽게 고치고, 어제 파티션을 등록하고, 오류 수를 csv 로 남긴다.`,
  rank: '미들',
  skill: 'Hive · Trino · SQL',
  service: 'Dativus',
  from: 'angel',
  chapter: 'hive-partitions',
  names: ['~/reports/monthly_active.sql', '~/reports/daily_errors.sql', '~/reports/errors_0306.csv'],
  parSeconds: 600,
  parCommands: 9,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'explain',
      label: '월간 쿼리가 몇 개 파티션을 읽는지 EXPLAIN 으로 보기',
      hint: `\`cat ~/reports/README.md\` → \`beeline -u jdbc:hive2://hive:10000\` → \`EXPLAIN SELECT count(DISTINCT user_id) FROM access_logs WHERE substr(dt, 1, 7) = '${month().ym}';\` → \`partitions: 364 of 364\`.`,
      check: async (ws) => ranCommand(ws, ['shell'], /\bexplain\b[\s\S]*access_logs/i),
    },
    {
      id: 'monthly',
      label: `monthly_active.sql 이 ${month().name} (${monthDays().length}개 파티션) 만 읽게 고치고 돌리기`,
      hint: `\`code ~/reports/monthly_active.sql\` (또는 vim) 에서 \`WHERE dt BETWEEN '${month().ym}-01' AND '${lastOf()}'\` (또는 \`dt >= '${month().ym}-01' AND dt < '${month().next}'\`). 저장 → \`beeline -u jdbc:hive2://hive:10000 -f ~/reports/monthly_active.sql\` 의 INFO 줄이 \`파티션 ${monthDays().length}/364\`.`,
      check: monthlyFixed,
      stuck: async (ws) => {
        const reads = await monthlyReads(ws)
        if (!reads) return null
        if (reads.length === monthDays().length) return '파일은 맞게 고쳤어요. 이제 beeline -f 로 한 번 돌려요.'
        if ((await ws.disk.readText(MONTHLY)) !== monthlySql() && reads.length > monthDays().length)
          return `아직 ${reads.length}개 파티션을 읽어요. dt 에 함수 (substr · to_date) 를 씌우지 말고, dt 를 '${month().ym}-01' 같은 글자와 그대로 비교해요.`
        return null
      },
    },
    {
      id: 'partition',
      label: `어제 (${LAST_DAY}) 파티션 등록하기`,
      hint: "`hdfs dfs -ls /warehouse/access_logs | tail -3` 로 폴더는 있는 것 확인 → beeline 에서 `SHOW PARTITIONS access_logs;` 끝이 3/5 → `MSCK REPAIR TABLE access_logs;` (또는 `ALTER TABLE access_logs ADD PARTITION (dt='2026-03-06');`).",
      check: registered,
    },
    {
      id: 'result',
      label: '어제 5xx 오류 수를 ~/reports/errors_0306.csv 로',
      hint: '`cd ~/reports` → `beeline -u jdbc:hive2://hive:10000 --silent=true --outputformat=csv2 -f daily_errors.sql > errors_0306.csv` → `cat errors_0306.csv` (errors 다음 줄에 숫자).',
      check: resultSaved,
      stuck: async (ws) => {
        if (!(await ws.disk.exists(RESULT))) return null
        const last = (await ws.disk.readText(RESULT)).trim().split('\n').at(-1)?.trim()
        return last === '0' ? '0 이 나왔어요. 3/6 파티션이 등록됐는지 먼저 봐요 (SHOW PARTITIONS).' : null
      },
    },
  ],

  solution: [
    {
      title: '얼마나 읽나',
      commands: [
        'cat ~/reports/README.md',
        'beeline -u jdbc:hive2://hive:10000',
        `EXPLAIN SELECT count(DISTINCT user_id) FROM access_logs WHERE substr(dt, 1, 7) = '${month().ym}';`,
      ],
      text: 'dt 에 substr 을 씌우면 Hive 는 어느 폴더가 맞는지 미리 알 수 없어서 364개를 모두 읽는다.',
    },
    {
      title: `${month().name}만`,
      commands: ['!quit'],
      edit: {
        file: MONTHLY,
        find: `WHERE substr(dt, 1, 7) = '${month().ym}';`,
        replace: `WHERE dt BETWEEN '${month().ym}-01' AND '${lastOf()}';`,
      },
      text: '파티션 열은 그대로 비교한다. 날짜 글자 (YYYY-MM-DD) 는 글자 순서가 날짜 순서라 BETWEEN 이 된다.',
    },
    {
      title: '돌려 보기',
      commands: ['beeline -u jdbc:hive2://hive:10000 -f ~/reports/monthly_active.sql'],
      text: `INFO 줄의 파티션 수가 ${monthDays().length}/364 인지 본다.`,
    },
    {
      title: '어제 파티션',
      commands: [
        'hdfs dfs -ls /warehouse/access_logs',
        "beeline -u jdbc:hive2://hive:10000 -e 'MSCK REPAIR TABLE access_logs'",
      ],
      text: '야간 적재가 HDFS 에 폴더를 썼지만 메타스토어에 등록하지 않아 조회에 안 나왔다. 적재 배치 끝에 MSCK REPAIR (또는 ADD PARTITION) 을 넣어야 한다.',
    },
    {
      title: '결과',
      commands: [
        'cd ~/reports',
        'beeline -u jdbc:hive2://hive:10000 --silent=true --outputformat=csv2 -f daily_errors.sql > errors_0306.csv',
        'cat errors_0306.csv',
      ],
      text: '--silent=true 는 접속 안내 · INFO 줄을 빼고, csv2 는 표 대신 쉼표로 쓴다. 파일로 남겨 공유할 때 쓴다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'angel',
        text: '하늘 님 아침 리포트가 이상하대요. 하나는 너무 느리고, 하나는 숫자가 틀리고요. ~/reports/README.md 를 봐 주세요!',
      },
      {
        from: 'haneul',
        text: '월간 쿼리가 40분이에요. 다른 팀이 줄 섰다고 연락 왔어요. 그리고 어제 오류가 0 이래요. 그럴 리가 없는데요.',
      },
    ],
    steps: {
      explain: [{ from: 'haneul', text: '364 of 364… 제가 1년치를 매일 읽고 있었네요.' }],
      monthly: [{ from: 'haneul', text: `${monthDays().length}/364. 이제 1분도 안 걸려요. 고마워요!` }],
      partition: [{ from: 'haneul', text: '적재 배치 끝에 MSCK 가 빠져 있었어요. 배치에 한 줄 넣을게요.' }],
    },
    complete: [
      { from: 'haneul', text: '어제 503 이 진짜 있었네요. #ops 에 올렸어요.' },
      { from: 'angel', text: '파티션 열에는 함수 금지, 새 폴더는 등록. 오늘 두 개 다 배웠네요!' },
    ],
  },
}))
