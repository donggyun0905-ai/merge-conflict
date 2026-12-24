import git from 'isomorphic-git'
import { readGlobalConfig, writeGlobalConfig } from './gitGlobal'
import { REPO_DIR } from './fs'
import type LightningFS from '@isomorphic-git/lightning-fs'
import { color, println, resolvePath } from './io'
import type { TermIO } from './io'
import type { Workspace } from './workspace'
import { author } from './account'
import { lineDiff, unifiedDiff } from './textTools'

const REMOTE_URL = 'https://git.dativus.example/dativus/commute-app.git'
/** The company server's copy of commute-app is, on this PC, the repository IT cloned for you. */
const REMOTE_SOURCE = REPO_DIR

/** Copy a folder and everything in it, byte for byte (a repository's .git, for clone). */
async function copyTree(fs: LightningFS, from: string, to: string): Promise<void> {
  await fs.promises.mkdir(to).catch(() => {})
  for (const name of (await fs.promises.readdir(from)) as string[]) {
    const src = `${from}/${name}`
    const dst = `${to}/${name}`
    if ((await fs.promises.stat(src)).isDirectory()) await copyTree(fs, src, dst)
    else await fs.promises.writeFile(dst, (await fs.promises.readFile(src)) as Uint8Array)
  }
}

/** Commits, trees and files reachable from a ref: what `git clone` reports receiving. */
async function reachableObjects(fs: LightningFS, dir: string, ref: string): Promise<number> {
  const seen = new Set<string>()
  const walkTree = async (oid: string) => {
    if (seen.has(oid)) return
    seen.add(oid)
    for (const e of (await git.readTree({ fs, dir, oid })).tree) {
      if (e.type === 'tree') await walkTree(e.oid)
      else seen.add(e.oid)
    }
  }
  for (const c of await git.log({ fs, dir, ref })) {
    seen.add(c.oid)
    await walkTree(c.commit.tree)
  }
  return seen.size
}

let lastCommitTime = 0
/**
 * Seconds for a new commit, a tag or a merge: never the same second twice. Git orders history by time,
 * so two commits made within one second (scripts, quick typing) would come out in either order.
 */
function commitTime(): number {
  lastCommitTime = Math.max(Math.floor(Date.now() / 1000), lastCommitTime + 1)
  return lastCommitTime
}

/**
 * The order `git log --graph` shows: no commit before all of its children, and one line of history
 * at a time, the merged-in branch first, as real git does (whatever the commit times).
 */
function graphOrder<T extends { oid: string; commit: { parent: string[] } }>(commits: T[]): T[] {
  const byOid = new Map(commits.map((c) => [c.oid, c]))
  const children = new Map<string, number>()
  for (const c of commits) for (const p of c.commit.parent) children.set(p, (children.get(p) ?? 0) + 1)
  const stack = commits.filter((c) => !children.get(c.oid)).reverse()
  const out: T[] = []
  while (stack.length) {
    const c = stack.pop()!
    out.push(c)
    for (const p of c.commit.parent) {
      const left = children.get(p)! - 1
      children.set(p, left)
      const parent = byOid.get(p)
      if (!left && parent) stack.push(parent)
    }
  }
  return out
}

export type Row = [string, number, number, number] // [file, HEAD, WORKDIR, STAGE]

export const isStaged = ([, h, , s]: Row) => (h === 0 && s >= 2) || (h === 1 && (s === 0 || s >= 2))
export const isUnstaged = ([, h, w, s]: Row) =>
  (w === 0 && s !== 0) || (w === 2 && (s === 1 || s === 3)) || (h === 0 && w === 2 && s === 0)

export async function headBranch(fs: LightningFS, dir: string): Promise<string> {
  return (await git.currentBranch({ fs, dir })) ?? 'HEAD'
}

/** Conflict markers git leaves in a file it could not merge. */
export const hasConflictMarkers = (text: string) => /^(<{7}|={7}|>{7})( |$)/m.test(text)

/** What is staged: every path in the index, with its blob. */
export async function stagedOids(fs: LightningFS, dir: string): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  await git.walk({
    fs,
    dir,
    trees: [git.STAGE()],
    map: async (path, [entry]) => {
      if (entry && (await entry.type()) === 'blob') out.set(path, await entry.oid())
    },
  })
  return out
}

export async function readBlobText(fs: LightningFS, dir: string, oid: string | undefined): Promise<string | null> {
  if (!oid) return null
  const { blob } = await git.readBlob({ fs, dir, oid })
  return new TextDecoder().decode(blob)
}

const mergeHeadPath = (dir: string) => `${dir}/.git/MERGE_HEAD`

/** The commit being merged in, while a merge waits for its conflicts to be resolved. */
export async function mergeHead(fs: LightningFS, dir: string): Promise<string | null> {
  try {
    return String(await fs.promises.readFile(mergeHeadPath(dir), { encoding: 'utf8' })).trim() || null
  } catch {
    return null
  }
}

/** A file's content as of a branch or commit, or null if it is not there. */
export async function readAtRef(fs: LightningFS, dir: string, ref: string, filepath: string): Promise<string | null> {
  try {
    const oid = await git.resolveRef({ fs, dir, ref })
    const { blob } = await git.readBlob({ fs, dir, oid, filepath })
    return new TextDecoder().decode(blob)
  } catch {
    return null
  }
}

function printDiff(io: TermIO, file: string, before: string | null, after: string | null) {
  println(io, color.bold(`diff --git a/${file} b/${file}`))
  println(io, color.bold(before === null ? '--- /dev/null' : `--- a/${file}`))
  println(io, color.bold(after === null ? '+++ /dev/null' : `+++ b/${file}`))
  const lines = (t: string | null) => (t === null || t === '' ? [] : t.replace(/\n$/, '').split('\n'))
  for (const line of unifiedDiff(lines(before), lines(after))) {
    const t = line[0]
    println(io, t === '@' ? color.cyan(line) : t === '-' ? color.red(line) : t === '+' ? color.green(line) : line)
  }
}

const HELP = `사용 가능한 git 명령:
  git init [폴더] [-b 브랜치]   새 저장소 만들기
  git status                   작업 상태 보기
  git diff [--staged] [커밋 [커밋]] [--stat|--name-only] [-- 파일]  변경 내용 보기
  git blame <파일>             줄마다 마지막으로 바꾼 커밋 · 사람
  git mv <원래> <새 이름>      파일 이름 바꾸고 스테이징
  git clean -n|-f [-d]         추적하지 않는 파일 지우기 (-n: 무엇을 지울지 보기만)
  git add <파일|.>             스테이징
  git restore <파일>           변경 되돌리기
  git rm [--cached] <파일>     파일 지우고 스테이징 (--cached: 내 PC엔 남기고 저장소에서만 빼기)
  git commit -m "메시지"       커밋 (--amend: 마지막 커밋 메시지 · 내용 고치기)
  git log [--oneline] [--graph] [--all] [-n 숫자] [-S 글자] [브랜치|A..B] [-- 파일]  커밋 기록
      --stat · -p (변경 내용) · --author=이름 · --grep=글 · --decorate
  git shortlog -sn             사람마다 커밋 수
  git reflog                   HEAD 가 움직인 기록 (reset 으로 잃은 커밋 찾기: git reset --hard HEAD@{1})
  git show [커밋]              커밋 하나의 내용과 변경 (커밋:파일 은 그때의 파일)
  git stash [list|pop|apply|drop]  하던 변경을 잠시 치워 두기 / 다시 꺼내기
  git tag [이름] [-a -m "설명"]  버전 표시 붙이기 · 목록 (-d 이름: 지우기)
  git config [user.name [값]]   설정 보기 · 바꾸기 (--list: 전체)
  git merge <브랜치>           다른 브랜치 합치기 (--abort: 합치기 취소)
  git revert <커밋>            커밋을 되돌리는 새 커밋 만들기
  git cherry-pick <커밋>       다른 브랜치의 커밋 하나를 지금 브랜치로 옮기기
  git reset --hard <커밋>      push 전의 커밋 · 변경을 버리고 그 커밋으로 (조심!)
  git rebase <브랜치>          내 커밋을 그 브랜치 끝으로 옮겨 다시 쌓기
  git branch [이름 [커밋]]     브랜치 목록 / 생성 (-d 지우기, -m 이름 바꾸기, -v 마지막 커밋)
  git switch [-c] <브랜치>     브랜치 이동 (-c: 생성 후 이동, -: 바로 전 브랜치)
  git checkout [-b] <브랜치>   브랜치 이동 (-b: 생성 후 이동)
  git push [origin <브랜치>] [--force-with-lease]  원격 저장소로 올리기
  git remote -v                원격 저장소 주소`

export const GIT_VERSION = 'git version 2.43.0'
/** Settings `git config --global` may change on this PC. */
const GLOBAL_KEYS = ['user.name', 'user.email', 'core.editor', 'init.defaultbranch', 'pull.rebase', 'color.ui']

