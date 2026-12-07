import { runPython } from '../python/runner'
import { createDb } from '../sql/db'
import type { Db } from '../sql/db'
import type { Disk } from '../terminal/fs'
import { applyMutant, GROUP_POINTS } from './types'
import type { FounderTopic, PyTopic, ScenarioGroup, SqlTopic } from './types'

/**
 * Running a founder project (docs/FOUNDER.md 4~5장): the hidden scenarios against the player's code
 * (동작 30) and the player's tests against our reference and its mutants (테스트 15).
 * Python runs in the game's interpreter, each run in its own folder; SQL runs in a database of its
 * own, inside a transaction that is always rolled back, in a schema nothing else uses.
 */

const PY_TIMEOUT = 15_000

// ── Python ──

let runSeq = 0
const runDir = () => `/tmp/founder/r${++runSeq}`

/** Every scenario, true if it passed; or why nothing could run. */
async function pyScenarios(disk: Disk, t: PyTopic, code: string): Promise<{ results: boolean[]; error?: string }> {
  const dir = runDir()
  const script = `import importlib, json, sys
sys.path.insert(0, ${JSON.stringify(dir)})
CASES = json.loads(${JSON.stringify(JSON.stringify(t.scenarios))})
try:
    mod = importlib.import_module(${JSON.stringify(t.module)})
except BaseException as e:
    print(json.dumps({'error': f'{type(e).__name__}: {e}'}))
    sys.exit(0)
def same(got, want):
    try:
        return json.loads(json.dumps(got)) == want
    except (TypeError, ValueError):
        return False
results = []
for case in CASES:
    try:
        got = getattr(mod, case['fn'])(*case['args'])
        results.append('raises' not in case and same(got, case.get('expected')))
    except Exception as e:
        results.append('raises' in case and any(k.__name__ == case['raises'] for k in type(e).__mro__))
print(json.dumps({'results': results}))
`
  const r = await runPython(disk, {
    argv: [`${dir}/judge.py`],
    cwd: dir,
    extraFiles: [
      { path: `${dir}/${t.module}.py`, text: code },
      { path: `${dir}/judge.py`, text: script },
    ],
    timeoutMs: PY_TIMEOUT,
  })
  const none = t.scenarios.map(() => false)
  if (r.timedOut) return { results: none, error: '시간 초과: 끝나지 않는 반복문이 있어요.' }
  try {
    const out = JSON.parse(r.stdout.trim().split('\n').at(-1) ?? '') as { results?: boolean[]; error?: string }
    if (out.error) return { results: none, error: out.error }
    return { results: out.results ?? none }
  } catch {
    return { results: none, error: r.stderr.trim().split('\n').at(-1) || '채점 프로그램을 실행하지 못했어요.' }
  }
}

/** The tests file's `test_*` functions, run against `code` as the module. */
async function pyTests(disk: Disk, t: PyTopic, code: string, tests: string): Promise<TestRun> {
  const dir = runDir()
  const testModule = t.testsFile.replace(/\.py$/, '')
  const script = `import importlib, json, sys, types
sys.path.insert(0, ${JSON.stringify(dir)})

class _Raises:
    def __init__(self, exc):
        self.exc = exc
    def __enter__(self):
        return self
    def __exit__(self, kind, value, tb):
        if kind is None:
            raise AssertionError(f'{self.exc.__name__} 가 나지 않았어요')
        return issubclass(kind, self.exc)

pytest = types.ModuleType('pytest')
pytest.raises = lambda exc, *a, **k: _Raises(exc)
sys.modules['pytest'] = pytest
try:
    mod = importlib.import_module(${JSON.stringify(testModule)})
except BaseException as e:
    print(json.dumps({'error': f'{type(e).__name__}: {e}'}))
    sys.exit(0)
names = [n for n in vars(mod) if n.startswith('test_') and callable(getattr(mod, n))]
failed = []
for name in names:
    try:
        getattr(mod, name)()
    except BaseException as e:
        failed.append(name)
print(json.dumps({'total': len(names), 'failed': failed}))
`
  const r = await runPython(disk, {
    argv: [`${dir}/run_tests.py`],
    cwd: dir,
    extraFiles: [
      { path: `${dir}/${t.module}.py`, text: code },
      { path: `${dir}/${t.testsFile}`, text: tests },
      { path: `${dir}/run_tests.py`, text: script },
    ],
    timeoutMs: PY_TIMEOUT,
  })
  if (r.timedOut) return { total: 0, failed: 0, error: '시간 초과' }
  try {
    const out = JSON.parse(r.stdout.trim().split('\n').at(-1) ?? '') as {
      total?: number
      failed?: string[]
      error?: string
    }
    if (out.error) return { total: 0, failed: 0, error: out.error }
    return { total: out.total ?? 0, failed: out.failed?.length ?? 0 }
  } catch {
    return { total: 0, failed: 0, error: r.stderr.trim().split('\n').at(-1) || '테스트를 실행하지 못했어요.' }
  }
}

