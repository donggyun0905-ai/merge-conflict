import { describe, expect, it } from 'vitest'
import { loadProject, lineage, select } from '../dbt/engine'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

const DIR = `${HOME}/shop_dbt`

const FILES: Record<string, string> = {
  'dbt_project.yml':
    "name: shop\nversion: '1.0.0'\nprofile: shop\nmodels:\n  shop:\n    staging:\n      +materialized: view\n    marts:\n      +materialized: table\n",
  'models/staging/sources.yml':
    'version: 2\nsources:\n  - name: app\n    schema: public\n    tables:\n      - name: shop_users\n      - name: shop_orders\n',
  'models/staging/stg_users.sql': "select id, name, grade from {{ source('app', 'shop_users') }}\n",
  'models/staging/stg_orders.sql': "select id, user_id, amount from {{ source('app', 'shop_orders') }}\n",
  'models/marts/fct_sales.sql':
    "select u.grade, sum(o.amount) as total\nfrom {{ ref('stg_orders') }} o join {{ ref('stg_users') }} u on u.id = o.user_id\ngroup by u.grade\n",
  'models/marts/schema.yml': [
    'version: 2',
    'models:',
    '  - name: stg_users',
    '    columns:',
    '      - name: id',
    '        data_tests: [not_null, unique]',
    '      - name: grade',
    '        data_tests:',
    '          - accepted_values:',
    "              values: ['gold', 'silver']",
    '  - name: stg_orders',
    '    columns:',
    '      - name: user_id',
    '        data_tests:',
    '          - relationships:',
    "              to: ref('stg_users')",
    '              field: id',
    'exposures:',
    '  - name: sales_dashboard',
    '    type: dashboard',
    '    owner:',
    '      name: 데이터팀',
    '    depends_on:',
    "      - ref('fct_sales')",
    '',
  ].join('\n'),
}

async function ready() {
  const t = testWorkspace(freshDisk())
  for (const [f, text] of Object.entries(FILES)) {
    const path = `${DIR}/${f}`
    await t.ws.disk.mkdirp(path.slice(0, path.lastIndexOf('/')))
    await t.ws.disk.writeText(path, text)
  }
  await t.ws.db.exec(`
    CREATE TABLE shop_users (id int, name text, grade text);
    CREATE TABLE shop_orders (id int, user_id int, amount int);
    INSERT INTO shop_users VALUES (1, 'a', 'gold'), (2, 'b', 'silver');
    INSERT INTO shop_orders VALUES (1, 1, 100), (2, 2, 50), (3, 1, 20);`)
  t.ws.cwd = `${DIR}/models`
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).trimEnd()
  }
  return { ...t, run }
}

describe('dbt (G-6d-1)', { timeout: 60_000 }, () => {
  it('프로젝트를 읽고 리니지를 그린다', async () => {
    const t = await ready()
    const p = await loadProject(t.ws.disk, DIR)
    expect(p.models.map((m) => `${m.name}:${m.materialized}`).sort()).toEqual([
      'fct_sales:table',
      'stg_orders:view',
      'stg_users:view',
    ])
    expect(p.tests).toHaveLength(4)
    expect(select(p, ['source:app.shop_users+']).map((n) => `${n.kind}:${n.name}`)).toEqual([
      'source:app.shop_users',
      'model:stg_users',
      'model:fct_sales',
      'exposure:sales_dashboard',
    ])
    const mmd = lineage(p)
    expect(mmd).toContain('source_app_shop_users --> model_stg_users')
    expect(mmd).toContain('model_fct_sales --> exposure_sales_dashboard')
  })

  it('dbt 폴더 밖에서는 프로젝트가 없다고 한다', async () => {
    const t = await ready()
    t.ws.cwd = HOME
    expect(await t.run('dbt run')).toContain('No dbt_project.yml found')
    expect(await t.run('dbt --version')).toContain('installed: 1.8.7')
  })

  it('run 은 순서대로 만들고, test 는 통과, ls 는 영향 범위를 보여 준다', async () => {
    const t = await ready()
    const out = await t.run('dbt run')
    expect(out).toContain('Done. PASS=3 WARN=0 ERROR=0 SKIP=0 TOTAL=3')
    expect(out.indexOf('model analytics.fct_sales')).toBeGreaterThan(out.indexOf('model analytics.stg_users'))
    const [row] = await t.ws.db.query<{ total: number }>(
      "SELECT total::int AS total FROM analytics.fct_sales WHERE grade = 'gold'",
    )
    expect(row?.total).toBe(120)
    expect(await t.run('dbt test')).toContain('Done. PASS=4 WARN=0 ERROR=0 SKIP=0 TOTAL=4')
    expect((await t.run('dbt ls -s source:app.shop_users+')).split('\n')).toEqual([
      'exposure:shop.sales_dashboard',
      'shop.marts.fct_sales',
      'shop.staging.stg_users',
      'source:shop.app.shop_users',
    ])
    expect(await t.run('dbt ls -s source:app.shop_orders+ --resource-type exposure')).toBe(
      'exposure:shop.sales_dashboard',
    )
    expect(await t.run('dbt compile -s stg_users')).toContain('from "public"."shop_users"')
  })

  it('원천 컬럼이 바뀌면 그 모델이 깨지고 아래는 SKIP, 테스트 실패도 잡는다', async () => {
    const t = await ready()
    await t.run('dbt run')
    await t.ws.db.exec("INSERT INTO shop_users VALUES (3, 'c', 'vip')")
    const failing = await t.run('dbt test -s stg_users')
    expect(failing).toContain('FAIL 1 accepted_values_stg_users_grade__gold__silver')
    expect(failing).toContain('ERROR=1')
    await t.ws.db.exec('ALTER TABLE shop_users RENAME COLUMN grade TO tier')
    const out = await t.run('dbt run')
    expect(out).toContain('Database Error in model stg_users')
    expect(out).toContain('SKIP relation analytics.fct_sales')
    expect(out).toContain('PASS=1 WARN=0 ERROR=1 SKIP=1 TOTAL=3')
  })

  it('docs generate 는 manifest 와 lineage.mmd 를 쓴다', async () => {
    const t = await ready()
    expect(await t.run('dbt docs generate')).toContain('lineage.mmd')
    const manifest = JSON.parse(await t.ws.disk.readText(`${DIR}/target/manifest.json`))
    expect(manifest.exposures['exposure.shop.sales_dashboard'].depends_on.nodes).toEqual(['model.shop.fct_sales'])
    expect(await t.ws.disk.readText(`${DIR}/target/lineage.mmd`)).toMatch(/^flowchart LR/)
  })

  it('없는 ref 는 컴파일 에러', async () => {
    const t = await ready()
    await t.ws.disk.writeText(`${DIR}/models/marts/bad.sql`, "select * from {{ ref('nope') }}\n")
    expect(await t.run('dbt run')).toContain("depends on a node named 'nope' which was not found")
  })
})
