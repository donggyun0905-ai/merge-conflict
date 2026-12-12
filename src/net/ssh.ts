import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { color, println, resolvePath } from '../terminal/io'
import type { TermIO } from '../terminal/io'
import type { Workspace } from '../terminal/workspace'
import { HOSTS, SSH_USER, ensureHost, hostRoot, lookup, reachable, rootedDisk } from './hosts'
import type { HostDef } from './hosts'

/**
 * OpenSSH as the terminal knows it (docs/GAPS_PLAN.md G-4a): `ssh-keygen`, `ssh-copy-id`, `ssh`
 * (with `~/.ssh/config`, `-i`, `-J` / ProxyJump, `-p`) and `scp`, over the servers in hosts.ts.
 * Keys and config live on the machine you type on: the PC, or a server you are already on.
 * The shell (terminal/shell.ts) opens the session; this file decides who gets in.
 */

export const SSH_DIR = `${HOME}/.ssh`
const DEFAULT_KEYS = ['id_ed25519', 'id_rsa'].map((k) => `${SSH_DIR}/${k}`)
const PRIVATE_HEAD = '-----BEGIN OPENSSH PRIVATE KEY-----'

/** The machine `ws` is on: its name (null = the PC) and the PC's whole disk. */
export const originOf = (ws: Workspace) => ({ name: ws.host?.name ?? null, base: ws.host?.base ?? ws.disk })

/** A server's disk and a workspace for a shell on it. */
export function serverWorkspace(ws: Workspace, h: HostDef): Workspace {
  const base = originOf(ws).base
  return {
    disk: rootedDisk(base, hostRoot(h.name)),
    db: ws.db,
    sqlHistory: [],
    pythonRuns: [],
    cwd: HOME,
    openFilePath: null,
    pushes: [],
    practice: ws.practice,
    openFile: () => {},
    afterChange: async () => {},
    host: { name: h.name, base },
  }
}

function randomBody(n: number) {
  const bytes = new Uint8Array(n)
  crypto.getRandomValues(bytes)
  return btoa(String.fromCharCode(...bytes)).replace(/=+$/, '')
}

/** The public half of a private key file this module wrote (null for anything else). */
function publicOf(privateText: string): string | null {
  if (!privateText.startsWith(PRIVATE_HEAD)) return null
  try {
    const inner = atob(privateText.split('\n')[1] ?? '')
    const m = /^openssh-key-v1\0(ssh-\S+ \S+)\0/.exec(inner)
    return m?.[1] ?? null
  } catch {
    return null
  }
}

const keyBody = (pub: string) => pub.trim().split(/\s+/).slice(0, 2).join(' ')

/** `ssh-keygen [-t ed25519|rsa] [-C 주석] [-f 파일] [-N 암호]` */
export async function keygen(ws: Workspace, args: string[], io: TermIO): Promise<number> {
  const opt = (flag: string) => {
    const i = args.indexOf(flag)
    return i >= 0 ? (args[i + 1] ?? '') : null
  }
  const type = opt('-t') ?? 'ed25519'
  if (!['ed25519', 'rsa'].includes(type)) {
    println(io, `unknown key type ${type}`)
    return 1
  }
  const file = resolvePath(opt('-f') ?? `${SSH_DIR}/id_${type}`, ws.cwd)
  const comment = opt('-C') ?? `${SSH_USER}@${ws.host?.name ?? 'dativus-pc'}`
  const { disk } = ws
  println(io, `Generating public/private ${type} key pair.`)
  if (await disk.exists(file)) {
    println(io, `${file} already exists.`)
    println(
      io,
      color.dim('Overwrite (y/n)? n  (이미 있는 키를 덮으면 그 키로 등록한 서버에 못 들어가요. 다른 이름은 -f 로)'),
    )
    return 1
  }
  if (opt('-N') === null)
    println(io, color.dim('Enter passphrase (empty for no passphrase): (빈 암호로 만들어요. 정하려면 -N 암호)'))
  await writeKeyPair(disk, file, type, comment)
  println(io, `Your identification has been saved in ${file}`)
  println(io, `Your public key has been saved in ${file}.pub`)
  println(io, 'The key fingerprint is:')
  println(io, `SHA256:${randomBody(32)} ${comment}`)
  println(io, color.dim('개인 키 (확장자 없음) 는 이 PC 밖으로 내보내지 않아요. 서버에는 .pub 만 등록해요.'))
  return 0
}

