import { parse as parseYaml } from 'yaml'
import type { Db } from '../sql/db'
import type { Disk } from '../terminal/fs'

/**
 * dbt Core 1.8 with the postgres adapter, on the company database (docs/GAPS_PLAN.md G-6d). A
 * project is a folder with dbt_project.yml; models are .sql files under models/ with
 * `{{ ref('…') }}`, `{{ source('…', '…') }}` and `{{ config(materialized='…') }}`; .yml files
 * there declare sources, column tests (not_null · unique · accepted_values · relationships) and
 * exposures (the dashboards that read a model). `dbt run` builds the models in dependency order
 * into the schema `analytics` (a failed model skips everything downstream of it), `dbt test` runs
 * the tests as SQL, `dbt ls` answers selections (`+x`, `x+`, `source:app.members+`), and
 * `dbt docs generate` writes target/manifest.json and the lineage as target/lineage.mmd (Mermaid,
 * opened in the 문서 작업실 like any diagram). An `incremental` model is built whole the first time (or with
 * --full-refresh); after that only the rows of its SELECT are added, with `{% if is_incremental() %}` and
 * `{{ this }}` in force, and with a unique_key they replace the rows of the same key.
 */

export const DBT_VERSION = '1.8.7'
export const TARGET_SCHEMA = 'analytics'

export interface Model {
  name: string
  /** Path from the project root (models/marts/fct_x.sql). */
  path: string
  /** models/<folder>/… : staging, marts. */
  folder: string
  sql: string
  refs: string[]
  sources: [string, string][]
  materialized: 'view' | 'table' | 'incremental'
  /** config(unique_key=…): a row that comes again replaces the one already there. */
  uniqueKey: string[]
}
export interface Source {
  name: string
  schema: string
  tables: string[]
}
export interface Test {
  name: string
  model: string
  column: string
  kind: 'not_null' | 'unique' | 'accepted_values' | 'relationships'
  values?: string[]
  to?: string
  field?: string
}
export interface Exposure {
  name: string
  type: string
  owner: string
  refs: string[]
}
export interface Project {
  name: string
  root: string
  models: Model[]
  sources: Source[]
  tests: Test[]
  exposures: Exposure[]
}

export class DbtError extends Error {}

