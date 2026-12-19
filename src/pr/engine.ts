import git from 'isomorphic-git'
import { readTracker } from '../tickets/tracker'
import { readRuns } from '../ci/engine'
import type { CiRun } from '../ci/engine'
import type { Disk } from '../terminal/fs'
import { reviewers } from './reviewers'
import { unifiedDiff } from '../terminal/textTools'

/**
 * Pull requests (docs/GAPS_PLAN.md G-8a): a pushed branch becomes a PR with `gh pr create` (or the
 * source control app's PR tab, which runs the same command). Coworkers review it at once: each rule in
 * `reviewers.ts` reads the PR's files and commits and may leave line comments and "변경 요청". When the
 * branch is pushed again, the PR is reviewed again; comments whose problem is gone are resolved, and
 * a reviewer with nothing left approves. Merging stays the team lead's (main is protected), so the
 * player's part ends at "승인".
 */

export const PR_DIR = '/var/lib/mc/pr'
export const PRS_FILE = `${PR_DIR}/prs.json`

export interface PrComment {
  /** Which rule left it (so a later review can tell whether it is fixed). */
  rule: string
  file: string | null
  line: number | null
  text: string
  resolved: boolean
}

export interface PrReview {
  from: string
  state: 'changes' | 'approved'
  /** The head commit it looked at. */
  sha: string
  summary: string
  comments: PrComment[]
}

export interface Pr {
  number: number
  dir: string
  branch: string
  title: string
  body: string
  state: 'open' | 'approved'
  sha: string
  reviews: PrReview[]
  /** A coworker's PR waiting for the player's review (docs/GAPS_PLAN.md G-8c); unset: the player's own. */
  author?: string
}

/** How the player shows up in reviews they leave. */
export const ME = '나'

/** What a rule sees: the PR's head files and the commits main does not have. */
export interface ReviewContext {
  dir: string
  branch: string
  /** Paths that differ from main. */
  changed: string[]
  file(path: string): Promise<string | null>
  /** The same file on main. */
  base(path: string): Promise<string | null>
  /** Commit messages ahead of main, newest first. */
  messages: string[]
  /** The team's issue tracker (tickets/tracker.ts): whether commits must carry a key, and the open keys. */
  tracker: { keyRule: boolean; openKeys: string[] }
}

export interface ReviewRule {
  id: string
  /** Who leaves the comment (a coworker's display name). */
  from: string
  /** Problems found, or none. */
  check(ctx: ReviewContext): Promise<Omit<PrComment, 'rule' | 'resolved'>[]>
}

/** Who approves when no rule had anything to say. */
export const DEFAULT_REVIEWER = '박지훈'

export async function readPrs(disk: Disk): Promise<Pr[]> {
  try {
    return JSON.parse(await disk.readText(PRS_FILE)) as Pr[]
  } catch {
    return []
  }
}

async function savePrs(disk: Disk, prs: Pr[]) {
  await disk.mkdirp(PR_DIR)
  await disk.writeText(PRS_FILE, JSON.stringify(prs))
}

/** Drop the PRs of one branch (a lesson or job starting again). */
export async function forgetPrs(disk: Disk, dir: string, branch: string) {
  const prs = await readPrs(disk)
  if (prs.some((p) => p.dir === dir && p.branch === branch))
    await savePrs(
      disk,
      prs.filter((p) => !(p.dir === dir && p.branch === branch)),
    )
}

export const prFor = (prs: Pr[], dir: string, branch: string) => prs.find((p) => p.dir === dir && p.branch === branch)

async function readAt(disk: Disk, dir: string, oid: string, path: string): Promise<string | null> {
  try {
    const { blob } = await git.readBlob({ fs: disk.fs, dir, oid, filepath: path })
    return new TextDecoder().decode(blob)
  } catch {
    return null
  }
}

async function context(disk: Disk, dir: string, branch: string, sha: string): Promise<ReviewContext> {
  const { fs } = disk
  const main = await git.resolveRef({ fs, dir, ref: 'main' }).catch(() => null)
  const mainOids = new Set(main ? (await git.log({ fs, dir, ref: main })).map((c) => c.oid) : [])
  const ahead = (await git.log({ fs, dir, ref: sha })).filter((c) => !mainOids.has(c.oid))
  const changed: string[] = []
  if (main) {
    await git.walk({
      fs,
      dir,
      trees: [git.TREE({ ref: main }), git.TREE({ ref: sha })],
      map: async (path, [a, b]) => {
        if (path === '.') return true
        if ((await a?.type()) === 'tree' || (await b?.type()) === 'tree') return true
        if ((await a?.oid()) !== (await b?.oid())) changed.push(path)
        return true
      },
    })
  }
  return {
    dir,
    branch,
    changed,
    file: (path) => readAt(disk, dir, sha, path),
    base: async (path) => (main ? readAt(disk, dir, main, path) : null),
    messages: ahead.map((c) => c.commit.message),
    tracker: await readTracker(disk).then((t) => ({
      keyRule: t.keyRule,
      openKeys: t.tickets.filter((x) => x.status !== 'done').map((x) => x.key),
    })),
  }
}