// ── SQL ──

let judgeDb: Db | null = null
const db = () => (judgeDb ??= createDb('merge-conflict-founder-judge', false))

/** One at a time: every run opens and rolls back its own transaction on the same database. */
let queue: Promise<unknown> = Promise.resolve()
function serial<T>(job: () => Promise<T>): Promise<T> {
  const next = queue.then(job, job)
  queue = next.catch(() => {})
  return next
}

const text = (v: unknown): string | null =>
  v === null || v === undefined ? null : v instanceof Date ? v.toISOString() : String(v)

interface Sandbox {
  /** Run one statement; its rows, or the error. A failed statement does not end the sandbox. */
  run(sql: string): Promise<{ rows: (string | null)[][] } | { error: string }>
}

/** The player's schema in a fresh, private place; everything is rolled back afterwards. */
function withSchema<T>(schema: string, job: (box: Sandbox | null, error: string | null) => Promise<T>): Promise<T> {
  return serial(async () => {
    const d = db()
    await d.exec('BEGIN; CREATE SCHEMA founder_judge; SET LOCAL search_path TO founder_judge')
    try {
      let error: string | null = null
      try {
        await d.exec('SAVEPOINT schema_sp')
        if (schema.trim()) await d.exec(schema)
        await d.exec('RELEASE SAVEPOINT schema_sp')
      } catch (e) {
        await d.exec('ROLLBACK TO SAVEPOINT schema_sp')
        error = e instanceof Error ? e.message : String(e)
      }
      const box: Sandbox = {
        async run(sql) {
          await d.exec('SAVEPOINT stmt_sp')
          try {
            const results = await d.exec(sql)
            await d.exec('RELEASE SAVEPOINT stmt_sp')
            const last = [...results].reverse().find((r) => r.columns.length)
            return { rows: (last?.rows ?? []).map((row) => Object.values(row).map(text)) }
          } catch (e) {
            await d.exec('ROLLBACK TO SAVEPOINT stmt_sp')
            return { error: e instanceof Error ? e.message : String(e) }
          }
        },
      }
      return await job(error ? null : box, error)
    } finally {
      await d.exec('ROLLBACK')
    }
  })
}

async function sqlScenarios(t: SqlTopic, schema: string): Promise<{ results: boolean[]; error?: string }> {
  const results: boolean[] = []
  let firstError: string | undefined
  for (const s of t.scenarios) {
    // Each scenario starts from an empty copy of the schema.
    const ok = await withSchema(schema, async (box, error) => {
      if (!box) {
        firstError ??= error ?? undefined
        return false
      }
      const setup = s.fails ? s.setup.slice(0, -1) : s.setup
      for (const st of setup) if ('error' in (await box.run(st))) return false
      if (s.fails) return 'error' in (await box.run(s.setup.at(-1)!))
      const got = await box.run(s.query!)
      return 'rows' in got && JSON.stringify(got.rows) === JSON.stringify(s.rows)
    })
    results.push(ok)
  }
  return { results, ...(firstError ? { error: firstError } : {}) }
}

export interface SqlStatement {
  sql: string
  /** Marked `-- expect error` on the line above: the database must refuse it. */
  expectError: boolean
}

/** Split a script into statements at `;` outside quotes and comments, keeping the comment marks. */
export function splitStatements(script: string): SqlStatement[] {
  const out: SqlStatement[] = []
  let cur = ''
  let expectError = false
  let i = 0
  const push = () => {
    if (cur.trim()) out.push({ sql: cur.trim(), expectError })
    cur = ''
    expectError = false
  }
  while (i < script.length) {
    const ch = script[i]!
    if (ch === '-' && script[i + 1] === '-') {
      const end = script.indexOf('\n', i)
      const line = script.slice(i, end === -1 ? script.length : end)
      if (/^--\s*expect error\s*$/i.test(line.trim())) expectError = true
      i = end === -1 ? script.length : end + 1
      continue
    }
    if (ch === "'") {
      const end = script.indexOf("'", i + 1)
      const stop = end === -1 ? script.length : end + 1
      cur += script.slice(i, stop)
      i = stop
      continue
    }
    if (ch === ';') {
      push()
      i++
      continue
    }
    cur += ch
    i++
  }
  push()
  return out
}

