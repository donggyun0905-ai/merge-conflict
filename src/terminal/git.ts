import git from 'isomorphic-git'
import type LightningFS from '@isomorphic-git/lightning-fs'
import { color, println, resolvePath } from './io'
import type { TermIO } from './io'
import type { Workspace } from './workspace'
import { PLAYER } from './account'

const REMOTE_URL = 'https://git.dativus.example/dativus/commute-app.git'
const AUTHOR = { name: PLAYER.name, email: PLAYER.email }

type Row = [string, number, number, number] // [file, HEAD, WORKDIR, STAGE]

const isStaged = ([, h, , s]: Row) => (h === 0 && s >= 2) || (h === 1 && (s === 0 || s >= 2))
const isUnstaged = ([, h, w, s]: Row) =>
  (w === 0 && s !== 0) || (w === 2 && (s === 1 || s === 3)) || (h === 0 && w === 2 && s === 0)

export async function headBranch(fs: LightningFS, dir: string): Promise<string> {
  return (await git.currentBranch({ fs, dir })) ?? 'HEAD'
}

/** Conflict markers git leaves in a file it could not merge. */
export const hasConflictMarkers = (text: string) => /^(<{7}|={7}|>{7})( |$)/m.test(text)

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

function lineDiff(a: string[], b: string[]) {
  const n = a.length
  const m = b.length
  const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const out: { t: ' ' | '-' | '+'; s: string }[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ t: ' ', s: a[i++] })
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ t: '-', s: a[i++] })
    else out.push({ t: '+', s: b[j++] })
  }
  while (i < n) out.push({ t: '-', s: a[i++] })
  while (j < m) out.push({ t: '+', s: b[j++] })
  return out
}

function printDiff(io: TermIO, file: string, before: string, after: string) {
  const lines = lineDiff(before.split('\n'), after.split('\n'))
  const near = (k: number) => lines.slice(Math.max(0, k - 2), k + 3).some((l) => l.t !== ' ')
  println(io, color.bold(`diff --git a/${file} b/${file}`))
  println(io, color.bold(`--- a/${file}`))
  println(io, color.bold(`+++ b/${file}`))
  let skipped = false
  lines.forEach((l, k) => {
    if (!near(k)) {
      if (!skipped) println(io, color.cyan('@@ ... @@'))
      skipped = true
      return
    }
    skipped = false
    const text = `${l.t}${l.s}`
    println(io, l.t === '-' ? color.red(text) : l.t === '+' ? color.green(text) : text)
  })
}