/** Run every rule on the PR's head and add the reviews that changed. */
async function review(disk: Disk, pr: Pr) {
  const ctx = await context(disk, pr.dir, pr.branch, pr.sha)
  const found = new Map<string, Omit<PrComment, 'resolved'>[]>()
  for (const rule of reviewers) {
    const problems = await rule.check(ctx)
    if (!problems.length) continue
    const list = found.get(rule.from) ?? []
    list.push(...problems.map((p) => ({ ...p, rule: rule.id })))
    found.set(rule.from, list)
  }
  // Earlier comments whose rule found nothing this time are fixed.
  const open = new Set([...found.values()].flat().map((c) => c.rule))
  for (const r of pr.reviews) for (const c of r.comments) if (!open.has(c.rule)) c.resolved = true

  const asked = new Set(pr.reviews.map((r) => r.from))
  for (const [from, comments] of found)
    pr.reviews.push({
      from,
      state: 'changes',
      sha: pr.sha,
      summary: `고칠 곳이 ${comments.length}개 있어요.`,
      comments: comments.map((c) => ({ ...c, resolved: false })),
    })
  // A reviewer who asked for changes and has none left now approves.
  for (const from of asked) {
    if (found.has(from)) continue
    const last = pr.reviews.filter((r) => r.from === from).at(-1)
    if (last?.state === 'changes')
      pr.reviews.push({ from, state: 'approved', sha: pr.sha, summary: '반영 확인했어요. LGTM.', comments: [] })
  }
  if (!found.size && !pr.reviews.some((r) => r.state === 'approved'))
    pr.reviews.push({ from: DEFAULT_REVIEWER, state: 'approved', sha: pr.sha, summary: 'LGTM.', comments: [] })
  pr.state = found.size ? 'open' : 'approved'
}

export type CreateResult = { pr: Pr } | { error: string }

/** `gh pr create`: the pushed head of `branch` becomes a PR into main, reviewed at once. */
export async function createPr(
  disk: Disk,
  dir: string,
  branch: string,
  pushedSha: string | null,
  title: string,
  body: string,
): Promise<CreateResult> {
  if (branch === 'main') return { error: 'main 에서는 PR 을 만들 수 없어요. 작업 브랜치로 바꿔요.' }
  const head = await git.resolveRef({ fs: disk.fs, dir, ref: branch }).catch(() => null)
  if (!pushedSha)
    return { error: `aborting: you must first push the current branch to a remote (git push origin ${branch})` }
  if (head !== pushedSha) return { error: `원격의 ${branch} 가 로컬보다 뒤에 있어요. 먼저 git push origin ${branch}` }
  const prs = await readPrs(disk)
  const already = prFor(prs, dir, branch)
  if (already)
    return { error: `a pull request for branch "${branch}" into branch "main" already exists: #${already.number}` }
  const pr: Pr = {
    number: Math.max(100, ...prs.map((p) => p.number)) + 1,
    dir,
    branch,
    title,
    body,
    state: 'open',
    sha: pushedSha,
    reviews: [],
  }
  await review(disk, pr)
  prs.push(pr)
  await savePrs(disk, prs)
  return { pr }
}

/** A push to a branch with a PR: review the new head. Returns the PR, or null when there is none. */
export async function onPrPush(disk: Disk, dir: string, branch: string, sha: string): Promise<Pr | null> {
  const prs = await readPrs(disk)
  const pr = prFor(prs, dir, branch)
  if (!pr || pr.sha === sha) return null
  pr.sha = sha
  await review(disk, pr)
  await savePrs(disk, prs)
  return pr
}

export const latestReviews = (pr: Pr) => {
  const last = new Map<string, PrReview>()
  for (const r of pr.reviews) last.set(r.from, r)
  return [...last.values()]
}

export function prLine(pr: Pr) {
  const word =
    pr.state === 'approved' ? '승인됨' : latestReviews(pr).some((r) => r.state === 'changes') ? '변경 요청' : '열림'
  return `#${pr.number}\t${pr.title}\t${pr.branch}\t${word}${pr.author ? `\t${pr.author} (리뷰 요청: 나)` : ''}`
}

export function prList(prs: Pr[]) {
  if (!prs.length) return '열린 PR 이 없어요. 브랜치를 push 하고 gh pr create 로 만들어요.'
  return ['번호\t제목\t브랜치\t상태', ...[...prs].reverse().map(prLine)].join('\n')
}