function keyPair(type: string) {
  const pub = `ssh-${type} ${type === 'ed25519' ? 'AAAAC3NzaC1lZDI1NTE5AAAAI' : 'AAAAB3NzaC1yc2EAAAADAQABAAABgQ'}${randomBody(type === 'ed25519' ? 24 : 96)}`
  const priv = `${PRIVATE_HEAD}\n${btoa(`openssh-key-v1\0${pub}\0${randomBody(48)}`)}\n-----END OPENSSH PRIVATE KEY-----\n`
  return { pub, priv }
}

async function writeKeyPair(disk: Disk, file: string, type: string, comment: string) {
  const { pub, priv } = keyPair(type)
  await disk.mkdirp(file.slice(0, file.lastIndexOf('/')))
  await disk.pfs.writeFile(file, priv, { encoding: 'utf8', mode: 0o600 })
  await disk.pfs.writeFile(`${file}.pub`, `${pub} ${comment}\n`, { encoding: 'utf8', mode: 0o644 })
}

/**
 * For lessons after the ssh one: the PC's key (made if missing) registered on these servers, as if
 * the player had done `ssh-keygen` and `ssh-copy-id` already.
 */
export async function installKey(base: Disk, hosts: string[]) {
  const file = DEFAULT_KEYS[0]!
  if (!(await base.exists(`${file}.pub`))) await writeKeyPair(base, file, 'ed25519', `${SSH_USER}@dativus-pc`)
  const pub = (await base.readText(`${file}.pub`)).trim()
  for (const name of hosts) {
    const h = lookup(name)
    if (!h) continue
    await ensureHost(base, h)
    if ((await authorized(base, h)).includes(keyBody(pub))) continue
    const keys = `${hostRoot(h.name)}${SSH_DIR}/authorized_keys`
    const before = await base.readText(keys).catch(() => '')
    await base.pfs.writeFile(keys, `${before}${pub}\n`, { encoding: 'utf8', mode: 0o600 })
  }
}

interface HostConfig {
  hostName?: string
  user?: string
  port?: string
  identityFile?: string
  proxyJump?: string
}

/** The `Host` blocks of ~/.ssh/config that match `alias` (first value wins, like OpenSSH). */
async function configFor(disk: Disk, alias: string): Promise<HostConfig> {
  const text = await disk.readText(`${SSH_DIR}/config`).catch(() => '')
  const out: HostConfig = {}
  let on = false
  const keys: Record<string, keyof HostConfig> = {
    hostname: 'hostName',
    user: 'user',
    port: 'port',
    identityfile: 'identityFile',
    proxyjump: 'proxyJump',
  }
  for (const raw of text.split('\n')) {
    const line = raw.replace(/#.*/, '').trim()
    if (!line) continue
    const [k = '', ...rest] = line.split(/\s+|=/).filter(Boolean)
    const v = rest.join(' ')
    if (k.toLowerCase() === 'host') {
      on = v
        .split(/\s+/)
        .some((p) => new RegExp(`^${p.replace(/[.]/g, '\\.').replace(/\*/g, '.*').replace(/\?/g, '.')}$`).test(alias))
      continue
    }
    const key = keys[k.toLowerCase()]
    if (on && key && out[key] === undefined) out[key] = v
  }
  return out
}

export interface SshTarget {
  /** As typed (`web-01`, `intern@web-01`, an alias from the config). */
  target: string
  identity?: string
  jump?: string
  port?: string
}

/** Split `ssh` arguments into the options, the destination and the remote command. */
export function parseSsh(args: string[]): (SshTarget & { command: string[] }) | null {
  const t: Partial<SshTarget> = {}
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!
    if (a === '-i') t.identity = args[++i]
    else if (a === '-J') t.jump = args[++i]
    else if (a === '-p') t.port = args[++i]
    else if (a === '-o') {
      const [k = '', v = ''] = (args[++i] ?? '').split('=')
      if (k.toLowerCase() === 'proxyjump') t.jump = v
    } else if (a.startsWith('-')) continue
    else return { ...t, target: a, command: args.slice(i + 1) }
  }
  return null
}

