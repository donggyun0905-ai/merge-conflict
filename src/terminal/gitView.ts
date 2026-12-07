import git from 'isomorphic-git'
import type LightningFS from '@isomorphic-git/lightning-fs'
import { REPO_DIR } from './fs'
import { hasConflictMarkers, isStaged, isUnstaged, mergeHead } from './git'
import type { Row } from './git'
import { lineDiff } from './textTools'
import type { DiffOp } from './textTools'
import type { Workspace } from './workspace'

/**
 * Read-only views of a repository for the source control app. Every change the app makes goes
 * through the `git` command in the shell, so the app and the terminal share one engine.
 */

/** The repository the app shows: the one around the terminal's folder, else the team repo. */
export async function repoRoot(ws: Workspace): Promise<string | null> {
  const { fs } = ws.disk
  try {
    return await git.findRoot({ fs, filepath: ws.cwd })
  } catch {
    return (await ws.disk.exists(`${REPO_DIR}/.git`)) ? REPO_DIR : null
  }
}

export type Change = 'A' | 'M' | 'D' | 'U' | '?'

export interface FileChange {
  file: string
  staged: Change | null
  unstaged: Change | null
  conflicted: boolean
}

export interface RepoStatus {
  branch: string
  merging: string | null
  files: FileChange[]
}

async function text(fs: LightningFS, path: string): Promise<string | null> {
  try {
    return String(await fs.promises.readFile(path, { encoding: 'utf8' }))
  } catch {
    return null
  }
}

export async function repoStatus(fs: LightningFS, dir: string): Promise<RepoStatus> {
  const branch = (await git.currentBranch({ fs, dir }).catch(() => null)) ?? 'HEAD'
  const merging = await mergeHead(fs, dir)
  const rows = (await git.statusMatrix({ fs, dir })) as Row[]
  const files: FileChange[] = []
  for (const row of rows) {
    const [file, h, w, s] = row
    const conflicted = !!merging && w !== 0 && hasConflictMarkers((await text(fs, `${dir}/${file}`)) ?? '')
    const untracked = h === 0 && w === 2 && s === 0
    const staged: Change | null = isStaged(row) ? (h === 0 ? 'A' : s === 0 ? 'D' : 'M') : null
    const unstaged: Change | null = untracked ? '?' : isUnstaged(row) ? (w === 0 ? 'D' : 'M') : null
    if (staged || unstaged || conflicted)
      files.push({ file, staged, unstaged: conflicted ? 'U' : unstaged, conflicted })
  }
  return { branch, merging, files }
}

/** A file's text as of a commit, or null when the commit does not have it. */
export async function readAt(fs: LightningFS, dir: string, oid: string, file: string): Promise<string | null> {
  try {
    const { blob } = await git.readBlob({ fs, dir, oid, filepath: file })
    return new TextDecoder().decode(blob)
  } catch {
    return null
  }
}

/** A file's text as staged (in the index), or null when the index does not have it. */
async function readStaged(fs: LightningFS, dir: string, file: string): Promise<string | null> {
  const found = await git.walk({
    fs,
    dir,
    trees: [git.STAGE()],
    map: async (path, [entry]) => (path === file && entry ? entry.oid() : undefined),
  })
  const oid = (found as unknown[]).flat(Infinity).find((x) => typeof x === 'string') as string | undefined
  if (!oid) return null
  const { blob } = await git.readBlob({ fs, dir, oid })
  return new TextDecoder().decode(blob)
}

const lines = (t: string | null) => (t === null || t === '' ? [] : t.replace(/\n$/, '').split('\n'))

export interface DiffView {
  ops: DiffOp[]
  add: number
  del: number
}

function diffOf(before: string | null, after: string | null): DiffView {
  const ops = lineDiff(lines(before), lines(after))
  return { ops, add: ops.filter((o) => o.t === '+').length, del: ops.filter((o) => o.t === '-').length }
}

/** The diff the app shows for one file: staged (HEAD → index) or not yet staged (index → folder). */
export async function workingDiff(fs: LightningFS, dir: string, file: string, staged: boolean): Promise<DiffView> {
  const head = await git.resolveRef({ fs, dir, ref: 'HEAD' }).catch(() => null)
  const atHead = head ? await readAt(fs, dir, head, file) : null
  const inIndex = await readStaged(fs, dir, file)
  if (staged) return diffOf(atHead, inIndex)
  return diffOf(inIndex ?? atHead, await text(fs, `${dir}/${file}`))
}

