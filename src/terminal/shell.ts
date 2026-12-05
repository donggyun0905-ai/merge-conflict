import git from 'isomorphic-git'
import { createGit } from './git'
import { color, displayPath, globRegex, humanSize, parseLine, plainText, println, resolvePath } from './io'
import type { TermIO, Word } from './io'
import { runPython } from '../python/runner'
import { LOG_CAPACITY, LOG_MOUNT, SCALE, SERVICE, readState, restartService, stopService, usage } from './server'
import type { Workspace } from './workspace'
import { PLAYER } from './account'

const HELP = `사내 PC 명령어
  ls [-a] [-l] [경로]   파일 목록 (-l: 크기까지)
  cd <경로>             디렉터리 이동 (cd .. 은 상위로)
  pwd                   현재 위치
  cat <파일>            파일 내용 보기
  head / tail [-n 숫자] <파일>   앞 / 뒤 몇 줄만 보기
  grep [-i -n -c -v] <글자> <파일>  글자가 든 줄 찾기
  wc -l <파일>          줄 수 세기
  echo <글>             글 출력
  rm <파일...>          파일 지우기 (*.log 같은 패턴 가능)
  mkdir [-p] <폴더>     폴더 만들기
  cp <원본> <대상>      파일 복사
  code <파일>           코드 에디터로 열기
  python3 <파일.py> [인자...]  파이썬 프로그램 실행 (python3 -c "코드" 도 가능)
  df -h · du -sh <경로>  디스크 사용량
  systemctl status|restart <서비스>  서버 프로그램 관리
  git ...               Git 명령 (git help 로 목록 보기)
  clear                 화면 지우기

연결하기: 명령 | 명령 (앞 결과를 뒤로), 명령 > 파일 (저장), >> (덧붙이기)
Tip: Tab 키로 파일 이름 자동완성, ↑/↓ 키로 이전 명령 불러오기`

