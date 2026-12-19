import { compile, loadProject } from '../dbt/engine'
import type { Db } from '../sql/db'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { ranCommand } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 미들 업무 (docs/GAPS_PLAN.md G-6d-2): the app team renames `trip_logs.dist_m` to `distance_m`.
 * Before it happens, find what breaks: `dbt ls -s source:app.trip_logs+` (or the lineage) shows
 * the two dashboards, one of them only because its model reads stg_trips (it would be SKIPped).
 * Write them in impact.md, apply the rename, make stg_trips read the new name but keep giving
 * `dist_m` so nothing downstream changes, and `dbt build` green. Judged by the files, the database
 * and target/run_results.json.
 */
export const DIR = `${HOME}/analytics-dbt`
export const PROJECT = 'dativus'
export const RENAME = 'ALTER TABLE trip_logs RENAME COLUMN dist_m TO distance_m'
export const HIT = ['walk_kpi_dashboard', 'station_ops_dashboard']
export const SAFE = 'line_map_report'
export const MODELS = ['stg_trips', 'stg_stations', 'fct_daily_distance', 'fct_station_trips', 'dim_stations']

const FILES: Record<string, string> = {
  'dbt_project.yml': [
    `name: ${PROJECT}`,
    "version: '2.3.0'",
    'profile: dativus',
    '',
    'models:',
    `  ${PROJECT}:`,
    '    staging:',
    '      +materialized: view',
    '    marts:',
    '      +materialized: table',
    '',
  ].join('\n'),
  'models/staging/sources.yml': [
    'version: 2',
    '',
    'sources:',
    '  - name: app',
    '    schema: public',
    '    tables:',
    '      - name: trip_logs',
    '      - name: station_master',
    '',
  ].join('\n'),
  'models/staging/stg_trips.sql': [
    'select',
    '    id as trip_id,',
    '    member_id,',
    '    station_id,',
    '    dist_m,',
    '    started_at::date as trip_date',
    "from {{ source('app', 'trip_logs') }}",
    '',
  ].join('\n'),
  'models/staging/stg_stations.sql': [
    'select',
    '    id as station_id,',
    '    name as station_name,',
    '    line',
    "from {{ source('app', 'station_master') }}",
    '',
  ].join('\n'),
  'models/marts/fct_daily_distance.sql': [
    '-- 걸음 KPI 대시보드: 날짜별 총 이동 거리',
    'select',
    '    trip_date,',
    '    count(*) as trips,',
    '    sum(dist_m) as total_dist_m',
    "from {{ ref('stg_trips') }}",
    'group by trip_date',
    '',
  ].join('\n'),
  'models/marts/fct_station_trips.sql': [
    '-- 역 운영 대시보드: 역별 이용 건수 (거리는 안 씀)',
    'select',
    '    s.station_name,',
    '    s.line,',
    '    count(*) as trips',
    "from {{ ref('stg_trips') }} t",
    "join {{ ref('stg_stations') }} s on s.station_id = t.station_id",
    'group by s.station_name, s.line',
    '',
  ].join('\n'),
  'models/marts/dim_stations.sql': ["select * from {{ ref('stg_stations') }}", ''].join('\n'),
  'models/schema.yml': [
    'version: 2',
    '',
    'models:',
    '  - name: stg_trips',
    '    columns:',
    '      - name: trip_id',
    '        data_tests: [not_null, unique]',
    '      - name: station_id',
    '        data_tests:',
    '          - relationships:',
    "              to: ref('stg_stations')",
    '              field: station_id',
    '  - name: fct_daily_distance',
    '    columns:',
    '      - name: trip_date',
    '        data_tests: [not_null, unique]',
    '',
    'exposures:',
    '  - name: walk_kpi_dashboard',
    '    type: dashboard',
    '    owner:',
    '      name: 경영지원 (CEO 주간 보고)',
    '    depends_on:',
    "      - ref('fct_daily_distance')",
    '  - name: station_ops_dashboard',
    '    type: dashboard',
    '    owner:',
    '      name: 운영팀',
    '    depends_on:',
    "      - ref('fct_station_trips')",
    '  - name: line_map_report',
    '    type: analysis',
    '    owner:',
    '      name: 기획팀',
    '    depends_on:',
    "      - ref('dim_stations')",
    '',
  ].join('\n'),
  'CHANGE.md': [
    '# 앱팀 변경 예고: trip_logs 열 이름',
    '',
    '앱 2.4 배포 때 이동 기록 표의 거리 열 이름을 바꿔요 (단위를 이름에 다 쓰기로 함).',
    '',
    `    ${RENAME};`,
    '',
    'DBA (윤성호) 승인 받았어요. 오늘 적용해도 돼요.',
    '',
    '데이터팀이 할 것 (마도진):',
    '1. 이 변경으로 깨지는 대시보드 · 리포트를 찾아 impact.md 에 적기 (exposure 이름으로)',
    '2. 변경을 적용하고, dbt 모델이 새 이름을 읽게 고치기',
    '   - 대시보드는 지금 열 이름 (total_dist_m 등) 을 그대로 읽어요. 마트의 열 이름은 바꾸지 말 것',
    '3. dbt build 가 모두 통과',
    '',
  ].join('\n'),
}

