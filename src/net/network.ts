import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { HOSTS, ensureHost, hostRoot, lookup } from './hosts'
import type { HostDef } from './hosts'
import { originOf } from './ssh'

/**
 * 네트워크 기초 (docs/GAPS_PLAN.md G-4c): the same four servers (net/hosts.ts) as a network. Each
 * server listens on a few ports and has a ufw firewall (default: drop what is not allowed). From the
 * PC only the bastion answers, as with ssh. The tools answer the way the real ones do, so the three
 * different failures can be told apart:
 * - no such name → `Name or service not known` / NXDOMAIN (DNS)
 * - nothing listening on the port → `Connection refused` (right away)
 * - dropped by a firewall or no route → timed out (after waiting)
 */

export const DOMAIN = 'dativus.internal'
/** The PC's address on the office network (the VPN address, groupware VPN_IP). */
export const PC_IP = '10.20.31.57'

/** Ports each server listens on, with the program (what `ss -tlnp` shows). */
export const LISTEN: Record<string, { port: number; addr: string; proc: string }[]> = {
  bastion: [{ port: 22, addr: '0.0.0.0', proc: 'sshd' }],
  'web-01': [
    { port: 22, addr: '0.0.0.0', proc: 'sshd' },
    { port: 80, addr: '0.0.0.0', proc: 'nginx' },
    { port: 8080, addr: '127.0.0.1', proc: 'java' },
  ],
  'batch-01': [{ port: 22, addr: '0.0.0.0', proc: 'sshd' }],
  'db-01': [
    { port: 22, addr: '0.0.0.0', proc: 'sshd' },
    { port: 5432, addr: '0.0.0.0', proc: 'postgres' },
  ],
}

export interface UfwRule {
  action: 'allow' | 'deny'
  port: number
  /** An address, a /24 or /16 network, or 'any'. */
  from: string
}
export interface Ufw {
  active: boolean
  rules: UfwRule[]
}

const UFW_FILE = '/etc/ufw/rules.json'

/** Each server's firewall as the infra team set it up. */
export const DEFAULT_UFW: Record<string, UfwRule[]> = {
  bastion: [{ action: 'allow', port: 22, from: 'any' }],
  'web-01': [
    { action: 'allow', port: 22, from: '10.20.0.10' },
    { action: 'allow', port: 80, from: '10.20.0.0/16' },
  ],
  'batch-01': [{ action: 'allow', port: 22, from: '10.20.0.10' }],
  'db-01': [
    { action: 'allow', port: 22, from: '10.20.0.10' },
    { action: 'allow', port: 5432, from: '10.20.1.11' },
    { action: 'allow', port: 5432, from: '10.20.2.21' },
  ],
}

export async function readUfw(base: Disk, host: string): Promise<Ufw> {
  try {
    return JSON.parse(await base.readText(hostRoot(host) + UFW_FILE)) as Ufw
  } catch {
    return { active: true, rules: DEFAULT_UFW[host] ?? [] }
  }
}

export async function saveUfw(base: Disk, host: string, u: Ufw) {
  const h = lookup(host)
  if (h) await ensureHost(base, h)
  const path = hostRoot(host) + UFW_FILE
  await base.mkdirp(path.slice(0, path.lastIndexOf('/'))).catch(() => {})
  await base.writeText(path, JSON.stringify(u))
}

/** Does `ip` fall in `from` (an address, a /8 · /16 · /24 network, or any)? */
export function inRange(ip: string, from: string): boolean {
  if (from === 'any') return true
  const [net, bits] = from.split('/')
  if (!bits) return ip === net
  const keep = Number(bits) / 8
  return ip.split('.').slice(0, keep).join('.') === net!.split('.').slice(0, keep).join('.')
}

const ipOf = (name: string | null) => (name ? (lookup(name)?.ip ?? PC_IP) : PC_IP)

export type Reach = 'open' | 'refused' | 'timeout'

/** What happens when `from` (a server, or null for the PC) opens TCP `port` on `to`. */
export async function tcp(base: Disk, from: string | null, to: HostDef, port: number): Promise<Reach> {
  if (from === to.name) return LISTEN[to.name]?.some((l) => l.port === port) ? 'open' : 'refused'
  // Only the bastion is routed from the PC (the same rule as ssh).
  if (from === null && !to.public) return 'timeout'
  const listen = LISTEN[to.name]?.find((l) => l.port === port)
  const ufw = await readUfw(base, to.name)
  const src = ipOf(from)
  if (ufw.active) {
    const rule = ufw.rules.find((r) => r.port === port && inRange(src, r.from))
    // ufw's default: incoming is dropped (deny = DROP), so the caller waits.
    if (!rule || rule.action === 'deny') return 'timeout'
  }
  if (!listen || listen.addr === '127.0.0.1') return 'refused'
  return 'open'
}