/** A shell bound to one workspace: its disk, current folder and editor. */
export function createShell(io: TermIO, ws: Workspace) {
  const { fs, pfs, exists, isDir, readText } = ws.disk
  const runGit = createGit(ws)
  const screen = io

  /** `stdin` is the previous stage's output in a pipeline. */
  type Command = (args: string[], io: TermIO, stdin: string | null) => Promise<void> | void

  /** Lines to work on: the files named, or what was piped in. */
  async function input(cmd: string, files: string[], stdin: string | null, io: TermIO): Promise<string[] | null> {
    if (!files.length) {
      if (stdin === null) {
        println(io, `${cmd}: 파일 이름을 입력하세요`)
        return null
      }
      return stdin.replace(/\n$/, '').split('\n')
    }
    const lines: string[] = []
    for (const f of files) {
      const path = resolvePath(f, ws.cwd)
      if (!(await exists(path)) || (await isDir(path))) {
        println(io, `${cmd}: ${f}: 그런 파일이 없습니다`)
        return null
      }
      lines.push(...(await readText(path)).replace(/\n$/, '').split('\n'))
    }
    return lines
  }

  /** `-n 5`, `-5` or `-n5` → 5. */
  function count(args: string[], fallback: number): { n: number; rest: string[] } {
    let n = fallback
    const rest: string[] = []
    for (let i = 0; i < args.length; i++) {
      const a = args[i]!
      if (a === '-n') n = Number(args[++i] ?? fallback)
      else if (/^-n?\d+$/.test(a)) n = Number(a.replace(/^-n?/, ''))
      else rest.push(a)
    }
    return { n: Number.isFinite(n) ? n : fallback, rest }
  }

  const sizeOf = async (path: string) => ((await isDir(path)) ? usage(ws.disk, path) : (await pfs.stat(path)).size)

  const commands: Record<string, Command> = {
    help: (_, io) => println(io, HELP),
    pwd: (_, io) => println(io, ws.cwd),
    whoami: (_, io) => println(io, 'intern'),
    clear: (_, io) => io.clear(),
    echo: (args, io) => println(io, args.join(' ')),

    async ls(args, io) {
      const flags = args.filter((a) => a.startsWith('-')).join('')
      const showAll = flags.includes('a')
      const long = flags.includes('l')
      const targets = args.filter((a) => !a.startsWith('-'))
      const target = resolvePath(targets[0] ?? '.', ws.cwd)
      if (!(await exists(target)))
        return println(io, `ls: '${target}'에 접근할 수 없습니다: 그런 파일이나 디렉터리가 없습니다`)
      if (!(await isDir(target))) {
        // ls on files (also what a pattern expanded to)
        for (const t of targets) {
          const p = resolvePath(t, ws.cwd)
          println(io, long ? `${humanSize((await sizeOf(p)) * SCALE).padStart(6)}  ${t}` : t)
        }
        return
      }
      const names = (await pfs.readdir(target)).filter((n) => showAll || !n.startsWith('.')).sort()
      const shown: string[] = []
      for (const name of names) {
        const full = `${target}/${name}`.replace('//', '/')
        const dir = await isDir(full)
        const label = dir ? color.blue(`${name}/`) : name
        shown.push(long ? `${humanSize((await sizeOf(full)) * SCALE).padStart(6)}  ${label}` : label)
      }
      if (shown.length) println(io, shown.join(long ? '\n' : '  '))
    },

    async cd(args, io) {
      const target = resolvePath(args[0], ws.cwd)
      if (!(await isDir(target))) {
        println(io, `cd: ${args[0]}: 그런 디렉터리가 없습니다`)
        // A common slip: the terminal remembers where you were, and you are already inside it.
        const here = ws.cwd.split('/').pop()
        if (args[0] && args[0].replace(/\/+$/, '') === here)
          println(io, `(이미 ${here} 안에 있어요. 지금 위치는 pwd 로 볼 수 있어요)`)
        return
      }
      ws.cwd = target
    },

    async cat(args, io, stdin) {
      if (!args.length && stdin !== null) return println(io, stdin.replace(/\n$/, ''))
      if (!args.length) return println(io, 'cat: 파일 이름을 입력하세요')
      for (const arg of args) {
        const path = resolvePath(arg, ws.cwd)
        if (await isDir(path)) println(io, `cat: ${arg}: 디렉터리입니다`)
        else if (!(await exists(path))) println(io, `cat: ${arg}: 그런 파일이나 디렉터리가 없습니다`)
        else println(io, (await readText(path)).replace(/\n$/, ''))
      }
    },

    async head(args, io, stdin) {
      const { n, rest } = count(args, 10)
      const lines = await input('head', rest, stdin, io)
      if (lines) println(io, lines.slice(0, n).join('\n'))
    },

    async tail(args, io, stdin) {
      const { n, rest } = count(args, 10)
      const lines = await input('tail', rest, stdin, io)
      if (lines) println(io, lines.slice(-n).join('\n'))
    },

    async grep(args, io, stdin) {
      const flags = args.filter((a) => /^-[a-zA-Z]+$/.test(a)).join('')
      const [pattern, ...files] = args.filter((a) => !/^-[a-zA-Z]+$/.test(a))
      if (pattern === undefined) return println(io, 'usage: grep [-i -n -c -v] <글자> [파일]')
      const lines = await input('grep', files, stdin, io)
      if (!lines) return
      let re: RegExp
      try {
        re = new RegExp(pattern, flags.includes('i') ? 'i' : '')
      } catch {
        re = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), flags.includes('i') ? 'i' : '')
      }
      const hits = lines.map((l, i) => ({ l, i })).filter(({ l }) => re.test(l) !== flags.includes('v'))
      if (flags.includes('c')) return println(io, String(hits.length))
      if (hits.length)
        println(io, hits.map(({ l, i }) => (flags.includes('n') ? `${color.green(String(i + 1))}:${l}` : l)).join('\n'))
    },

    async wc(args, io, stdin) {
      const files = args.filter((a) => !a.startsWith('-'))
      const lines = await input('wc', files, stdin, io)
      if (!lines) return
      const n = lines.length === 1 && lines[0] === '' ? 0 : lines.length
      if (args.includes('-l')) return println(io, files[0] ? `${n} ${files[0]}` : String(n))
      const words = lines.join(' ').split(/\s+/).filter(Boolean).length
      const bytes = new TextEncoder().encode(lines.join('\n')).length
      println(io, `${n} ${words} ${bytes}${files[0] ? ` ${files[0]}` : ''}`)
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

    async mkdir(args, io) {
      const dirs = args.filter((a) => !a.startsWith('-'))
      if (!dirs.length) return println(io, 'mkdir: 만들 폴더 이름을 입력하세요')
      for (const d of dirs) {
        const path = resolvePath(d, ws.cwd)
        if (await exists(path)) {
          if (!args.includes('-p')) println(io, `mkdir: '${d}' 디렉터리를 만들 수 없습니다: 이미 있습니다`)
        } else await ws.disk.mkdirp(path)
      }
    },

    async cp(args, io) {
      const [from, to] = args.filter((a) => !a.startsWith('-'))
      if (!from || !to) return println(io, 'usage: cp <원본 파일> <대상>')
      const src = resolvePath(from, ws.cwd)
      if (!(await exists(src)) || (await isDir(src))) return println(io, `cp: '${from}': 그런 파일이 없습니다`)
      let dest = resolvePath(to, ws.cwd)
      if (await isDir(dest)) dest = `${dest}/${src.split('/').pop()}`
      const parent = dest.slice(0, dest.lastIndexOf('/')) || '/'
      if (!(await isDir(parent))) return println(io, `cp: '${to}': 그런 디렉터리가 없습니다 (먼저 mkdir -p)`)
      await ws.disk.writeText(dest, await readText(src))
    },

    async df(_, io) {
      const used = (await usage(ws.disk, LOG_MOUNT)) * SCALE
      const cap = LOG_CAPACITY * SCALE
      const row = (fsName: string, size: string, u: string, avail: string, pct: number, mount: string) => {
        const p = `${pct}%`.padStart(4)
        return `${fsName.padEnd(10)} ${size.padStart(5)} ${u.padStart(5)} ${avail.padStart(5)} ${pct >= 90 ? color.red(p) : p} ${mount}`
      }
      println(io, 'Filesystem  Size  Used Avail Use% Mounted on')
      println(io, row('/dev/sda1', '20G', '4.2G', '16G', 21, '/'))
      println(
        io,
        row(
          '/dev/sdb1',
          humanSize(cap),
          humanSize(used),
          humanSize(Math.max(0, cap - used)),
          Math.round((used / cap) * 100),
          LOG_MOUNT,
        ),
      )
    },

    async du(args, io) {
      const targets = args.filter((a) => !a.startsWith('-'))
      for (const t of targets.length ? targets : ['.']) {
        const path = resolvePath(t, ws.cwd)
        if (!(await exists(path))) {
          println(io, `du: '${t}'에 접근할 수 없습니다`)
          continue
        }
        println(io, `${humanSize((await sizeOf(path)) * SCALE).padEnd(6)}  ${t}`)
      }
    },

    async systemctl(args, io) {
      const [action, unit] = args
      const name = unit?.replace(/\.service$/, '')
      if (!action || !name) return println(io, 'usage: systemctl status|restart|start|stop <서비스>')
      if (name !== SERVICE) return println(io, `Unit ${name}.service could not be found.`)
      if (action === 'restart' || action === 'start') {
        const s = await restartService(ws.disk)
        if (s.status !== 'active') {
          println(io, color.red(`Job for ${SERVICE}.service failed. See "systemctl status ${SERVICE}" for details.`))
        }
        return
      }
      if (action === 'stop') return stopService(ws.disk)
      if (action !== 'status') return println(io, `Unknown command verb ${action}.`)
      const s = await readState(ws.disk)
      const dot = s.status === 'active' ? color.green('●') : color.red('●')
      println(io, `${dot} ${SERVICE}.service - 맑은 출근길 API 서버`)
      println(
        io,
        `     Active: ${s.status === 'active' ? color.green('active (running)') : color.red(`${s.status} (Result: exit-code)`)}`,
      )
      if (s.reason) println(io, `     Reason: ${s.reason}`)
      println(io, `     Restarts: ${s.restarts}`)
    },

    async code(args, io) {
      if (!args[0]) return println(io, 'code: 열 파일을 입력하세요. 예) code src/DustGrade.java')
      const path = resolvePath(args[0], ws.cwd)
      if (!(await exists(path)) || (await isDir(path))) return println(io, `code: ${args[0]}: 파일을 찾을 수 없습니다`)
      ws.openFile(path)
      println(io, color.dim(`에디터에서 ${displayPath(path)} 을(를) 열었습니다.`))
    },

    git: (args, io) => runGit(args, io),

    async python3(args, io, stdin) {
      if (!args.length)
        return println(
          io,
          '대화형 파이썬은 지원하지 않아요. `python3 파일.py` 로 실행하거나 `python3 -c "print(1+1)"` 처럼 써 보세요.',
        )
      if (args[0] === '-c' && args[1] === undefined) return println(io, 'python3: -c 뒤에 실행할 코드를 넣으세요')
      const inline = args[0] === '-c'
      if (!inline && args[0]!.startsWith('-')) return println(io, `python3: ${args[0]} 옵션은 지원하지 않아요`)
      const script = inline ? '-c' : resolvePath(args[0], ws.cwd)
      if (!inline && (!(await exists(script)) || (await isDir(script))))
        return println(io, `python3: '${args[0]}' 파일을 열 수 없습니다: 그런 파일이 없습니다`)
      const result = await runPython(ws.disk, {
        argv: inline ? args : [script, ...args.slice(1)],
        cwd: ws.cwd,
        stdin: stdin ?? '',
        onLoading: () => println(screen, color.dim('Python 불러오는 중… (처음 한 번만 조금 걸려요)')),
      })
      if (result.stdout) io.write(result.stdout.replace(/\r?\n/g, '\r\n'))
      // Errors go to the screen even when the output is piped or saved to a file.
      if (result.stderr) println(screen, color.red(result.stderr.replace(/\n$/, '')))
      ws.pythonRuns.push({ script, exitCode: result.exitCode })
      if (ws.pythonRuns.length > 50) ws.pythonRuns.splice(0, ws.pythonRuns.length - 50)
    },
  }
  commands.python = commands.python3

  /** Unquoted words with * or ? become the files they match (or stay as typed if none). */
  async function expand(words: Word[]): Promise<string[]> {
    const out: string[] = []
    for (const w of words) {
      if (w.quoted || !/[*?]/.test(w.text)) {
        out.push(w.text)
        continue
      }
      const slash = w.text.lastIndexOf('/')
      const dirPart = slash >= 0 ? w.text.slice(0, slash + 1) : ''
      const dir = resolvePath(dirPart || '.', ws.cwd)
      const re = globRegex(w.text.slice(slash + 1))
      const names = (await isDir(dir))
        ? (await pfs.readdir(dir)).filter((n) => re.test(n) && !n.startsWith('.')).sort()
        : []
      out.push(...(names.length ? names.map((n) => dirPart + n) : [w.text]))
    }
    return out
  }

  async function run(line: string) {
    const { stages, redirect } = parseLine(line.trim())
    if (!stages[0]?.length) return
    let stdin: string | null = null
    for (const [i, stage] of stages.entries()) {
      const [name, ...args] = await expand(stage)
      if (!name) break
      const last = i === stages.length - 1
      // Output goes on to the next command or into a file instead of the screen.
      let captured = ''
      const capture: TermIO = { write: (t) => (captured += t), clear: () => {} }
      const out = last && !redirect ? io : capture
      const cmd = commands[name]
      if (cmd) await cmd(args, out, stdin)
      else println(io, `${name}: 명령을 찾을 수 없습니다. 'help'를 입력해 보세요.`)
      stdin = plainText(captured)
    }
    if (redirect) {
      const path = resolvePath(redirect.file, ws.cwd)
      if (!redirect.file) println(io, 'bash: 구문 오류: 파일 이름이 없습니다')
      else if (await isDir(path)) println(io, `bash: ${redirect.file}: 디렉터리입니다`)
      else {
        const before = redirect.append && (await exists(path)) ? await readText(path) : ''
        const sep = before && !before.endsWith('\n') ? '\n' : ''
        await ws.disk.writeText(path, before + sep + (stdin ?? ''))
      }
    }
    ws.onCommand?.(line, 'shell')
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
    return `${color.green(`${PLAYER.user}@${PLAYER.host}`)}:${color.blue(displayPath(ws.cwd))}${branch}$ `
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
