import { POINT_APP, POINT_LOG, pointAppInstalled, pointAppStatus, stopPointApp } from '../kafka/apps'
import type { Disk } from './fs'
import { APP_LOG, LOG_CAPACITY, LOG_MOUNT, SCALE, SERVICE, readState, usage, writeState } from './server'

/**
 * The work server as `ps`, `top`, `free`, `journalctl` and the server admin app see it.
 * The services (commute-api, point-settler) are real game state; the rest of the machine is
 * a fixed, believable backdrop (systemd, sshd, the data stores) that the player cannot kill.
 */

export const HOST = 'dativus-dev'
export const USER = 'intern'

export interface Proc {
  pid: number
  user: string
  /** %CPU and %MEM as top shows them. */
  cpu: number
  mem: number
  /** Resident memory in KiB. */
  rss: number
  start: string
  command: string
  /** The systemd unit it belongs to, when the player can manage it. */
  unit?: string
}

export const MEM_TOTAL_KB = 8_052_736 // 7.7Gi

const BASE: Proc[] = [
  { pid: 1, user: 'root', cpu: 0, mem: 0.1, rss: 12_820, start: 'Feb10', command: '/sbin/init' },
  { pid: 412, user: 'root', cpu: 0, mem: 0.1, rss: 7_480, start: 'Feb10', command: 'sshd: /usr/sbin/sshd -D' },
  { pid: 655, user: 'root', cpu: 0, mem: 0, rss: 2_910, start: 'Feb10', command: '/usr/sbin/cron -f' },
  {
    pid: 1021,
    user: 'redis',
    cpu: 0.4,
    mem: 1.6,
    rss: 131_400,
    start: 'Feb10',
    command: '/usr/bin/redis-server 127.0.0.1:6379',
  },
  {
    pid: 1088,
    user: 'mongodb',
    cpu: 0.7,
    mem: 4.2,
    rss: 338_220,
    start: 'Feb10',
    command: '/usr/bin/mongod --config /etc/mongod.conf',
  },
  {
    pid: 1204,
    user: 'kafka',
    cpu: 1.9,
    mem: 12.8,
    rss: 1_031_700,
    start: 'Feb10',
    command: 'java -Xmx1G -Dkafka.logs.dir=/var/log/kafka kafka.Kafka /etc/kafka/server.properties',
  },
]

export const SHELL_PID = 3301

/**
 * A practice process for the Linux training (edu-linux-pipes): a script stuck in a busy loop. It runs
 * while its pid file exists; killing it removes the file. Nothing else depends on it.
 */
export const EDU_WORKER = 'edu-worker'
export const EDU_WORKER_PID = 4242
export const EDU_WORKER_PIDFILE = '/tmp/edu-worker.pid'
export const EDU_WORKER_CMD = 'python3 /home/intern/edu-pipes/busy_loop.py'

export async function startEduWorker(disk: Disk) {
  await disk.mkdirp('/tmp')
  await disk.writeText(EDU_WORKER_PIDFILE, `${EDU_WORKER_PID}\n`)
}

export const eduWorkerRunning = (disk: Disk) => disk.exists(EDU_WORKER_PIDFILE)

export async function stopEduWorker(disk: Disk) {
  if (await eduWorkerRunning(disk)) await disk.pfs.unlink(EDU_WORKER_PIDFILE)
}
const API_PID = 2231
const POINT_PID = 2410

/** Every process on the server right now, by PID. */
export async function processes(disk: Disk): Promise<Proc[]> {
  const out = [...BASE]
  const api = await readState(disk)
  if (api.status === 'active') {
    // The API grows a little with every restart-free day; logs on a nearly full disk make it busy.
    const busy = (await usage(disk, LOG_MOUNT)) / LOG_CAPACITY > 0.8
    out.push({
      pid: API_PID + api.restarts * 7,
      user: USER,
      cpu: busy ? 38.5 : 3.2,
      mem: 9.6,
      rss: 774_100,
      start: api.restarts ? '09:02' : 'Feb27',
      command: `java -Xmx768m -jar /srv/${SERVICE}/${SERVICE}.jar`,
      unit: SERVICE,
    })
  }
  if (await pointAppInstalled(disk)) {
    const s = await pointAppStatus(disk)
    if (s.running)
      out.push({
        pid: POINT_PID,
        user: USER,
        cpu: s.storming ? 61.2 : 6.4,
        mem: 5.1,
        rss: 410_880,
        start: '08:51',
        command: `java -jar /srv/${POINT_APP}/${POINT_APP}.jar --instances ${s.instances}`,
        unit: POINT_APP,
      })
  }
  if (await eduWorkerRunning(disk))
    out.push({
      pid: EDU_WORKER_PID,
      user: USER,
      cpu: 97.4,
      mem: 0.3,
      rss: 24_600,
      start: '09:05',
      command: EDU_WORKER_CMD,
      unit: EDU_WORKER,
    })
  out.push({ pid: SHELL_PID, user: USER, cpu: 0, mem: 0.1, rss: 5_220, start: '09:00', command: '-bash' })
  return out.sort((a, b) => a.pid - b.pid)
}

