import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'

/**
 * crontab and a cron that runs on game time (docs/GAPS_PLAN.md G-7c). The crontab is the real file
 * format (five fields: minute hour day-of-month month day-of-week, then the command; `*`, lists,
 * ranges, steps, names, `@daily` and friends, `NAME=value` lines). The game calls `runDue` with the
 * game's clock: every minute while the player works, and once in the morning for the night that
 * passed, so a `0 3 * * *` job has run when the player sits down. Like real cron, a job runs in the
 * home folder, writes a line to the cron log and mails its output (here: /var/mail/dev).
 */

export const CRONTAB = '/var/spool/cron/crontabs/dev'
export const CRON_LOG = '/var/log/cron.log'
export const MAIL = '/var/mail/dev'
const LAST = '/var/lib/mc/cron/last.json'
const MINUTE = 60_000
/** At most this much game time is caught up in one go (a long weekend). */
const MAX_CATCH_UP = 4 * 24 * 60

export interface CronJob {
  line: number
  text: string
  minute: Set<number>
  hour: Set<number>
  dom: Set<number>
  month: Set<number>
  dow: Set<number>
  /** Whether day-of-month / day-of-week were restricted (cron's "either matches" rule). */
  domStar: boolean
  dowStar: boolean
  command: string
}

export interface Parsed {
  jobs: CronJob[]
  env: Record<string, string>
  errors: { line: number; message: string }[]
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']
const FIELDS: { name: string; min: number; max: number; names?: string[]; base?: number }[] = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day-of-month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12, names: MONTHS, base: 1 },
  { name: 'day-of-week', min: 0, max: 7, names: DAYS, base: 0 },
]
const MACROS: Record<string, string> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
}

function field(text: string, f: (typeof FIELDS)[number]): Set<number> | null {
  const out = new Set<number>()
  const value = (v: string) => {
    const i = f.names?.indexOf(v.toLowerCase()) ?? -1
    if (i >= 0) return i + (f.base ?? 0)
    return /^\d+$/.test(v) ? Number(v) : NaN
  }
  for (const part of text.split(',')) {
    const m = /^(\*|[a-z0-9]+(?:-[a-z0-9]+)?)(?:\/(\d+))?$/i.exec(part)
    if (!m) return null
    const step = m[2] ? Number(m[2]) : 1
    if (step < 1) return null
    let lo = f.min
    let hi = f.max === 7 ? 6 : f.max
    if (m[1] !== '*') {
      const [a, b] = m[1]!.split('-')
      lo = value(a!)
      hi = b === undefined ? (m[2] ? (f.max === 7 ? 6 : f.max) : lo) : value(b)
      if (![lo, hi].every((n) => Number.isInteger(n) && n >= f.min && n <= f.max) || lo > hi) return null
    }
    for (let n = lo; n <= hi; n += step) out.add(f.max === 7 && n === 7 ? 0 : n)
  }
  return out
}

