import type LightningFS from '@isomorphic-git/lightning-fs'
import { PLAYER } from '../terminal/account'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'

/**
 * The company's servers (docs/GAPS_PLAN.md G-4a). Each one is a folder `/hosts/<name>/` on the PC's
 * disk that a shell on that server sees as its own `/` (`rootedDisk`). Your account on every server is
 * the same as on the PC (`dev`, home `/home/intern`), as with a company directory. From the PC only
 * the bastion answers on port 22; the others are reached from the bastion (or `ssh -J bastion …`).
 * Logging in needs your public key in that server's `~/.ssh/authorized_keys`.
 */

export const HOSTS_ROOT = '/hosts'
/** Your account on every server: the same as on the PC. */
export const SSH_USER = PLAYER.user

export interface HostDef {
  name: string
  ip: string
  role: string
  /** Reached from the PC directly (only the bastion). */
  public: boolean
  /** Files the server starts with (path → text). */
  files: Record<string, string>
}

const ACCESS_LOG = [
  '10.20.0.10 - - [02/Mar/2026:09:01:12 +0900] "GET /api/bus?station=228000710 HTTP/1.1" 200 812',
  '10.20.0.10 - - [02/Mar/2026:09:01:13 +0900] "GET /api/dust?region=suwon HTTP/1.1" 200 233',
  '10.20.0.10 - - [02/Mar/2026:09:02:40 +0900] "GET /api/bus?station=999 HTTP/1.1" 404 61',
  '10.20.0.10 - - [02/Mar/2026:09:03:05 +0900] "POST /api/favorites HTTP/1.1" 201 77',
].join('\n')

const API_LOG = [
  '2026-03-02 09:00:01.204  INFO 1187 --- [main] c.d.commute.CommuteApiApplication : Started in 4.1 seconds',
  '2026-03-02 09:01:12.530  INFO 1187 --- [nio-8080-exec-1] c.d.commute.bus.BusController : station=228000710 arrivals=3',
  '2026-03-02 09:02:40.118  WARN 1187 --- [nio-8080-exec-4] c.d.commute.bus.BusController : unknown station 999',
].join('\n')

export const HOSTS: HostDef[] = [
  {
    name: 'bastion',
    ip: '10.20.0.10',
    role: '접속 서버 (점프 호스트). 회사 밖과 PC 에서 들어오는 유일한 문',
    public: true,
    files: { '/etc/motd': '다티부스 bastion. 모든 접속은 기록됩니다.\n' },
  },
  {
    name: 'web-01',
    ip: '10.20.1.11',
    role: 'API 서버 (commute-api · nginx)',
    public: false,
    files: {
      '/etc/motd': 'web-01 · commute-api 운영 서버. 재시작 전에 #ops 채널에 알려 주세요.\n',
      '/var/log/nginx/access.log': ACCESS_LOG + '\n',
      '/var/log/commute-api/app.log': API_LOG + '\n',
    },
  },
  {
    name: 'batch-01',
    ip: '10.20.2.21',
    role: '배치 서버 (cron · Airflow 워커)',
    public: false,
    files: {
      '/etc/motd': 'batch-01 · 밤 배치 서버.\n',
      '/var/log/batch/daily_stats.log':
        '2026-03-02 03:00:02 daily_stats 시작\n2026-03-02 03:04:51 daily_stats 끝 (rows=18234)\n',
    },
  },
  {
    name: 'db-01',
    ip: '10.20.3.31',
    role: 'DB 서버 (PostgreSQL 16)',
    public: false,
    files: {
      '/etc/motd': 'db-01 · 운영 DB. 여기서 쿼리하지 말고 DB 클라이언트를 쓰세요.\n',
      '/var/log/postgresql/postgresql-16-main.log':
        '2026-03-02 09:00:00.001 KST [812] LOG:  database system is ready to accept connections\n',
    },
  },
]

const DOMAIN = 'dativus.internal'

/** A name, `name.dativus.internal` or an IP, as the company DNS answers it. */
export function lookup(name: string): HostDef | null {
  const n = name.toLowerCase().replace(new RegExp(`\\.${DOMAIN.replace('.', '\\.')}$`), '')
  return HOSTS.find((h) => h.name === n || h.ip === n) ?? null
}

export const hostRoot = (name: string) => `${HOSTS_ROOT}/${name}`

/** Lay a server out on the PC's disk the first time anyone reaches it. */
export async function ensureHost(base: Disk, h: HostDef) {
  const root = hostRoot(h.name)
  if (await base.exists(`${root}/etc/hostname`)) return
  for (const [path, text] of Object.entries(h.files)) {
    const full = root + path
    await base.mkdirp(full.slice(0, full.lastIndexOf('/')))
    await base.writeText(full, text)
  }
  await base.mkdirp(`${root}${HOME}/.ssh`)
  await base.mkdirp(`${root}/tmp`)
  await base.writeText(`${root}/etc/hostname`, `${h.name}\n`)
}

/** Can `from` (a server name, or null for the PC) open a connection to `to`? */
export const reachable = (from: string | null, to: HostDef) => from !== null || to.public

/**
 * The same disk seen from inside a folder: every absolute path is under `root`. A server's shell
 * runs on this, so `cat /etc/hostname` there reads `/hosts/<name>/etc/hostname` here.
 */
export function rootedDisk(base: Disk, root: string): Disk {
  const map = (p: unknown) => (typeof p === 'string' && p.startsWith('/') ? (p === '/' ? root : root + p) : p)
  const target = base.pfs as unknown as Record<string | symbol, unknown>
  const pfs = new Proxy(target, {
    get(t, key) {
      const v = t[key]
      if (typeof v !== 'function') return v
      return (...args: unknown[]) => {
        args[0] = map(args[0])
        if (key === 'rename') args[1] = map(args[1])
        return (v as (...a: unknown[]) => unknown).apply(t, args)
      }
    },
  }) as unknown as Disk['pfs']
  async function exists(path: string) {
    try {
      await pfs.stat(path)
      return true
    } catch {
      return false
    }
  }
  async function isDir(path: string) {
    try {
      return (await pfs.stat(path)).isDirectory()
    } catch {
      return false
    }
  }
  async function mkdirp(path: string) {
    let current = ''
    for (const part of path.split('/').filter(Boolean)) {
      current += `/${part}`
      if (!(await exists(current))) await pfs.mkdir(current)
    }
  }
  return {
    name: `${base.name}:${root}`,
    fs: { promises: pfs } as unknown as LightningFS,
    pfs,
    exists,
    isDir,
    mkdirp,
    readText: async (path) => (await pfs.readFile(path, { encoding: 'utf8' })) as string,
    writeText: (path, text) => pfs.writeFile(path, text, { encoding: 'utf8' } as { encoding: 'utf8'; mode: number }),
    wipe: async () => {
      throw new Error('서버 디스크는 지울 수 없어요')
    },
  }
}
