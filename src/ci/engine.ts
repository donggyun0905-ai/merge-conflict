import git from 'isomorphic-git'
import { parse } from 'yaml'
import { deployAllowed, readChanges } from '../groupware/change'
import type { Disk } from '../terminal/fs'

/**
 * CI (docs/GAPS_PLAN.md G-3a): a small GitHub Actions. On every push, the workflow files in the pushed
 * commit (`.github/workflows/*.yml`) are read and each job's `run` lines are run in the game shell, in a
 * fresh copy of that commit, like a runner does. Results are kept on the PC's disk so the source control
 * app's Actions tab and `gh run` read the same runs.
 *
 * Supported: `name` · `on: push` (with `branches`) · `on: pull_request` (counted as push here) · `jobs.<id>`
 * with `name` · `needs` · `env` · `environment` (G-3d: production needs an approved change request) · `steps` (`name` · `run` · `uses` · `if` · `env`). `uses` knows
 * actions/checkout · actions/setup-python · actions/setup-java · actions/cache. `if` knows success() ·
 * failure() · always() · `github.ref == 'refs/heads/…'` · `github.event_name == 'push'`.
 */

export const CI_DIR = '/var/lib/mc/ci'
export const RUNS_FILE = `${CI_DIR}/runs.json`
export const WORKFLOW_DIR = '.github/workflows'
const KEEP_RUNS = 40

export type Conclusion = 'success' | 'failure' | 'skipped'

export interface CiStep {
  name: string
  status: Conclusion
  log: string
}

export interface CiJob {
  id: string
  name: string
  status: Conclusion
  steps: CiStep[]
}

export interface CiRun {
  id: number
  workflow: string
  file: string
  event: 'push'
  branch: string
  sha: string
  message: string
  status: Conclusion
  /** Why the run could not start (a broken workflow file). */
  error?: string
  jobs: CiJob[]
  /** How many times it was run (rerun adds one). */
  attempt: number
  /** The repository the run is for. */
  dir: string
}

/** A shell for one step (a `cd` or variable carries to the next line), starting in `cwd` with `env`. */
export type Exec = (
  cwd: string,
  env: Record<string, string>,
) => {
  run(line: string): Promise<{ code: number; out: string; exited?: boolean }>
}

interface StepDef {
  name?: string
  run?: string
  uses?: string
  if?: string
  env?: Record<string, string | number | boolean>
}

interface JobDef {
  name?: string
  needs?: string | string[]
  /** A deployment environment (G-3d): `production` needs a change request approved today. */
  environment?: string | { name?: string; url?: string }
  env?: Record<string, string | number | boolean>
  steps?: StepDef[]
}

interface WorkflowDef {
  name?: string
  on?: unknown
  env?: Record<string, string | number | boolean>
  jobs?: Record<string, JobDef>
}

/** FNV-1a (32 bit) of a text's UTF-8 bytes: the hash the pytest shim orders tests by (pytest-randomly). */
export function fnv(text: string): number {
  let h = 0x811c9dc5
  for (const b of new TextEncoder().encode(text)) h = Math.imul(h ^ b, 0x01000193) >>> 0
  return h
}

/** The order `pytest -p randomly --randomly-seed=N` runs test files in (relative paths). */
export const fileOrder = (files: string[], seed: number) =>
  [...files].sort((a, b) => fnv(`${seed}:${a}`) - fnv(`${seed}:${b}`))

/** The seed a CI run gives `pytest -p randomly` (a different one each run and attempt, like a fresh runner). */
export const runSeed = (runId: number, attempt: number) => ((runId * 7919 + attempt * 104729) % 9000) + 1000

export async function readRuns(disk: Disk): Promise<CiRun[]> {
  try {
    return JSON.parse(await disk.readText(RUNS_FILE)) as CiRun[]
  } catch {
    return []
  }
}

/** Runs are numbered per repository, like GitHub: the next number for `dir`. */
export const nextRunId = (runs: CiRun[], dir: string) => (runs.filter((r) => r.dir === dir).at(-1)?.id ?? 0) + 1