/** Where `target` really goes, after the config. */
async function resolveTarget(ws: Workspace, t: SshTarget) {
  const at = t.target.lastIndexOf('@')
  const alias = at >= 0 ? t.target.slice(at + 1) : t.target
  const cfg = await configFor(ws.disk, alias)
  return {
    alias,
    name: cfg.hostName ?? alias,
    user: at >= 0 ? t.target.slice(0, at) : (cfg.user ?? SSH_USER),
    port: t.port ?? cfg.port ?? '22',
    identity: t.identity ?? cfg.identityFile,
    jump: t.jump ?? cfg.proxyJump,
  }
}

/** The public keys this machine would offer (only private keys kept private, like OpenSSH). */
async function offeredKeys(ws: Workspace, identity: string | undefined, io: TermIO): Promise<string[]> {
  const files = identity ? [resolvePath(identity, ws.cwd)] : DEFAULT_KEYS
  const keys: string[] = []
  for (const f of files) {
    if (!(await ws.disk.exists(f))) continue
    const s = await ws.disk.pfs.stat(f)
    if ((s.mode & 0o077) !== 0) {
      println(io, color.red('@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@'))
      println(io, color.red('@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @'))
      println(io, color.red('@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@@'))
      println(io, `Permissions 0${(s.mode & 0o777).toString(8)} for '${f}' are too open.`)
      println(io, color.dim(`(개인 키는 나만 읽게: chmod 600 ${f})`))
      continue
    }
    const pub = publicOf(await ws.disk.readText(f))
    if (pub) keys.push(keyBody(pub))
  }
  return keys
}

async function authorized(base: Disk, h: HostDef): Promise<string[]> {
  try {
    const text = await base.readText(`${hostRoot(h.name)}${SSH_DIR}/authorized_keys`)
    return text
      .split('\n')
      .filter((l) => l.trim() && !l.startsWith('#'))
      .map(keyBody)
  } catch {
    return []
  }
}

/** The first time a server is seen, its key goes into known_hosts (accept-new). */
async function knowHost(ws: Workspace, h: HostDef, alias: string, io: TermIO) {
  const file = `${SSH_DIR}/known_hosts`
  let text = ''
  try {
    text = await ws.disk.readText(file)
  } catch {
    /* none yet */
  }
  if (text.split('\n').some((l) => l.split(' ')[0]?.split(',').includes(h.name))) return
  await ws.disk.mkdirp(SSH_DIR)
  await ws.disk.writeText(
    file,
    `${text}${h.name},${h.ip} ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIHost${h.ip.replace(/\./g, '')}\n`,
  )
  println(io, color.dim(`Warning: Permanently added '${alias}' (ED25519) to the list of known hosts.`))
}

export type Reached = { host: HostDef } | { code: number }

