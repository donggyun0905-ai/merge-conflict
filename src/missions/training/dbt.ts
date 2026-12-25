import { loadProject } from '../../dbt/engine'
import type { Db } from '../../sql/db'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · dbt (미들, before `mart-lineage-impact`, docs/GAPS_PLAN.md G-6d-2): a small dbt
 * project on a practice table: `dbt debug`, `dbt run` builds the staging view, a mart model of my
 * own with `{{ ref() }}`, two column tests on it, then the lineage (`dbt ls -s source:…+` and
 * `dbt docs generate`). Only `edu_dbt_orders`, ~/edu-dbt and its relations in `analytics` are touched.
 */
export const EDU_DIR = `${HOME}/edu-dbt`
export const EDU_TABLE = 'edu_dbt_orders'
export const STG = 'stg_edu_orders'
export const MART = 'edu_daily_sales'

export const FILES: Record<string, string> = {
  'dbt_project.yml': [
    'name: edu_shop',
    "version: '1.0.0'",
    'profile: dativus',
    '',
    'models:',
    '  edu_shop:',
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
    `      - name: ${EDU_TABLE}`,
    '',
  ].join('\n'),
  [`models/staging/${STG}.sql`]: [
    '-- 원천 표를 다듬기만 해요: 이름 맞추기, 취소 주문 빼기',
    'select',
    '    id as order_id,',
    '    ordered_at::date as order_date,',
    '    store,',
    '    amount',
    `from {{ source('app', '${EDU_TABLE}') }}`,
    "where status <> 'cancelled'",
    '',
  ].join('\n'),
  'models/schema.yml': [
    'version: 2',
    '',
    'models:',
    `  - name: ${STG}`,
    '    columns:',
    '      - name: order_id',
    '        data_tests:',
    '          - not_null',
    '          - unique',
    '',
  ].join('\n'),
  'README.md': [
    '# dbt 연습 프로젝트 (edu_shop)',
    '',
    `원천: public.${EDU_TABLE} (주문 한 줄 = 한 건)`,
    `staging/${STG}.sql: 원천을 다듬은 뷰 (이미 있음)`,
    `marts/${MART}.sql: 날짜별 매출 표 (내가 만들 것)`,
    '',
    '명령은 이 폴더 안에서: dbt debug · dbt run · dbt test · dbt ls · dbt docs generate',
    '',
  ].join('\n'),
}

export const MART_SQL = [
  'select',
  '    order_date,',
  '    count(*) as orders,',
  '    sum(amount) as total_amount',
  `from {{ ref('${STG}') }}`,
  'group by order_date',
  '',
].join('\n')

export const MART_TESTS = [
  `  - name: ${MART}`,
  '    columns:',
  '      - name: order_date',
  '        data_tests:',
  '          - not_null',
  '          - unique',
  '',
].join('\n')

async function prepare(disk: Disk) {
  for (const [f, text] of Object.entries(FILES)) {
    const path = `${EDU_DIR}/${f}`
    await disk.mkdirp(path.slice(0, path.lastIndexOf('/')))
    await disk.writeText(path, text)
  }
  await disk.mkdirp(`${EDU_DIR}/models/marts`)
  // An earlier try's mart file: gone, so the practice starts from the README again.
  for (const f of [`models/marts/${MART}.sql`, 'target/run_results.json', 'target/lineage.mmd'])
    if (await disk.exists(`${EDU_DIR}/${f}`)) await disk.pfs.unlink(`${EDU_DIR}/${f}`)
}

async function prepareDb(db: Db) {
  await db.exec(
    `CREATE SCHEMA IF NOT EXISTS analytics;
     DROP TABLE IF EXISTS analytics.${MART} CASCADE;
     DROP VIEW IF EXISTS analytics.${STG} CASCADE;
     DROP TABLE IF EXISTS ${EDU_TABLE} CASCADE;
     CREATE TABLE ${EDU_TABLE} (id serial PRIMARY KEY, ordered_at timestamp NOT NULL, store text NOT NULL, amount integer NOT NULL, status text NOT NULL);
     INSERT INTO ${EDU_TABLE} (ordered_at, store, amount, status) VALUES
       ('2026-03-02 08:10', '판교점', 4500, 'paid'),
       ('2026-03-02 08:40', '판교점', 3200, 'paid'),
       ('2026-03-02 12:05', '강남점', 6100, 'cancelled'),
       ('2026-03-03 09:15', '강남점', 5200, 'paid'),
       ('2026-03-03 18:30', '판교점', 2800, 'paid'),
       ('2026-03-04 07:55', '강남점', 4100, 'paid');`,
  )
}