async function saveRuns(disk: Disk, runs: CiRun[]) {
  await disk.mkdirp(CI_DIR)
  await disk.writeText(RUNS_FILE, JSON.stringify(runs.slice(-KEEP_RUNS)))
}

/** Drop the runs of one repository (a lesson starting its practice repository again). */
export async function forgetRuns(disk: Disk, dir: string) {
  const runs = await readRuns(disk)
  if (runs.some((r) => r.dir === dir))
    await saveRuns(
      disk,
      runs.filter((r) => r.dir !== dir),
    )
}

/** The workflow files in a commit, as [path, text]. */
async function workflowsAt(disk: Disk, dir: string, oid: string): Promise<[string, string][]> {
  try {
    const { tree } = await git.readTree({ fs: disk.fs, dir, oid, filepath: WORKFLOW_DIR })
    const out: [string, string][] = []
    for (const e of tree)
      if (e.type === 'blob' && /\.ya?ml$/.test(e.path)) {
        const { blob } = await git.readBlob({ fs: disk.fs, dir, oid: e.oid })
        out.push([`${WORKFLOW_DIR}/${e.path}`, new TextDecoder().decode(blob)])
      }
    return out.sort(([a], [b]) => a.localeCompare(b))
  } catch {
    return []
  }
}

/** Write the commit's files into `to` (the runner's fresh checkout). */
async function checkout(disk: Disk, dir: string, oid: string, to: string) {
  async function walk(treeOid: string, at: string) {
    const { tree } = await git.readTree({ fs: disk.fs, dir, oid: treeOid })
    await disk.mkdirp(at)
    for (const e of tree) {
      if (e.type === 'tree') await walk(e.oid, `${at}/${e.path}`)
      else if (e.type === 'blob') {
        const { blob } = await git.readBlob({ fs: disk.fs, dir, oid: e.oid })
        await disk.writeText(`${at}/${e.path}`, new TextDecoder().decode(blob))
      }
    }
  }
  const { commit } = await git.readCommit({ fs: disk.fs, dir, oid })
  await walk(commit.tree, to)
}

/** Glob a branch filter the way Actions does (`*` stops at `/`, `**` does not). */
function branchMatches(pattern: string, branch: string): boolean {
  const re = pattern
    .split('**')
    .map((part) => part.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*'))
    .join('.*')
  return new RegExp(`^${re}$`).test(branch)
}

/** Does a push to `branch` start this workflow? */
export function triggers(on: unknown, branch: string): boolean {
  if (on === 'push' || on === 'pull_request') return true
  if (Array.isArray(on)) return on.includes('push') || on.includes('pull_request')
  if (!on || typeof on !== 'object') return false
  const o = on as Record<string, { branches?: string[]; 'branches-ignore'?: string[] } | null>
  for (const key of ['push', 'pull_request'] as const) {
    if (!(key in o)) continue
    const f = o[key]
    if (!f) return true
    if (f['branches-ignore']?.some((p) => branchMatches(p, branch))) continue
    if (!f.branches || f.branches.some((p) => branchMatches(p, branch))) return true
  }
  return false
}

/** Evaluate a step's `if:` (null: not understood, counted as false). */
export function condition(expr: string | undefined, failed: boolean, ref: string): boolean | null {
  if (expr === undefined) return !failed
  const e = expr.replace(/^\$\{\{\s*|\s*\}\}$/g, '').trim()
  if (e === 'always()') return true
  if (e === 'failure()') return failed
  if (e === 'success()') return !failed
  if (e === 'cancelled()') return false
  const m = /^github\.(ref|event_name)\s*(==|!=)\s*'([^']*)'$/.exec(e)
  if (m) {
    const value = m[1] === 'ref' ? ref : 'push'
    return (m[2] === '==') === (value === m[3]) && !failed
  }
  return null
}