const REF = /\{\{\s*ref\(\s*['"]([\w.-]+)['"]\s*\)\s*\}\}/g
const SOURCE = /\{\{\s*source\(\s*['"]([\w-]+)['"]\s*,\s*['"]([\w-]+)['"]\s*\)\s*\}\}/g
const CONFIG = /\{\{\s*config\(([^)]*)\)\s*\}\}/

/** The folder holding dbt_project.yml, from cwd upward. */
export async function findRoot(disk: Disk, cwd: string): Promise<string | null> {
  let dir = cwd
  for (;;) {
    if (await disk.exists(`${dir}/dbt_project.yml`)) return dir
    if (dir === '/' || !dir) return null
    dir = dir.slice(0, dir.lastIndexOf('/')) || '/'
  }
}

async function walk(disk: Disk, dir: string): Promise<string[]> {
  if (!(await disk.isDir(dir))) return []
  const out: string[] = []
  for (const name of (await disk.pfs.readdir(dir)).sort()) {
    const path = `${dir}/${name}`
    if (await disk.isDir(path)) out.push(...(await walk(disk, path)))
    else out.push(path)
  }
  return out
}

const yamlRef = (s: unknown) => (typeof s === 'string' ? /ref\(\s*['"]([\w.-]+)['"]\s*\)/.exec(s)?.[1] : undefined)

/** Read the whole project. Throws DbtError with dbt's wording for what it can't parse. */
export async function loadProject(disk: Disk, root: string): Promise<Project> {
  let conf: Record<string, unknown>
  try {
    conf = (parseYaml(await disk.readText(`${root}/dbt_project.yml`)) ?? {}) as Record<string, unknown>
  } catch (e) {
    throw new DbtError(
      `Runtime Error\n  Syntax error near line ${(e as { linePos?: { line: number }[] }).linePos?.[0]?.line ?? '?'}\n  dbt_project.yml 을 읽을 수 없어요: ${(e as Error).message}`,
    )
  }
  const name = String(conf.name ?? 'project')
  const folderConf = ((conf.models as Record<string, unknown> | undefined)?.[name] ?? {}) as Record<
    string,
    Record<string, string>
  >
  const files = await walk(disk, `${root}/models`)
  const models: Model[] = []
  for (const file of files.filter((f) => f.endsWith('.sql'))) {
    const sql = await disk.readText(file)
    const rel = file.slice(root.length + 1)
    const folder = rel.split('/')[1] && rel.split('/').length > 2 ? rel.split('/')[1]! : ''
    const cfg = CONFIG.exec(sql)?.[1] ?? ''
    const own = /materialized\s*=\s*['"](\w+)['"]/.exec(cfg)?.[1]
    const byFolder = folderConf[folder]?.['+materialized']
    const asked = own ?? byFolder ?? 'view'
    if (!['view', 'table', 'incremental'].includes(asked))
      throw new DbtError(
        `Compilation Error in model ${file.slice(file.lastIndexOf('/') + 1, -4)} (${rel})\n  No materialization '${asked}' was found for adapter postgres! (view · table · incremental)`,
      )
    const materialized = asked as Model['materialized']
    const uniqueKey = [...(/unique_key\s*=\s*(\[[^\]]*\]|['"]\w+['"])/.exec(cfg)?.[1]?.matchAll(/\w+/g) ?? [])].map(
      (k) => k[0],
    )
    models.push({
      name: file.slice(file.lastIndexOf('/') + 1, -4),
      path: rel,
      folder,
      sql,
      refs: [...sql.matchAll(REF)].map((m) => m[1]!),
      sources: [...sql.matchAll(SOURCE)].map((m) => [m[1]!, m[2]!] as [string, string]),
      materialized,
      uniqueKey,
    })
  }
  const sources: Source[] = []
  const tests: Test[] = []
  const exposures: Exposure[] = []
  for (const file of files.filter((f) => /\.ya?ml$/.test(f))) {
    let y: Record<string, unknown>
    try {
      y = (parseYaml(await disk.readText(file)) ?? {}) as Record<string, unknown>
    } catch (e) {
      throw new DbtError(`Parsing Error\n  Error reading ${file.slice(root.length + 1)}: ${(e as Error).message}`)
    }
    for (const s of (y.sources ?? []) as Record<string, unknown>[])
      sources.push({
        name: String(s.name),
        schema: String(s.schema ?? 'public'),
        tables: ((s.tables ?? []) as Record<string, unknown>[]).map((t) => String(t.name)),
      })
    for (const m of (y.models ?? []) as Record<string, unknown>[])
      for (const c of (m.columns ?? []) as Record<string, unknown>[])
        for (const t of (c.data_tests ?? c.tests ?? []) as unknown[]) {
          const model = String(m.name)
          const column = String(c.name)
          if (typeof t === 'string') {
            if (t === 'not_null' || t === 'unique')
              tests.push({ name: `${t}_${model}_${column}`, model, column, kind: t })
            continue
          }
          const o = t as Record<string, Record<string, unknown>>
          if (o.accepted_values)
            tests.push({
              name: `accepted_values_${model}_${column}__${((o.accepted_values.values ?? []) as unknown[]).join('__')}`,
              model,
              column,
              kind: 'accepted_values',
              values: ((o.accepted_values.values ?? []) as unknown[]).map(String),
            })
          if (o.relationships) {
            const to = yamlRef(o.relationships.to) ?? String(o.relationships.to)
            tests.push({
              name: `relationships_${model}_${column}__${o.relationships.field}__ref_${to}_`,
              model,
              column,
              kind: 'relationships',
              to,
              field: String(o.relationships.field ?? 'id'),
            })
          }
        }
    for (const e of (y.exposures ?? []) as Record<string, unknown>[])
      exposures.push({
        name: String(e.name),
        type: String(e.type ?? 'dashboard'),
        owner: String((e.owner as Record<string, unknown> | undefined)?.name ?? ''),
        refs: ((e.depends_on ?? []) as unknown[]).map(yamlRef).filter((r): r is string => !!r),
      })
  }
  const p: Project = { name, root, models, sources, tests, exposures }
  checkGraph(p)
  return p
}

/** Refs to models that don't exist, sources not declared, cycles: dbt's compilation errors. */
function checkGraph(p: Project) {
  const names = new Set(p.models.map((m) => m.name))
  for (const m of p.models) {
    for (const r of m.refs)
      if (!names.has(r))
        throw new DbtError(
          `Compilation Error\n  Model 'model.${p.name}.${m.name}' (${m.path}) depends on a node named '${r}' which was not found`,
        )
    for (const [s, t] of m.sources)
      if (!p.sources.some((x) => x.name === s && x.tables.includes(t)))
        throw new DbtError(
          `Compilation Error\n  Model 'model.${p.name}.${m.name}' (${m.path}) depends on a source named '${s}.${t}' which was not found`,
        )
  }
  for (const e of p.exposures)
    for (const r of e.refs)
      if (!names.has(r))
        throw new DbtError(
          `Compilation Error\n  Exposure 'exposure.${p.name}.${e.name}' depends on a node named '${r}' which was not found`,
        )
  order(
    p,
    p.models.map((m) => m.name),
  )
}

/** Models in build order (parents first). */
export function order(p: Project, names: string[]): Model[] {
  const byName = new Map(p.models.map((m) => [m.name, m]))
  const done = new Set<string>()
  const visiting = new Set<string>()
  const out: Model[] = []
  const visit = (n: string, path: string[]) => {
    if (done.has(n)) return
    if (visiting.has(n))
      throw new DbtError(`Found a cycle: ${[...path, n].map((x) => `model.${p.name}.${x}`).join(' --> ')}`)
    visiting.add(n)
    for (const r of byName.get(n)!.refs) visit(r, [...path, n])
    visiting.delete(n)
    done.add(n)
    out.push(byName.get(n)!)
  }
  for (const n of [...names].sort()) visit(n, [])
  const want = new Set(names)
  return out.filter((m) => want.has(m.name))
}

// ─── selection ─────────────────────────────────────────────────────────────────────────

export type Node =
  { kind: 'model'; name: string } | { kind: 'source'; name: string } | { kind: 'exposure'; name: string }
const key = (n: Node) => `${n.kind}:${n.name}`

/** Each node's children: source → models, model → models and exposures. */
function children(p: Project): Map<string, Node[]> {
  const out = new Map<string, Node[]>()
  const add = (from: string, to: Node) => out.set(from, [...(out.get(from) ?? []), to])
  for (const m of p.models) {
    for (const r of m.refs) add(`model:${r}`, { kind: 'model', name: m.name })
    for (const [s, t] of m.sources) add(`source:${s}.${t}`, { kind: 'model', name: m.name })
  }
  for (const e of p.exposures) for (const r of e.refs) add(`model:${r}`, { kind: 'exposure', name: e.name })
  return out
}
function parents(p: Project, n: Node): Node[] {
  if (n.kind === 'source') return []
  if (n.kind === 'exposure')
    return (p.exposures.find((e) => e.name === n.name)?.refs ?? []).map((r) => ({ kind: 'model', name: r }))
  const m = p.models.find((x) => x.name === n.name)
  if (!m) return []
  return [
    ...m.refs.map((r) => ({ kind: 'model' as const, name: r })),
    ...m.sources.map(([s, t]) => ({ kind: 'source' as const, name: `${s}.${t}` })),
  ]
}

/** `--select` (space-separated, a union): name, +name, name+, source:app.t+, exposure:x. Empty: all models. */
export function select(p: Project, spec: string[]): Node[] {
  if (!spec.length) return p.models.map((m) => ({ kind: 'model', name: m.name }))
  const kids = children(p)
  const found = new Map<string, Node>()
  for (const raw of spec.flatMap((s) => s.split(/\s+/)).filter(Boolean)) {
    const up = raw.startsWith('+')
    const down = raw.endsWith('+')
    const body = raw.replace(/^\+/, '').replace(/\+$/, '')
    let start: Node[]
    if (body.startsWith('source:')) {
      const want = body.slice(7)
      start = p.sources.flatMap((s) =>
        s.tables
          .filter((t) => want === s.name || want === `${s.name}.${t}`)
          .map((t) => ({ kind: 'source' as const, name: `${s.name}.${t}` })),
      )
    } else if (body.startsWith('exposure:'))
      start = p.exposures
        .filter((e) => e.name === body.slice(9))
        .map((e) => ({ kind: 'exposure' as const, name: e.name }))
    else
      start = p.models
        .filter((m) => m.name === body || m.path.startsWith(`models/${body}/`))
        .map((m) => ({ kind: 'model' as const, name: m.name }))
    const queue = [...start]
    for (const n of start) found.set(key(n), n)
    if (down)
      for (let i = 0; i < queue.length; i++)
        for (const c of kids.get(key(queue[i]!)) ?? [])
          if (!found.has(key(c))) {
            found.set(key(c), c)
            queue.push(c)
          }
    if (up) {
      const back = [...start]
      for (let i = 0; i < back.length; i++)
        for (const c of parents(p, back[i]!))
          if (!found.has(key(c))) {
            found.set(key(c), c)
            back.push(c)
          }
    }
  }
  return [...found.values()]
}

/** How `dbt ls` names a node. */
export function nodeId(p: Project, n: Node): string {
  if (n.kind === 'source') return `source:${p.name}.${n.name}`
  if (n.kind === 'exposure') return `exposure:${p.name}.${n.name}`
  const m = p.models.find((x) => x.name === n.name)!
  return [p.name, ...m.path.split('/').slice(1, -1), m.name].join('.')
}

// ─── compile · run · test ─────────────────────────────────────────────────────────────

const q = (s: string) => `"${s.replace(/"/g, '""')}"`

/** Jinja → SQL: refs to analytics.<model>, sources to <schema>.<table>, config() removed. */
const IF = /\{%-?\s*if\s+is_incremental\(\)\s*-?%\}([\s\S]*?)(?:\{%-?\s*else\s*-?%\}([\s\S]*?))?\{%-?\s*endif\s*-?%\}/g
const THIS = /\{\{\s*this\s*\}\}/g

/** The SQL that runs. `added`: an incremental model whose table is already there. */
export function compile(p: Project, m: Model, added = false): string {
  const sql = m.sql.replace(CONFIG, '').replace(IF, (_, yes: string, no?: string) => (added ? yes : (no ?? '')))
  const tag = /\{%[\s\S]*?%\}/.exec(sql)?.[0]
  if (tag)
    throw new DbtError(
      `Compilation Error in model ${m.name} (${m.path})\n  이 연습용 dbt 가 모르는 태그예요: ${tag} ({% if is_incremental() %} … {% else %} … {% endif %} 만 알아요)`,
    )
  return sql
    .replace(THIS, `${q(TARGET_SCHEMA)}.${q(m.name)}`)
    .replace(REF, (_, r: string) => `${q(TARGET_SCHEMA)}.${q(r)}`)
    .replace(
      SOURCE,
      (_, s: string, t: string) => `${q(p.sources.find((x) => x.name === s)?.schema ?? 'public')}.${q(t)}`,
    )
    .trim()
    .replace(/;\s*$/, '')
}

export interface RunLog {
  lines: string[]
  code: number
  /** Models built in this run (for missions). */
  ok: string[]
  failed: string[]
}

const stamp = (now: number) => new Date(now).toISOString().slice(11, 19)
const dots = (left: string, right: string) => `${left} ${'.'.repeat(Math.max(3, 74 - left.length))} ${right}`

function header(p: Project, now: number): string[] {
  const t = stamp(now)
  return [
    `${t}  Running with dbt=${DBT_VERSION}`,
    `${t}  Registered adapter: postgres=1.8.2`,
    `${t}  Found ${p.models.length} models, ${p.tests.length} data tests, ${p.sources.reduce((n, s) => n + s.tables.length, 0)} sources, ${p.exposures.length} exposures, 0 seeds, 0 snapshots`,
    `${t}  `,
    `${t}  Concurrency: 1 threads (target='dev')`,
    `${t}  `,
  ]
}

/** Which relations exist in analytics, and as what. */
async function relations(db: Db) {
  const rows = await db.query<{ name: string; kind: string }>(
    `SELECT c.relname AS name, c.relkind::text AS kind FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE n.nspname = $1 AND c.relkind IN ('r', 'v')`,
    [TARGET_SCHEMA],
  )
  return new Map(rows.map((r) => [r.name, r.kind === 'v' ? 'view' : 'table']))
}

/**
 * The rows of an incremental model's SELECT put into the table that is there: with a unique_key the rows of
 * the same key are deleted first (dbt-postgres' delete+insert), without one they are only added.
 */
async function addRows(p: Project, db: Db, m: Model): Promise<number> {
  const into = `${q(TARGET_SCHEMA)}.${q(m.name)}`
  const tmp = q(`${m.name}__dbt_tmp`)
  const cols = await db.query<{ c: string }>(
    `SELECT column_name AS c FROM information_schema.columns WHERE table_schema = $1 AND table_name = $2 ORDER BY ordinal_position`,
    [TARGET_SCHEMA, m.name],
  )
  const list = cols.map((x) => q(x.c)).join(', ')
  const same = m.uniqueKey.map((k) => `t.${q(k)} = s.${q(k)}`).join(' AND ')
  await db.exec(
    `BEGIN; DROP TABLE IF EXISTS ${tmp}; CREATE TEMPORARY TABLE ${tmp} AS ${compile(p, m, true)};
     ${same ? `DELETE FROM ${into} t USING ${tmp} s WHERE ${same};` : ''}
     INSERT INTO ${into} (${list}) SELECT ${list} FROM ${tmp}; COMMIT;`,
  )
  const [n] = await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${tmp}`)
  await db.exec(`DROP TABLE IF EXISTS ${tmp}`)
  return n?.n ?? 0
}

/** dbt run: build the selected models in order; a failure skips its descendants. */
export async function run(p: Project, db: Db, spec: string[], now = Date.now(), fullRefresh = false): Promise<RunLog> {
  const picked = order(
    p,
    select(p, spec)
      .filter((n) => n.kind === 'model')
      .map((n) => n.name),
  )
  const lines = header(p, now)
  const t = stamp(now)
  if (!picked.length)
    return {
      lines: [...lines, `${t}  Nothing to do. Try checking your model configs and model specification args`],
      code: 0,
      ok: [],
      failed: [],
    }
  await db.exec(`CREATE SCHEMA IF NOT EXISTS ${q(TARGET_SCHEMA)}`)
  const ok: string[] = []
  const failed: string[] = []
  const skipped = new Set<string>()
  const errors: string[] = []
  const total = picked.length
  for (const [i, m] of picked.entries()) {
    const n = `${i + 1} of ${total}`
    const rel = `${TARGET_SCHEMA}.${m.name}`
    if (m.refs.some((r) => skipped.has(r) || failed.includes(r))) {
      skipped.add(m.name)
      lines.push(`${t}  ${dots(`${n} SKIP relation ${rel}`, '[SKIP]')}`)
      continue
    }
    lines.push(`${t}  ${dots(`${n} START sql ${m.materialized} model ${rel}`, '[RUN]')}`)
    try {
      const existing = (await relations(db)).get(m.name)
      if (m.materialized === 'incremental' && existing === 'table' && !fullRefresh) {
        const added = await addRows(p, db, m)
        ok.push(m.name)
        lines.push(`${t}  ${dots(`${n} OK created sql incremental model ${rel}`, `[INSERT 0 ${added} in 0.05s]`)}`)
        continue
      }
      const drop = existing
        ? `DROP ${existing === 'view' ? 'VIEW' : 'TABLE'} IF EXISTS ${q(TARGET_SCHEMA)}.${q(m.name)} CASCADE;`
        : ''
      await db.exec(
        `BEGIN; ${drop} CREATE ${m.materialized === 'view' ? 'VIEW' : 'TABLE'} ${q(TARGET_SCHEMA)}.${q(m.name)} AS ${compile(p, m)}; COMMIT;`,
      )
      ok.push(m.name)
      const [cnt] =
        m.materialized !== 'view'
          ? await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${q(TARGET_SCHEMA)}.${q(m.name)}`)
          : []
      lines.push(
        `${t}  ${dots(`${n} OK created sql ${m.materialized} model ${rel}`, m.materialized === 'view' ? '[CREATE VIEW in 0.04s]' : `[SELECT ${cnt?.n ?? 0} in 0.06s]`)}`,
      )
    } catch (e) {
      await db.exec('ROLLBACK').catch(() => {})
      failed.push(m.name)
      lines.push(`${t}  ${dots(`${n} ERROR creating sql ${m.materialized} model ${rel}`, '[ERROR in 0.02s]')}`)
      errors.push(
        `${t}  Database Error in model ${m.name} (${m.path})`,
        `${t}    ${(e as Error).message}`,
        `${t}    compiled code at target/run/${p.name}/${m.path}`,
      )
    }
  }
  const made = (['incremental', 'table', 'view'] as const)
    .map((kind) => ({ kind, n: picked.filter((m) => m.materialized === kind).length }))
    .filter((x) => x.n)
    .map((x) => `${x.n} ${x.kind} model${x.n > 1 ? 's' : ''}`)
  lines.push(
    `${t}  `,
    `${t}  Finished running ${made.join(', ')} in 0 hours 0 minutes and 0.42 seconds (0.42s).`,
    `${t}  `,
  )
  if (failed.length)
    lines.push(
      `${t}  Completed with ${failed.length} error${failed.length > 1 ? 's' : ''} and 0 warnings:`,
      `${t}  `,
      ...errors,
      `${t}  `,
    )
  else lines.push(`${t}  Completed successfully`, `${t}  `)
  lines.push(`${t}  Done. PASS=${ok.length} WARN=0 ERROR=${failed.length} SKIP=${skipped.size} TOTAL=${total}`)
  return { lines, code: failed.length ? 1 : 0, ok, failed }
}

function testSql(t: Test): string {
  const rel = `${q(TARGET_SCHEMA)}.${q(t.model)}`
  const col = q(t.column)
  if (t.kind === 'not_null') return `SELECT count(*)::int AS n FROM ${rel} WHERE ${col} IS NULL`
  if (t.kind === 'unique')
    return `SELECT count(*)::int AS n FROM (SELECT ${col} FROM ${rel} WHERE ${col} IS NOT NULL GROUP BY ${col} HAVING count(*) > 1) d`
  if (t.kind === 'accepted_values')
    return `SELECT count(*)::int AS n FROM (SELECT ${col} FROM ${rel} GROUP BY ${col}) d WHERE ${col}::text NOT IN (${t.values!.map((v) => `'${v.replace(/'/g, "''")}'`).join(', ')})`
  return `SELECT count(*)::int AS n FROM ${rel} c LEFT JOIN ${q(TARGET_SCHEMA)}.${q(t.to!)} p ON c.${col} = p.${q(t.field!)} WHERE c.${col} IS NOT NULL AND p.${q(t.field!)} IS NULL`
}

export interface TestLog extends RunLog {
  passed: string[]
}

/** dbt test: the selected models' tests (all with no selection). */
export async function test(p: Project, db: Db, spec: string[], now = Date.now()): Promise<TestLog> {
  const models = new Set(
    select(p, spec)
      .filter((n) => n.kind === 'model')
      .map((n) => n.name),
  )
  const picked = p.tests.filter((x) => models.has(x.model)).sort((a, b) => a.name.localeCompare(b.name))
  const lines = header(p, now)
  const t = stamp(now)
  const passed: string[] = []
  const failed: string[] = []
  const errors: string[] = []
  for (const [i, x] of picked.entries()) {
    const n = `${i + 1} of ${picked.length}`
    lines.push(`${t}  ${dots(`${n} START test ${x.name}`, '[RUN]')}`)
    try {
      const [r] = await db.query<{ n: number }>(testSql(x))
      if (r!.n === 0) {
        passed.push(x.name)
        lines.push(`${t}  ${dots(`${n} PASS ${x.name}`, '[PASS in 0.03s]')}`)
      } else {
        failed.push(x.name)
        lines.push(`${t}  ${dots(`${n} FAIL ${r!.n} ${x.name}`, '[FAIL 1 in 0.03s]')}`)
        errors.push(
          `${t}  Failure in test ${x.name} (models/schema.yml)`,
          `${t}    Got ${r!.n} result${r!.n > 1 ? 's' : ''}, configured to fail if != 0`,
        )
      }
    } catch (e) {
      failed.push(x.name)
      lines.push(`${t}  ${dots(`${n} ERROR ${x.name}`, '[ERROR in 0.02s]')}`)
      errors.push(`${t}  Database Error in test ${x.name} (models/schema.yml)`, `${t}    ${(e as Error).message}`)
    }
  }
  lines.push(
    `${t}  `,
    `${t}  Finished running ${picked.length} data tests in 0 hours 0 minutes and 0.21 seconds (0.21s).`,
    `${t}  `,
  )
  if (failed.length)
    lines.push(
      `${t}  Completed with ${failed.length} error${failed.length > 1 ? 's' : ''} and 0 warnings:`,
      `${t}  `,
      ...errors,
      `${t}  `,
    )
  else lines.push(`${t}  Completed successfully`, `${t}  `)
  lines.push(`${t}  Done. PASS=${passed.length} WARN=0 ERROR=${failed.length} SKIP=0 TOTAL=${picked.length}`)
  return { lines, code: failed.length ? 1 : 0, ok: passed, failed, passed }
}

/** The lineage as Mermaid: sources, models, exposures, left to right. */
export function lineage(p: Project): string {
  const id = (n: Node) => `${n.kind}_${n.name.replace(/\W/g, '_')}`
  const lines = ['flowchart LR']
  for (const s of p.sources)
    for (const t of s.tables) lines.push(`  ${id({ kind: 'source', name: `${s.name}.${t}` })}[("${s.name}.${t}")]`)
  for (const m of p.models) lines.push(`  ${id({ kind: 'model', name: m.name })}["${m.name}"]`)
  for (const e of p.exposures) lines.push(`  ${id({ kind: 'exposure', name: e.name })}{{"${e.name}"}}`)
  for (const [from, kids] of children(p)) {
    const [kind, ...rest] = from.split(':')
    const src = { kind, name: rest.join(':') } as Node
    for (const c of kids) lines.push(`  ${id(src)} --> ${id(c)}`)
  }
  return `${lines.join('\n')}\n`
}