/** Open the network path to a server (DNS, reachability, port), through the jump host if any. */
async function reach(
  ws: Workspace,
  r: Awaited<ReturnType<typeof resolveTarget>>,
  io: TermIO,
  needKey: boolean,
): Promise<Reached> {
  const { base } = originOf(ws)
  let from = originOf(ws).name
  if (r.jump) {
    const j = await connect(ws, { target: r.jump }, io)
    if ('code' in j) return j
    from = j.host.name
  }
  const h = lookup(r.name)
  if (!h) {
    println(io, `ssh: Could not resolve hostname ${r.name}: Name or service not known`)
    return { code: 255 }
  }
  if (!reachable(from, h)) {
    println(io, `ssh: connect to host ${r.name} port ${r.port}: Connection timed out`)
    println(
      io,
      color.dim(`(${h.name} 은 회사 안쪽 서버라 PC 에서 바로 안 열려요. bastion 을 거쳐요: ssh -J bastion ${h.name})`),
    )
    return { code: 255 }
  }
  if (r.port !== '22') {
    println(io, `ssh: connect to host ${r.name} port ${r.port}: Connection refused`)
    return { code: 255 }
  }
  await ensureHost(base, h)
  await knowHost(ws, h, r.alias, io)
  if (!needKey) return { host: h }
  const offered = await offeredKeys(ws, r.identity, io)
  const allowed = await authorized(base, h)
  if (r.user !== SSH_USER || !offered.some((k) => allowed.includes(k))) {
    println(io, `${r.user}@${r.name}: Permission denied (publickey).`)
    if (r.user !== SSH_USER) println(io, color.dim(`(서버 계정은 PC 와 같은 ${SSH_USER} 예요)`))
    else if (!offered.length) println(io, color.dim('(내 키가 없어요. ssh-keygen -t ed25519 로 먼저 만들어요)'))
    else println(io, color.dim(`(이 서버에 내 공개 키가 없어요. ssh-copy-id ${r.alias})`))
    return { code: 255 }
  }
  return { host: h }
}

/** Log in to a server (the shell then opens a session on it, or runs one command there). */
export async function connect(ws: Workspace, t: SshTarget, io: TermIO): Promise<Reached> {
  return reach(ws, await resolveTarget(ws, t), io, true)
}

/** `ssh-copy-id [-i 키.pub] [-J 점프] [사용자@]서버`: the first login is by password (the new-hire one). */
export async function copyId(ws: Workspace, args: string[], io: TermIO): Promise<number> {
  const t = parseSsh(args)
  if (!t) {
    println(io, 'Usage: ssh-copy-id [-i [identity_file]] [-J jump] [user@]hostname')
    return 1
  }
  const pubFile = t.identity
    ? resolvePath(t.identity.endsWith('.pub') ? t.identity : `${t.identity}.pub`, ws.cwd)
    : DEFAULT_KEYS.map((k) => `${k}.pub`)[0]!
  const candidates = t.identity ? [pubFile] : DEFAULT_KEYS.map((k) => `${k}.pub`)
  let pub: string | null = null
  let used = ''
  for (const f of candidates)
    if (await ws.disk.exists(f)) {
      pub = (await ws.disk.readText(f)).trim()
      used = f
      break
    }
  if (!pub) {
    println(io, `/usr/bin/ssh-copy-id: ERROR: failed to open ID file '${pubFile}': No such file or directory`)
    println(io, color.dim('(먼저 ssh-keygen -t ed25519 로 키를 만들어요)'))
    return 1
  }
  const r = await resolveTarget(ws, { ...t, identity: undefined })
  const got = await reach(ws, r, io, false)
  if ('code' in got) return got.code
  if (r.user !== SSH_USER) {
    println(io, `${r.user}@${r.name}: Permission denied (publickey,password).`)
    return 1
  }
  println(io, `/usr/bin/ssh-copy-id: INFO: Source of key(s) to be installed: "${used}"`)
  const { base } = originOf(ws)
  const h = got.host
  if ((await authorized(base, h)).includes(keyBody(pub))) {
    println(io, '/usr/bin/ssh-copy-id: WARNING: All keys were skipped because they already exist on the remote system.')
    return 0
  }
  println(io, `${r.user}@${r.name}'s password: ${color.dim('(입사 때 받은 서버 임시 비밀번호로 들어갔어요)')}`)
  const file = `${hostRoot(h.name)}${SSH_DIR}/authorized_keys`
  let text = ''
  try {
    text = await base.readText(file)
  } catch {
    /* first key */
  }
  await base.mkdirp(`${hostRoot(h.name)}${SSH_DIR}`)
  await base.pfs.writeFile(file, `${text}${pub}\n`, { encoding: 'utf8', mode: 0o600 })
  println(io, '')
  println(io, 'Number of key(s) added: 1')
  println(io, '')
  println(io, `Now try logging into the machine, with: "ssh '${r.alias}'"`)
  println(io, 'and check to make sure that only the key(s) you wanted were added.')
  return 0
}