/** A git command runner bound to one workspace (its disk, folder and remote). */
export function createGit(ws: Workspace) {
  const { fs, readText } = ws.disk
  const branchOf = (dir: string) => headBranch(fs, dir)
  const readAt = (dir: string, ref: string, filepath: string) => readAtRef(fs, dir, ref, filepath)

  function toRepoPath(dir: string, arg: string): string {
    const abs = resolvePath(arg, ws.cwd)
    return abs === dir ? '.' : abs.startsWith(dir + '/') ? abs.slice(dir.length + 1) : abs
  }

  async function runGit(args: string[], io: TermIO): Promise<void> {
    const [sub, ...rest] = args
    if (!sub || sub === 'help' || sub === '--help') return println(io, HELP)
    if (sub === '--version' || sub === 'version') return println(io, GIT_VERSION)
    if (sub === 'init') return await init(io, rest)
    if (sub === 'config' && rest.includes('--global')) return await globalConfig(io, rest)
    if (sub === 'clone') return await clone(io, rest)

    let dir: string
    try {
      dir = await git.findRoot({ fs, filepath: ws.cwd })
    } catch {
      println(io, 'fatal: not a git repository (or any of the parent directories): .git')
      if (sub === 'config')
        return println(io, color.dim('저장소 밖에서는 --global 을 붙여요. 예) git config --global user.name "김인턴"'))
      return println(io, color.dim('저장소 폴더 안에서 실행해야 해요. ls 로 폴더를 찾고 cd 로 들어가 보세요.'))
    }

    const before = await headState(dir)
    note = ''
    try {
      await dispatch(sub, rest, io, dir)
    } catch (e) {
      println(io, color.red(`fatal: ${(e as Error).message}`))
    }
    await recordReflog(dir, before).catch(() => {})
  }

  async function dispatch(sub: string, rest: string[], io: TermIO, dir: string): Promise<void> {
    {
      switch (sub) {
        case 'status':
          return await status(io, dir)
        case 'diff':
          return await diff(io, dir, rest)
        case 'blame':
          return await blame(io, dir, rest)
        case 'reflog':
          return await reflog(io, dir, rest)
        case 'rebase':
          return await rebase(io, dir, rest)
        case 'mv':
          return await mv(io, dir, rest)
        case 'clean':
          return await clean(io, dir, rest)
        case 'shortlog':
          return await shortlog(io, dir, rest)
        case 'add':
          return await add(io, dir, rest)
        case 'restore':
          return await restore(io, dir, rest)
        case 'rm':
          return await rm(io, dir, rest)
        case 'commit':
          return await commit(io, dir, rest)
        case 'log':
          return await log(io, dir, rest)
        case 'show':
          return await show(io, dir, rest)
        case 'stash':
          return await stash(io, dir, rest)
        case 'tag':
          return await tag(io, dir, rest)
        case 'config':
          return await config(io, dir, rest)
        case 'merge':
          return await merge(io, dir, rest)
        case 'revert':
          return await revert(io, dir, rest)
        case 'cherry-pick':
          return await cherryPick(io, dir, rest)
        case 'reset':
          return await reset(io, dir, rest)
        case 'branch':
          return await branch(io, dir, rest)
        case 'switch':
          return await switchTo(io, dir, rest, '-c')
        case 'checkout':
          if (rest.includes('--')) return await checkoutFiles(io, dir, rest)
          return await switchTo(io, dir, rest, '-b')
        case 'push':
          return await push(io, dir, rest)
        case 'remote':
          println(io, `origin\t${REMOTE_URL} (fetch)`)
          return println(io, `origin\t${REMOTE_URL} (push)`)
        default:
          return println(io, `git: '${sub}' is not a git command. See 'git help'.`)
      }
    }
  }

  // ---- reflog: where HEAD has been (isomorphic-git keeps none, so the commands write it) ----

  /** What the command that just ran did to HEAD, in reflog words ("commit: …", "checkout: moving from …"). */
  let note = ''

  async function headState(dir: string) {
    const oid = await git.resolveRef({ fs, dir, ref: 'HEAD' }).catch(() => null)
    return { oid, branch: await branchOf(dir).catch(() => 'HEAD') }
  }

  const reflogPath = (dir: string) => `${dir}/.git/logs/HEAD`

  async function recordReflog(dir: string, before: { oid: string | null; branch: string }) {
    const after = await headState(dir)
    if (!after.oid || (after.oid === before.oid && after.branch === before.branch)) return
    const message =
      note ||
      (after.branch !== before.branch
        ? `checkout: moving from ${before.branch} to ${after.branch}`
        : `update: moving to ${after.oid.slice(0, 7)}`)
    const { name, email } = await who(dir)
    const line = `${before.oid ?? '0'.repeat(40)} ${after.oid} ${name} <${email}> ${commitTime()} +0900\t${message}\n`
    const path = reflogPath(dir)
    await ws.disk.mkdirp(path.slice(0, path.lastIndexOf('/')))
    const old: unknown = await ws.disk.readText(path).catch(() => '')
    await ws.disk.writeText(path, (typeof old === 'string' ? old : '') + line)
  }

  /** Reflog entries, newest first. */
  async function reflogEntries(dir: string): Promise<{ oid: string; message: string }[]> {
    const text: unknown = await ws.disk.readText(reflogPath(dir)).catch(() => '')
    if (typeof text !== 'string') return []
    return text
      .split('\n')
      .filter(Boolean)
      .map((l) => {
        const [head, message = ''] = l.split('\t')
        return { oid: head!.split(' ')[1]!, message }
      })
      .reverse()
  }

  /** The branch checked out n switches ago (`git switch -`, `@{-1}`). */
  async function previousBranch(dir: string, n = 1): Promise<string | null> {
    let seen = 0
    for (const e of await reflogEntries(dir)) {
      const m = /^checkout: moving from (\S+) to /.exec(e.message)
      if (m && ++seen === n) return m[1]!
    }
    return null
  }

  async function reflog(io: TermIO, dir: string, args: string[]) {
    let max = Infinity
    const n = args.indexOf('-n')
    if (n >= 0) max = Number(args[n + 1])
    const entries = (await reflogEntries(dir)).slice(0, max)
    if (!entries.length) return
    const branch = await branchOf(dir)
    entries.forEach((e, i) => {
      const deco = i === 0 ? ` ${color.cyan(`(HEAD -> ${branch})`)}` : ''
      println(io, `${color.yellow(e.oid.slice(0, 7))}${deco} HEAD@{${i}}: ${e.message}`)
    })
  }

  async function init(io: TermIO, args: string[]) {
    const b = args.findIndex((a) => a === '-b' || a === '--initial-branch')
    const defaultBranch = b >= 0 ? args[b + 1] : 'main'
    if (b >= 0 && !defaultBranch) return println(io, "error: switch `b' requires a value")
    const target = args.find((a, i) => !a.startsWith('-') && i !== b + 1)
    const dir = resolvePath(target ?? '.', ws.cwd)
    await ws.disk.mkdirp(dir)
    const existed = await ws.disk.exists(`${dir}/.git`)
    await git.init({ fs, dir, defaultBranch })
    println(io, `${existed ? 'Reinitialized existing' : 'Initialized empty'} Git repository in ${dir}/.git/`)
  }

  async function status(io: TermIO, dir: string) {
    println(io, `On branch ${await branchOf(dir)}`)
    const rows = (await git.statusMatrix({ fs, dir })) as Row[]
    const conflicted: string[] = []
    if (await mergeHead(fs, dir)) {
      for (const [f, , w] of rows) {
        if (w !== 0 && hasConflictMarkers(await readText(`${dir}/${f}`))) conflicted.push(f)
      }
      if (conflicted.length) {
        println(io, 'You have unmerged paths.')
        println(io, color.dim('  (fix conflicts and run "git commit")'))
        println(io, color.dim('  (use "git merge --abort" to abort the merge)'))
        println(io)
        println(io, 'Unmerged paths:')
        conflicted.forEach((f) => println(io, color.red(`\tboth modified:   ${f}`)))
        println(io)
      } else {
        println(io, 'All conflicts fixed but you are still merging.')
        println(io, color.dim('  (use "git commit" to conclude merge)'))
        println(io)
      }
    }
    const staged: string[] = []
    const unstaged: string[] = []
    const untracked: string[] = []
    for (const row of rows) {
      const [f, h, w, s] = row
      if (conflicted.includes(f)) continue
      if (h === 0 && w === 2 && s === 0) {
        untracked.push(f)
        continue
      }
      if (isStaged(row)) staged.push(`${h === 0 ? 'new file' : s === 0 ? 'deleted' : 'modified'}:   ${f}`)
      if (isUnstaged(row)) unstaged.push(`${w === 0 ? 'deleted' : 'modified'}:   ${f}`)
    }
    if (!staged.length && !unstaged.length && !untracked.length && !conflicted.length) {
      return println(io, 'nothing to commit, working tree clean')
    }
    if (staged.length) {
      println(io, 'Changes to be committed:')
      println(io, color.dim('  (use "git restore --staged <file>..." to unstage)'))
      staged.forEach((l) => println(io, color.green(`\t${l}`)))
      println(io)
    }
    if (unstaged.length) {
      println(io, 'Changes not staged for commit:')
      println(io, color.dim('  (use "git add <file>..." to update what will be committed)'))
      unstaged.forEach((l) => println(io, color.red(`\t${l}`)))
      println(io)
    }
    if (untracked.length) {
      println(io, 'Untracked files:')
      untracked.forEach((f) => println(io, color.red(`\t${f}`)))
      println(io)
    }
  }

  type FilePair = { file: string; before: string | null; after: string | null }

  async function diff(io: TermIO, dir: string, args: string[]) {
    const staged = args.includes('--staged') || args.includes('--cached')
    const mode = args.includes('--stat')
      ? 'stat'
      : args.includes('--name-only')
        ? 'names'
        : args.includes('--name-status')
          ? 'status'
          : 'patch'
    const dash = args.indexOf('--')
    const words = (dash >= 0 ? args.slice(0, dash) : args).filter((a) => !a.startsWith('-'))
    const paths = dash >= 0 ? args.slice(dash + 1).map((p) => toRepoPath(dir, p)) : []
    // Words that name commits are revisions; the rest are paths (as git guesses when there is no --).
    const refs: string[] = []
    for (const w of words) {
      const range = /^(.+?)\.\.(.+)$/.exec(w)
      if (range) {
        refs.push(range[1]!, range[2]!)
        continue
      }
      if (await commitOf(dir, w)) refs.push(w)
      else paths.push(toRepoPath(dir, w))
    }
    const wanted = (f: string) => !paths.length || paths.some((p) => p === '.' || f === p || f.startsWith(p + '/'))
    const pairs: FilePair[] = []
    if (refs.length >= 2) {
      const [a, b] = [await commitOf(dir, refs[0]!), await commitOf(dir, refs[1]!)]
      for (const f of await changedFiles(dir, a, b!))
        if (wanted(f)) pairs.push({ file: f, before: await readAt(dir, a!, f), after: await readAt(dir, b!, f) })
    } else if (refs.length === 1) {
      const a = (await commitOf(dir, refs[0]!))!
      for (const [f, , w] of (await git.statusMatrix({ fs, dir })) as Row[]) {
        if (!wanted(f)) continue
        const before = await readAt(dir, a, f)
        const after = w === 0 ? null : await readText(`${dir}/${f}`)
        if (before === null && after !== null && !(await git.listFiles({ fs, dir })).includes(f)) continue
        if (before !== after) pairs.push({ file: f, before, after })
      }
    } else {
      // Like git: --staged is HEAD → index (new and deleted files too), else index → folder.
      const rows = ((await git.statusMatrix({ fs, dir })) as Row[]).filter(
        (r) => wanted(r[0]) && (staged ? isStaged(r) : r[3] !== 0 && isUnstaged(r)),
      )
      const index = rows.length ? await stagedOids(fs, dir) : new Map<string, string>()
      for (const [f, h, w] of rows) {
        const inIndex = await readBlobText(fs, dir, index.get(f))
        const pair = staged
          ? { file: f, before: h ? await readAt(dir, 'HEAD', f) : null, after: inIndex }
          : {
              file: f,
              before: inIndex ?? (h ? await readAt(dir, 'HEAD', f) : null),
              after: w === 0 ? null : await readText(`${dir}/${f}`),
            }
        if (pair.before !== pair.after) pairs.push(pair)
      }
    }
    printPairs(io, pairs, mode)
  }

  function printPairs(io: TermIO, pairs: FilePair[], mode: 'patch' | 'stat' | 'names' | 'status') {
    if (mode === 'names') return pairs.forEach((p) => println(io, p.file))
    if (mode === 'status')
      return pairs.forEach((p) => println(io, `${p.before === null ? 'A' : p.after === null ? 'D' : 'M'}\t${p.file}`))
    if (mode === 'stat') return statLines(pairs).forEach((l) => println(io, l))
    for (const p of pairs) printDiff(io, p.file, p.before, p.after)
  }

  /** `--stat`: one line per file with a bar of + and -, then the totals. */
  function statLines(pairs: FilePair[]): string[] {
    const split = (t: string | null) => (t === null || t === '' ? [] : t.replace(/\n$/, '').split('\n'))
    const counts = pairs.map((p) => {
      const ops = lineDiff(split(p.before), split(p.after))
      return { file: p.file, add: ops.filter((o) => o.t === '+').length, del: ops.filter((o) => o.t === '-').length }
    })
    if (!counts.length) return []
    const width = Math.max(...counts.map((c) => c.file.length))
    const most = Math.max(...counts.map((c) => c.add + c.del), 1)
    const room = Math.max(10, 50 - width)
    const scale = (n: number) => (most > room ? Math.max(n ? 1 : 0, Math.round((n * room) / most)) : n)
    const out = counts.map(
      (c) =>
        ` ${c.file.padEnd(width)} | ${String(c.add + c.del).padStart(String(most).length)} ${color.green('+'.repeat(scale(c.add)))}${color.red('-'.repeat(scale(c.del)))}`,
    )
    const add = counts.reduce((n, c) => n + c.add, 0)
    const del = counts.reduce((n, c) => n + c.del, 0)
    const parts = [`${counts.length} file${counts.length > 1 ? 's' : ''} changed`]
    if (add) parts.push(`${add} insertion${add > 1 ? 's' : ''}(+)`)
    if (del) parts.push(`${del} deletion${del > 1 ? 's' : ''}(-)`)
    out.push(` ${parts.join(', ')}`)
    return out
  }

  /** The file pairs one commit changed (against its first parent). */
  async function commitPairs(dir: string, oid: string, parents: string[]): Promise<FilePair[]> {
    const parent = parents[0] ?? null
    const out: FilePair[] = []
    for (const f of await changedFiles(dir, parent, oid))
      out.push({ file: f, before: parent ? await readAt(dir, parent, f) : null, after: await readAt(dir, oid, f) })
    return out
  }

  /** git blame: for each line, the commit that last changed it (following the first parent). */
  async function blame(io: TermIO, dir: string, args: string[]) {
    const file = args.find((a) => !a.startsWith('-'))
    if (!file) return println(io, 'usage: git blame <파일>')
    const rel = toRepoPath(dir, file)
    const head = await resolveCommit(dir, 'HEAD')
    const atHead = head ? await readAt(dir, head, rel) : null
    const working: unknown = await readText(`${dir}/${rel}`).catch(() => null)
    if (atHead === null && typeof working !== 'string') return println(io, `fatal: no such path '${rel}' in HEAD`)
    if (atHead === null) return println(io, `fatal: no such path '${rel}' in HEAD`)
    const split = (t: string) => (t === '' ? [] : t.replace(/\n$/, '').split('\n'))
    const lines = split(typeof working === 'string' ? working : atHead)
    const owner: (string | null)[] = lines.map(() => null)
    const NOT_YET = 'working'

    /** For each line of `b`, its index in `a` (undefined: new in `b`). */
    const mapLines = (a: string[], b: string[]) => {
      const map = new Map<number, number>()
      let ai = 0
      let bi = 0
      for (const op of lineDiff(a, b)) {
        if (op.t === ' ') map.set(bi++, ai++)
        else if (op.t === '-') ai++
        else bi++
      }
      return map
    }

    let pos: (number | null)[] = lines.map((_, i) => i)
    let text = split(atHead)
    if (typeof working === 'string') {
      const map = mapLines(text, lines)
      pos = pos.map((p, i) => {
        const q = map.get(p!)
        if (q === undefined) {
          owner[i] = NOT_YET
          return null
        }
        return q
      })
    }
    let c: string | null = head
    const info = new Map<string, Awaited<ReturnType<typeof git.readCommit>>['commit']>()
    while (c && pos.some((p) => p !== null)) {
      const { commit } = await git.readCommit({ fs, dir, oid: c })
      info.set(c, commit)
      const parent = commit.parent[0] ?? null
      const before = parent ? await readAt(dir, parent, rel) : null
      if (before === null) {
        pos.forEach((p, i) => {
          if (p !== null) owner[i] = c
        })
        break
      }
      const prev = split(before)
      const map = mapLines(prev, text)
      const here: string = c
      pos = pos.map((p, i) => {
        if (p === null) return null
        const q = map.get(p)
        if (q === undefined) {
          owner[i] = here
          return null
        }
        return q
      })
      c = parent
      text = prev
    }
    const roots = new Set([...info].filter(([, v]) => !v.parent.length).map(([k]) => k))
    const name = (o: string | null) => (o === NOT_YET ? 'Not Committed Yet' : (info.get(o!)?.author.name ?? '?'))
    const width = Math.max(...owner.map((o) => name(o).length))
    const pad = String(lines.length).length
    const when = (o: string | null) => {
      const t = o === NOT_YET ? Math.floor(Date.now() / 1000) : (info.get(o!)?.author.timestamp ?? 0)
      const d = new Date((t + 9 * 3600) * 1000)
      return `${d.toISOString().slice(0, 19).replace('T', ' ')} +0900`
    }
    lines.forEach((line, i) => {
      const o = owner[i] ?? null
      const hash = o === NOT_YET ? '00000000' : `${roots.has(o!) ? '^' : ''}${o!.slice(0, roots.has(o!) ? 7 : 8)}`
      println(io, `${color.yellow(hash)} (${name(o).padEnd(width)} ${when(o)} ${String(i + 1).padStart(pad)}) ${line}`)
    })
  }

  async function mv(io: TermIO, dir: string, args: string[]) {
    const [from, to] = args.filter((a) => !a.startsWith('-'))
    if (!from || !to) return println(io, 'usage: git mv <원래 파일> <새 이름>')
    const a = toRepoPath(dir, from)
    let b = toRepoPath(dir, to)
    if (await ws.disk.isDir(`${dir}/${b}`)) b = `${b}/${a.slice(a.lastIndexOf('/') + 1)}`
    if (!(await git.listFiles({ fs, dir })).includes(a))
      return println(io, `fatal: not under version control, source=${a}, destination=${b}`)
    if (await ws.disk.exists(`${dir}/${b}`))
      return println(io, `fatal: destination exists, source=${a}, destination=${b}`)
    const text = await readText(`${dir}/${a}`)
    const full = `${dir}/${b}`
    await ws.disk.mkdirp(full.slice(0, full.lastIndexOf('/')))
    await ws.disk.writeText(full, text)
    await fs.promises.unlink(`${dir}/${a}`)
    await git.remove({ fs, dir, filepath: a })
    await git.add({ fs, dir, filepath: b })
  }

  async function clean(io: TermIO, dir: string, args: string[]) {
    const flags = args.filter((a) => a.startsWith('-')).join('')
    const dry = flags.includes('n')
    const force = flags.includes('f')
    if (!dry && !force)
      return println(
        io,
        'fatal: clean.requireForce defaults to true and neither -i, -n, nor -f given; refusing to clean',
      )
    const untracked = ((await git.statusMatrix({ fs, dir })) as Row[])
      .filter(([, h, w, s]) => h === 0 && w === 2 && s === 0)
      .map(([f]) => f)
    const withDirs = flags.includes('d')
    const shown = new Set<string>()
    for (const f of untracked) {
      const slash = f.indexOf('/')
      // Without -d, files in folders git does not know at all stay (as real git does).
      const top = slash >= 0 ? f.slice(0, slash) : f
      const known = slash < 0 || (await git.listFiles({ fs, dir })).some((t) => t.startsWith(top + '/'))
      if (!known && !withDirs) continue
      const label = !known ? `${top}/` : f
      if (shown.has(label)) continue
      shown.add(label)
      println(io, `${dry ? 'Would remove' : 'Removing'} ${label}`)
    }
    if (dry) return
    for (const f of untracked) {
      const slash = f.indexOf('/')
      const top = slash >= 0 ? f.slice(0, slash) : f
      if (shown.has(f) || shown.has(`${top}/`)) await fs.promises.unlink(`${dir}/${f}`).catch(() => {})
    }
    for (const label of shown) if (label.endsWith('/')) await removeEmptyDirs(`${dir}/${label.slice(0, -1)}`)
  }

  async function removeEmptyDirs(path: string): Promise<void> {
    const entries = await fs.promises.readdir(path).catch(() => null)
    if (!entries) return
    for (const e of entries) await removeEmptyDirs(`${path}/${e}`)
    await fs.promises.rmdir(path).catch(() => {})
  }

  async function shortlog(io: TermIO, dir: string, args: string[]) {
    const flags = args.filter((a) => a.startsWith('-')).join('')
    const summary = flags.includes('s')
    const byCount = flags.includes('n')
    const ref = args.find((a) => !a.startsWith('-')) ?? 'HEAD'
    const oid = await commitOf(dir, ref)
    if (!oid) return println(io, `fatal: ambiguous argument '${ref}'`)
    const groups = new Map<string, string[]>()
    for (const c of await git.log({ fs, dir, ref: oid })) {
      const k = c.commit.author.name
      groups.set(k, [...(groups.get(k) ?? []), c.commit.message.trim().split('\n')[0]!])
    }
    const rows = [...groups].sort((a, b) => (byCount ? b[1].length - a[1].length : 0) || a[0].localeCompare(b[0]))
    for (const [name, titles] of rows) {
      if (summary) println(io, `${String(titles.length).padStart(6)}\t${name}`)
      else {
        println(io, `${name} (${titles.length}):`)
        for (const t of [...titles].reverse()) println(io, `      ${t}`)
        println(io)
      }
    }
  }

  async function add(io: TermIO, dir: string, paths: string[]) {
    if (!paths.length) {
      println(io, 'Nothing specified, nothing added.')
      return println(
        io,
        color.dim('커밋할 파일을 적어 주세요. 예) git add src/DustGrade.java · 바뀐 파일 전부는 git add .'),
      )
    }
    const rows = (await git.statusMatrix({ fs, dir })) as Row[]
    for (const arg of paths) {
      const all = arg === '.' || arg === '-A' || arg === '--all'
      const rel = all ? '' : toRepoPath(dir, arg)
      const matches = rows.filter(([f]) => all || rel === '.' || f === rel || f.startsWith(rel + '/'))
      if (!matches.length) return println(io, `fatal: pathspec '${arg}' did not match any files`)
      for (const [f, , w] of matches) {
        if (w === 0) await git.remove({ fs, dir, filepath: f })
        else await git.add({ fs, dir, filepath: f })
      }
    }
  }

  async function rm(io: TermIO, dir: string, args: string[]) {
    const cached = args.includes('--cached')
    const paths = args.filter((a) => !a.startsWith('-'))
    if (!paths.length) return println(io, 'usage: git rm [--cached] <파일>')
    const tracked = new Set(await git.listFiles({ fs, dir }))
    for (const arg of paths) {
      const rel = toRepoPath(dir, arg)
      const files = [...tracked].filter((f) => f === rel || f.startsWith(rel + '/'))
      if (!files.length) return println(io, `fatal: pathspec '${arg}' did not match any files`)
      if (files.length > 1 && !args.includes('-r')) {
        return println(io, `fatal: not removing '${arg}' recursively without -r`)
      }
      for (const f of files) {
        await git.remove({ fs, dir, filepath: f })
        if (!cached) await fs.promises.unlink(`${dir}/${f}`).catch(() => {})
        println(io, `rm '${f}'`)
      }
    }
  }

  async function restore(io: TermIO, dir: string, args: string[]) {
    const stagedOnly = args.includes('--staged')
    const paths = args.filter((a) => !a.startsWith('-'))
    if (!paths.length) return println(io, 'fatal: you must specify path(s) to restore')
    const rows = (await git.statusMatrix({ fs, dir })) as Row[]
    for (const arg of paths) {
      const rel = toRepoPath(dir, arg)
      // A folder (or `.`) means every changed file under it, as in git.
      const under = (f: string) => rel === '.' || rel === '' || f === rel || f.startsWith(`${rel}/`)
      const files = rows
        .filter((r) => under(r[0]) && (stagedOnly ? isStaged(r) : isUnstaged(r) && r[1] === 1))
        .map((r) => r[0])
      if (!files.length && rows.some((r) => r[0] === rel)) files.push(rel)
      if (!files.length && !rows.some((r) => under(r[0])))
        return println(io, `error: pathspec '${arg}' did not match any file(s) known to git`)
      for (const f of files) {
        if (stagedOnly) await git.resetIndex({ fs, dir, filepath: f })
        else await git.checkout({ fs, dir, ref: await branchOf(dir), filepaths: [f], force: true })
      }
    }
  }

  /** `git checkout [commit] -- <files>`: those files as they are in that commit, staged; no commit → like restore. */
  async function checkoutFiles(io: TermIO, dir: string, args: string[]) {
    const cut = args.indexOf('--')
    const ref = args.slice(0, cut).find((a) => !a.startsWith('-'))
    const paths = args.slice(cut + 1)
    if (!ref || !paths.length) return restore(io, dir, paths)
    const oid = await resolveCommit(dir, ref)
    if (!oid) return println(io, `fatal: invalid reference: ${ref}`)
    const inCommit = await git.listFiles({ fs, dir, ref: oid })
    for (const arg of paths) {
      const rel = toRepoPath(dir, arg)
      const files = inCommit.filter((f) => rel === '.' || rel === '' || f === rel || f.startsWith(`${rel}/`))
      if (!files.length) return println(io, `error: pathspec '${arg}' did not match any file(s) known to git`)
      for (const filepath of files) {
        const { blob } = await git.readBlob({ fs, dir, oid, filepath })
        const path = `${dir}/${filepath}`
        await ws.disk.mkdirp(path.slice(0, path.lastIndexOf('/')))
        await fs.promises.writeFile(path, blob)
        await git.add({ fs, dir, filepath })
      }
    }
  }

  async function commit(io: TermIO, dir: string, args: string[]) {
    let message = ''
    let stageAll = false
    let amend = false
    const empty = args.includes('--allow-empty')
    for (let i = 0; i < args.length; i++) {
      const a = args[i]
      if (a === '--amend') amend = true
      // Like git, a second -m is a new paragraph (the body).
      else if (a === '-m' || a === '--message')
        message = message ? `${message}\n\n${args[++i] ?? ''}` : (args[++i] ?? '')
      else if (a === '-a' || a === '--all') stageAll = true
      else if (a === '-am') {
        stageAll = true
        message = args[++i] ?? ''
      }
    }
    if (!message.trim() && !amend) {
      return println(io, 'error: 커밋 메시지가 필요합니다. 예) git commit -m "fix: 미세먼지 등급 기준 수정"')
    }
    let rows = (await git.statusMatrix({ fs, dir })) as Row[]
    if (stageAll) {
      for (const [f, h, w] of rows) {
        if (h === 1 && w === 0) await git.remove({ fs, dir, filepath: f })
        else if (h === 1 && w === 2) await git.add({ fs, dir, filepath: f })
      }
      rows = (await git.statusMatrix({ fs, dir })) as Row[]
    }
    const merging = await mergeHead(fs, dir)
    if (amend) {
      if (merging) return println(io, 'fatal: 합치는 중에는 --amend 를 쓸 수 없어요. 먼저 커밋을 마치세요.')
      const [last] = await git.log({ fs, dir, depth: 1 }).catch(() => [])
      if (!last) return println(io, 'fatal: 고칠 커밋이 아직 없어요.')
      const oid = await git.commit({
        fs,
        dir,
        amend: true,
        message: message.trim() ? message : last.commit.message,
        author: { ...(await who(dir)), timestamp: commitTime(), timezoneOffset: -540 },
      })
      note = `commit (amend): ${(message.trim() ? message : last.commit.message).trim().split('\n')[0]}`
      println(
        io,
        `[${await branchOf(dir)} ${oid.slice(0, 7)}] ${(message.trim() ? message : last.commit.message).trim()}`,
      )
      return println(io, color.dim(' 마지막 커밋을 고쳤어요 (이미 push 했다면 다시 push 하세요)'))
    }
    if (merging) {
      for (const [f, , w] of rows) {
        if (w !== 0 && hasConflictMarkers(await readText(`${dir}/${f}`))) {
          println(io, color.red(`error: ${f} 에 충돌 표시(<<<<<<< ======= >>>>>>>)가 남아 있어요.`))
          return println(io, '충돌을 정리하고 git add 한 다음 다시 커밋하세요.')
        }
      }
      const head = await git.resolveRef({ fs, dir, ref: 'HEAD' })
      const oid = await git.commit({
        fs,
        dir,
        message,
        parent: [head, merging],
        author: { ...(await who(dir)), timestamp: commitTime(), timezoneOffset: -540 },
      })
      await fs.promises.unlink(mergeHeadPath(dir))
      note = `commit (merge): ${message.split('\n')[0]}`
      return println(io, `[${await branchOf(dir)} ${oid.slice(0, 7)}] ${message}`)
    }
    const staged = rows.filter(isStaged)
    if (!staged.length && !empty) {
      println(io, `On branch ${await branchOf(dir)}`)
      return println(io, 'nothing added to commit (use "git add" to track)')
    }
    const now = commitTime()
    const first = !(await git.resolveRef({ fs, dir, ref: 'HEAD' }).catch(() => null))
    note = `commit${first ? ' (initial)' : ''}: ${message.trim().split('\n')[0]}`
    const oid = await git.commit({
      fs,
      dir,
      message,
      author: { ...(await who(dir)), timestamp: now, timezoneOffset: -540 },
    })
    println(io, `[${await branchOf(dir)} ${oid.slice(0, 7)}] ${message}`)
    if (staged.length) println(io, ` ${staged.length} file${staged.length > 1 ? 's' : ''} changed`)
  }

  /** Who commits: the repository's `git config user.name / user.email`, else the player. */
  async function who(dir: string): Promise<{ name: string; email: string }> {
    const fallback = author()
    const global = await readGlobalConfig(ws.disk)
    const name = (await git.getConfig({ fs, dir, path: 'user.name' })) as string | undefined
    const email = (await git.getConfig({ fs, dir, path: 'user.email' })) as string | undefined
    return {
      name: name || global['user.name'] || fallback.name,
      email: email || global['user.email'] || fallback.email,
    }
  }

  /** A commit from a branch, tag (annotated ones too), hash or `HEAD~2`. */
  async function commitOf(dir: string, ref: string): Promise<string | null> {
    const oid = await resolveCommit(dir, ref)
    if (!oid) return null
    try {
      const { tag: t } = await git.readTag({ fs, dir, oid })
      return t.object
    } catch {
      return oid
    }
  }

  /** Files that differ between two commits (`from` null: the first commit, all its files). */
  async function changedFiles(dir: string, from: string | null, to: string): Promise<string[]> {
    const out: string[] = []
    await git.walk({
      fs,
      dir,
      trees: from ? [git.TREE({ ref: from }), git.TREE({ ref: to })] : [git.TREE({ ref: to })],
      map: async (path, entries) => {
        if (path === '.') return
        const [a, b] = from ? entries : [null, entries[0]]
        if ((await a?.type()) === 'tree' || (await b?.type()) === 'tree') return
        if ((await a?.oid()) !== (await b?.oid())) out.push(path)
      },
    })
    return out
  }

  function printCommit(io: TermIO, oid: string, c: Awaited<ReturnType<typeof git.readCommit>>['commit'], deco = '') {
    println(io, color.yellow(`commit ${oid}`) + deco)
    if (c.parent.length > 1) println(io, `Merge: ${c.parent.map((p) => p.slice(0, 7)).join(' ')}`)
    println(io, `Author: ${c.author.name} <${c.author.email}>`)
    println(io, `Date:   ${new Date(c.author.timestamp * 1000).toLocaleString('ko-KR')}`)
    println(io)
    for (const line of c.message.trim().split('\n')) println(io, line ? `    ${line}` : '')
  }

  /** Branch and tag names for each commit, as `--decorate` shows them. */
  async function decorations(dir: string): Promise<Map<string, string[]>> {
    const out = new Map<string, string[]>()
    const add = (oid: string, label: string) => out.set(oid, [...(out.get(oid) ?? []), label])
    const head = await headState(dir)
    for (const b of await git.listBranches({ fs, dir })) {
      const oid = await git.resolveRef({ fs, dir, ref: b })
      add(oid, b === head.branch ? `HEAD -> ${b}` : b)
    }
    for (const t of await git.listTags({ fs, dir })) {
      const oid = await commitOf(dir, t)
      if (oid) add(oid, `tag: ${t}`)
    }
    if (head.branch === 'HEAD' && head.oid) add(head.oid, 'HEAD')
    for (const [k, v] of out)
      out.set(
        k,
        v.sort((a, b) => Number(b.startsWith('HEAD')) - Number(a.startsWith('HEAD'))),
      )
    return out
  }

  async function log(io: TermIO, dir: string, args: string[]) {
    let oneline = false
    let graph = false
    let all = false
    let stat = false
    let patch = false
    let decorate = false
    let author = ''
    let grep = ''
    let pickaxe: string | null = null
    let max = 200
    let ref: string | undefined
    const paths: string[] = []
    for (let i = 0; i < args.length; i++) {
      const a = args[i]!
      if (a === '--') {
        paths.push(...args.slice(i + 1).map((p) => toRepoPath(dir, p)))
        break
      } else if (a === '--oneline') oneline = true
      else if (a === '--graph') graph = true
      else if (a === '--all') all = true
      else if (a === '--stat') stat = true
      else if (a === '-p' || a === '--patch') patch = true
      else if (a === '--decorate') decorate = true
      else if (a.startsWith('--author=')) author = a.slice(9)
      else if (a === '--author') author = args[++i] ?? ''
      else if (a.startsWith('--grep=')) grep = a.slice(7)
      else if (a === '--grep') grep = args[++i] ?? ''
      // -S 글자: commits that change how many times the text appears (added or removed it).
      else if (a === '-S') pickaxe = args[++i] ?? ''
      else if (a.startsWith('-S') && a.length > 2) pickaxe = a.slice(2)
      else if (a === '-n' || a === '--max-count') max = Number(args[++i])
      else if (/^-\d+$/.test(a)) max = Number(a.slice(1))
      else if (/^--max-count=\d+$/.test(a)) max = Number(a.split('=')[1])
      else if (a.startsWith('-')) return println(io, `fatal: unrecognized argument: ${a}`)
      else if (!ref && (/\.\./.test(a) || (await commitOf(dir, a)))) ref = a
      else if (await ws.disk.exists(`${dir}/${toRepoPath(dir, a)}`)) paths.push(toRepoPath(dir, a))
      else return println(io, `fatal: ambiguous argument '${a}': unknown revision or path not in the working tree.`)
    }
    if (!Number.isInteger(max) || max < 0)
      return println(io, 'fatal: -n 뒤에는 보여 줄 커밋 수를 적어요. 예) git log -n 3')
    const range = ref ? /^(.*?)\.\.(.*)$/.exec(ref) : null
    const tipRef = range ? range[2] || 'HEAD' : (ref ?? 'HEAD')
    const oid = await commitOf(dir, tipRef)
    if (!oid)
      return println(io, `fatal: ambiguous argument '${ref}': unknown revision or path not in the working tree.`)
    let history = await git.log({ fs, dir, ref: oid })
    if (all) {
      const seen = new Set(history.map((c) => c.oid))
      for (const b of [...(await git.listBranches({ fs, dir })), ...(await git.listTags({ fs, dir }))]) {
        const tip = await commitOf(dir, b)
        if (!tip) continue
        for (const c of await git.log({ fs, dir, ref: tip }))
          if (!seen.has(c.oid)) {
            seen.add(c.oid)
            history.push(c)
          }
      }
      history.sort((a, b) => b.commit.committer.timestamp - a.commit.committer.timestamp)
    }
    if (range) {
      const base = await commitOf(dir, range[1] || 'HEAD')
      if (!base) return println(io, `fatal: ambiguous argument '${ref}': unknown revision`)
      const hidden = new Set((await git.log({ fs, dir, ref: base })).map((c) => c.oid))
      history = history.filter((c) => !hidden.has(c.oid))
    }
    if (author)
      history = history.filter((c) =>
        `${c.commit.author.name} <${c.commit.author.email}>`.toLowerCase().includes(author.toLowerCase()),
      )
    if (grep) history = history.filter((c) => c.commit.message.toLowerCase().includes(grep.toLowerCase()))
    if (pickaxe !== null) {
      if (!pickaxe) return println(io, 'fatal: -S 뒤에 찾을 글자를 적어요. 예) git log -S arrivalList --oneline')
      const count = (t: string | null) => (t ? t.split(pickaxe!).length - 1 : 0)
      const kept = []
      for (const c of history) {
        const pairs = await commitPairs(dir, c.oid, c.commit.parent)
        if (pairs.some((p) => count(p.before) !== count(p.after))) kept.push(c)
      }
      history = kept
    }
    if (paths.length) {
      const kept = []
      for (const c of history) {
        const files = await changedFiles(dir, c.commit.parent[0] ?? null, c.oid)
        if (files.some((f) => paths.some((p) => p === '.' || f === p || f.startsWith(p + '/')))) kept.push(c)
      }
      history = kept
    }
    const deco = decorate ? await decorations(dir) : null
    const label = (o: string) => (deco?.get(o) ? ` ${color.cyan(`(${deco.get(o)!.join(', ')})`)}` : '')
    const commits = (graph ? graphOrder(history) : history).slice(0, max)
    const details = async (c: (typeof commits)[number]) => {
      if (!stat && !patch) return
      const pairs = await commitPairs(dir, c.oid, c.commit.parent)
      if (c.commit.parent.length > 1) return
      if (stat) statLines(pairs).forEach((l) => println(io, l))
      if (patch) for (const p of pairs) printDiff(io, p.file, p.before, p.after)
      if (oneline || stat) println(io)
    }

    // --graph: one lane per line of history still to be drawn.
    const lanes: (string | null)[] = []
    for (const c of commits) {
      let col = lanes.indexOf(c.oid)
      if (col < 0) {
        col = lanes.indexOf(null)
        if (col < 0) col = lanes.push(c.oid) - 1
        else lanes[col] = c.oid
      }
      const prefix = graph ? lanes.map((l, i) => (i === col ? '*' : l ? '|' : ' ')).join(' ') + ' ' : ''
      if (oneline)
        println(
          io,
          `${prefix}${color.yellow(c.oid.slice(0, 7))}${label(c.oid)} ${c.commit.message.trim().split('\n')[0]}`,
        )
      else {
        if (graph) println(io, `${prefix}${color.yellow(`commit ${c.oid}`)}${label(c.oid)}`)
        else printCommit(io, c.oid, c.commit, label(c.oid))
      }
      if (graph) {
        // Lanes sit at even columns; the slanted joins go in the odd columns between them.
        const draw = (marks: [number, string][]) => {
          const row = new Array<string>(lanes.length * 2).fill(' ')
          for (const [at, ch] of marks) row[at] = ch
          println(io, row.join('').trimEnd())
        }
        const [first, ...others] = c.commit.parent
        lanes[col] = first ?? null
        for (const p of others) {
          if (lanes.includes(p)) continue
          // A merge: a new line branches off to the right ("|\").
          lanes.splice(col + 1, 0, p)
          draw([
            ...lanes.slice(0, col + 1).map((l, i): [number, string] => [i * 2, l ? '|' : ' ']),
            [col * 2 + 1, '\\'],
            ...lanes.slice(col + 2).map((l, i): [number, string] => [(col + 2 + i) * 2 - 1, l ? '\\' : ' ']),
          ])
        }
        // Two lines now wait for the same commit: the right one joins the left ("|/").
        for (let j = lanes.length - 1; j > 0; j--) {
          if (!lanes[j] || lanes.indexOf(lanes[j]!) === j) continue
          draw([
            ...lanes.slice(0, j).map((l, i): [number, string] => [i * 2, l ? '|' : ' ']),
            [j * 2 - 1, '/'],
            ...lanes.slice(j + 1).map((l, i): [number, string] => [(j + 1 + i) * 2 - 1, l ? '/' : ' ']),
          ])
          lanes.splice(j, 1)
        }
        while (lanes.length && lanes.at(-1) === null) lanes.pop()
        if (!oneline) {
          const bar = lanes.map((l) => (l ? '|' : ' ')).join(' ')
          println(io, bar.trimEnd())
          for (const line of [
            `Author: ${c.commit.author.name} <${c.commit.author.email}>`,
            `Date:   ${new Date(c.commit.author.timestamp * 1000).toLocaleString('ko-KR')}`,
            '',
            ...c.commit.message
              .trim()
              .split('\n')
              .map((l) => (l ? `    ${l}` : '')),
            '',
          ])
            println(io, `${bar} ${line}`.trimEnd())
        }
      } else if (!oneline && !stat && !patch) println(io)
      else if (!oneline) println(io)
      await details(c)
    }
  }

  async function show(io: TermIO, dir: string, args: string[]) {
    const target = args.find((a) => !a.startsWith('-')) ?? 'HEAD'
    const colon = target.indexOf(':')
    if (colon >= 0) {
      // git show <커밋>:<파일> — the file as it was then.
      const ref = target.slice(0, colon) || 'HEAD'
      const file = target.slice(colon + 1)
      const oid = await commitOf(dir, ref)
      if (!oid) return println(io, `fatal: invalid object name '${ref}'.`)
      const text = await readAt(dir, oid, file)
      if (text === null) return println(io, `fatal: path '${file}' does not exist in '${ref}'`)
      return println(io, text.replace(/\n$/, ''))
    }
    const raw = await resolveCommit(dir, target)
    if (!raw)
      return println(io, `fatal: ambiguous argument '${target}': unknown revision or path not in the working tree.`)
    try {
      const { tag: t } = await git.readTag({ fs, dir, oid: raw })
      println(io, color.yellow(`tag ${t.tag}`))
      println(io, `Tagger: ${t.tagger.name} <${t.tagger.email}>`)
      println(io, `Date:   ${new Date(t.tagger.timestamp * 1000).toLocaleString('ko-KR')}`)
      println(io)
      println(io, t.message.trim())
      println(io)
    } catch {
      /* a commit, not a tag object */
    }
    const oid = (await commitOf(dir, target))!
    const { commit: c } = await git.readCommit({ fs, dir, oid })
    printCommit(io, oid, c)
    if (c.parent.length > 1) return // git show leaves merge diffs out by default
    if (args.includes('--stat')) {
      println(io)
      return statLines(await commitPairs(dir, oid, c.parent)).forEach((l) => println(io, l))
    }
    const parent = c.parent[0] ?? null
    const files = await changedFiles(dir, parent, oid)
    if (files.length) println(io)
    for (const f of files) {
      const before = parent ? await readAt(dir, parent, f) : null
      const after = await readAt(dir, oid, f)
      printDiff(io, f, before, after)
    }
  }

  async function stash(io: TermIO, dir: string, args: string[]) {
    const op = args[0] ?? 'push'
    const index = (() => {
      const m = /^stash@\{(\d+)\}$/.exec(args[1] ?? '') ?? /^(\d+)$/.exec(args[1] ?? '')
      return m ? Number(m[1]) : 0
    })()
    const list = (await git.stash({ fs, dir, op: 'list' })) as unknown as string[]
    // A stash saved with -m reads "On main: 메모" as in git (isomorphic-git adds the commit after it).
    if (op === 'list')
      return list.forEach((l) => println(io, l.replace(/^(stash@\{\d+\}: On .*): [0-9a-f]{7} .*$/, '$1')))
    if (op === 'push' || op === 'save' || op === '-m') {
      const mIdx = args.indexOf('-m')
      const message = mIdx >= 0 ? args[mIdx + 1] : undefined
      if (mIdx >= 0 && !message) return println(io, 'error: -m 뒤에 메모를 적어요. 예) git stash -m "로그인 작업 중"')
      const rows = (await git.statusMatrix({ fs, dir })) as Row[]
      if (!rows.some(([, h, w, s]) => h === 1 && (w !== 1 || s !== 1))) return println(io, 'No local changes to save')
      const branch = await branchOf(dir)
      // isomorphic-git signs the stash with user.name from the repository config.
      const { name, email } = await who(dir)
      const hadName = await git.getConfig({ fs, dir, path: 'user.name' })
      const hadEmail = await git.getConfig({ fs, dir, path: 'user.email' })
      await git.setConfig({ fs, dir, path: 'user.name', value: name })
      await git.setConfig({ fs, dir, path: 'user.email', value: email })
      try {
        await git.stash({ fs, dir, op: 'push', message: message && `On ${branch}: ${message}` })
      } finally {
        await git.setConfig({ fs, dir, path: 'user.name', value: hadName })
        await git.setConfig({ fs, dir, path: 'user.email', value: hadEmail })
      }
      const [head] = await git.log({ fs, dir, depth: 1 })
      const title =
        message ?? `WIP on ${branch}: ${head!.oid.slice(0, 7)} ${head!.commit.message.trim().split('\n')[0]}`
      return println(io, `Saved working directory and index state ${message ? `On ${branch}: ${message}` : title}`)
    }
    if (!['pop', 'apply', 'drop', 'clear'].includes(op))
      return println(
        io,
        `error: unknown subcommand: ${op}\nusage: git stash [push [-m <메시지>] | list | pop | apply | drop | clear]`,
      )
    if (op === 'clear') return void (await git.stash({ fs, dir, op: 'clear' }))
    if (index >= list.length)
      return println(io, list.length ? `error: stash@{${index}} is not a valid reference` : 'No stash entries found.')
    if (op === 'drop') {
      await git.stash({ fs, dir, op: 'drop', refIdx: index })
      return println(io, `Dropped stash@{${index}}`)
    }
    if (op === 'pop' && index !== 0)
      return println(io, 'error: 이 PC의 git stash pop 은 가장 최근 것(stash@{0})만 꺼낼 수 있어요.')
    if (op === 'apply' && index !== 0)
      return println(io, 'error: 이 PC의 git stash apply 는 가장 최근 것(stash@{0})만 꺼낼 수 있어요.')
    await git.stash({ fs, dir, op: op as 'pop' | 'apply' })
    await status(io, dir)
    if (op === 'pop') println(io, `Dropped refs/stash@{0}`)
  }

  async function tag(io: TermIO, dir: string, args: string[]) {
    const del = args.includes('-d') || args.includes('--delete')
    const annotated = args.includes('-a')
    const mIdx = args.indexOf('-m')
    const message = mIdx >= 0 ? args[mIdx + 1] : undefined
    const words = args.filter((a, i) => !a.startsWith('-') && !(mIdx >= 0 && i === mIdx + 1))
    const [name, target] = words
    if (del) {
      if (!name) return println(io, 'fatal: tag name required')
      if (!(await git.listTags({ fs, dir })).includes(name)) return println(io, `error: tag '${name}' not found.`)
      const oid = await git.resolveRef({ fs, dir, ref: `refs/tags/${name}` })
      await git.deleteTag({ fs, dir, ref: name })
      return println(io, `Deleted tag '${name}' (was ${oid.slice(0, 7)})`)
    }
    if (!name) {
      for (const t of (await git.listTags({ fs, dir })).sort()) println(io, t)
      return
    }
    if (!/^[\w./-]+$/.test(name) || name.startsWith('-') || name.endsWith('.'))
      return println(io, `fatal: '${name}' is not a valid tag name.`)
    if ((await git.listTags({ fs, dir })).includes(name)) return println(io, `fatal: tag '${name}' already exists`)
    const object = await commitOf(dir, target ?? 'HEAD')
    if (!object) return println(io, `fatal: Failed to resolve '${target}' as a valid ref.`)
    if (annotated || message !== undefined) {
      if (!message) return println(io, 'fatal: 태그 설명이 필요해요. 예) git tag -a v1.0 -m "첫 배포"')
      await git.annotatedTag({
        fs,
        dir,
        ref: name,
        object,
        message,
        tagger: { ...(await who(dir)), timestamp: commitTime(), timezoneOffset: -540 },
      })
    } else await git.tag({ fs, dir, ref: name, object })
  }

  /**
   * `git clone <url> [폴더]`: only the company repository exists on the server. The copy gets main as
   * it is on the server (the work PC's commute-app main) and no other local branches.
   */
  async function clone(io: TermIO, args: string[]) {
    const [url, folder] = args.filter((a) => !a.startsWith('-'))
    if (!url) return println(io, 'usage: git clone <저장소 주소> [폴더]')
    const known = url.replace(/\/$/, '').replace(/\.git$/, '') === REMOTE_URL.replace(/\.git$/, '')
    if (!known || !(await ws.disk.exists(`${REMOTE_SOURCE}/.git`))) {
      println(io, `fatal: repository '${url}' not found`)
      return println(
        io,
        color.dim(`회사 저장소 주소는 ${REMOTE_URL} 예요 (git config remote.origin.url 로도 볼 수 있어요).`),
      )
    }
    const name =
      folder ??
      url
        .replace(/\/$/, '')
        .replace(/\.git$/, '')
        .split('/')
        .pop()!
    const dir = resolvePath(name, ws.cwd)
    if (await ws.disk.exists(dir)) {
      const empty = (await ws.disk.isDir(dir)) && !((await fs.promises.readdir(dir)) as string[]).length
      if (!empty) return println(io, `fatal: destination path '${name}' already exists and is not an empty directory.`)
    }
    println(io, `Cloning into '${name}'...`)
    await ws.disk.mkdirp(dir)
    await copyTree(fs, `${REMOTE_SOURCE}/.git`, `${dir}/.git`)
    // Only what the server has: main, no merge in progress, no stashes of the work PC.
    for (const b of await git.listBranches({ fs, dir })) if (b !== 'main') await git.deleteBranch({ fs, dir, ref: b })
    for (const f of ['MERGE_HEAD', 'MERGE_MSG', 'refs/stash', 'logs/refs/stash'])
      await fs.promises.unlink(`${dir}/.git/${f}`).catch(() => {})
    await fs.promises.writeFile(`${dir}/.git/HEAD`, 'ref: refs/heads/main\n')
    await git.checkout({ fs, dir, ref: 'main', force: true })
    const objects = await reachableObjects(fs, dir, 'main')
    println(io, `remote: Enumerating objects: ${objects}, done.`)
    println(io, `Receiving objects: 100% (${objects}/${objects}), done.`)
  }

  /** `git config --global …`: ~/.gitconfig, works anywhere (no repository needed). */
  async function globalConfig(io: TermIO, args: string[]) {
    const values = await readGlobalConfig(ws.disk)
    if (args.includes('--list') || args.includes('-l')) {
      for (const [k, v] of Object.entries(values)) println(io, `${k}=${v}`)
      return
    }
    const words = args.filter((a) => !a.startsWith('-'))
    const [key, ...value] = words
    if (!key) return println(io, 'usage: git config --global [--list] <이름> [값]')
    const path = key.toLowerCase()
    if (!GLOBAL_KEYS.includes(path))
      return println(io, `error: 이 PC에서는 ${GLOBAL_KEYS.join(' · ')} 만 바꿀 수 있어요.`)
    if (args.includes('--unset')) {
      delete values[path]
      return await writeGlobalConfig(ws.disk, values)
    }
    if (!value.length) {
      if (values[path] !== undefined) println(io, values[path])
      return
    }
    values[path] = value.join(' ')
    await writeGlobalConfig(ws.disk, values)
  }

  async function config(io: TermIO, dir: string, args: string[]) {
    const words = args.filter((a) => !a.startsWith('-'))
    const KNOWN = ['user.name', 'user.email', 'core.editor', 'init.defaultbranch', 'pull.rebase', 'color.ui']
    if (args.includes('--list') || args.includes('-l')) {
      const { name, email } = await who(dir)
      println(io, `user.name=${name}`)
      println(io, `user.email=${email}`)
      for (const key of KNOWN.slice(2)) {
        const v = await git.getConfig({ fs, dir, path: key })
        if (v !== undefined) println(io, `${key}=${v}`)
      }
      println(io, `remote.origin.url=${REMOTE_URL}`)
      return
    }
    const [key, ...value] = words
    if (!key) return println(io, 'usage: git config [--list] <이름> [값]')
    const path = key.toLowerCase() === 'init.defaultbranch' ? 'init.defaultBranch' : key
    if (!KNOWN.includes(key.toLowerCase()) && key !== 'remote.origin.url')
      return println(io, `error: 이 PC에서는 ${KNOWN.join(' · ')} 만 바꿀 수 있어요.`)
    if (args.includes('--unset')) return void (await git.setConfig({ fs, dir, path, value: undefined }))
    if (!value.length) {
      if (key === 'remote.origin.url') return println(io, REMOTE_URL)
      const v = key.startsWith('user.')
        ? (await who(dir))[key.slice(5) as 'name' | 'email']
        : await git.getConfig({ fs, dir, path })
      if (v !== undefined) println(io, String(v))
      return
    }
    if (key === 'remote.origin.url') return println(io, 'error: 원격 저장소 주소는 회사가 정해 둬서 바꿀 수 없어요.')
    await git.setConfig({ fs, dir, path, value: value.join(' ') })
  }

  async function branch(io: TermIO, dir: string, args: string[]) {
    const name = args.find((a) => !a.startsWith('-'))
    if (args.includes('-m') || args.includes('-M') || args.includes('--move')) {
      const names = args.filter((a) => !a.startsWith('-'))
      const [oldName, newName] = names.length >= 2 ? names : [await branchOf(dir), names[0]]
      if (!newName) return println(io, 'fatal: branch name required')
      const branches = await git.listBranches({ fs, dir })
      if (!branches.includes(oldName!)) return println(io, `error: refname refs/heads/${oldName} not found`)
      if (branches.includes(newName)) return println(io, `fatal: a branch named '${newName}' already exists`)
      if (oldName === 'main') return println(io, color.red('error: main 브랜치 이름은 바꿀 수 없어요.'))
      await git.renameBranch({ fs, dir, oldref: oldName!, ref: newName, checkout: oldName === (await branchOf(dir)) })
      return
    }
    if (args.includes('-v') || args.includes('-vv')) {
      const current = await branchOf(dir)
      const list = await git.listBranches({ fs, dir })
      const width = Math.max(...list.map((b) => b.length))
      for (const b of list) {
        const oid = await git.resolveRef({ fs, dir, ref: b })
        const { commit } = await git.readCommit({ fs, dir, oid })
        const line = `${b.padEnd(width)} ${color.yellow(oid.slice(0, 7))} ${commit.message.trim().split('\n')[0]}`
        println(io, b === current ? color.green('* ') + line : `  ${line}`)
      }
      return
    }
    if (args.some((a) => a === '-d' || a === '-D' || a === '--delete')) {
      if (!name) return println(io, 'fatal: branch name required')
      if (!(await git.listBranches({ fs, dir })).includes(name)) {
        return println(io, color.red(`error: branch '${name}' not found.`))
      }
      if (name === (await branchOf(dir))) {
        return println(
          io,
          color.red(`error: 지금 있는 브랜치 '${name}' 는 지울 수 없어요. 다른 브랜치로 옮긴 뒤 지우세요.`),
        )
      }
      if (name === 'main') return println(io, color.red('error: main 브랜치는 지울 수 없어요.'))
      const oid = await git.resolveRef({ fs, dir, ref: name })
      await git.deleteBranch({ fs, dir, ref: name })
      return println(io, `Deleted branch ${name} (was ${oid.slice(0, 7)}).`)
    }
    if (name) {
      if ((await git.listBranches({ fs, dir })).includes(name)) {
        return println(io, `fatal: a branch named '${name}' already exists`)
      }
      const start = args.filter((a) => !a.startsWith('-'))[1]
      if (start) {
        const oid = await commitOf(dir, start)
        if (!oid) return println(io, `fatal: not a valid object name: '${start}'.`)
        await git.writeRef({ fs, dir, ref: `refs/heads/${name}`, value: oid })
        return
      }
      await git.branch({ fs, dir, ref: name })
      // Real git says nothing here; beginners then edit on the old branch thinking they moved.
      return println(
        io,
        color.dim(`브랜치 '${name}' 를 만들었어요 (아직 옮겨 가지 않음). 옮겨 가려면 git switch ${name}`),
      )
    }
    const current = await branchOf(dir)
    for (const b of await git.listBranches({ fs, dir })) {
      println(io, b === current ? color.green(`* ${b}`) : `  ${b}`)
    }
  }

  async function switchTo(io: TermIO, dir: string, args: string[], createFlag: string) {
    const create = args.includes(createFlag)
    let name = args.find((a) => !a.startsWith('-'))
    if (!name && args.includes('-')) {
      name = (await previousBranch(dir)) ?? undefined
      if (!name) return println(io, 'fatal: invalid reference: @{-1}')
    }
    if (!name) return println(io, 'fatal: missing branch name')
    const branches = await git.listBranches({ fs, dir })
    if (create) {
      if (branches.includes(name)) return println(io, `fatal: a branch named '${name}' already exists`)
      await git.branch({ fs, dir, ref: name, checkout: true })
      return println(io, `Switched to a new branch '${name}'`)
    }
    if (!branches.includes(name)) {
      return println(io, `fatal: invalid reference: ${name}`)
    }
    await git.checkout({ fs, dir, ref: name })
    println(io, `Switched to branch '${name}'`)
  }

  async function workingTreeDirty(dir: string): Promise<boolean> {
    const rows = (await git.statusMatrix({ fs, dir })) as Row[]
    return rows.some(([, h, w, s]) => h === 1 && (w !== 1 || s !== 1))
  }

  async function merge(io: TermIO, dir: string, args: string[]) {
    if (args.includes('--abort')) {
      if (!(await mergeHead(fs, dir))) return println(io, 'fatal: There is no merge to abort (MERGE_HEAD missing).')
      await git.checkout({ fs, dir, ref: await branchOf(dir), force: true })
      await fs.promises.unlink(mergeHeadPath(dir))
      return println(io, '합치기를 취소했습니다.')
    }
    if (await mergeHead(fs, dir)) {
      return println(io, 'error: 아직 끝나지 않은 merge가 있어요. 충돌을 정리하고 커밋하거나 git merge --abort.')
    }
    const theirs = args.find((a) => !a.startsWith('-'))
    if (!theirs) return println(io, 'fatal: 합칠 브랜치를 입력하세요. 예) git merge feat/dust-emoji')
    if (!(await git.listBranches({ fs, dir })).includes(theirs)) {
      return println(io, `merge: ${theirs} - not something we can merge`)
    }
    if (await workingTreeDirty(dir)) {
      println(io, 'error: 커밋하지 않은 변경이 있어서 합칠 수 없어요.')
      return println(io, '먼저 커밋하거나 git restore 로 되돌리세요.')
    }
    const ours = await branchOf(dir)
    const theirsOid = await git.resolveRef({ fs, dir, ref: theirs })
    const oursOid = await git.resolveRef({ fs, dir, ref: ours })
    try {
      const result = await git.merge({
        fs,
        dir,
        ours,
        theirs,
        abortOnConflict: false,
        message: `Merge branch '${theirs}' into ${ours}`,
        author: { ...(await who(dir)), timestamp: commitTime(), timezoneOffset: -540 },
      })
      if (result.alreadyMerged) return println(io, 'Already up to date.')
      await git.checkout({ fs, dir, ref: ours, force: true })
      note = `merge ${theirs}: ${result.fastForward ? 'Fast-forward' : "Merge made by the 'ort' strategy."}`
      if (result.fastForward) {
        println(io, `Updating ${oursOid.slice(0, 7)}..${theirsOid.slice(0, 7)}`)
        return println(io, 'Fast-forward')
      }
      return println(io, "Merge made by the 'ort' strategy.")
    } catch (e) {
      if (!(e instanceof git.Errors.MergeConflictError)) throw e
      await fs.promises.writeFile(mergeHeadPath(dir), theirsOid + '\n', 'utf8')
      const files = (e.data as { filepaths?: string[] }).filepaths ?? []
      // Like git: what merged cleanly is staged, so committing after fixing the conflicts keeps it.
      const conflicted = new Set(files)
      const fromTheirs = new Set(await git.listFiles({ fs, dir, ref: theirsOid }))
      for (const [f, h, w, s] of (await git.statusMatrix({ fs, dir })) as Row[]) {
        if (conflicted.has(f) || (h === 0 && !fromTheirs.has(f))) continue
        if (w === 2 && s !== 2) await git.add({ fs, dir, filepath: f })
        else if (w === 0 && s !== 0) await git.remove({ fs, dir, filepath: f })
      }
      for (const f of files) println(io, `Auto-merging ${f}`)
      for (const f of files) println(io, color.red(`CONFLICT (content): Merge conflict in ${f}`))
      println(io, 'Automatic merge failed; fix conflicts and then commit the result.')
    }
  }

  async function resolveCommit(dir: string, ref: string): Promise<string | null> {
    const at = /^(?:HEAD)?@\{(-?\d+)\}$/.exec(ref)
    if (at) {
      const n = Number(at[1])
      if (n < 0) {
        const b = await previousBranch(dir, -n)
        return b ? resolveCommit(dir, b) : null
      }
      return (await reflogEntries(dir))[n]?.oid ?? null
    }
    const back = /^(.+)~(\d*)$/.exec(ref)
    if (back) {
      let oid = await resolveCommit(dir, back[1]!)
      for (let i = 0; oid && i < Number(back[2] || 1); i++) {
        oid = (await git.readCommit({ fs, dir, oid })).commit.parent[0] ?? null
      }
      return oid
    }
    try {
      return await git.resolveRef({ fs, dir, ref })
    } catch {
      try {
        return await git.expandOid({ fs, dir, oid: ref })
      } catch {
        return null
      }
    }
  }

  /** Undo one commit with a new commit (files it touched go back to their parent's version). */
  async function revert(io: TermIO, dir: string, args: string[]) {
    const ref = args.find((a) => !a.startsWith('-'))
    if (!ref) return println(io, 'fatal: 되돌릴 커밋을 입력하세요. 예) git revert 1a2b3c4')
    const oid = await resolveCommit(dir, ref)
    if (!oid) return println(io, `fatal: bad revision '${ref}'`)
    if (await workingTreeDirty(dir))
      return println(io, 'error: 커밋하지 않은 변경이 있어요. 먼저 커밋하거나 되돌리세요.')
    const { commit: target } = await git.readCommit({ fs, dir, oid })
    const parent = target.parent[0]
    if (!parent) return println(io, 'error: 첫 커밋은 되돌릴 수 없어요.')
    if (target.parent.length > 1) return println(io, 'error: merge 커밋은 이 PC에서 되돌릴 수 없어요.')

    const changed: string[] = []
    await git.walk({
      fs,
      dir,
      trees: [git.TREE({ ref: parent }), git.TREE({ ref: oid })],
      map: async (path, [a, b]) => {
        if (path === '.') return
        if ((await a?.type()) === 'tree' || (await b?.type()) === 'tree') return
        if ((await a?.oid()) !== (await b?.oid())) changed.push(path)
      },
    })
    for (const f of changed) {
      const now = await readAt(dir, 'HEAD', f)
      const after = await readAt(dir, oid, f)
      if (now !== after) {
        println(io, color.red(`error: ${f} 가 그 뒤에 또 바뀌어서 자동으로 되돌릴 수 없어요.`))
        return println(io, 'hint: 이 PC의 git revert 는 충돌 해결을 지원하지 않아요.')
      }
    }
    for (const f of changed) {
      const before = await readAt(dir, parent, f)
      if (before === null) {
        await fs.promises.unlink(`${dir}/${f}`)
        await git.remove({ fs, dir, filepath: f })
      } else {
        await ws.disk.writeText(`${dir}/${f}`, before)
        await git.add({ fs, dir, filepath: f })
      }
    }
    const title = target.message.trim().split('\n')[0]
    const message = `Revert "${title}"\n\nThis reverts commit ${oid}.`
    const newOid = await git.commit({
      fs,
      dir,
      message,
      author: { ...(await who(dir)), timestamp: commitTime(), timezoneOffset: -540 },
    })
    note = `revert: Revert "${title}"`
    println(io, `[${await branchOf(dir)} ${newOid.slice(0, 7)}] Revert "${title}"`)
    println(io, ` ${changed.length} file${changed.length > 1 ? 's' : ''} changed`)
  }

  /** Move the current branch back to a commit and make the files match it (only --hard). */
  async function reset(io: TermIO, dir: string, args: string[]) {
    if (!args.includes('--hard')) {
      println(io, 'hint: 이 PC에선 `git reset --hard <커밋>` 만 돼요.')
      return println(
        io,
        'hint: 스테이징만 취소하려면 git restore --staged <파일>, 파일 변경을 버리려면 git restore <파일>.',
      )
    }
    const ref = args.find((a) => !a.startsWith('-')) ?? 'HEAD'
    const oid = await resolveCommit(dir, ref)
    if (!oid) return println(io, `fatal: ambiguous argument '${ref}': unknown revision`)
    const branch = await branchOf(dir)
    if (branch === 'HEAD') return println(io, 'error: 브랜치 위에서만 reset 할 수 있어요.')
    const before = await git.resolveRef({ fs, dir, ref: 'HEAD' })
    await git.writeRef({ fs, dir, ref: `refs/heads/${branch}`, value: oid, force: true })
    await git.checkout({ fs, dir, ref: branch, force: true })
    if (await mergeHead(fs, dir)) await fs.promises.unlink(mergeHeadPath(dir))
    const { commit } = await git.readCommit({ fs, dir, oid })
    note = `reset: moving to ${ref}`
    println(io, `HEAD is now at ${oid.slice(0, 7)} ${commit.message.trim().split('\n')[0]}`)
    if (before !== oid && ws.pushes.some((p) => p.branch === branch && p.oid === before)) {
      println(io, color.yellow('주의: 버린 커밋은 이미 push 됐어요. 공유된 기록은 reset 대신 git revert 로 되돌려요.'))
    }
  }

  /** Copy one commit's changes onto the current branch as a new commit (no conflict resolution). */
  async function cherryPick(io: TermIO, dir: string, args: string[]) {
    const ref = args.find((a) => !a.startsWith('-'))
    if (!ref) return println(io, 'fatal: 옮겨 올 커밋을 입력하세요. 예) git cherry-pick 1a2b3c4')
    const oid = await resolveCommit(dir, ref)
    if (!oid) return println(io, `fatal: bad revision '${ref}'`)
    if (await workingTreeDirty(dir))
      return println(io, 'error: 커밋하지 않은 변경이 있어요. 먼저 커밋하거나 되돌리세요.')
    const { commit: picked } = await git.readCommit({ fs, dir, oid })
    const parent = picked.parent[0]
    if (!parent) return println(io, 'error: 첫 커밋은 옮겨 올 수 없어요.')
    if (picked.parent.length > 1) return println(io, 'error: merge 커밋은 이 PC에서 옮겨 올 수 없어요.')
    const head = await git.resolveRef({ fs, dir, ref: 'HEAD' })
    if ((await git.log({ fs, dir, ref: 'HEAD', depth: 200 })).some((c) => c.oid === oid))
      return println(io, `error: ${oid.slice(0, 7)} 는 이미 지금 브랜치에 있어요.`)

    const changed: string[] = []
    await git.walk({
      fs,
      dir,
      trees: [git.TREE({ ref: parent }), git.TREE({ ref: oid })],
      map: async (path, [a, b]) => {
        if (path === '.') return
        if ((await a?.type()) === 'tree' || (await b?.type()) === 'tree') return
        if ((await a?.oid()) !== (await b?.oid())) changed.push(path)
      },
    })
    const picks: { path: string; text: string | null }[] = []
    for (const f of changed) {
      const now = await readAt(dir, head, f)
      const after = await readAt(dir, oid, f)
      if (now === after) continue // already the same here
      if (now !== (await readAt(dir, parent, f))) {
        println(io, color.red(`error: ${f} 가 이 브랜치에서 다르게 바뀌어 있어서 자동으로 옮길 수 없어요.`))
        return println(io, 'hint: 이 PC의 git cherry-pick 은 충돌 해결을 지원하지 않아요.')
      }
      picks.push({ path: f, text: after })
    }
    if (!picks.length) return println(io, '변경할 내용이 없어요. 이 브랜치에 이미 같은 수정이 들어 있어요.')
    for (const { path, text } of picks) {
      if (text === null) {
        await fs.promises.unlink(`${dir}/${path}`)
        await git.remove({ fs, dir, filepath: path })
      } else {
        const full = `${dir}/${path}`
        await ws.disk.mkdirp(full.slice(0, full.lastIndexOf('/')))
        await ws.disk.writeText(full, text)
        await git.add({ fs, dir, filepath: path })
      }
    }
    const message = `${picked.message.trimEnd()}\n\n(cherry picked from commit ${oid})\n`
    const newOid = await git.commit({
      fs,
      dir,
      message,
      // The change is still theirs; the player only moved it.
      author: picked.author,
      committer: { ...(await who(dir)), timestamp: commitTime(), timezoneOffset: -540 },
    })
    const title = picked.message.trim().split('\n')[0]
    note = `cherry-pick: ${title}`
    println(io, `[${await branchOf(dir)} ${newOid.slice(0, 7)}] ${title}`)
    println(io, ` ${picks.length} file${picks.length > 1 ? 's' : ''} changed`)
  }

  /** git rebase <upstream>: replay this branch's own commits on top of upstream (no conflict resolution). */
  async function rebase(io: TermIO, dir: string, args: string[]) {
    if (args.includes('--abort') || args.includes('--continue') || args.includes('--skip'))
      return println(io, 'fatal: No rebase in progress?')
    if (args.includes('-i') || args.includes('--interactive'))
      return println(
        io,
        'error: 이 PC 에서는 git rebase -i (대화형) 를 지원하지 않아요. 커밋 고치기는 git commit --amend 로 해요.',
      )
    const upstream = args.find((a) => !a.startsWith('-'))
    if (!upstream) return println(io, 'fatal: 어느 브랜치 위로 옮길지 적어요. 예) git rebase main')
    const onto = await commitOf(dir, upstream)
    if (!onto) return println(io, `fatal: invalid upstream '${upstream}'`)
    const branch = await branchOf(dir)
    if (branch === 'HEAD') return println(io, 'error: 브랜치 위에서만 rebase 할 수 있어요.')
    if (await mergeHead(fs, dir)) return println(io, 'error: 합치는 중에는 rebase 할 수 없어요.')
    if (await workingTreeDirty(dir)) {
      println(io, 'error: cannot rebase: You have unstaged changes.')
      return println(io, 'error: Please commit or stash them.')
    }
    const head = await git.resolveRef({ fs, dir, ref: 'HEAD' })
    const [base] = await git.findMergeBase({ fs, dir, oids: [head, onto] })
    if (base === onto) return println(io, `Current branch ${branch} is up to date.`)
    const upstreamSet = new Set((await git.log({ fs, dir, ref: onto })).map((c) => c.oid))
    const mine = (await git.log({ fs, dir, ref: head })).filter((c) => !upstreamSet.has(c.oid)).reverse()
    if (mine.some((c) => c.commit.parent.length > 1))
      return println(io, 'error: merge 커밋이 있는 브랜치는 이 PC 에서 rebase 할 수 없어요.')
    // Move the branch onto upstream, then lay each commit down again.
    await git.writeRef({ fs, dir, ref: `refs/heads/${branch}`, value: onto, force: true })
    await git.checkout({ fs, dir, ref: branch, force: true })
    let tip = onto
    for (const c of mine) {
      const parent = c.commit.parent[0]!
      const changed = await changedFiles(dir, parent, c.oid)
      for (const f of changed) {
        const now = await readAt(dir, tip, f)
        const theirs = await readAt(dir, c.oid, f)
        if (now !== theirs && now !== (await readAt(dir, parent, f))) {
          // A conflict: put everything back the way it was.
          await git.writeRef({ fs, dir, ref: `refs/heads/${branch}`, value: head, force: true })
          await git.checkout({ fs, dir, ref: branch, force: true })
          println(io, `Auto-merging ${f}`)
          println(io, color.red(`CONFLICT (content): Merge conflict in ${f}`))
          println(
            io,
            color.red(`error: could not apply ${c.oid.slice(0, 7)}... ${c.commit.message.trim().split('\n')[0]}`),
          )
          return println(
            io,
            color.dim(
              '이 PC 의 rebase 는 충돌 해결을 지원하지 않아서 원래대로 되돌렸어요. git merge 로 합치고 충돌을 정리해 보세요.',
            ),
          )
        }
      }
      for (const f of changed) {
        const text = await readAt(dir, c.oid, f)
        const full = `${dir}/${f}`
        if (text === null) {
          await fs.promises.unlink(full).catch(() => {})
          await git.remove({ fs, dir, filepath: f })
        } else {
          await ws.disk.mkdirp(full.slice(0, full.lastIndexOf('/')))
          await ws.disk.writeText(full, text)
          await git.add({ fs, dir, filepath: f })
        }
      }
      tip = await git.commit({
        fs,
        dir,
        message: c.commit.message,
        author: c.commit.author,
        committer: { ...(await who(dir)), timestamp: commitTime(), timezoneOffset: -540 },
      })
    }
    note = `rebase (finish): returning to refs/heads/${branch}`
    println(io, `Successfully rebased and updated refs/heads/${branch}.`)
    if (ws.pushes.some((p) => p.branch === branch))
      println(io, color.yellow('주의: 이미 push 한 브랜치예요. 다시 올리려면 git push --force-with-lease 가 필요해요.'))
  }

  async function push(io: TermIO, dir: string, args: string[]) {
    const words = args.filter((a) => !a.startsWith('-'))
    const remote = words[0] ?? 'origin'
    if (remote !== 'origin') return println(io, `fatal: '${remote}' does not appear to be a git repository`)
    const name = words[1] ?? (await branchOf(dir))

    if (name === 'main') {
      println(io, color.red('remote: error: GH006: Protected branch update failed for refs/heads/main.'))
      println(io, color.red('remote: main 브랜치에는 직접 push할 수 없습니다. 브랜치를 만들어 PR로 올려주세요.'))
      println(io, `To ${REMOTE_URL}`)
      println(io, color.red(' ! [remote rejected] main -> main (protected branch hook declined)'))
      ws.onMainPushRejected?.()
      return
    }

    const branches = await git.listBranches({ fs, dir })
    if (!branches.includes(name)) {
      println(io, `error: src refspec ${name} does not match any`)
      println(io, `error: failed to push some refs to '${REMOTE_URL}'`)
      // The usual slip: pushing the name from a hint instead of the branch actually made.
      const current = await branchOf(dir).catch(() => 'HEAD')
      const others = branches.filter((b) => b !== 'main')
      if (current !== 'main' && current !== 'HEAD')
        return println(
          io,
          color.yellow(
            `hint: '${name}' 라는 브랜치는 없어요. 지금 브랜치는 '${current}' 예요 → git push origin ${current}`,
          ),
        )
      return println(
        io,
        color.yellow(
          others.length
            ? `hint: '${name}' 라는 브랜치는 없어요. 있는 브랜치: ${others.join(', ')} (git branch 로 확인)`
            : `hint: '${name}' 라는 브랜치는 없어요. 먼저 git switch -c ${name} 으로 만들어요.`,
        ),
      )
    }

    const mainOids = new Set((await git.log({ fs, dir, ref: 'main' })).map((c) => c.oid))
    const ahead = (await git.log({ fs, dir, ref: name })).filter((c) => !mainOids.has(c.oid))
    const oid = await git.resolveRef({ fs, dir, ref: name })
    const previous = [...ws.pushes].reverse().find((p) => p.branch === name)

    if (!ahead.length || previous?.oid === oid) return println(io, 'Everything up-to-date')
    const force = args.includes('--force') || args.includes('-f') || args.includes('--force-with-lease')
    if (previous && !force && !(await git.isDescendent({ fs, dir, oid, ancestor: previous.oid }).catch(() => false))) {
      println(io, `To ${REMOTE_URL}`)
      println(io, color.red(` ! [rejected]        ${name} -> ${name} (non-fast-forward)`))
      println(io, color.red(`error: failed to push some refs to '${REMOTE_URL}'`))
      return println(
        io,
        color.dim(
          'hint: 원격의 기록을 다시 쓴 커밋(rebase · reset · amend)이 있어요. 내 브랜치라면 git push --force-with-lease',
        ),
      )
    }

    println(io, `Enumerating objects: ${ahead.length * 4 + 1}, done.`)
    println(io, `Writing objects: 100% (${ahead.length * 3}/${ahead.length * 3}), done.`)
    println(io, `To ${REMOTE_URL}`)
    if (previous && force && !(await git.isDescendent({ fs, dir, oid, ancestor: previous.oid }).catch(() => false))) {
      println(io, ` + ${previous.oid.slice(0, 7)}...${oid.slice(0, 7)} ${name} -> ${name} (forced update)`)
    } else if (previous) {
      println(io, `   ${previous.oid.slice(0, 7)}..${oid.slice(0, 7)}  ${name} -> ${name}`)
    } else {
      println(io, ` * [new branch]      ${name} -> ${name}`)
      println(io, 'remote:')
      println(io, `remote: Create a pull request for '${name}':`)
      println(io, `remote:   https://git.dativus.example/dativus/commute-app/pull/new/${name}`)
    }
    ws.pushes.push({ branch: name, oid })
  }

  return runGit
}