/** Which of my relations exist in analytics, and as what ('v' view, 'r' table). */
async function relKind(db: Db, name: string) {
  const [r] = await db.query<{ k: string }>(
    `SELECT c.relkind::text AS k FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = 'analytics' AND c.relname = $1`,
    [name],
  )
  return r?.k ?? null
}

async function readResults(ws: Workspace) {
  try {
    return JSON.parse(await ws.disk.readText(`${EDU_DIR}/target/run_results.json`)) as {
      results: { unique_id: string; status: string }[]
    }
  } catch {
    return { results: [] }
  }
}

const martFile = async (ws: Workspace) => ws.disk.readText(`${EDU_DIR}/models/marts/${MART}.sql`).catch(() => '')

async function martBuilt(ws: Workspace) {
  if (!new RegExp(`ref\\(\\s*['"]${STG}['"]\\s*\\)`).test(await martFile(ws))) return false
  if ((await relKind(ws.db, MART)) !== 'r') return false
  const [r] = await ws.db.query<{ n: number }>(`SELECT count(*)::int AS n FROM analytics.${MART}`)
  return r?.n === 3
}

async function testsPass(ws: Workspace) {
  const p = await loadProject(ws.disk, EDU_DIR).catch(() => null)
  const mine = p?.tests.filter((t) => t.model === MART && t.column === 'order_date') ?? []
  if (!mine.some((t) => t.kind === 'unique') || !mine.some((t) => t.kind === 'not_null')) return false
  const passed = new Set((await readResults(ws)).results.filter((r) => r.status === 'pass').map((r) => r.unique_id))
  return mine.every((t) => passed.has(`test.edu_shop.${t.name}`))
}

async function lineageSeen(ws: Workspace) {
  const mmd = await ws.disk.readText(`${EDU_DIR}/target/lineage.mmd`).catch(() => '')
  return (
    mmd.includes(MART) && ranCommand(ws, ['shell'], new RegExp(`^dbt\\s+(ls|list)\\b.*source:app(\\.${EDU_TABLE})?\\+`))
  )
}