/** Network actions are kept per workspace in memory for the training's checks. */
export interface NetEvent {
  tool: 'ping' | 'dig' | 'nc' | 'ss' | 'ufw'
  from: string | null
  target: string
  result: string
}
const events = new WeakMap<object, NetEvent[]>()
export const netLog = (ws: Workspace) => events.get(ws.host ? (ws.host.base as object) : ws.disk) ?? []
function note(ws: Workspace, e: NetEvent) {
  const key = (ws.host ? ws.host.base : ws.disk) as object
  const list = events.get(key) ?? []
  list.push(e)
  if (list.length > 100) list.shift()
  events.set(key, list)
}

type Out = { out: string; err: string; code: number }
const out = (o: string, code = 0): Out => ({ out: o, err: '', code })
const err = (e: string, code = 1): Out => ({ out: '', err: e, code })

/** `ping [-c N] host` */
export async function ping(ws: Workspace, args: string[]): Promise<Out> {
  const c = args.indexOf('-c')
  const count = c >= 0 ? Math.max(1, Math.min(10, Number(args[c + 1]) || 4)) : 4
  const name = args.filter((a, i) => !a.startsWith('-') && args[i - 1] !== '-c')[0]
  if (!name) return err('ping: usage error: Destination address required', 2)
  const h = lookup(name)
  const from = originOf(ws).name
  if (!h) {
    note(ws, { tool: 'ping', from, target: name, result: 'unknown' })
    return err(`ping: ${name}: Name or service not known`, 2)
  }
  const head = `PING ${name} (${h.ip}) 56(84) bytes of data.`
  if (from === null && !h.public) {
    note(ws, { tool: 'ping', from, target: h.name, result: 'loss' })
    return out(
      [
        head,
        '',
        `--- ${name} ping statistics ---`,
        `${count} packets transmitted, 0 received, 100% packet loss, time ${count * 1000 - 1000}ms`,
      ].join('\n'),
      1,
    )
  }
  note(ws, { tool: 'ping', from, target: h.name, result: 'ok' })
  const times = Array.from({ length: count }, (_, i) => (from === h.name ? 0.03 : 0.4 + ((i * 7) % 5) / 10))
  return out(
    [
      head,
      ...times.map((t, i) => `64 bytes from ${h.ip}: icmp_seq=${i + 1} ttl=64 time=${t.toFixed(2)} ms`),
      '',
      `--- ${name} ping statistics ---`,
      `${count} packets transmitted, ${count} received, 0% packet loss, time ${count * 1000 - 1000}ms`,
    ].join('\n'),
  )
}

/** `dig [+short] name` (A records from the company DNS) */
export function dig(ws: Workspace, args: string[]): Out {
  const short = args.includes('+short')
  const name = args.find((a) => !a.startsWith('+') && !a.startsWith('-') && !a.startsWith('@'))
  if (!name) return err('usage: dig [+short] name', 1)
  const h = lookup(name)
  const fqdn = name.endsWith('.') ? name : `${name}.`
  note(ws, { tool: 'dig', from: originOf(ws).name, target: name, result: h ? h.ip : 'NXDOMAIN' })
  if (short) return out(h ? h.ip : '')
  return out(
    [
      `; <<>> DiG 9.18.28 <<>> ${name}`,
      ';; global options: +cmd',
      ';; Got answer:',
      `;; ->>HEADER<<- opcode: QUERY, status: ${h ? 'NOERROR' : 'NXDOMAIN'}, id: 41872`,
      `;; flags: qr aa rd ra; QUERY: 1, ANSWER: ${h ? 1 : 0}, AUTHORITY: 0, ADDITIONAL: 1`,
      '',
      ';; QUESTION SECTION:',
      `;${fqdn}\t\t\tIN\tA`,
      ...(h ? ['', ';; ANSWER SECTION:', `${fqdn}\t\t300\tIN\tA\t${h.ip}`] : []),
      '',
      ';; Query time: 1 msec',
      ';; SERVER: 10.20.0.2#53(10.20.0.2) (UDP)',
    ].join('\n'),
  )
}

/** `nc -zv [-w N] host port` (is a TCP port open?) */
export async function nc(ws: Workspace, args: string[]): Promise<Out> {
  const w = args.indexOf('-w')
  const rest = args.filter((a, i) => !a.startsWith('-') && !(w >= 0 && i === w + 1))
  const [name, portText] = rest
  const port = Number(portText)
  if (!name || !Number.isInteger(port) || port < 1)
    return err('usage: nc -zv [-w 초] 서버 포트   (예: nc -zv db-01 5432)', 1)
  const from = originOf(ws).name
  const h = lookup(name)
  if (!h) {
    note(ws, { tool: 'nc', from, target: `${name}:${port}`, result: 'unknown' })
    return err(`nc: getaddrinfo for host "${name}" port ${port}: Name or service not known`, 1)
  }
  const r = await tcp(originOf(ws).base, from, h, port)
  note(ws, { tool: 'nc', from, target: `${h.name}:${port}`, result: r })
  if (r === 'open') return { out: '', err: `Connection to ${name} (${h.ip}) ${port} port [tcp/*] succeeded!`, code: 0 }
  if (r === 'refused') return err(`nc: connect to ${name} (${h.ip}) port ${port} (tcp) failed: Connection refused`)
  const wait = w >= 0 ? Number(args[w + 1]) || 5 : 130
  return err(
    `nc: connect to ${name} (${h.ip}) port ${port} (tcp) timed out (${wait}초 기다림): Operation now in progress`,
  )
}