/** tests.sql: SELECTs must find no rows, `-- expect error` statements must be refused, the rest must run. */
async function sqlTests(schema: string, tests: string): Promise<TestRun> {
  const statements = splitStatements(tests)
  const checks = statements.filter((s) => s.expectError || /^select\b/i.test(s.sql)).length
  return withSchema(schema, async (box, error) => {
    if (!box) return { total: checks, failed: checks, error: error ?? undefined }
    let failed = 0
    for (const s of statements) {
      const r = await box.run(s.sql)
      if (s.expectError) failed += 'error' in r ? 0 : 1
      else if ('error' in r) failed++
      else if (/^select\b/i.test(s.sql) && r.rows.length) failed++
    }
    return { total: checks, failed }
  })
}

// ── Scores ──

export interface TestRun {
  total: number
  failed: number
  error?: string
}

export const testsPass = (r: TestRun) => !r.error && r.total > 0 && r.failed === 0

export interface BehaviorScore {
  groups: Record<ScenarioGroup, { passed: number; total: number }>
  points: number
  /** Why the code could not run at all. */
  error?: string
  /** Scenario ids that failed (for the topic's own tests, never shown to the player). */
  failedIds: string[]
}

/** 동작 30: the hidden scenarios. */
export async function judgeBehavior(disk: Disk, t: FounderTopic, code: string): Promise<BehaviorScore> {
  const { results, error } = t.lang === 'python' ? await pyScenarios(disk, t, code) : await sqlScenarios(t, code)
  const groups = {
    basic: { passed: 0, total: 0 },
    edge: { passed: 0, total: 0 },
    failure: { passed: 0, total: 0 },
  }
  const failedIds: string[] = []
  t.scenarios.forEach((s, i) => {
    groups[s.group].total++
    if (results[i]) groups[s.group].passed++
    else failedIds.push(s.id)
  })
  const points = (Object.keys(groups) as ScenarioGroup[]).reduce(
    (sum, g) => sum + (groups[g].total ? Math.round((GROUP_POINTS[g] * groups[g].passed) / groups[g].total) : 0),
    0,
  )
  return { groups, points, failedIds, ...(error ? { error } : {}) }
}

/** Run a tests file against some code of the topic. */
export const runTests = (disk: Disk, t: FounderTopic, code: string, tests: string): Promise<TestRun> =>
  t.lang === 'python' ? pyTests(disk, t, code, tests) : sqlTests(code, tests)

/** A test that a failure is refused: pytest.raises / except …Error, or `-- expect error`. */
export function hasFailureTest(t: FounderTopic, tests: string): boolean {
  if (t.lang === 'sql') return splitStatements(tests).some((s) => s.expectError)
  return /pytest\.raises\s*\(|except\s+\(?\s*[A-Z]\w*(Error|Exception)/.test(tests)
}

export interface TestsScore {
  /** The player's tests pass on the player's code. */
  pass: boolean
  failureCase: boolean
  /** Mutants the tests catch (only counted when the tests pass on our reference). */
  caught: string[]
  mutants: number
  points: number
  /** The tests fail on a correct solution: they test something the contract does not say. */
  wrongOnReference: boolean
}

export const TEST_POINTS = { pass: 3, failureCase: 3, mutants: 9 }

/** 테스트 15: do the player's tests pass, check a failure, and catch our mutants? */
export async function judgeTests(disk: Disk, t: FounderTopic, code: string, tests: string): Promise<TestsScore> {
  const pass = testsPass(await runTests(disk, t, code, tests))
  const failureCase = hasFailureTest(t, tests)
  const onReference = testsPass(await runTests(disk, t, t.reference, tests))
  const caught: string[] = []
  if (onReference)
    for (const m of t.mutants)
      if (!testsPass(await runTests(disk, t, applyMutant(t.reference, m), tests))) caught.push(m.id)
  const points =
    (pass ? TEST_POINTS.pass : 0) +
    (failureCase && pass ? TEST_POINTS.failureCase : 0) +
    Math.round((TEST_POINTS.mutants * caught.length) / t.mutants.length)
  return { pass, failureCase, caught, mutants: t.mutants.length, points, wrongOnReference: !onReference }
}
