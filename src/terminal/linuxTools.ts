import { awkFormat } from './awk'
import { color, humanSize, println, resolvePath } from './io'
import type { TermIO } from './io'
import {
  HOST,
  MEM_TOTAL_KB,
  UNITS,
  UPTIME,
  USER,
  atLeast,
  filesystems,
  journal,
  killProcess,
  load,
  memory,
  processes,
} from './system'
import type { Priority } from './system'
import { applyChmod, modeString, effectiveMode } from './perms'
import { ToolError, options } from './textTools'
import type { Workspace } from './workspace'

/**
 * Linux commands for looking after a server (ps · top · kill · free · journalctl …) and the small
 * text tools that were missing (tr · tee · nl · rev · seq …). The shell registers them next to its own.
 */

export type Command = (args: string[], io: TermIO, stdin: string | null) => Promise<void> | void

export interface LinuxContext {
  ws: Workspace
  /** Environment variables (export, $NAME). */
  env: Map<string, string>
  /** Lines from the files named, or from the pipe; null after printing why not. */
  input(cmd: string, files: string[], stdin: string | null, io: TermIO): Promise<string[] | null>
  /** Every command the shell knows (for which). */
  names(): string[]
}

const BUILTINS = new Set(['cd', 'export', 'unset', 'echo', 'pwd', 'true', 'false', 'help', 'clear', 'history'])

