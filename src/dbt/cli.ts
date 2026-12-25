/**
 * The `dbt` command line (dbt-core 1.8 wording) over the small engine in ./engine.
 * The terminal's `dbt` calls runDbt; a GUI can call the same function.
 */
import type { Db } from '../sql/db'
import type { Disk } from '../terminal/fs'
import { DBT_VERSION, DbtError, compile, findRoot, lineage, loadProject, nodeId, run, select, test } from './engine'

export interface DbtResult {
  lines: string[]
  code: number
  /** What ran, for missions: the subcommand and the models or tests that passed or failed. */
  sub: string
  ok: string[]
  failed: string[]
}

const USAGE = [
  'Usage: dbt [OPTIONS] COMMAND [ARGS]...',
  '',
  'Commands:',
  '  build    run 과 test 를 의존 순서대로 (모델을 만들고 바로 그 모델의 테스트)',
  '  compile  ref() · source() 를 실제 SQL 로 바꿔 보여 줘요',
  '  debug    프로젝트 · 연결을 확인해요',
  '  docs     docs generate: target/manifest.json · target/lineage.mmd (리니지)',
  '  ls       노드 목록 (-s 선택자, --resource-type model|source|exposure)',
  '  run      모델을 만들어요 (-s / --select 선택자)',
  '  test     schema.yml 의 테스트를 돌려요',
  '',
  '--full-refresh: 증분 (incremental) 모델을 처음부터 다시 (run · build)',
  '선택자: 이름 · +이름 (위로) · 이름+ (아래로) · source:app.members+ · exposure:이름 · 폴더 이름',
]

const put = async (disk: Disk, path: string, text: string) => {
  await disk.mkdirp(path.slice(0, path.lastIndexOf('/')))
  await disk.writeText(path, text)
}

const SUBS = ['run', 'test', 'build', 'ls', 'list', 'compile', 'docs', 'debug']