const asEnv = (o: Record<string, string | number | boolean> | undefined) =>
  Object.fromEntries(Object.entries(o ?? {}).map(([k, v]) => [k, String(v)]))

function needsOf(job: JobDef): string[] {
  return job.needs === undefined ? [] : Array.isArray(job.needs) ? job.needs : [job.needs]
}

/** What a known action prints; null if it is not one the runner has. */
function action(uses: string, sha: string): string | null {
  const [name, version = ''] = uses.split('@')
  switch (name) {
    case 'actions/checkout':
      return `Syncing repository\nHEAD is now at ${sha.slice(0, 7)}`
    case 'actions/setup-python':
      return `Successfully set up CPython (3.12.7)${version ? '' : '\nWarning: 버전 (@v5) 을 적는 게 좋아요'}`
    case 'actions/setup-java':
      return 'Java 21 (temurin) 을 준비했어요'
    case 'actions/cache':
      return 'Cache not found for input keys: deps-…'
    default:
      return null
  }
}

/** Run one job's steps; a failing line stops the step (bash -e), a failing step skips the rest. */
async function runJob(
  id: string,
  def: JobDef,
  env: Record<string, string>,
  ctx: { sha: string; ref: string; cwd: string; exec: Exec },
): Promise<CiJob> {
  const steps: CiStep[] = [{ name: 'Set up job', status: 'success', log: `Runner: ubuntu-latest\nJob: ${id}` }]
  let failed = false
  for (const [i, s] of (def.steps ?? []).entries()) {
    const name = s.name ?? (s.uses ? `Run ${s.uses}` : s.run ? `Run ${s.run.split('\n')[0]}` : `step ${i + 1}`)
    const go = condition(s.if, failed, ctx.ref)
    if (go === null) {
      steps.push({ name, status: 'failure', log: `Unrecognized if: ${s.if}` })
      failed = true
      continue
    }
    if (!go) {
      steps.push({ name, status: 'skipped', log: '' })
      continue
    }
    if (s.uses) {
      const log = action(s.uses, ctx.sha)
      steps.push(
        log === null
          ? {
              name,
              status: 'failure',
              log: `Error: Unable to resolve action \`${s.uses}\` (이 러너에는 없는 액션이에요)`,
            }
          : { name, status: 'success', log },
      )
      if (log === null) failed = true
      continue
    }
    if (s.run === undefined) {
      steps.push({ name, status: 'failure', log: 'Error: 단계에 run 이나 uses 가 있어야 해요' })
      failed = true
      continue
    }
    const stepEnv = { ...env, ...asEnv(s.env) }
    const log: string[] = []
    let code = 0
    const sh = ctx.exec(ctx.cwd, stepEnv)
    for (const raw of String(s.run).split('\n')) {
      const line = raw.trim()
      if (!line || line.startsWith('#')) continue
      log.push(`$ ${line}`)
      const r = await sh.run(line)
      if (r.out) log.push(r.out.replace(/\n$/, ''))
      code = r.code
      // bash -e: a failure inside an && / || list does not stop the script (only its last line's status counts).
      if (r.exited) break
      if (code !== 0 && /&&|\|\|/.test(line)) continue
      if (code !== 0) {
        log.push(`Error: Process completed with exit code ${code}.`)
        break
      }
    }
    if (code !== 0 && !log.at(-1)?.startsWith('Error:')) log.push(`Error: Process completed with exit code ${code}.`)
    steps.push({ name, status: code === 0 ? 'success' : 'failure', log: log.join('\n') })
    if (code !== 0) failed = true
  }
  steps.push({ name: 'Complete job', status: 'success', log: '' })
  return { id, name: def.name ?? id, status: failed ? 'failure' : 'success', steps }
}