export const dbtTraining: MissionDef = {
  id: 'edu-dbt-basics',
  title: '기초 교육: dbt 로 SQL 모델 쌓기',
  summary: `연습 프로젝트 ~/edu-dbt 에서 dbt run 으로 뷰를 만들고, ref() 를 쓰는 날짜별 매출 표 ${MART} 와 그 테스트를 더한 뒤, 리니지 (dbt ls · docs generate) 를 본다.`,
  rank: '미들',
  skill: 'dbt · SQL',
  service: '기초 교육',
  from: 'angel',
  chapter: 'dbt',
  names: [EDU_TABLE, '~/edu-dbt', MART],
  parSeconds: 480,
  parCommands: 9,

  setup: prepare,
  prepareWork: prepare,
  setupDb: prepareDb,

  steps: [
    {
      id: 'debug',
      label: '프로젝트 폴더에서 dbt debug',
      hint: '`cd ~/edu-dbt` → `cat README.md` → `dbt debug` (폴더 밖이면 dbt_project.yml 을 못 찾아요)',
      gui: 'dbt 는 따로 앱이 없어요. **코드** 앱에서 ~/edu-dbt/README.md 를 열어 보고, **터미널** 앱에서 ~/edu-dbt 로 가서 dbt debug.',
      check: async (ws) => ranCommand(ws, ['shell'], /^dbt\s+debug\b/),
    },
    {
      id: 'run',
      label: `dbt run 으로 ${STG} 뷰 만들기`,
      hint: `\`dbt run\` → \`psql -c "select * from analytics.${STG}"\` (취소 주문 하나가 빠져서 5줄)`,
      gui: `**터미널** 앱에서 dbt run, 그다음 **DB 클라이언트** 의 analytics 스키마에서 ${STG} 를 열어 봐요.`,
      check: async (ws) => (await relKind(ws.db, STG)) === 'v',
    },
    {
      id: 'mart',
      label: `ref() 로 날짜별 매출 표 ${MART} 만들기`,
      hint: `\`code models/marts/${MART}.sql\` 에 \`select order_date, count(*) as orders, sum(amount) as total_amount from {{ ref('${STG}') }} group by order_date\` → \`dbt run -s ${MART}\``,
      gui: `**코드** 앱에서 models/marts 에 새 파일 ${MART}.sql 을 만들어 저장하고, 터미널에서 dbt run -s ${MART}.`,
      check: martBuilt,
      async stuck(ws) {
        const sql = await martFile(ws)
        if (sql && new RegExp(`\\b(public\\.)?${EDU_TABLE}\\b|analytics\\.${STG}`).test(sql))
          return `표 이름을 직접 썼어요. {{ ref('${STG}') }} 로 쓰면 dbt 가 순서와 스키마를 알아서 맞추고 리니지에도 이어져요.`
        if (sql && (await relKind(ws.db, MART)) === 'v')
          return 'marts 폴더는 dbt_project.yml 에서 table 이라 dbt run 으로 만들면 표가 돼요. dbt run -s 로 다시 만들어요.'
        return null
      },
    },
    {
      id: 'test',
      label: `${MART}.order_date 에 not_null · unique 테스트 → dbt test 통과`,
      hint: `\`code models/schema.yml\` 의 models: 아래에 \`- name: ${MART}\` · columns · order_date · data_tests: [not_null, unique] → \`dbt test\``,
      gui: '**코드** 앱으로 models/schema.yml 을 열어 모델 하나를 더 적고 저장 → 터미널에서 dbt test.',
      check: testsPass,
    },
    {
      id: 'lineage',
      label: '리니지: 원천에서 어디까지 이어지나',
      hint: `\`dbt ls -s source:app.${EDU_TABLE}+\` → \`dbt docs generate\` → \`cat target/lineage.mmd\``,
      gui: '터미널에서 dbt docs generate 뒤, **코드** 앱에서 target/lineage.mmd 를 열면 원천 → 모델 순서가 보여요 (문서 작업실의 다이어그램 칸에 붙여 넣으면 그림으로).',
      check: lineageSeen,
    },
  ],

  solution: [
    {
      title: '프로젝트 보기',
      commands: ['cd ~/edu-dbt', 'cat README.md', 'dbt debug'],
      text: 'dbt 는 dbt_project.yml 이 있는 폴더에서 돌아요. models/ 아래 .sql 하나가 모델 하나예요.',
    },
    {
      title: '첫 run',
      commands: ['dbt run', `psql -c "select * from analytics.${STG}"`],
      text: 'source() 는 원천 표, 결과는 analytics 스키마에. staging 폴더는 뷰.',
    },
    {
      title: 'ref 로 쌓기',
      commands: [
        `echo "select order_date, count(*) as orders, sum(amount) as total_amount from {{ ref('${STG}') }} group by order_date" > models/marts/${MART}.sql`,
        `dbt run -s ${MART}`,
      ],
      text: `${MART}.sql (에디터로 써도 돼요):\n${MART_SQL}\nref() 를 쓰면 dbt 가 ${STG} 를 먼저 만들어요.`,
    },
    {
      title: '테스트 쓰기',
      edit: {
        file: `${EDU_DIR}/models/schema.yml`,
        find: '          - unique\n',
        replace: `          - unique\n${MART_TESTS}`,
      },
      text: `schema.yml 의 models: 아래에 더하기 (에디터로):\n${MART_TESTS}`,
    },
    {
      title: '테스트 돌리기',
      commands: ['dbt test'],
      text: '테스트는 "틀린 줄이 몇 개냐" 를 세는 SQL 이에요. 0 이면 PASS.',
    },
    {
      title: '리니지',
      commands: [`dbt ls -s source:app.${EDU_TABLE}+`, 'dbt docs generate', 'cat target/lineage.mmd'],
      text: '+ 를 뒤에 붙이면 아래로 (이걸 읽는 모든 것), 앞에 붙이면 위로 (이게 읽는 모든 것).',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '다음 일 전에 dbt 교육이에요. {{haneul}} 님이 해 줄 거예요.' },
      {
        from: 'haneul',
        text: '새벽 리포트 SQL 이 서로 얽혀서 순서 맞추기가 힘들었는데, dbt 가 그걸 해 줘요. ~/edu-dbt 에 연습 프로젝트 만들어 뒀어요. 들어가서 dbt debug 부터!',
      },
    ],
    steps: {
      debug: [{ from: 'haneul', text: '연결 OK. 이제 dbt run 한 번. staging 모델이 뷰로 생겨요.' }],
      run: [
        {
          from: 'haneul',
          text: `이제 진짜 일. marts 폴더에 ${MART}.sql 을 만들어요. 표 이름 대신 {{ ref('${STG}') }} 로 읽는 게 핵심이에요.`,
        },
      ],
      mart: [{ from: 'haneul', text: '날짜 3개, 표로 생겼죠? 날짜가 겹치면 안 되니까 테스트로 막아 둬요.' }],
      test: [{ from: 'haneul', text: '테스트 통과! 마지막으로 원천 표에서 어디까지 이어지나 봐요.' }],
    },
    complete: [
      {
        from: 'haneul',
        text: 'dbt 교육 끝! source → staging → marts, ref 로 잇고, 테스트로 지키고, ls 로 영향 범위를 봐요. 다음 일에서 바로 써요.',
      },
    ],
  },
}