/** Read a crontab the way cron does; errors carry cron's own wording. */
export function parseCrontab(text: string): Parsed {
  const jobs: CronJob[] = []
  const env: Record<string, string> = {}
  const errors: Parsed['errors'] = []
  text.split('\n').forEach((raw, i) => {
    const line = raw.trim()
    if (!line || line.startsWith('#')) return
    const e = /^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line)
    if (e) {
      env[e[1]!] = e[2]!.replace(/^(['"])(.*)\1$/, '$2')
      return
    }
    let rest = line
    if (rest.startsWith('@')) {
      const [macro, ...cmd] = rest.split(/\s+/)
      if (macro === '@reboot') return // the PC is never rebooted in the game
      const spec = MACROS[macro!]
      if (!spec) return void errors.push({ line: i + 1, message: 'bad minute' })
      rest = `${spec} ${cmd.join(' ')}`
    }
    const parts = rest.split(/\s+/)
    if (parts.length < 6) {
      errors.push({ line: i + 1, message: parts.length < 5 ? `bad ${FIELDS[parts.length]!.name}` : 'bad command' })
      return
    }
    const sets: Set<number>[] = []
    for (const [k, f] of FIELDS.entries()) {
      const s = field(parts[k]!, f)
      if (!s) return void errors.push({ line: i + 1, message: `bad ${f.name}` })
      sets.push(s)
    }
    jobs.push({
      line: i + 1,
      text: line,
      minute: sets[0]!,
      hour: sets[1]!,
      dom: sets[2]!,
      month: sets[3]!,
      dow: sets[4]!,
      domStar: parts[2]!.startsWith('*'),
      dowStar: parts[4]!.startsWith('*'),
      command: parts.slice(5).join(' '),
    })
  })
  return { jobs, env, errors }
}

/** Does `job` run at the minute starting at `ms` (game time as UTC milliseconds)? */
export function due(job: CronJob, ms: number): boolean {
  const d = new Date(ms)
  if (!job.minute.has(d.getUTCMinutes()) || !job.hour.has(d.getUTCHours())) return false
  if (!job.month.has(d.getUTCMonth() + 1)) return false
  const dom = job.dom.has(d.getUTCDate())
  const dow = job.dow.has(d.getUTCDay())
  // cron: when both day fields are restricted, either one matching is enough
  if (!job.domStar && !job.dowStar) return dom || dow
  return dom && dow
}

/** The next times a line would run after `from` (for `crontab -l` explanations and tests). */
export function nextRuns(job: CronJob, from: number, count = 3): number[] {
  const out: number[] = []
  let t = Math.floor(from / MINUTE) * MINUTE + MINUTE
  for (let i = 0; i < 366 * 24 * 60 && out.length < count; i++, t += MINUTE) if (due(job, t)) out.push(t)
  return out
}

export async function readCrontab(disk: Disk): Promise<string | null> {
  return (await disk.exists(CRONTAB)) ? disk.readText(CRONTAB) : null
}

/** Check a crontab text and install it, or say why not (cron's wording). */
export async function installCrontab(disk: Disk, text: string, from = '-'): Promise<string | null> {
  const parsed = parseCrontab(text)
  if (parsed.errors.length) {
    const e = parsed.errors[0]!
    return `"${from}":${e.line}: ${e.message}\nerrors in crontab file, can't install.`
  }
  await disk.mkdirp(CRONTAB.slice(0, CRONTAB.lastIndexOf('/')))
  await disk.writeText(CRONTAB, text.endsWith('\n') || !text ? text : `${text}\n`)
  return null
}

type Out = { out: string; err: string; code: number }

/**
 * `crontab -l` · `crontab -r` · `crontab 파일` · `crontab -` (from a pipe). `crontab -e` opens the
 * editor and is done by the shell, which calls `installCrontab` when vim closes.
 */
export async function crontabCommand(
  disk: Disk,
  args: string[],
  stdin: string | null,
  readFile: (path: string) => Promise<string | null>,
): Promise<Out> {
  const u = args.indexOf('-u')
  if (u >= 0 && args[u + 1] !== 'dev') return { out: '', err: 'must be privileged to use -u', code: 1 }
  const rest = args.filter((_, i) => !(u >= 0 && (i === u || i === u + 1)))
  if (rest.includes('-l')) {
    const text = await readCrontab(disk)
    if (text === null) return { out: '', err: 'no crontab for dev', code: 1 }
    return { out: text.replace(/\n$/, ''), err: '', code: 0 }
  }
  if (rest.includes('-r')) {
    if (!(await disk.exists(CRONTAB))) return { out: '', err: 'no crontab for dev', code: 1 }
    await disk.pfs.unlink(CRONTAB)
    return { out: '', err: '', code: 0 }
  }
  const file = rest.find((a) => !a.startsWith('-') || a === '-')
  const bad = rest.find((a) => a.startsWith('-') && a !== '-')
  if (bad || !file)
    return {
      out: '',
      err: [
        bad ? `crontab: invalid option -- '${bad.replace(/^-+/, '')[0]}'` : 'crontab: 무엇을 할지 정해요',
        'usage:\tcrontab [-u user] file',
        '\tcrontab [-u user] [ -e | -l | -r ]',
        '\t\t(default operation is replace, per 1003.2)',
        "\t-e\t(edit user's crontab)",
        "\t-l\t(list user's crontab)",
        "\t-r\t(delete user's crontab)",
      ].join('\n'),
      code: 1,
    }
  let text: string | null
  if (file === '-') text = stdin ?? ''
  else text = await readFile(file)
  if (text === null) return { out: '', err: `${file}: No such file or directory`, code: 1 }
  const problem = await installCrontab(disk, text, file)
  return problem ? { out: '', err: problem, code: 1 } : { out: '', err: '', code: 0 }
}

/** Runs one cron command in a fresh shell in the home folder; returns what it printed. */
export type CronExec = (command: string, env: Record<string, string>) => Promise<{ out: string; code: number }>

function syslogTime(ms: number) {
  const d = new Date(ms)
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]
  const p = (n: number) => String(n).padStart(2, '0')
  return `${mon} ${String(d.getUTCDate()).padStart(2, ' ')} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:01`
}

async function append(disk: Disk, path: string, text: string) {
  await disk.mkdirp(path.slice(0, path.lastIndexOf('/')))
  const before = await disk.readText(path).catch(() => '')
  await disk.writeText(path, before + text)
}

export interface CronRun {
  at: number
  command: string
  code: number
}

/** Run every job due in (from, to] in time order. Returns what ran. */
export async function runDue(disk: Disk, from: number, to: number, exec: CronExec): Promise<CronRun[]> {
  const text = await readCrontab(disk)
  if (!text) return []
  const { jobs, env } = parseCrontab(text)
  if (!jobs.length) return []
  const ran: CronRun[] = []
  const start = Math.max(Math.floor(from / MINUTE) + 1, Math.floor(to / MINUTE) - MAX_CATCH_UP)
  for (let m = start; m <= Math.floor(to / MINUTE); m++) {
    const at = m * MINUTE
    for (const job of jobs) {
      if (!due(job, at)) continue
      const pid = 2000 + ((m * 7 + job.line * 13) % 7000)
      await append(disk, CRON_LOG, `${syslogTime(at)} dativus-pc CRON[${pid}]: (dev) CMD (${job.command})\n`)
      const r = await exec(job.command, env).catch((e: unknown) => ({ out: String(e), code: 1 }))
      if (r.out.trim() && env.MAILTO !== '')
        await append(
          disk,
          MAIL,
          `From root@dativus-pc ${syslogTime(at)}\nSubject: Cron <dev@dativus-pc> ${job.command}\n\n${r.out.replace(/\n?$/, '\n')}\n`,
        )
      ran.push({ at, command: job.command, code: r.code })
    }
  }
  return ran
}

/** Move cron's clock to `now` (game time), running what fell due since the last call. */
export async function tickCron(disk: Disk, now: number, exec: CronExec): Promise<CronRun[]> {
  // No crontab: nothing to run and no clock to keep (it starts when one is installed).
  if (!(await disk.exists(CRONTAB))) {
    if (await disk.exists(LAST)) await disk.pfs.unlink(LAST)
    return []
  }
  const last = await disk
    .readText(LAST)
    .then((t) => (JSON.parse(t) as { at: number }).at)
    .catch(() => null)
  await disk.mkdirp(LAST.slice(0, LAST.lastIndexOf('/')))
  // A new save, or the clock went backwards (오늘 처음부터): start counting from now.
  if (last === null || now <= last) {
    await disk.writeText(LAST, JSON.stringify({ at: now }))
    return []
  }
  await disk.writeText(LAST, JSON.stringify({ at: now }))
  return runDue(disk, last, now, exec)
}

/** Forget cron's clock (practice PCs start fresh). */
export async function resetCronClock(disk: Disk) {
  if (await disk.exists(LAST)) await disk.pfs.unlink(LAST)
}

export const cronHome = HOME
