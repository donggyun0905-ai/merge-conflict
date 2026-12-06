import git from 'isomorphic-git'
import type LightningFS from '@isomorphic-git/lightning-fs'
import { color, println, resolvePath } from './io'
import type { TermIO } from './io'
import type { Workspace } from './workspace'
import { author } from './account'
import { unifiedDiff } from './textTools'

const REMOTE_URL = 'https://git.dativus.example/dativus/commute-app.git'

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
  git status                   작업 상태 보기
  git diff [--staged]          변경 내용 보기
  git add <파일|.>             스테이징
  git restore <파일>           변경 되돌리기
  git rm [--cached] <파일>     파일 지우고 스테이징 (--cached: 내 PC엔 남기고 저장소에서만 빼기)
  git commit -m "메시지"       커밋 (--amend: 마지막 커밋 메시지 · 내용 고치기)
  git log [--oneline] [--graph] [-n 숫자] [브랜치]  커밋 기록
  git show [커밋]              커밋 하나의 내용과 변경 (커밋:파일 은 그때의 파일)
  git stash [list|pop|apply|drop]  하던 변경을 잠시 치워 두기 / 다시 꺼내기
  git tag [이름] [-a -m "설명"]  버전 표시 붙이기 · 목록 (-d 이름: 지우기)
  git config [user.name [값]]   설정 보기 · 바꾸기 (--list: 전체)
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
        author: { ...(await who(dir)), timestamp: commitTime(), timezoneOffset: -540 },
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
        author: { ...(await who(dir)), timestamp: commitTime(), timezoneOffset: -540 },
      })
      await fs.promises.unlink(mergeHeadPath(dir))
      return println(io, `[${await branchOf(dir)} ${oid.slice(0, 7)}] ${message}`)
    }
    const staged = rows.filter(isStaged)
    if (!staged.length) {
      println(io, `On branch ${await branchOf(dir)}`)
      return println(io, 'nothing added to commit (use "git add" to track)')
    }
    const now = commitTime()
    const oid = await git.commit({
      fs,
      dir,
      message,
      author: { ...(await who(dir)), timestamp: now, timezoneOffset: -540 },
    })
    println(io, `[${await branchOf(dir)} ${oid.slice(0, 7)}] ${message}`)
    println(io, ` ${staged.length} file${staged.length > 1 ? 's' : ''} changed`)
  }

  /** Who commits: the repository's `git config user.name / user.email`, else the player. */
  async function who(dir: string): Promise<{ name: string; email: string }> {
    const fallback = author()
    const name = (await git.getConfig({ fs, dir, path: 'user.name' })) as string | undefined
    const email = (await git.getConfig({ fs, dir, path: 'user.email' })) as string | undefined
    return { name: name || fallback.name, email: email || fallback.email }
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

  function printCommit(io: TermIO, oid: string, c: Awaited<ReturnType<typeof git.readCommit>>['commit']) {
    println(io, color.yellow(`commit ${oid}`))
    if (c.parent.length > 1) println(io, `Merge: ${c.parent.map((p) => p.slice(0, 7)).join(' ')}`)
    println(io, `Author: ${c.author.name} <${c.author.email}>`)
    println(io, `Date:   ${new Date(c.author.timestamp * 1000).toLocaleString('ko-KR')}`)
    println(io)
    for (const line of c.message.trim().split('\n')) println(io, line ? `    ${line}` : '')
  }

  async function log(io: TermIO, dir: string, args: string[]) {
    let oneline = false
    let graph = false
    let max = 200
    let ref: string | undefined
    for (let i = 0; i < args.length; i++) {
      const a = args[i]!
      if (a === '--oneline') oneline = true
      else if (a === '--graph') graph = true
      else if (a === '-n' || a === '--max-count') max = Number(args[++i])
      else if (/^-\d+$/.test(a)) max = Number(a.slice(1))
      else if (/^--max-count=\d+$/.test(a)) max = Number(a.split('=')[1])
      else if (a.startsWith('-')) return println(io, `fatal: unrecognized argument: ${a}`)
      else ref = a
    }
    if (!Number.isInteger(max) || max < 0)
      return println(io, 'fatal: -n 뒤에는 보여 줄 커밋 수를 적어요. 예) git log -n 3')
    const oid = await commitOf(dir, ref ?? 'HEAD')
    if (!oid)
      return println(io, `fatal: ambiguous argument '${ref}': unknown revision or path not in the working tree.`)
    const history = await git.log({ fs, dir, ref: oid })
    const commits = (graph ? graphOrder(history) : history).slice(0, max)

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
      if (oneline) println(io, `${prefix}${color.yellow(c.oid.slice(0, 7))} ${c.commit.message.trim().split('\n')[0]}`)
      else {
        if (graph) println(io, `${prefix}${color.yellow(`commit ${c.oid}`)}`)
        else printCommit(io, c.oid, c.commit)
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
      } else if (!oneline) println(io)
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
      committer: { ...(await who(dir)), timestamp: commitTime(), timezoneOffset: -540 },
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