async function prepare(disk: Disk) {
  for (const [f, text] of Object.entries(FILES)) {
    const path = `${DIR}/${f}`
    await disk.mkdirp(path.slice(0, path.lastIndexOf('/')))
    await disk.writeText(path, text)
  }
  for (const f of ['impact.md', 'target/run_results.json', 'target/lineage.mmd', 'target/manifest.json'])
    if (await disk.exists(`${DIR}/${f}`)) await disk.pfs.unlink(`${DIR}/${f}`)
}

async function prepareDb(db: Db) {
  const drops = MODELS.map(
    (m) => `DROP VIEW IF EXISTS analytics.${m} CASCADE; DROP TABLE IF EXISTS analytics.${m} CASCADE;`,
  )
  // A view and a table can't share a name, so one of each DROP fails quietly: run them one by one.
  await db.exec('CREATE SCHEMA IF NOT EXISTS analytics')
  for (const d of drops.flatMap((x) => x.split(';').filter((s) => s.trim()))) await db.exec(d).catch(() => {})
  await db.exec(
    `DROP TABLE IF EXISTS trip_logs CASCADE;
     DROP TABLE IF EXISTS station_master CASCADE;
     CREATE TABLE station_master (id integer PRIMARY KEY, name text NOT NULL, line text NOT NULL);
     INSERT INTO station_master VALUES (1, '판교역', '신분당선'), (2, '강남역', '2호선'), (3, '정자역', '분당선');
     CREATE TABLE trip_logs (id serial PRIMARY KEY, member_id integer NOT NULL, station_id integer NOT NULL REFERENCES station_master(id), dist_m integer NOT NULL, started_at timestamp NOT NULL);
     INSERT INTO trip_logs (member_id, station_id, dist_m, started_at) VALUES
       (3, 1, 820, '2026-03-02 08:01'), (7, 2, 1430, '2026-03-02 08:12'), (12, 1, 640, '2026-03-02 18:40'),
       (3, 3, 910, '2026-03-03 08:05'), (21, 2, 1200, '2026-03-03 08:30'), (7, 2, 1380, '2026-03-04 08:11');`,
  )
}

// ── checks ──────────────────────────────────────────────────────────────────────────

const found = (ws: Workspace) =>
  ranCommand(ws, ['shell'], /^dbt\s+(ls|list)\b.*source:app(\.trip_logs)?\+/) ||
  ranCommand(ws, ['shell'], /^dbt\s+(ls|list)\b.*\bstg_trips\+/)

const impact = (ws: Workspace) => ws.disk.readText(`${DIR}/impact.md`).catch(() => '')

async function columns(db: Db, schema: string, table: string) {
  const rows = await db.query<{ c: string }>(
    'SELECT column_name AS c FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2 ORDER BY ordinal_position',
    [schema, table],
  )
  return rows.map((r) => r.c)
}