export type KillResult = { ok: true; unit: string } | { ok: false; error: string }

/** kill PID: the player may stop their own services; everything else is someone else's. */
export async function killProcess(disk: Disk, pid: number, signal: string): Promise<KillResult> {
  const p = (await processes(disk)).find((x) => x.pid === pid)
  if (!p) return { ok: false, error: `kill: (${pid}) - 그런 프로세스가 없습니다` }
  if (p.pid === SHELL_PID) return { ok: false, error: `kill: (${pid}) - 지금 쓰고 있는 셸이에요` }
  if (p.user !== USER || !p.unit)
    return { ok: false, error: `kill: (${pid}) - 명령을 허용하지 않음 (${p.user} 의 프로세스)` }
  if (p.unit === EDU_WORKER) await disk.pfs.unlink(EDU_WORKER_PIDFILE)
  else if (p.unit === SERVICE) {
    const state = await readState(disk)
    await writeState(disk, {
      ...state,
      status: 'failed',
      reason: `Main process exited, code=killed, status=${signal === 'KILL' || signal === '9' ? '9/KILL' : '15/TERM'}`,
    })
  } else await stopPointApp(disk)
  return { ok: true, unit: p.unit }
}

/** Memory as `free` reports it, in KiB. */
export async function memory(disk: Disk) {
  const procs = await processes(disk)
  const used = procs.reduce((n, p) => n + p.rss, 0) + 640_000 // kernel and friends
  const cache = 1_910_000
  const swapTotal = 2_097_148
  return {
    total: MEM_TOTAL_KB,
    used,
    free: MEM_TOTAL_KB - used - cache,
    shared: 18_220,
    cache,
    available: MEM_TOTAL_KB - used,
    swapTotal,
    swapUsed: 0,
  }
}

/** One-minute, five-minute and fifteen-minute load. */
export async function load(disk: Disk): Promise<[number, number, number]> {
  const cpu = (await processes(disk)).reduce((n, p) => n + p.cpu, 0)
  const now = Math.round((cpu / 100) * 4 * 100) / 100
  return [now, Math.round(now * 0.8 * 100) / 100, Math.round(now * 0.6 * 100) / 100]
}

export const UPTIME = 'up 25 days,  1:12'

/** `df`: the two filesystems (the log volume is real, / is a fixed backdrop). Sizes in screen bytes. */
export async function filesystems(disk: Disk) {
  const used = (await usage(disk, LOG_MOUNT)) * SCALE
  return [
    { fs: '/dev/sda1', size: 20e9, used: 4.2e9, mount: '/' },
    { fs: '/dev/sdb1', size: LOG_CAPACITY * SCALE, used, mount: LOG_MOUNT },
  ]
}

// ---- journal ----

export const UNITS = [SERVICE, POINT_APP] as const
const UNIT_LOG: Record<string, string> = { [SERVICE]: APP_LOG, [POINT_APP]: POINT_LOG }

export type Priority = 'err' | 'warning' | 'info'
export interface JournalLine {
  unit: string
  time: string
  priority: Priority
  text: string
}

const LEVEL: Record<string, Priority> = { ERROR: 'err', FATAL: 'err', WARN: 'warning', WARNING: 'warning' }

/** A unit's log lines (its log file, read the way journald would show it). */
export async function journal(disk: Disk, unit?: string): Promise<JournalLine[]> {
  const out: JournalLine[] = []
  for (const u of unit ? [unit] : UNITS) {
    const path = UNIT_LOG[u]
    if (!path) continue
    const text = await disk.readText(path).catch(() => '')
    for (const line of (typeof text === 'string' ? text : '').split('\n')) {
      if (!line.trim()) continue
      const m = /^(\S+(?:[ T]\d\d:\d\d:\d\d(?:\.\d+)?)?)\s+(ERROR|FATAL|WARN|WARNING|INFO|DEBUG)\s+(.*)$/.exec(line)
      out.push(
        m
          ? { unit: u, time: m[1]!, priority: LEVEL[m[2]!] ?? 'info', text: `${m[2]} ${m[3]}` }
          : { unit: u, time: '', priority: 'info', text: line },
      )
    }
  }
  return out
}

/** journalctl -p: a priority and everything more urgent. */
export function atLeast(line: JournalLine, p: Priority): boolean {
  const rank = { err: 0, warning: 1, info: 2 }
  return rank[line.priority] <= rank[p]
}

export function unitPid(unit: string): number {
  return unit === SERVICE ? API_PID : POINT_PID
}
