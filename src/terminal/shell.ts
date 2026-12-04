import git from 'isomorphic-git'
import { createGit } from './git'
import { color, displayPath, println, resolvePath, tokenize } from './io'
import type { TermIO } from './io'
import type { Workspace } from './workspace'

const HELP = `사내 PC 명령어
  ls [-a] [경로]     파일 목록
  cd <경로>          디렉터리 이동 (cd .. 은 상위로)
  pwd                현재 위치
  cat <파일>         파일 내용 보기
  echo <글> > <파일>  파일에 쓰기 (>> 는 끝에 덧붙이기)
  rm <파일>          파일 지우기
  code <파일>        코드 에디터로 열기
  git ...            Git 명령 (git help 로 목록 보기)
  clear              화면 지우기
  whoami             내 계정

Tip: Tab 키로 파일 이름 자동완성, ↑/↓ 키로 이전 명령 불러오기`

/** A shell bound to one workspace: its disk, current folder and editor. */
export function createShell(io: TermIO, ws: Workspace) {
  const { fs, pfs, exists, isDir, readText } = ws.disk
  const runGit = createGit(ws)

  type Command = (args: string[], io: TermIO) => Promise<void> | void

  const commands: Record<string, Command> = {
    help: (_, io) => println(io, HELP),
    pwd: (_, io) => println(io, ws.cwd),
    whoami: (_, io) => println(io, 'intern'),
    clear: (_, io) => io.clear(),
    async echo(args, io) {
      // echo text > file (overwrite) · echo text >> file (append)
      const at = args.findIndex((a) => a === '>' || a === '>>')
      if (at < 0) return println(io, args.join(' '))
      const target = args[at + 1]
      if (!target) return println(io, 'bash: 구문 오류: 파일 이름이 없습니다')
      const path = resolvePath(target, ws.cwd)
      if (await isDir(path)) return println(io, `bash: ${target}: 디렉터리입니다`)
      const line = args.slice(0, at).join(' ') + '\n'
      const before = args[at] === '>>' && (await exists(path)) ? await readText(path) : ''
      await ws.disk.writeText(path, before && !before.endsWith('\n') ? `${before}\n${line}` : before + line)
    },

    async ls(args, io) {
      const showAll = args.includes('-a') || args.includes('-la') || args.includes('-al')
      const target = resolvePath(args.find((a) => !a.startsWith('-')) ?? '.', ws.cwd)
      if (!(await exists(target)))
        return println(io, `ls: '${target}'에 접근할 수 없습니다: 그런 파일이나 디렉터리가 없습니다`)
      if (!(await isDir(target))) return println(io, target.split('/').pop())
      const names = (await pfs.readdir(target)).filter((n) => showAll || !n.startsWith('.')).sort()
      const shown: string[] = []
      for (const name of names) {
        shown.push((await isDir(`${target}/${name}`.replace('//', '/'))) ? color.blue(`${name}/`) : name)
      }
      if (shown.length) println(io, shown.join('  '))
    },

    async cd(args, io) {
      const target = resolvePath(args[0], ws.cwd)
      if (!(await isDir(target))) return println(io, `cd: ${args[0]}: 그런 디렉터리가 없습니다`)
      ws.cwd = target
    },

    async cat(args, io) {
      if (!args.length) return println(io, 'cat: 파일 이름을 입력하세요')
      for (const arg of args) {
        const path = resolvePath(arg, ws.cwd)
        if (await isDir(path)) println(io, `cat: ${arg}: 디렉터리입니다`)
        else if (!(await exists(path))) println(io, `cat: ${arg}: 그런 파일이나 디렉터리가 없습니다`)
        else println(io, (await readText(path)).replace(/\n$/, ''))
      }
    },

    async rm(args, io) {
      const files = args.filter((a) => !a.startsWith('-'))
      if (!files.length) return println(io, 'rm: 지울 파일을 입력하세요')
      for (const arg of files) {
        const path = resolvePath(arg, ws.cwd)
        if (!(await exists(path))) println(io, `rm: '${arg}'를 지울 수 없음: 그런 파일이나 디렉터리가 없습니다`)
        else if (await isDir(path)) println(io, `rm: '${arg}'를 지울 수 없음: 디렉터리입니다`)
        else await pfs.unlink(path)
      }
    },

    async code(args, io) {
      if (!args[0]) return println(io, 'code: 열 파일을 입력하세요. 예) code src/DustGrade.java')
      const path = resolvePath(args[0], ws.cwd)
      if (!(await exists(path)) || (await isDir(path))) return println(io, `code: ${args[0]}: 파일을 찾을 수 없습니다`)
      ws.openFile(path)
      println(io, color.dim(`에디터에서 ${displayPath(path)} 을(를) 열었습니다.`))
    },

    git: (args, io) => runGit(args, io),
  }

  async function run(line: string) {
    const [name, ...args] = tokenize(line.trim())
    if (!name) return
    const cmd = commands[name]
    if (cmd) await cmd(args, io)
    else println(io, `${name}: 명령을 찾을 수 없습니다. 'help'를 입력해 보세요.`)
    ws.onCommand?.()
    await ws.afterChange()
  }

  async function prompt(): Promise<string> {
    let branch = ''
    try {
      const dir = await git.findRoot({ fs, filepath: ws.cwd })
      branch = color.yellow(` (${(await git.currentBranch({ fs, dir })) ?? 'HEAD'})`)
    } catch {
      /* not inside a repository */
    }
    return `${color.green('intern@dativus')}:${color.blue(displayPath(ws.cwd))}${branch}$ `
  }

  /** Complete the last word of the line against file names. */
  async function complete(line: string): Promise<{ insert: string; options: string[] }> {
    const word = line.split(' ').pop() ?? ''
    const slash = word.lastIndexOf('/')
    const dirPart = slash >= 0 ? word.slice(0, slash + 1) : ''
    const base = word.slice(slash + 1)
    const dir = resolvePath(dirPart || '.', ws.cwd)
    if (!(await isDir(dir))) return { insert: '', options: [] }
    const matches = (await pfs.readdir(dir)).filter(
      (n) => n.startsWith(base) && (base.startsWith('.') || !n.startsWith('.')),
    )
    if (matches.length === 1) {
      const full = `${dir}/${matches[0]}`.replace('//', '/')
      return { insert: matches[0].slice(base.length) + ((await isDir(full)) ? '/' : ' '), options: [] }
    }
    let common = matches[0] ?? ''
    for (const m of matches) while (!m.startsWith(common)) common = common.slice(0, -1)
    return { insert: common.slice(base.length), options: common.length > base.length ? [] : matches }
  }

  return { run, prompt, complete }
}