/** The rename is applied and stg_trips' SQL runs against it. */
async function modelFixed(ws: Workspace) {
  if (!(await columns(ws.db, 'public', 'trip_logs')).includes('distance_m')) return false
  const p = await loadProject(ws.disk, DIR).catch(() => null)
  const m = p?.models.find((x) => x.name === 'stg_trips')
  if (!p || !m) return false
  try {
    const cols = Object.keys(
      (await ws.db.query<Record<string, unknown>>(`SELECT * FROM (${compile(p, m)}) x LIMIT 1`))[0] ?? {},
    )
    return cols.includes('dist_m')
  } catch {
    return false
  }
}

async function results(ws: Workspace) {
  try {
    return JSON.parse(await ws.disk.readText(`${DIR}/target/run_results.json`)) as {
      args: { which: string }
      results: { unique_id: string; status: string }[]
    }
  } catch {
    return null
  }
}

/** The last `dbt build` built every model and passed every test, and the marts kept their columns. */
async function buildGreen(ws: Workspace) {
  if (!(await columns(ws.db, 'public', 'trip_logs')).includes('distance_m')) return false
  const r = await results(ws)
  if (!r || r.args.which !== 'build' || r.results.some((x) => x.status !== 'success' && x.status !== 'pass'))
    return false
  const built = new Set(r.results.map((x) => x.unique_id))
  if (!MODELS.every((m) => built.has(`model.${PROJECT}.${m}`))) return false
  return (await columns(ws.db, 'analytics', 'fct_daily_distance')).join(',') === 'trip_date,trips,total_dist_m'
}