export async function runDbt(disk: Disk, db: Db, cwd: string, args: string[], now = Date.now()): Promise<DbtResult> {
  const done = (lines: string[], code = 0, ok: string[] = [], failed: string[] = []): DbtResult => ({
    lines,
    code,
    sub: args[0] ?? '',
    ok,
    failed,
  })
  if (args[0] === '--version' || args[0] === '-v')
    return done([
      `Core:`,
      `  - installed: ${DBT_VERSION}`,
      `  - latest:    ${DBT_VERSION} - Up to date!`,
      '',
      'Plugins:',
      '  - postgres: 1.8.2 - Up to date!',
    ])
  if (!args.length || args[0] === '--help' || args[0] === '-h') return done(USAGE)
  const sub = args[0]!
  if (!SUBS.includes(sub)) return done([`Error: No such command '${sub}'.`, '', '(dbt --help 로 명령을 봐요)'], 2)

  const spec: string[] = []
  const types: string[] = []
  let docsSub = ''
  let fullRefresh = false
  for (let i = 1; i < args.length; i++) {
    const a = args[i]!
    if (a === '-s' || a === '--select' || a === '-m' || a === '--models') {
      const v = args[++i]
      if (v === undefined) return done([`Error: Option '${a}' requires an argument.`], 2)
      spec.push(v)
    } else if (a === '--resource-type') {
      const v = args[++i]
      if (!v || !['model', 'source', 'exposure', 'test'].includes(v))
        return done([`Error: Invalid value for '--resource-type': '${v ?? ''}' (model · source · exposure · test)`], 2)
      types.push(v)
    } else if ((a === '--full-refresh' || a === '-f') && (sub === 'run' || sub === 'build')) fullRefresh = true
    else if (sub === 'docs' && !docsSub && !a.startsWith('-')) docsSub = a
    else if (a === '--profiles-dir' || a === '--project-dir' || a === '--target' || a === '-t') i++
    else if (spec.length && !a.startsWith('-')) spec.push(a)
    else return done([`Error: No such option: ${a}`], 2)
  }

  const root = await findRoot(disk, cwd)
  if (!root)
    return done(
      [
        'Runtime Error',
        `  No dbt_project.yml found at expected path ${cwd}/dbt_project.yml`,
        '  Verify that each entry within packages.yml (and their transitive dependencies) contains a file named dbt_project.yml',
        '',
        '(dbt 프로젝트 폴더 (dbt_project.yml 이 있는 곳) 로 cd 해서 다시 해 봐요)',
      ],
      2,
    )
  let p
  try {
    p = await loadProject(disk, root)
  } catch (e) {
    if (e instanceof DbtError) return done(e.message.split('\n'), 2)
    throw e
  }

  if (sub === 'debug') {
    const t = new Date(now).toISOString().slice(11, 19)
    return done([
      `${t}  Running with dbt=${DBT_VERSION}`,
      `${t}  dbt version: ${DBT_VERSION}`,
      `${t}  Using dbt_project.yml file at ${root}/dbt_project.yml`,
      `${t}  Configuration:`,
      `${t}    profiles.yml file [OK found and valid]`,
      `${t}    dbt_project.yml file [OK found and valid]`,
      `${t}  Connection:`,
      `${t}    host: db.internal`,
      `${t}    schema: analytics`,
      `${t}  Connection test: [OK connection ok]`,
      `${t}  `,
      `${t}  All checks passed!`,
    ])
  }

  if (sub === 'ls' || sub === 'list') {
    let nodes = spec.length
      ? select(p, spec)
      : [
          ...p.models.map((m) => ({ kind: 'model' as const, name: m.name })),
          ...p.sources.flatMap((s) => s.tables.map((t) => ({ kind: 'source' as const, name: `${s.name}.${t}` }))),
          ...p.exposures.map((e) => ({ kind: 'exposure' as const, name: e.name })),
        ]
    const wantTests = types.includes('test')
    if (types.length) nodes = nodes.filter((n) => types.includes(n.kind))
    const names = nodes.map((n) => nodeId(p, n))
    if (wantTests) {
      const models = new Set(
        select(p, spec)
          .filter((n) => n.kind === 'model')
          .map((n) => n.name),
      )
      names.push(...p.tests.filter((x) => models.has(x.model)).map((x) => `${p.name}.${x.name}`))
    }
    return done(names.sort())
  }

  if (sub === 'compile') {
    const picked = select(p, spec).filter((n) => n.kind === 'model')
    const out: string[] = []
    for (const n of picked) {
      const m = p.models.find((x) => x.name === n.name)!
      let text: string
      try {
        text = compile(p, m)
      } catch (e) {
        if (e instanceof DbtError) return done(e.message.split('\n'), 2)
        throw e
      }
      out.push(`-- ${m.path}`, ...text.split('\n'), '')
      await put(disk, `${root}/target/compiled/${p.name}/${m.path}`, text + '\n')
    }
    return done(out.length ? out.slice(0, -1) : ['(선택된 모델이 없어요)'])
  }

  if (sub === 'docs') {
    if (docsSub !== 'generate')
      return done(
        [
          docsSub === 'serve'
            ? 'docs serve 는 없어요. target/lineage.mmd 를 cat 으로 보거나 리니지를 직접 따라가요.'
            : 'Usage: dbt docs generate',
        ],
        2,
      )
    const manifest = {
      metadata: { dbt_version: DBT_VERSION, project_name: p.name },
      nodes: Object.fromEntries(
        p.models.map((m) => [
          `model.${p.name}.${m.name}`,
          {
            name: m.name,
            path: m.path,
            materialized: m.materialized,
            depends_on: {
              nodes: [
                ...m.refs.map((r) => `model.${p.name}.${r}`),
                ...m.sources.map(([s, t]) => `source.${p.name}.${s}.${t}`),
              ],
            },
          },
        ]),
      ),
      sources: Object.fromEntries(
        p.sources.flatMap((s) =>
          s.tables.map((t) => [`source.${p.name}.${s.name}.${t}`, { source_name: s.name, name: t, schema: s.schema }]),
        ),
      ),
      exposures: Object.fromEntries(
        p.exposures.map((e) => [
          `exposure.${p.name}.${e.name}`,
          { name: e.name, owner: e.owner, depends_on: { nodes: e.refs.map((r) => `model.${p.name}.${r}`) } },
        ]),
      ),
    }
    await put(disk, `${root}/target/manifest.json`, JSON.stringify(manifest, null, 2) + '\n')
    await put(disk, `${root}/target/lineage.mmd`, lineage(p))
    const t = new Date(now).toISOString().slice(11, 19)
    return done([
      `${t}  Running with dbt=${DBT_VERSION}`,
      `${t}  Found ${p.models.length} models, ${p.tests.length} data tests, ${p.sources.reduce((n, s) => n + s.tables.length, 0)} sources, ${p.exposures.length} exposures`,
      `${t}  Building catalog`,
      `${t}  Catalog written to ${root}/target/catalog.json`,
      `${t}  (리니지: ${root}/target/lineage.mmd · 의존 관계: ${root}/target/manifest.json)`,
    ])
  }

  // run · test · build also write target/run_results.json, like the real one (missions read it).
  const results = async (r: DbtResult) => {
    const id = (n: string) => (p.models.some((m) => m.name === n) ? `model.${p.name}.${n}` : `test.${p.name}.${n}`)
    await put(
      disk,
      `${root}/target/run_results.json`,
      JSON.stringify(
        {
          metadata: { dbt_version: DBT_VERSION, generated_at: new Date(now).toISOString() },
          args: { which: sub, select: spec, full_refresh: fullRefresh },
          results: [
            ...r.ok.map((n) => ({ unique_id: id(n), status: id(n).startsWith('model.') ? 'success' : 'pass' })),
            ...r.failed.map((n) => ({ unique_id: id(n), status: id(n).startsWith('model.') ? 'error' : 'fail' })),
          ],
        },
        null,
        2,
      ) + '\n',
    )
    return r
  }
  if (sub === 'run') {
    const r = await run(p, db, spec, now, fullRefresh)
    return results(done(r.lines, r.code, r.ok, r.failed))
  }
  if (sub === 'test') {
    const r = await test(p, db, spec, now)
    return results(done(r.lines, r.code, r.ok, r.failed))
  }
  // build: run, then the tests of what was built.
  const r = await run(p, db, spec, now, fullRefresh)
  const built = r.ok
  const tr = built.length ? await test(p, db, built, now) : null
  const tail = tr ? tr.lines.slice(6) : []
  return results(
    done(
      [...r.lines, ...(tail.length ? ['', ...tail] : [])],
      r.code || (tr?.code ?? 0),
      [...r.ok, ...(tr?.ok ?? [])],
      [...r.failed, ...(tr?.failed ?? [])],
    ),
  )
}