/** Unchanged runs longer than this fold into one "…" row. */
const CONTEXT = 3
export type DiffRow = DiffOp | { t: 'fold'; n: number }

export function foldDiff(ops: DiffOp[]): DiffRow[] {
  const out: DiffRow[] = []
  let i = 0
  while (i < ops.length) {
    if (ops[i]!.t !== ' ') {
      out.push(ops[i++]!)
      continue
    }
    let j = i
    while (j < ops.length && ops[j]!.t === ' ') j++
    const run = ops.slice(i, j)
    const head = i === 0 ? 0 : CONTEXT
    const tail = j === ops.length ? 0 : CONTEXT
    if (run.length > head + tail + 1) {
      out.push(...run.slice(0, head), { t: 'fold', n: run.length - head - tail }, ...run.slice(run.length - tail))
    } else out.push(...run)
    i = j
  }
  return out
}

// ---- history graph ----

export interface GraphCommit {
  oid: string
  title: string
  message: string
  author: string
  time: number
  parents: string[]
  refs: string[]
  /** Column of the dot. */
  col: number
}

export interface GraphEdge {
  /** Points as [column, row]. */
  points: [number, number][]
  lane: number
}

export interface Graph {
  commits: GraphCommit[]
  edges: GraphEdge[]
  width: number
  head: string | null
  branch: string
}

/**
 * Every commit reachable from a branch or tag, newest first, laid out in lanes the way
 * `git log --graph --all` and source control apps draw them.
 */
export async function historyGraph(fs: LightningFS, dir: string, limit = 120): Promise<Graph> {
  const branch = (await git.currentBranch({ fs, dir }).catch(() => null)) ?? 'HEAD'
  const head = await git.resolveRef({ fs, dir, ref: 'HEAD' }).catch(() => null)
  const refs = new Map<string, string[]>()
  const label = (oid: string, name: string) => refs.set(oid, [...(refs.get(oid) ?? []), name])
  const tips: string[] = []
  for (const b of await git.listBranches({ fs, dir })) {
    const oid = await git.resolveRef({ fs, dir, ref: b })
    label(oid, b)
    tips.push(oid)
  }
  for (const t of await git.listTags({ fs, dir })) {
    let oid = await git.resolveRef({ fs, dir, ref: t })
    try {
      oid = (await git.readTag({ fs, dir, oid })).tag.object
    } catch {
      /* a lightweight tag points at the commit itself */
    }
    label(oid, `tag: ${t}`)
    tips.push(oid)
  }
  if (head && branch === 'HEAD') {
    label(head, 'HEAD')
    tips.push(head)
  }
  const seen = new Map<string, Awaited<ReturnType<typeof git.log>>[number]>()
  for (const tip of tips)
    for (const c of await git.log({ fs, dir, ref: tip }).catch(() => [])) if (!seen.has(c.oid)) seen.set(c.oid, c)
  const list = [...seen.values()]
    .sort((a, b) => b.commit.committer.timestamp - a.commit.committer.timestamp)
    .slice(0, limit)
  const row = new Map(list.map((c, i) => [c.oid, i]))

  // Lanes hold the commit each line is heading for.
  const lanes: (string | null)[] = []
  const free = () => {
    const i = lanes.indexOf(null)
    return i >= 0 ? i : lanes.push(null) - 1
  }
  const commits: GraphCommit[] = []
  const pending: { from: [number, number]; lane: number; to: string }[] = []
  list.forEach((c, r) => {
    let col = lanes.indexOf(c.oid)
    if (col < 0) col = free()
    lanes.forEach((o, i) => {
      if (o === c.oid) lanes[i] = null
    })
    c.commit.parent.forEach((p, k) => {
      if (k === 0) {
        lanes[col] = p
        pending.push({ from: [col, r], lane: col, to: p })
      } else {
        const at = lanes.indexOf(p)
        const lane = at >= 0 ? at : free()
        lanes[lane] = p
        pending.push({ from: [col, r], lane, to: p })
      }
    })
    commits.push({
      oid: c.oid,
      title: c.commit.message.trim().split('\n')[0]!,
      message: c.commit.message.trim(),
      author: c.commit.author.name,
      time: c.commit.author.timestamp,
      parents: c.commit.parent,
      refs: (refs.get(c.oid) ?? []).sort((a, b) => Number(b === branch) - Number(a === branch)),
      col,
    })
  })
  const colOf = new Map(commits.map((c) => [c.oid, c.col]))
  const edges: GraphEdge[] = pending.map(({ from, lane, to }) => {
    const target = row.get(to)
    const end: [number, number] = target === undefined ? [lane, list.length] : [colOf.get(to)!, target]
    const points: [number, number][] = [from]
    if (lane !== from[0] && end[1] > from[1] + 1) points.push([lane, from[1] + 1])
    if (end[1] - 1 > from[1] + (lane !== from[0] ? 1 : 0) && lane !== end[0]) points.push([lane, end[1] - 1])
    points.push(end)
    return { points, lane }
  })
  const width = Math.max(1, ...commits.map((c) => c.col + 1), ...edges.map((e) => e.lane + 1))
  return { commits, edges, width, head, branch }
}