/** KiB in the unit free -h / top use (Gi, Mi). */
const kib = (n: number) =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)}Gi` : n >= 1024 ? `${Math.round(n / 1024)}Mi` : `${n}Ki`

/** tr sets: a-z ranges and \n \t escapes. */
function trSet(spec: string): string[] {
  const s = spec.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\\\/g, '\\')
  const named: Record<string, string> = {
    '[:lower:]': 'a-z',
    '[:upper:]': 'A-Z',
    '[:digit:]': '0-9',
    '[:space:]': ' \t\n',
    '[:alpha:]': 'a-zA-Z',
  }
  const t = s.replace(/\[:[a-z]+:\]/g, (m) => named[m] ?? m)
  const out: string[] = []
  const chars = [...t]
  for (let i = 0; i < chars.length; i++) {
    if (chars[i + 1] === '-' && chars[i + 2] !== undefined) {
      const a = chars[i]!.codePointAt(0)!
      const b = chars[i + 2]!.codePointAt(0)!
      if (a > b) throw new ToolError(`invalid range '${chars[i]}-${chars[i + 2]}'`)
      for (let c = a; c <= b; c++) out.push(String.fromCodePoint(c))
      i += 2
    } else out.push(chars[i]!)
  }
  return out
}

function strftime(d: Date, fmt: string): string {
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const map: Record<string, string> = {
    Y: String(d.getFullYear()),
    m: p(d.getMonth() + 1),
    d: p(d.getDate()),
    H: p(d.getHours()),
    M: p(d.getMinutes()),
    S: p(d.getSeconds()),
    F: `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`,
    T: `${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`,
    a: days[d.getDay()]!,
    b: months[d.getMonth()]!,
    s: String(Math.floor(d.getTime() / 1000)),
    Z: 'KST',
    '%': '%',
  }
  return fmt.replace(/%(.)/g, (m, c: string) => map[c] ?? m)
}

export function linuxCommands(ctx: LinuxContext): Record<string, Command> {
  const { ws, env } = ctx
  const disk = ws.disk

  async function ps(args: string[], io: TermIO) {
    const list = await processes(disk)
    const all = args.some((a) => /^-?[a-z]*[aex][a-z]*$/.test(a) && a !== '-u')
    const shown = all ? list : list.filter((p) => p.user === USER)
    const sortArg = args.find((a) => a.startsWith('--sort='))
    if (sortArg) {
      const key = sortArg.slice(7).replace(/^-/, '')
      const desc = sortArg.slice(7).startsWith('-')
      const val = (p: (typeof list)[number]) =>
        key === '%mem' || key === 'rss' ? p.mem : key === '%cpu' ? p.cpu : p.pid
      shown.sort((a, b) => (desc ? val(b) - val(a) : val(a) - val(b)))
    }
    if (args.includes('aux') || args.includes('-aux') || args.includes('-ef') || args.includes('u')) {
      println(io, 'USER         PID %CPU %MEM    RSS STAT START   COMMAND')
      for (const p of shown)
        println(
          io,
          `${p.user.padEnd(10)} ${String(p.pid).padStart(5)} ${p.cpu.toFixed(1).padStart(4)} ${p.mem.toFixed(1).padStart(4)} ${String(p.rss).padStart(6)} ${p.cpu > 30 ? 'R' : 'S'}    ${p.start.padEnd(7)} ${p.command}`,
        )
      return
    }
    println(io, '    PID TTY          TIME CMD')
    for (const p of shown)
      println(
        io,
        `${String(p.pid).padStart(7)} ${p.unit ? '?       ' : 'pts/0   '} 00:00:0${Math.min(9, Math.round(p.cpu / 5))} ${p.command.split(' ')[0]!.split('/').pop()}`,
      )
  }

  async function top(args: string[], io: TermIO) {
    if (!args.includes('-b') && !args.includes('-bn1') && !args.some((a) => /^-b/.test(a)))
      println(io, color.dim('(이 PC 의 top 은 한 번만 찍고 끝나요. 계속 보려면 서버 관리 앱의 프로세스 탭을 쓰세요)'))
    const list = (await processes(disk)).sort((a, b) => b.cpu - a.cpu || b.mem - a.mem)
    const [l1, l5, l15] = await load(disk)
    const mem = await memory(disk)
    const now = new Date()
    const cpu = list.reduce((n, p) => n + p.cpu, 0) / 4
    println(
      io,
      `top - ${strftime(now, '%T')} ${UPTIME},  1 user,  load average: ${l1.toFixed(2)}, ${l5.toFixed(2)}, ${l15.toFixed(2)}`,
    )
    println(io, `Tasks: ${list.length + 88} total,   ${list.filter((p) => p.cpu > 30).length + 1} running`)
    println(io, `%Cpu(s): ${cpu.toFixed(1)} us,  0.8 sy,  0.0 ni, ${(99.2 - cpu).toFixed(1)} id,  0.0 wa`)
    println(
      io,
      `MiB Mem :  ${(mem.total / 1024).toFixed(1)} total,  ${(mem.free / 1024).toFixed(1)} free,  ${(mem.used / 1024).toFixed(1)} used,  ${(mem.cache / 1024).toFixed(1)} buff/cache`,
    )
    println(io)
    println(io, '    PID USER      %CPU  %MEM     RES COMMAND')
    const n = Number(args[args.indexOf('-n') + 1]) || list.length
    for (const p of list.slice(0, args.includes('-n') ? Math.max(n, 1) + 99 : list.length)) {
      const line = `${String(p.pid).padStart(7)} ${p.user.padEnd(8)} ${p.cpu.toFixed(1).padStart(5)} ${p.mem.toFixed(1).padStart(5)} ${kib(p.rss).padStart(7)} ${p.command.split(' ')[0]!.split('/').pop()}`
      println(io, p.cpu > 30 ? color.bold(line) : line)
    }
  }

  const SIGNALS: Record<string, string> = {
    '9': 'KILL',
    KILL: 'KILL',
    SIGKILL: 'KILL',
    '15': 'TERM',
    TERM: 'TERM',
    SIGTERM: 'TERM',
  }

  async function kill(args: string[], io: TermIO) {
    let signal = 'TERM'
    const pids: string[] = []
    for (let i = 0; i < args.length; i++) {
      const a = args[i]!
      if (a === '-l') return println(io, ' 1) SIGHUP   2) SIGINT   9) SIGKILL  15) SIGTERM')
      if (a === '-s') signal = SIGNALS[args[++i] ?? ''] ?? '?'
      else if (/^-/.test(a)) signal = SIGNALS[a.slice(1)] ?? '?'
      else pids.push(a)
    }
    if (signal === '?') return println(io, 'kill: 이 PC 에서는 TERM(15) · KILL(9) 신호만 보낼 수 있어요')
    if (!pids.length) return println(io, 'kill: 사용법: kill [-9] <PID>')
    for (const p of pids) {
      if (!/^\d+$/.test(p)) {
        println(io, `kill: ${p}: 인수는 PID 숫자여야 합니다 (이름으로는 pkill)`)
        continue
      }
      const r = await killProcess(disk, Number(p), signal)
      if (!r.ok) println(io, r.error)
    }
  }

  async function pgrep(args: string[], io: TermIO, kill = false) {
    const { flags, rest } = options(args)
    const pattern = rest[0]
    if (!pattern) return println(io, `${kill ? 'pkill' : 'pgrep'}: 찾을 이름을 입력하세요`)
    const re = new RegExp(pattern)
    const full = flags.has('f')
    const found = (await processes(disk)).filter((p) =>
      re.test(full ? p.command : p.command.split(' ')[0]!.split('/').pop()!),
    )
    if (kill) {
      for (const p of found) {
        const r = await killProcess(disk, p.pid, flags.has('9') ? 'KILL' : 'TERM')
        if (!r.ok) println(io, `pkill: ${r.error.replace(/^kill: /, '')}`)
      }
      return
    }
    for (const p of found)
      println(io, flags.has('l') ? `${p.pid} ${p.command.split(' ')[0]!.split('/').pop()}` : String(p.pid))
  }

  async function free(args: string[], io: TermIO) {
    const m = await memory(disk)
    const human = args.includes('-h')
    const mb = args.includes('-m')
    const f = (n: number) => (human ? kib(n) : String(mb ? Math.round(n / 1024) : n)).padStart(11)
    println(io, '               total        used        free      shared  buff/cache   available')
    println(io, `Mem:    ${f(m.total)} ${f(m.used)} ${f(m.free)} ${f(m.shared)} ${f(m.cache)} ${f(m.available)}`)
    println(io, `Swap:   ${f(m.swapTotal)} ${f(m.swapUsed)} ${f(m.swapTotal - m.swapUsed)}`)
  }

  async function journalctl(args: string[], io: TermIO) {
    let unit: string | undefined
    let n = Infinity
    let priority: Priority | null = null
    let grep: string | null = null
    for (let i = 0; i < args.length; i++) {
      const a = args[i]!
      if (a === '-u' || a === '--unit') unit = args[++i]?.replace(/\.service$/, '')
      else if (a.startsWith('--unit=')) unit = a.slice(7).replace(/\.service$/, '')
      else if (a === '-n' || a === '--lines') n = Number(args[++i])
      else if (/^-n\d+$/.test(a)) n = Number(a.slice(2))
      else if (a === '-p' || a === '--priority') {
        const v = args[++i] ?? ''
        priority =
          v === '3' || v === 'err'
            ? 'err'
            : v === '4' || v === 'warning'
              ? 'warning'
              : v === '6' || v === 'info'
                ? 'info'
                : null
        if (!priority) return println(io, `journalctl: 우선순위는 err(3) · warning(4) · info(6) 중에서 골라요`)
      } else if (a === '-g' || a === '--grep') grep = args[++i] ?? ''
      else if (a === '-f' || a === '--follow')
        return println(
          io,
          'journalctl: -f (계속 보기) 는 서버 관리 앱의 로그 탭에서 해요. 여기서는 -n 으로 마지막 줄만 봐요.',
        )
      else if (a === '--no-pager' || a === '-r' || a === '--reverse' || a === '-e') continue
      else return println(io, `journalctl: 알 수 없는 옵션 ${a}`)
    }
    if (unit && !(UNITS as readonly string[]).includes(unit)) return println(io, '-- No entries --')
    let lines = await journal(disk, unit)
    if (priority) lines = lines.filter((l) => atLeast(l, priority!))
    if (grep !== null) {
      const re = new RegExp(grep, 'i')
      lines = lines.filter((l) => re.test(l.text))
    }
    if (Number.isFinite(n)) lines = lines.slice(-n)
    if (args.includes('-r') || args.includes('--reverse')) lines.reverse()
    if (!lines.length) return println(io, '-- No entries --')
    const pids = new Map((await processes(disk)).filter((p) => p.unit).map((p) => [p.unit!, p.pid]))
    for (const l of lines) {
      const text = `${l.time ? `${l.time} ` : ''}${HOST} ${l.unit}[${pids.get(l.unit) ?? '-'}]: ${l.text}`
      println(io, l.priority === 'err' ? color.red(text) : l.priority === 'warning' ? color.bold(text) : text)
    }
  }

  async function tr(args: string[], io: TermIO, stdin: string | null) {
    const { flags, rest } = options(args)
    if (stdin === null) return println(io, 'tr: 파이프로 글을 받아요. 예) cat a.txt | tr a-z A-Z')
    const [a, b] = rest
    if (!a) return println(io, 'tr: 바꿀 글자를 입력하세요')
    const from = trSet(a)
    let text = stdin
    if (flags.has('d')) {
      const del = new Set(from)
      text = [...text].filter((c) => !del.has(c)).join('')
    } else if (b !== undefined) {
      const to = trSet(b)
      const map = new Map(from.map((c, i) => [c, to[Math.min(i, to.length - 1)]!]))
      text = [...text].map((c) => map.get(c) ?? c).join('')
    } else if (!flags.has('s')) return println(io, 'tr: 두 번째 글자 묶음이 없어요 (지우려면 -d)')
    if (flags.has('s')) {
      const squeeze = new Set(b !== undefined && !flags.has('d') ? trSet(b) : from)
      text = [...text].filter((c, i, all) => !(i > 0 && c === all[i - 1] && squeeze.has(c))).join('')
    }
    io.write(text.replace(/\r?\n/g, '\r\n'))
  }

  async function tee(args: string[], io: TermIO, stdin: string | null) {
    const { flags, rest } = options(args)
    const text = stdin ?? ''
    for (const f of rest) {
      const path = resolvePath(f, ws.cwd)
      if (await disk.isDir(path)) {
        println(io, `tee: ${f}: 디렉터리입니다`)
        continue
      }
      const before = flags.has('a') && (await disk.exists(path)) ? await disk.readText(path) : ''
      await disk.writeText(path, before + text)
    }
    io.write(text.replace(/\r?\n/g, '\r\n'))
  }

  async function truncate(args: string[], io: TermIO) {
    const { values, rest } = options(args, 's')
    const size = values.get('s')
    if (size !== '0') return println(io, 'truncate: 이 PC 에서는 -s 0 (내용 비우기) 만 돼요. 예) truncate -s 0 app.log')
    if (!rest.length) return println(io, 'truncate: 파일 이름을 입력하세요')
    for (const f of rest) {
      const path = resolvePath(f, ws.cwd)
      if (await disk.isDir(path)) println(io, `truncate: ${f}: 디렉터리입니다`)
      else await disk.writeText(path, '')
    }
  }

  async function stat(args: string[], io: TermIO) {
    if (!args.length) return println(io, 'stat: 파일 이름을 입력하세요')
    for (const f of args) {
      const path = resolvePath(f, ws.cwd)
      if (!(await disk.exists(path))) {
        println(io, `stat: '${f}'를 stat할 수 없음: 그런 파일이나 디렉터리가 없습니다`)
        continue
      }
      const s = await disk.pfs.stat(path)
      const dir = s.isDirectory()
      println(io, `  File: ${f}`)
      println(
        io,
        `  Size: ${dir ? 4096 : s.size}\tBlocks: ${dir ? 8 : Math.ceil(s.size / 512)}\t${dir ? 'directory' : 'regular file'}`,
      )
      const bits = effectiveMode(s.mode, dir).toString(8).padStart(4, '0')
      println(io, `Access: (${bits}/${modeString(s.mode, dir)})  Uid: ( 1000/  ${USER})`)
      println(io, `Modify: ${strftime(new Date(s.mtimeMs), '%F %T')} +0900`)
    }
  }

  async function chmod(args: string[], io: TermIO) {
    const flags = args.filter((a) => /^-[Rv]+$/.test(a))
    const [spec, ...files] = args.filter((a) => !flags.includes(a))
    if (!spec || !files.length) return println(io, 'chmod: 사용법: chmod +x <파일>  (또는 chmod 755 <파일>)')
    for (const f of files) {
      const path = resolvePath(f, ws.cwd)
      if (!(await disk.exists(path))) {
        println(io, `chmod: '${f}'에 접근할 수 없습니다: 그런 파일이나 디렉터리가 없습니다`)
        continue
      }
      const s = await disk.pfs.stat(path)
      if (s.isDirectory()) {
        println(io, `chmod: ${f}: 이 PC 에서는 파일 권한만 바꿀 수 있어요`)
        continue
      }
      const next = applyChmod(spec, s.mode, false)
      if (next === null) return println(io, `chmod: 잘못된 모드: '${spec}'`)
      await disk.pfs.writeFile(path, await disk.readText(path), { encoding: 'utf8', mode: next })
      if (flags.some((x) => x.includes('v'))) println(io, `'${f}' 의 모드를 ${modeString(next, false)} 로 바꿨어요`)
    }
  }

  async function nl(args: string[], io: TermIO, stdin: string | null) {
    const lines = await ctx.input('nl', args, stdin, io)
    if (!lines) return
    let n = 0
    println(io, lines.map((l) => (l.trim() ? `${String(++n).padStart(6)}\t${l}` : '')).join('\n'))
  }

  async function rev(args: string[], io: TermIO, stdin: string | null) {
    const lines = await ctx.input('rev', args, stdin, io)
    if (lines) println(io, lines.map((l) => [...l].reverse().join('')).join('\n'))
  }

  async function tac(args: string[], io: TermIO, stdin: string | null) {
    const lines = await ctx.input('tac', args, stdin, io)
    if (lines) println(io, lines.reverse().join('\n'))
  }

  /** printf 형식 값…: \n · \t in the format count, and the format goes round until the values are used up. */
  function printf(args: string[], io: TermIO) {
    const [format, ...values] = args
    if (format === undefined) return println(io, 'printf: 사용법: printf 형식 [값…]')
    const turned = format.replace(/\\([nrt\\])/g, (_, c: string) => ({ n: '\n', r: '\r', t: '\t' })[c] ?? '\\')
    const takes = turned.replace(/%%/g, '').match(/%[-0+ ]*\d*(?:\.\d+)?[a-zA-Z]/g)?.length ?? 0
    let out = ''
    do out += awkFormat(turned, values.splice(0, takes))
    while (takes && values.length)
    io.write(out.replace(/\r?\n/g, '\r\n'))
  }

  function seq(args: string[], io: TermIO) {
    const { values, rest } = options(args, 's')
    const nums = rest.map(Number)
    if (!nums.length || nums.some((x) => !Number.isFinite(x))) return println(io, 'seq: 사용법: seq [시작] [간격] 끝')
    const [first, step, last] =
      nums.length === 1 ? [1, 1, nums[0]!] : nums.length === 2 ? [nums[0]!, 1, nums[1]!] : nums
    if (!step) return println(io, 'seq: 간격은 0 이 될 수 없어요')
    const out: number[] = []
    for (let x = first!; step! > 0 ? x <= last! : x >= last!; x += step!) {
      out.push(x)
      if (out.length > 10000) break
    }
    println(io, out.join(values.get('s') ?? '\n'))
  }

  return {
    ps: (a, io) => ps(a, io),
    top: (a, io) => top(a, io),
    htop: (a, io) => top(a, io),
    kill: (a, io) => kill(a, io),
    pgrep: (a, io) => pgrep(a, io),
    pkill: (a, io) => pgrep(a, io, true),
    free: (a, io) => free(a, io),
    uptime: async (_, io) => {
      const [l1, l5, l15] = await load(disk)
      println(
        io,
        ` ${strftime(new Date(), '%T')} ${UPTIME},  1 user,  load average: ${l1.toFixed(2)}, ${l5.toFixed(2)}, ${l15.toFixed(2)}`,
      )
    },
    journalctl: (a, io) => journalctl(a, io),
    tr,
    tee,
    truncate: (a, io) => truncate(a, io),
    stat: (a, io) => stat(a, io),
    chmod: (a, io) => chmod(a, io),
    nl,
    rev,
    tac,
    printf,
    seq,
    basename: (a, io) => {
      if (!a[0]) return println(io, 'basename: 경로를 입력하세요')
      let base = a[0].replace(/\/+$/, '').split('/').pop() ?? ''
      if (a[1] && base.endsWith(a[1]) && base !== a[1]) base = base.slice(0, -a[1].length)
      println(io, base || '/')
    },
    dirname: (a, io) => {
      if (!a[0]) return println(io, 'dirname: 경로를 입력하세요')
      const p = a[0].replace(/\/+$/, '')
      const i = p.lastIndexOf('/')
      println(io, i < 0 ? '.' : i === 0 ? '/' : p.slice(0, i))
    },
    date: (a, io) => {
      const fmt = a.find((x) => x.startsWith('+'))
      println(io, strftime(new Date(), fmt ? fmt.slice(1) : '%a %b %d %T %Z %Y'))
    },
    hostname: (_, io) => println(io, ws.host?.name ?? HOST),
    uname: (a, io) => println(io, a.includes('-a') ? UNAME_A : a.includes('-r') ? '6.8.0-45-generic' : 'Linux'),
    which: (a, io) => {
      const known = new Set(ctx.names())
      for (const name of a) if (known.has(name) && !BUILTINS.has(name)) println(io, `/usr/bin/${name}`)
    },
    env: (_, io) => {
      for (const [k, v] of [...env].sort((x, y) => x[0].localeCompare(y[0]))) println(io, `${k}=${v}`)
    },
    export: (a, io) => {
      if (!a.length) {
        for (const [k, v] of [...env].sort((x, y) => x[0].localeCompare(y[0]))) println(io, `declare -x ${k}="${v}"`)
        return
      }
      for (const item of a) {
        const m = /^([A-Za-z_]\w*)(?:=(.*))?$/s.exec(item)
        if (!m) println(io, `export: '${item}': 올바른 식별자가 아닙니다`)
        else if (m[2] !== undefined) env.set(m[1]!, m[2])
      }
    },
    unset: (a) => {
      for (const name of a) if (!['HOME', 'USER', 'PWD', 'PATH'].includes(name)) env.delete(name)
    },
    true: () => {},
    false: () => {},
    sudo: (_, io) =>
      println(
        io,
        color.red(`${USER} 은(는) sudoers 파일에 없습니다. 이 시도는 보고됩니다.`) +
          '\r\n' +
          color.dim('인턴 계정이라 관리자 권한이 없어요. 내 서비스(systemctl · kill)는 sudo 없이 다룰 수 있어요.'),
      ),
  }
}

/** For the admin app: the numbers on its overview. */
/** What `uname -a` says (the server admin app's overview shows it too). */
export const UNAME_A = `Linux ${HOST} 6.8.0-45-generic #45-Ubuntu SMP x86_64 GNU/Linux`

export async function overview(ws: Workspace) {
  const [mem, l, fss, procs] = await Promise.all([
    memory(ws.disk),
    load(ws.disk),
    filesystems(ws.disk),
    processes(ws.disk),
  ])
  return {
    host: HOST,
    uptime: UPTIME,
    load: l,
    cpu: Math.min(100, procs.reduce((n, p) => n + p.cpu, 0) / 4 + 0.8),
    mem: { used: mem.used, total: MEM_TOTAL_KB, label: `${kib(mem.used)} / ${kib(MEM_TOTAL_KB)}` },
    disks: fss.map((f) => ({
      ...f,
      label: `${humanSize(f.used)} / ${humanSize(f.size)}`,
      pct: Math.round((f.used / f.size) * 100),
    })),
  }
}