export const martLineageImpact: MissionDef = {
  id: 'mart-lineage-impact',
  title: '열 이름 하나 바뀌면 어디가 깨지나',
  summary:
    '앱팀이 trip_logs.dist_m 을 distance_m 으로 바꾼다. dbt 리니지로 깨질 대시보드를 찾아 impact.md 에 적고, 변경을 적용한 뒤 stg_trips 가 새 이름을 읽되 마트의 열 이름은 그대로 두어 dbt build 를 통과시킨다.',
  rank: '미들',
  skill: 'dbt · SQL',
  service: 'Dativus',
  from: 'devil',
  chapter: 'dbt',
  names: ['~/analytics-dbt/impact.md', 'trip_logs', 'distance_m'],
  parSeconds: 540,
  parCommands: 9,

  setup: prepare,
  prepareWork: prepare,
  setupDb: prepareDb,

  steps: [
    {
      id: 'find',
      label: 'trip_logs 아래로 이어진 것 찾기',
      hint: '`cd ~/analytics-dbt` → `cat CHANGE.md` → `dbt ls -s source:app.trip_logs+` (또는 `dbt docs generate` 뒤 `cat target/lineage.mmd`)',
      check: async (ws) => found(ws),
    },
    {
      id: 'impact',
      label: '깨지는 대시보드를 impact.md 에 (exposure 이름으로)',
      hint: '`dbt ls -s source:app.trip_logs+ --resource-type exposure` 에 나온 이름을 `~/analytics-dbt/impact.md` 에 적어요.',
      check: async (ws) => {
        const t = await impact(ws)
        return HIT.every((h) => t.includes(h))
      },
      async stuck(ws) {
        const t = await impact(ws)
        if (t.includes(HIT[0]!) && !t.includes(HIT[1]!))
          return 'station_ops_dashboard 도 깨져요. 거리를 안 쓰지만 fct_station_trips 가 stg_trips 를 읽어서, stg_trips 가 실패하면 SKIP 되고 어제 숫자에 멈춰요.'
        return null
      },
    },
    {
      id: 'fix',
      label: '변경 적용 + stg_trips 가 새 이름을 읽게 (내보내는 이름은 dist_m 그대로)',
      hint: `\`psql -c "${RENAME}"\` → \`code models/staging/stg_trips.sql\` 에서 \`dist_m,\` 을 \`distance_m as dist_m,\` 으로`,
      check: modelFixed,
      async stuck(ws) {
        if (!(await columns(ws.db, 'public', 'trip_logs')).includes('distance_m')) return null
        const sql = await ws.disk.readText(`${DIR}/models/staging/stg_trips.sql`).catch(() => '')
        if (/distance_m/.test(sql) && !/as\s+dist_m/i.test(sql))
          return '새 이름은 읽었지만 stg_trips 가 이제 distance_m 을 내보내요. 아래 모델 (fct_daily_distance) 은 dist_m 을 읽어요: distance_m as dist_m 으로 이름을 맞춰 주면 아래는 안 고쳐도 돼요.'
        return null
      },
    },
    {
      id: 'build',
      label: 'dbt build 모두 통과 (마트 열 이름은 그대로)',
      hint: '`dbt build` → `Done. PASS=… ERROR=0 SKIP=0`',
      check: buildGreen,
      async stuck(ws) {
        const cols = await columns(ws.db, 'analytics', 'fct_daily_distance')
        if (cols.length && !cols.includes('total_dist_m'))
          return `fct_daily_distance 의 열이 ${cols.join(', ')} 이에요. 대시보드는 total_dist_m 을 읽으니 이름을 되돌려요.`
        const r = await results(ws)
        if (r && r.args.which !== 'build' && r.results.every((x) => x.status === 'success'))
          return 'dbt run 만 했어요. 테스트까지 같이 도는 dbt build 로 확인해요.'
        return null
      },
    },
  ],

  solution: [
    {
      title: '영향 범위',
      commands: [
        'cd ~/analytics-dbt',
        'cat CHANGE.md',
        'dbt ls -s source:app.trip_logs+',
        'dbt ls -s source:app.trip_logs+ --resource-type exposure',
      ],
      text: 'stg_trips 아래로 두 마트, 그 위에 대시보드 둘. line_map_report 는 stg_stations 만 읽어서 상관없다.',
    },
    {
      title: '보고',
      commands: [
        "echo 'walk_kpi_dashboard, station_ops_dashboard: stg_trips 경유. line_map_report 는 영향 없음' > impact.md",
      ],
      text: 'station_ops_dashboard 는 거리를 안 쓰지만, stg_trips 가 실패하면 SKIP 돼서 같이 멈춘다.',
    },
    {
      title: '고치기',
      commands: [`psql -c "${RENAME}"`],
      edit: { file: `${DIR}/models/staging/stg_trips.sql`, find: '    dist_m,', replace: '    distance_m as dist_m,' },
      text: 'dist_m, → distance_m as dist_m, 로. 바뀐 이름은 staging 한 곳에서 흡수하고 아래는 그대로 둔다.',
    },
    {
      title: '확인',
      commands: ['dbt build'],
      text: '모델 5개와 테스트 모두 PASS. 대시보드가 읽는 열 이름은 안 바뀌었다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '앱팀이 trip_logs 열 이름을 바꾼단다. 어디가 깨지는지 먼저 알아 와. ~/analytics-dbt/CHANGE.md.',
      },
      { from: 'haneul', text: '교육 때 한 dbt ls 로 아래쪽을 다 볼 수 있어요. 대시보드는 exposure 로 적혀 있어요.' },
    ],
    steps: {
      find: [
        {
          from: 'haneul',
          text: '두 개 나왔죠? 하나는 거리를 안 쓰는데도 걸려요. 왜 그런지 생각해 보고 impact.md 에 적어요.',
        },
      ],
      impact: [{ from: 'sungho', text: '확인했어요. 열 이름 바꾸는 건 승인돼 있으니 적용하고 모델만 맞춰 주세요.' }],
      fix: [{ from: 'haneul', text: 'staging 한 곳에서 이름을 흡수하면 아래는 손 안 대도 돼요. build 돌려 봐요.' }],
    },
    complete: [
      { from: 'devil', text: '바뀌기 전에 막았네. 다음부터 원천 바꾸는 얘기 나오면 이렇게 먼저 리니지부터 봐.' },
      { from: 'haneul', text: '운영팀 대시보드가 걸리는 거 아무도 몰랐을 거예요. 리니지 덕분이에요!' },
    ],
  },
}