/** `ss -tlnp` (listening TCP ports here) */
export function ss(ws: Workspace, args: string[]): Out {
  const from = originOf(ws).name
  const flags = args.join('')
  if (!/l/.test(flags)) return err('연습용 ss 는 듣고 있는 포트만 보여 줘요: ss -tlnp', 1)
  note(ws, { tool: 'ss', from, target: from ?? 'pc', result: 'list' })
  const rows = from ? (LISTEN[from] ?? []) : []
  const lines = ['State   Recv-Q  Send-Q   Local Address:Port    Peer Address:Port  Process']
  for (const l of rows)
    lines.push(
      `LISTEN  0       128      ${`${l.addr}:${l.port}`.padEnd(21)} 0.0.0.0:*          ${/p/.test(flags) ? `users:(("${l.proc}",pid=${800 + (l.port % 97)},fd=3))` : ''}`,
    )
  return out(lines.join('\n'))
}

const UFW_USAGE = [
  '사용법 (root 로: sudo ufw …):',
  '  ufw status [numbered]',
  '  ufw allow from <주소|네트워크> to any port <포트>',
  '  ufw deny from <주소|네트워크> to any port <포트>',
  '  ufw allow <포트>                (어디서든)',
  '  ufw delete <번호>               (status numbered 의 번호)',
].join('\n')

function parseRule(action: 'allow' | 'deny', rest: string[]): UfwRule | null {
  if (rest.length === 1 && /^\d+(\/tcp)?$/.test(rest[0]!)) return { action, port: parseInt(rest[0]!), from: 'any' }
  const f = rest.indexOf('from')
  const p = rest.indexOf('port')
  if (f < 0 || p < 0) return null
  const from = rest[f + 1] ?? ''
  const port = parseInt(rest[p + 1] ?? '')
  if (!(from === 'any' || /^\d+\.\d+\.\d+\.\d+(\/(8|16|24|32))?$/.test(from)) || !Number.isInteger(port)) return null
  return { action, port, from: from.endsWith('/32') ? from.slice(0, -3) : from }
}

const ruleText = (r: UfwRule) =>
  `${String(r.port).padEnd(26)} ${(r.action === 'allow' ? 'ALLOW IN' : 'DENY IN').padEnd(11)} ${r.from === 'any' ? 'Anywhere' : r.from}`

/** `ufw …` on a server (the PC has no firewall to manage here). */
export async function ufw(ws: Workspace, args: string[], root: boolean): Promise<Out> {
  const from = originOf(ws).name
  if (!from) return err('ufw: 이 PC 의 방화벽은 IT 팀이 관리해요. 서버에 들어가서 써요 (ssh -J bastion db-01).', 1)
  if (!root) return err('ERROR: You need to be root to run this script', 1)
  const base = originOf(ws).base
  const u = await readUfw(base, from)
  const [sub, ...rest] = args
  if (!sub) return err(UFW_USAGE, 1)
  if (sub === 'status') {
    note(ws, { tool: 'ufw', from, target: from, result: 'status' })
    if (!u.active) return out('Status: inactive')
    const numbered = rest.includes('numbered')
    return out(
      [
        'Status: active',
        '',
        `${numbered ? '     ' : ''}To                         Action      From`,
        `${numbered ? '     ' : ''}--                         ------      ----`,
        ...u.rules.map((r, i) => `${numbered ? `[${String(i + 1).padStart(2)}] ` : ''}${ruleText(r)}`),
      ].join('\n'),
    )
  }
  if (sub === 'allow' || sub === 'deny') {
    const r = parseRule(sub, rest)
    if (!r) return err(`ERROR: Wrong number of arguments\n${UFW_USAGE}`, 1)
    if (u.rules.some((x) => x.action === r.action && x.port === r.port && x.from === r.from))
      return out('Skipping adding existing rule')
    u.rules.push(r)
    await saveUfw(base, from, u)
    note(ws, { tool: 'ufw', from, target: from, result: `${r.action} ${r.port} ${r.from}` })
    return out('Rule added')
  }
  if (sub === 'delete') {
    const n = Number(rest[0])
    if (!Number.isInteger(n) || n < 1 || n > u.rules.length) return err('ERROR: Could not find rule', 1)
    u.rules.splice(n - 1, 1)
    await saveUfw(base, from, u)
    return out('Rule deleted')
  }
  if (sub === 'enable' || sub === 'disable')
    return err('연습에서는 방화벽 전체를 켜고 끄지 않아요 (끄면 서버가 다 열려요). 규칙 한 줄씩 고쳐요.', 1)
  return err(`ERROR: Invalid syntax\n${UFW_USAGE}`, 1)
}

/** Put a server's firewall back as given (the training's setup). */
export async function resetUfw(base: Disk, host: string, rules = DEFAULT_UFW[host] ?? []) {
  await saveUfw(base, host, { active: true, rules })
}

export const allHosts = HOSTS
