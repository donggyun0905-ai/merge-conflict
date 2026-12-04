import git from 'isomorphic-git'
import type LightningFS from '@isomorphic-git/lightning-fs'
import { color, println, resolvePath } from './io'
import type { TermIO } from './io'
import type { Workspace } from './workspace'

const REMOTE_URL = 'https://git.dativus.example/dativus/commute-app.git'
const AUTHOR = { name: '신입 인턴', email: 'intern@dativus.example' }

type Row = [string, number, number, number] // [file, HEAD, WORKDIR, STAGE]

const isStaged = ([, h, , s]: Row) => (h === 0 && s >= 2) || (h === 1 && (s === 0 || s >= 2))
const isUnstaged = ([, h, w, s]: Row) =>
  (w === 0 && s !== 0) || (w === 2 && (s === 1 || s === 3)) || (h === 0 && w === 2 && s === 0)

export async function headBranch(fs: LightningFS, dir: string): Promise<string> {
  return (await git.currentBranch({ fs, dir })) ?? 'HEAD'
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
  git commit -m "메시지"       커밋
  git log [--oneline]          커밋 기록
  git branch [이름]            브랜치 목록 / 생성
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
      return println(io, 'fatal: not a git repository (or any of the parent directories): .git')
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
        case 'commit':
          return await commit(io, dir, rest)
        case 'log':
          return await log(io, dir, rest.includes('--oneline'))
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
    const staged: string[] = []
    const unstaged: string[] = []
    const untracked: string[] = []
    for (const row of rows) {
      const [f, h, w, s] = row
      if (h === 0 && w === 2 && s === 0) {
        untracked.push(f)
        continue
      }
      if (isStaged(row)) staged.push(`${h === 0 ? 'new file' : s === 0 ? 'deleted' : 'modified'}:   ${f}`)
      if (isUnstaged(row)) unstaged.push(`${w === 0 ? 'deleted' : 'modified'}:   ${f}`)
    }
    if (!staged.length && !unstaged.length && !untracked.length) {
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
    if (!paths.length) return println(io, 'Nothing specified, nothing added.')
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
    for (let i = 0; i < args.length; i++) {
      const a = args[i]
      if (a === '-m' || a === '--message') message = args[++i] ?? ''
      else if (a === '-a' || a === '--all') stageAll = true
      else if (a === '-am') {
        stageAll = true
        message = args[++i] ?? ''
      }
    }
    if (!message.trim()) {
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

  async function log(io: TermIO, dir: string, oneline: boolean) {
    const commits = await git.log({ fs, dir, depth: 30 })
    for (const c of commits) {
      const msg = c.commit.message.trim()
      if (oneline) {
        println(io, `${color.yellow(c.oid.slice(0, 7))} ${msg}`)
        continue
      }
      const date = new Date(c.commit.author.timestamp * 1000).toLocaleString('ko-KR')
      println(io, color.yellow(`commit ${c.oid}`))
      println(io, `Author: ${c.commit.author.name} <${c.commit.author.email}>`)
      println(io, `Date:   ${date}`)
      println(io)
      println(io, `    ${msg}`)
      println(io)
    }
  }

  async function branch(io: TermIO, dir: string, args: string[]) {
    const name = args.find((a) => !a.startsWith('-'))
    if (name) {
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