/** Run every job of one workflow (in `needs` order) for one commit. */
async function runWorkflow(
  disk: Disk,
  file: string,
  wf: WorkflowDef,
  ctx: { dir: string; branch: string; sha: string; exec: Exec; runId: number; attempt: number },
): Promise<Pick<CiRun, 'status' | 'jobs' | 'error'>> {
  const jobs = wf.jobs ?? {}
  const ids = Object.keys(jobs)
  if (!ids.length) return { status: 'failure', jobs: [], error: `${file}: jobs 가 비어 있어요` }
  for (const id of ids)
    for (const n of needsOf(jobs[id]!))
      if (!jobs[n]) return { status: 'failure', jobs: [], error: `${file}: 잡 '${id}' 의 needs '${n}' 가 없어요` }
  const done = new Map<string, CiJob>()
  const order: string[] = []
  const visit = (id: string, path: string[]): string | null => {
    if (order.includes(id)) return null
    if (path.includes(id)) return `${file}: needs 가 돌고 돌아요 (${[...path, id].join(' → ')})`
    for (const n of needsOf(jobs[id]!)) {
      const err = visit(n, [...path, id])
      if (err) return err
    }
    order.push(id)
    return null
  }
  for (const id of ids) {
    const err = visit(id, [])
    if (err) return { status: 'failure', jobs: [], error: err }
  }
  const ref = `refs/heads/${ctx.branch}`
  for (const id of order) {
    const def = jobs[id]!
    const blocked = needsOf(def).some((n) => done.get(n)?.status !== 'success')
    if (blocked) {
      done.set(id, { id, name: def.name ?? id, status: 'skipped', steps: [] })
      continue
    }
    const environment = typeof def.environment === 'string' ? def.environment : def.environment?.name
    const gate = environment === 'production' ? deployAllowed(await readChanges(disk)) : null
    if (gate && !gate.ok) {
      done.set(id, {
        id,
        name: def.name ?? id,
        status: 'failure',
        steps: [
          {
            name: '환경 production 보호 규칙',
            status: 'failure',
            log: `Error: production 에 배포하려면 오늘 승인된 변경 요청이 있어야 해요. ${gate.why}\n승인받은 뒤 다시 돌려요: gh run rerun ${ctx.runId}`,
          },
        ],
      })
      continue
    }
    // Run ids are per repository, so the folder carries the commit too: no job finds another one's files.
    const cwd = `${CI_DIR}/work/${ctx.sha.slice(0, 7)}-${ctx.runId}-${id}`
    await checkout(disk, ctx.dir, ctx.sha, cwd)
    const env = {
      ...{ CI: 'true', GITHUB_REF: ref, GITHUB_SHA: ctx.sha },
      ...{ GITHUB_RUN_ID: String(ctx.runId), GITHUB_RUN_ATTEMPT: String(ctx.attempt) },
      ...(environment ? { DEPLOY_ENV: environment } : {}),
      ...asEnv(wf.env),
      ...asEnv(def.env),
    }
    const job = await runJob(id, def, env, { sha: ctx.sha, ref, cwd, exec: ctx.exec })
    if (environment) job.steps[0]!.log += `\nEnvironment: ${environment}${gate ? ` (${gate.why})` : ''}`
    done.set(id, job)
  }
  const list = ids.map((id) => done.get(id)!)
  return { status: list.some((j) => j.status === 'failure') ? 'failure' : 'success', jobs: list }
}

/** A push happened: run the workflows it starts. Returns the new runs (none if the commit has none). */
export async function onPush(disk: Disk, dir: string, branch: string, sha: string, exec: Exec): Promise<CiRun[]> {
  const files = await workflowsAt(disk, dir, sha)
  if (!files.length) return []
  const runs = await readRuns(disk)
  const { commit } = await git.readCommit({ fs: disk.fs, dir, oid: sha })
  const message = commit.message.split('\n')[0] ?? ''
  const made: CiRun[] = []
  for (const [file, text] of files) {
    let wf: WorkflowDef
    try {
      wf = (parse(text) ?? {}) as WorkflowDef
    } catch (e) {
      const id = nextRunId(runs, dir)
      const run: CiRun = {
        ...{ id, workflow: file, file, event: 'push', branch, sha, message, attempt: 1, dir },
        status: 'failure',
        jobs: [],
        error: `${file}: YAML 문법 오류 (${(e as Error).message.split('\n')[0]})`,
      }
      runs.push(run)
      made.push(run)
      continue
    }
    if (!triggers(wf.on, branch)) continue
    const id = nextRunId(runs, dir)
    const result = await runWorkflow(disk, file, wf, { dir, branch, sha, exec, runId: id, attempt: 1 })
    const run: CiRun = {
      id,
      workflow: wf.name ?? file,
      file,
      event: 'push',
      branch,
      sha,
      message,
      attempt: 1,
      dir,
      ...result,
    }
    runs.push(run)
    made.push(run)
  }
  await saveRuns(disk, runs)
  return made
}