export interface CommitFile {
  file: string
  change: Change
  diff: DiffView
}

/** What one commit changed, file by file (against its first parent). */
export async function commitFiles(fs: LightningFS, dir: string, oid: string): Promise<CommitFile[]> {
  const { commit } = await git.readCommit({ fs, dir, oid })
  const parent = commit.parent[0] ?? null
  const out: CommitFile[] = []
  await git.walk({
    fs,
    dir,
    trees: parent ? [git.TREE({ ref: parent }), git.TREE({ ref: oid })] : [git.TREE({ ref: oid })],
    map: async (path, entries) => {
      if (path === '.') return
      const [a, b] = parent ? entries : [null, entries[0]]
      if ((await a?.type()) === 'tree' || (await b?.type()) === 'tree') return
      if ((await a?.oid()) === (await b?.oid())) return
      out.push({ file: path, change: !a ? 'A' : !b ? 'D' : 'M', diff: { ops: [], add: 0, del: 0 } })
    },
  })
  for (const f of out)
    f.diff = diffOf(parent ? await readAt(fs, dir, parent, f.file) : null, await readAt(fs, dir, oid, f.file))
  return out
}

// ---- branches ----

export interface BranchInfo {
  name: string
  oid: string
  title: string
  current: boolean
  /** Pushed, and whether the push is still the tip. */
  pushed: 'no' | 'same' | 'behind'
  /** Commits ahead of / behind main. */
  ahead: number
  behind: number
}

export interface RefsView {
  branches: BranchInfo[]
  tags: { name: string; oid: string }[]
  stashes: string[]
}

export async function refsView(ws: Workspace, dir: string): Promise<RefsView> {
  const { fs } = ws.disk
  const current = await git.currentBranch({ fs, dir }).catch(() => null)
  const mainOid = await git.resolveRef({ fs, dir, ref: 'main' }).catch(() => null)
  const mainSet = new Set(mainOid ? (await git.log({ fs, dir, ref: mainOid })).map((c) => c.oid) : [])
  const branches: BranchInfo[] = []
  for (const name of await git.listBranches({ fs, dir })) {
    const oid = await git.resolveRef({ fs, dir, ref: name })
    const log = await git.log({ fs, dir, ref: oid })
    const mine = new Set(log.map((c) => c.oid))
    const push = ws.pushes.filter((p) => p.branch === name).at(-1)
    branches.push({
      name,
      oid,
      title: log[0]?.commit.message.trim().split('\n')[0] ?? '',
      current: name === current,
      pushed: !push ? 'no' : push.oid === oid ? 'same' : 'behind',
      ahead: log.filter((c) => !mainSet.has(c.oid)).length,
      behind: [...mainSet].filter((o) => !mine.has(o)).length,
    })
  }
  branches.sort(
    (a, b) => Number(b.current) - Number(a.current) || Number(b.name === 'main') - Number(a.name === 'main'),
  )
  const tags = []
  for (const name of await git.listTags({ fs, dir }))
    tags.push({ name, oid: await git.resolveRef({ fs, dir, ref: name }) })
  const stashes = ((await git.stash({ fs, dir, op: 'list' }).catch(() => [])) as unknown as string[]).map((l) =>
    l.replace(/^(stash@\{\d+\}: On .*): [0-9a-f]{7} .*$/, '$1'),
  )
  return { branches, tags, stashes }
}

/** One word for the shell, quoted so spaces and quotes pass through as they are. */
export function shellWord(s: string): string {
  return /^[\w./@{}~^:-]+$/.test(s) ? s : `'${s.replace(/'/g, `'"'"'`)}'`
}