/** `gh pr view`: the PR, the latest review of each reviewer, and (with comments) every comment. */
export function prView(pr: Pr, withComments: boolean) {
  const out = [
    `${pr.title} #${pr.number}${pr.author ? ` · ${pr.author}` : ''}`,
    `${pr.state === 'approved' ? '승인됨 (머지는 팀장이 해요)' : '열림'} · ${pr.branch} → main · ${pr.sha.slice(0, 7)}`,
    '',
    pr.body || '(본문 없음)',
    '',
    '리뷰',
  ]
  for (const r of latestReviews(pr))
    out.push(`  ${r.state === 'approved' ? '✓ 승인' : 'X 변경 요청'}  ${r.from}: ${r.summary.split('\n')[0]}`)
  if (pr.author && !pr.reviews.some((r) => r.from === ME))
    out.push(`  (리뷰 요청: 나) gh pr diff ${pr.number} 로 바뀐 곳을 보고 gh pr review ${pr.number} 로 남겨요`)
  const comments = pr.reviews.flatMap((r) => r.comments.map((c) => ({ ...c, from: r.from })))
  const open = comments.filter((c) => !c.resolved)
  if (!withComments) {
    if (open.length) out.push('', `해결 안 된 코멘트 ${open.length}개 (gh pr view ${pr.number} --comments)`)
    return out.join('\n')
  }
  out.push('', '코멘트')
  if (!comments.length) out.push('  (없음)')
  for (const c of comments)
    out.push(
      `  ${c.resolved ? '[해결됨] ' : ''}${c.from} · ${c.file ? `${c.file}${c.line ? `:${c.line}` : ''}` : '커밋 메시지'}`,
      ...c.text.split('\n').map((l) => `    ${l}`),
    )
  return out.join('\n')
}

/** `gh pr checks`: the CI runs (ci/engine.ts) of the PR's head. */
export async function prChecks(disk: Disk, pr: Pr): Promise<{ text: string; failed: boolean }> {
  const runs = (await readRuns(disk)).filter((r: CiRun) => r.dir === pr.dir && r.sha === pr.sha)
  if (!runs.length) return { text: `no checks reported on the '${pr.branch}' branch`, failed: false }
  const latest = new Map<string, CiRun>()
  for (const r of runs) latest.set(r.workflow, r)
  const lines: string[] = []
  for (const r of latest.values())
    for (const j of r.jobs)
      lines.push(
        `${j.status === 'success' ? 'pass' : j.status === 'failure' ? 'fail' : 'skipping'}\t${r.workflow} / ${j.name}\t#${r.id}`,
      )
  return { text: lines.join('\n'), failed: [...latest.values()].some((r) => r.status === 'failure') }
}

/** `gh pr diff`: what the PR changes against main, as a unified diff with the new file's line numbers in each hunk. */
export async function prDiff(disk: Disk, pr: Pr): Promise<string> {
  const ctx = await context(disk, pr.dir, pr.branch, pr.sha)
  const out: string[] = []
  for (const path of ctx.changed) {
    const before = await ctx.base(path)
    const after = (await ctx.file(path)) ?? ''
    const split = (t: string) => (t ? t.replace(/\n$/, '').split('\n') : [])
    out.push(`diff --git a/${path} b/${path}`)
    if (before === null) out.push('new file mode 100644')
    out.push(`--- ${before === null ? '/dev/null' : `a/${path}`}`, `+++ b/${path}`)
    out.push(...unifiedDiff(split(before ?? ''), split(after)).filter((l) => !/^(---|\+\+\+) /.test(l)))
  }
  return out.join('\n')
}

export type ReviewVerdict = 'approve' | 'request-changes' | 'comment'

/**
 * `gh pr review N --approve | --request-changes | --comment -b 본문`: the player's review of a
 * coworker's PR. A request for changes or a plain comment needs a body (as on GitHub).
 */
export async function submitReview(
  disk: Disk,
  number: number,
  verdict: ReviewVerdict,
  body: string,
): Promise<{ pr: Pr } | { error: string }> {
  const prs = await readPrs(disk)
  const pr = prs.find((p) => p.number === number)
  if (!pr) return { error: `GraphQL: Could not resolve to a PullRequest with the number of ${number}.` }
  if (!pr.author) return { error: 'Can not approve your own pull request (내 PR 은 내가 리뷰하지 않아요)' }
  if (verdict !== 'approve' && !body.trim())
    return { error: `body cannot be blank for ${verdict === 'comment' ? 'comment' : 'request changes'} review` }
  pr.reviews.push({
    from: ME,
    state: verdict === 'approve' ? 'approved' : 'changes',
    sha: pr.sha,
    summary: body.trim() || (verdict === 'approve' ? 'LGTM' : ''),
    comments: [],
    ...(verdict === 'comment' ? { comment: true } : {}),
  })
  if (verdict === 'approve') pr.state = 'approved'
  await savePrs(disk, prs)
  return { pr }
}

/** The player's latest review of a PR, if any. */
export const myReview = (pr: Pr | undefined) =>
  pr?.reviews.filter((r) => r.from === ME).at(-1) as (PrReview & { comment?: boolean }) | undefined

/** Put a coworker's PR on the list (a job handing out a review), unless that branch has one. */
export async function seedPr(disk: Disk, pr: Omit<Pr, 'number'>): Promise<Pr> {
  const prs = await readPrs(disk)
  const already = prFor(prs, pr.dir, pr.branch)
  if (already) return already
  const made: Pr = { ...pr, number: Math.max(100, ...prs.map((p) => p.number)) + 1 }
  prs.push(made)
  await savePrs(disk, prs)
  return made
}