/** One side of `scp`: a local path, or `[user@]host:path`. */
function side(s: string): { remote: string | null; path: string } {
  const m = /^([^/:]+):(.*)$/.exec(s)
  return m ? { remote: m[1]!, path: m[2]! } : { remote: null, path: s }
}

async function copyTree(from: Disk, src: string, to: Disk, dst: string) {
  if (await from.isDir(src)) {
    await to.mkdirp(dst)
    for (const name of await from.pfs.readdir(src)) await copyTree(from, `${src}/${name}`, to, `${dst}/${name}`)
    return
  }
  await to.mkdirp(dst.slice(0, dst.lastIndexOf('/')) || '/')
  await to.writeText(dst, await from.readText(src))
}

/** `scp [-r] [-J 점프] 원본 대상`, where either side may be `서버:경로` (relative to the home there). */
export async function scp(ws: Workspace, args: string[], io: TermIO): Promise<number> {
  let recursive = false
  let jump: string | undefined
  const words: string[] = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!
    if (a === '-r') recursive = true
    else if (a === '-J') jump = args[++i]
    else if (a === '-o') {
      const [k = '', v = ''] = (args[++i] ?? '').split('=')
      if (k.toLowerCase() === 'proxyjump') jump = v
    } else if (!a.startsWith('-')) words.push(a)
  }
  if (words.length !== 2) {
    println(io, 'usage: scp [-r] [-J destination] source ... target')
    return 1
  }
  const ends = []
  for (const w of words) {
    const s = side(w)
    if (!s.remote) {
      ends.push({ disk: ws.disk, path: resolvePath(s.path || '.', ws.cwd), label: s.path })
      continue
    }
    const got = await connect(ws, { target: s.remote, jump }, io)
    if ('code' in got) return got.code
    const disk = rootedDisk(originOf(ws).base, hostRoot(got.host.name))
    ends.push({ disk, path: resolvePath(s.path || '.', HOME), label: w })
  }
  const [src, dst] = ends as [(typeof ends)[0], (typeof ends)[0]]
  if (!(await src.disk.exists(src.path))) {
    println(io, `scp: ${src.label}: No such file or directory`)
    return 1
  }
  if ((await src.disk.isDir(src.path)) && !recursive) {
    println(io, `scp: ${src.label}: not a regular file`)
    println(io, color.dim('(폴더는 scp -r 로 복사해요)'))
    return 1
  }
  const name = src.path.slice(src.path.lastIndexOf('/') + 1)
  const target = (await dst.disk.isDir(dst.path)) ? `${dst.path}/${name}` : dst.path
  await copyTree(src.disk, src.path, dst.disk, target)
  const size = (await src.disk.isDir(src.path)) ? 0 : (await src.disk.readText(src.path)).length
  println(io, `${name.padEnd(40)} 100% ${String(size).padStart(6)}B   1.2MB/s   00:00`)
  return 0
}

/** For the server list: every server, whether my key is on it, and how to get there from the PC. */
export async function serverList(ws: Workspace) {
  const { base } = originOf(ws)
  let mine: string | null = null
  for (const k of DEFAULT_KEYS)
    if (await ws.disk.exists(`${k}.pub`)) {
      mine = keyBody(await ws.disk.readText(`${k}.pub`))
      break
    }
  const rows = []
  for (const h of HOSTS)
    rows.push({ ...h, keyed: !!mine && (await authorized(base, h)).includes(mine), hasKey: !!mine })
  return rows
}