const HELP = `사용 가능한 git 명령:
  git status                   작업 상태 보기
  git diff [--staged]          변경 내용 보기
  git add <파일|.>             스테이징
  git restore <파일>           변경 되돌리기
  git rm [--cached] <파일>     파일 지우고 스테이징 (--cached: 내 PC엔 남기고 저장소에서만 빼기)
  git commit -m "메시지"       커밋 (--amend: 마지막 커밋 메시지 · 내용 고치기)
  git log [--oneline] [브랜치]  커밋 기록
  git merge <브랜치>           다른 브랜치 합치기 (--abort: 합치기 취소)
  git revert <커밋>            커밋을 되돌리는 새 커밋 만들기
  git cherry-pick <커밋>       다른 브랜치의 커밋 하나를 지금 브랜치로 옮기기
  git reset --hard <커밋>      push 전의 커밋 · 변경을 버리고 그 커밋으로 (조심!)
  git branch [이름]            브랜치 목록 / 생성 (-d 이름: 지우기)
  git switch [-c] <브랜치>     브랜치 이동 (-c: 생성 후 이동)
  git checkout [-b] <브랜치>   브랜치 이동 (-b: 생성 후 이동)
  git push [origin <브랜치>]   원격 저장소로 올리기
  git remote -v                원격 저장소 주소`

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

    let dir: string
    try {
      dir = await git.findRoot({ fs, filepath: ws.cwd })
    } catch {
      println(io, 'fatal: not a git repository (or any of the parent directories): .git')
      return println(io, color.dim('저장소 폴더 안에서 실행해야 해요. ls 로 폴더를 찾고 cd 로 들어가 보세요.'))
    }

    try {
      switch (sub) {
        case 'status':
          return await status(io, dir)
        case 'diff':
          return await diff(io, dir, rest.includes('--staged') || rest.includes('--cached'))
        case 'add':
          return await add(io, dir, rest)
        case 'restore':
          return await restore(io, dir, rest)
        case 'rm':
          return await rm(io, dir, rest)
        case 'commit':
          return await commit(io, dir, rest)
        case 'log':
          return await log(
            io,
            dir,
            rest.includes('--oneline'),
            rest.find((a) => !a.startsWith('-')),
          )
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
          return await switchTo(io, dir, rest, '-b')
        case 'push':
          return await push(io, dir, rest)
        case 'remote':
          println(io, `origin\t${REMOTE_URL} (fetch)`)
          return println(io, `origin\t${REMOTE_URL} (push)`)
        default:
          return println(io, `git: '${sub}' is not a git command. See 'git help'.`)
      }
    } catch (e) {
      println(io, color.red(`fatal: ${(e as Error).message}`))
    }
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

  async function diff(io: TermIO, dir: string, staged: boolean) {
    const rows = (await git.statusMatrix({ fs, dir })) as Row[]
    for (const [f, h, w, s] of rows) {
      if (h !== 1 || w !== 2) continue
      const show = staged ? s === 2 : s === 1 || s === 3
      if (!show) continue
      const before = (await readAt(dir, 'HEAD', f)) ?? ''
      printDiff(io, f, before, await readText(`${dir}/${f}`))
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
    for (const arg of paths) {
      const rel = toRepoPath(dir, arg)
      if (stagedOnly) await git.resetIndex({ fs, dir, filepath: rel })
      else await git.checkout({ fs, dir, ref: await branchOf(dir), filepaths: [rel], force: true })
    }
  }

  async function commit(io: TermIO, dir: string, args: string[]) {
    let message = ''
    let stageAll = false
    let amend = false
    for (let i = 0; i < args.length; i++) {
      const a = args[i]
      if (a === '--amend') amend = true
      else if (a === '-m' || a === '--message') message = args[++i] ?? ''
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
        author: { ...AUTHOR, timestamp: Math.floor(Date.now() / 1000), timezoneOffset: -540 },
      })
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
        author: { ...AUTHOR, timestamp: Math.floor(Date.now() / 1000), timezoneOffset: -540 },
      })
      await fs.promises.unlink(mergeHeadPath(dir))
      return println(io, `[${await branchOf(dir)} ${oid.slice(0, 7)}] ${message}`)
    }
    const staged = rows.filter(isStaged)
    if (!staged.length) {
      println(io, `On branch ${await branchOf(dir)}`)
      return println(io, 'nothing added to commit (use "git add" to track)')
    }
    const now = Math.floor(Date.now() / 1000)
    const oid = await git.commit({
      fs,
      dir,
      message,
      author: { ...AUTHOR, timestamp: now, timezoneOffset: -540 },
    })
    println(io, `[${await branchOf(dir)} ${oid.slice(0, 7)}] ${message}`)
    println(io, ` ${staged.length} file${staged.length > 1 ? 's' : ''} changed`)
  }

  async function log(io: TermIO, dir: string, oneline: boolean, ref?: string) {
    if (ref && !(await git.listBranches({ fs, dir })).includes(ref)) {
      return println(io, `fatal: ambiguous argument '${ref}': unknown revision`)
    }
    const commits = await git.log({ fs, dir, depth: 30, ref })
    for (const c of commits) {
      const msg = c.commit.message.trim()
      if (oneline) {
        println(io, `${color.yellow(c.oid.slice(0, 7))} ${msg.split('\n')[0]}`)
        continue
      }
      const date = new Date(c.commit.author.timestamp * 1000).toLocaleString('ko-KR')
      println(io, color.yellow(`commit ${c.oid}`))
      println(io, `Author: ${c.commit.author.name} <${c.commit.author.email}>`)
      println(io, `Date:   ${date}`)
      println(io)
      for (const line of msg.split('\n')) println(io, line ? `    ${line}` : '')
      println(io)
    }
  }

  async function branch(io: TermIO, dir: string, args: string[]) {
    const name = args.find((a) => !a.startsWith('-'))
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
      await git.branch({ fs, dir, ref: name })
      return
    }
    const current = await branchOf(dir)
    for (const b of await git.listBranches({ fs, dir })) {
      println(io, b === current ? color.green(`* ${b}`) : `  ${b}`)
    }
  }

  async function switchTo(io: TermIO, dir: string, args: string[], createFlag: string) {
    const create = args.includes(createFlag)
    const name = args.find((a) => !a.startsWith('-'))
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
    try {
      const result = await git.merge({
        fs,
        dir,
        ours,
        theirs,
        abortOnConflict: false,
        message: `Merge branch '${theirs}' into ${ours}`,
        author: { ...AUTHOR, timestamp: Math.floor(Date.now() / 1000), timezoneOffset: -540 },
      })
      if (result.alreadyMerged) return println(io, 'Already up to date.')
      await git.checkout({ fs, dir, ref: ours, force: true })
      if (result.fastForward) {
        println(io, `Updating ..${theirsOid.slice(0, 7)}`)
        return println(io, 'Fast-forward')
      }
      return println(io, "Merge made by the 'ort' strategy.")
    } catch (e) {
      if (!(e instanceof git.Errors.MergeConflictError)) throw e
      await fs.promises.writeFile(mergeHeadPath(dir), theirsOid + '\n', 'utf8')
      const files = (e.data as { filepaths?: string[] }).filepaths ?? []
      for (const f of files) println(io, `Auto-merging ${f}`)
      for (const f of files) println(io, color.red(`CONFLICT (content): Merge conflict in ${f}`))
      println(io, 'Automatic merge failed; fix conflicts and then commit the result.')
    }
  }

  async function resolveCommit(dir: string, ref: string): Promise<string | null> {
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
      author: { ...AUTHOR, timestamp: Math.floor(Date.now() / 1000), timezoneOffset: -540 },
    })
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
      committer: { ...AUTHOR, timestamp: Math.floor(Date.now() / 1000), timezoneOffset: -540 },
    })
    const title = picked.message.trim().split('\n')[0]
    println(io, `[${await branchOf(dir)} ${newOid.slice(0, 7)}] ${title}`)
    println(io, ` ${picks.length} file${picks.length > 1 ? 's' : ''} changed`)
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
    if (!branches.includes(name)) return println(io, `error: src refspec ${name} does not match any`)

    const mainOids = new Set((await git.log({ fs, dir, ref: 'main' })).map((c) => c.oid))
    const ahead = (await git.log({ fs, dir, ref: name })).filter((c) => !mainOids.has(c.oid))
    const oid = await git.resolveRef({ fs, dir, ref: name })
    const previous = [...ws.pushes].reverse().find((p) => p.branch === name)

    if (!ahead.length || previous?.oid === oid) return println(io, 'Everything up-to-date')

    println(io, `Enumerating objects: ${ahead.length * 4 + 1}, done.`)
    println(io, `Writing objects: 100% (${ahead.length * 3}/${ahead.length * 3}), done.`)
    println(io, `To ${REMOTE_URL}`)
    if (previous) {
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