/** Run a finished run again on the same commit (the workflow file as it is in that commit). */
export async function rerun(disk: Disk, dir: string, id: number, exec: Exec): Promise<CiRun | null> {
  const runs = await readRuns(disk)
  const old = runs.find((r) => r.dir === dir && r.id === id)
  if (!old) return null
  const files = await workflowsAt(disk, old.dir, old.sha)
  const text = files.find(([f]) => f === old.file)?.[1]
  if (text === undefined) return null
  let result: Pick<CiRun, 'status' | 'jobs' | 'error'>
  try {
    result = await runWorkflow(disk, old.file, (parse(text) ?? {}) as WorkflowDef, {
      ...{ dir: old.dir, branch: old.branch, sha: old.sha, exec, runId: id, attempt: old.attempt + 1 },
    })
  } catch (e) {
    result = {
      status: 'failure',
      jobs: [],
      error: `${old.file}: YAML 문법 오류 (${(e as Error).message.split('\n')[0]})`,
    }
  }
  Object.assign(old, result, { attempt: old.attempt + 1 })
  await saveRuns(disk, runs)
  return old
}

const mark = (c: Conclusion) => (c === 'success' ? '✓' : c === 'failure' ? 'X' : '-')

/** `gh run list` */
export function runList(runs: CiRun[]): string {
  if (!runs.length) return '아직 실행된 워크플로가 없어요. .github/workflows/ 에 파일이 있는 커밋을 push 하면 돌아요.'
  const rows = [...runs].reverse().slice(0, 20)
  return [
    'STATUS  TITLE                                  WORKFLOW        BRANCH              EVENT  ID',
    ...rows.map(
      (r) =>
        `${mark(r.status).padEnd(7)} ${r.message.slice(0, 38).padEnd(38)} ${r.workflow.slice(0, 15).padEnd(15)} ${r.branch.slice(0, 19).padEnd(19)} push   ${r.id}`,
    ),
  ].join('\n')
}

/** `gh run view <id> [--log | --log-failed]` */
export function runView(run: CiRun, mode: 'summary' | 'log' | 'failed'): string {
  const head = `${mark(run.status)} ${run.branch} ${run.workflow} · ${run.id}${run.attempt > 1 ? ` (시도 ${run.attempt})` : ''}\n커밋 ${run.sha.slice(0, 7)} ${run.message}`
  if (run.error) return `${head}\n\n${run.error}`
  if (mode === 'summary')
    return [
      head,
      '',
      'JOBS',
      ...run.jobs.map(
        (j) =>
          `${mark(j.status)} ${j.name}${j.status === 'failure' ? `\n  X ${j.steps.find((s) => s.status === 'failure')?.name ?? ''}` : ''}`,
      ),
      '',
      run.status === 'failure'
        ? `실패한 단계의 로그: gh run view ${run.id} --log-failed`
        : `전체 로그: gh run view ${run.id} --log`,
    ].join('\n')
  const lines: string[] = []
  for (const j of run.jobs)
    for (const s of j.steps) {
      if (mode === 'failed' && s.status !== 'failure') continue
      for (const l of (s.log || '').split('\n')) if (l) lines.push(`${j.name}\t${s.name}\t${l}`)
    }
  return lines.length ? lines.join('\n') : `${head}\n(로그가 없어요)`
}
