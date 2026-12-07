/**
 * A small Redis that lives in the browser: one database (db 0), about 100 commands, RESP2 replies.
 * Replies and error texts follow the real server (Redis 7), so what the player learns here works there.
 * Commands outside this set answer "지원하지 않아요" rather than pretending.
 */

export type Reply =
  | { t: 'status'; v: string }
  | { t: 'error'; v: string }
  | { t: 'int'; v: number }
  | { t: 'bulk'; v: string }
  | { t: 'nil' }
  | { t: 'array'; v: Reply[] }
  /** A bulk string redis-cli prints as plain lines (INFO). */
  | { t: 'text'; v: string }

export type RedisType = 'string' | 'list' | 'hash' | 'set' | 'zset' | 'stream'

interface StreamEntry {
  id: string
  fields: string[]
}

/** A delivered but not yet acknowledged entry (the group's Pending Entries List). */
interface Pending {
  id: string
  consumer: string
  /** Unix ms of the last delivery. */
  at: number
  count: number
}

/** A consumer group: where it has read up to, who is in it, and what is still pending. */
interface StreamGroup {
  name: string
  last: string
  consumers: { name: string; seen: number }[]
  pel: Pending[]
}

interface StreamValue {
  last: string
  entries: StreamEntry[]
  groups?: StreamGroup[]
}

type Value =
  | { type: 'string'; v: string }
  | { type: 'list'; v: string[] }
  | { type: 'hash'; v: Map<string, string> }
  | { type: 'set'; v: Set<string> }
  | { type: 'zset'; v: Map<string, number> }
  | { type: 'stream'; v: StreamValue }

interface Entry {
  value: Value
  /** Unix ms when the key expires. */
  expireAt?: number
  /** Last read or write, for the LRU policies (an operation counter, not a time). */
  used: number
}

export type EvictionPolicy = 'noeviction' | 'allkeys-lru' | 'volatile-lru' | 'volatile-ttl' | 'allkeys-random'
const POLICIES: EvictionPolicy[] = ['noeviction', 'allkeys-lru', 'volatile-lru', 'volatile-ttl', 'allkeys-random']

/** What is saved to disk (a JSON stand-in for dump.rdb). */
export interface RedisDump {
  keys: [string, unknown, number | null][]
  config: { maxmemory: number; policy: EvictionPolicy }
  stats: { expired: number; evicted: number; commands: number }
  versions: Record<string, number>
}

/** One client connection: MULTI / WATCH live here. */
export interface Session {
  multi: string[][] | null
  multiError: boolean
  watched: Map<string, number>
}
export const newSession = (): Session => ({ multi: null, multiError: false, watched: new Map() })

const ok: Reply = { t: 'status', v: 'OK' }
const nil: Reply = { t: 'nil' }
const int = (v: number): Reply => ({ t: 'int', v })
const bulk = (v: string): Reply => ({ t: 'bulk', v })
const err = (v: string): Reply => ({ t: 'error', v })
const arr = (v: Reply[]): Reply => ({ t: 'array', v })
const bulks = (v: string[]): Reply => arr(v.map(bulk))

export const E = {
  wrongType: 'WRONGTYPE Operation against a key holding the wrong kind of value',
  notInt: 'ERR value is not an integer or out of range',
  notFloat: 'ERR value is not a valid float',
  syntax: 'ERR syntax error',
  noKey: 'ERR no such key',
  oom: "OOM command not allowed when used memory > 'maxmemory'.",
  arity: (name: string) => `ERR wrong number of arguments for '${name}' command`,
}

class RedisError extends Error {}
const fail = (msg: string): never => {
  throw new RedisError(msg)
}

/** Redis' own number formats. */
function parseInt64(s: string): number {
  if (!/^-?\d+$/.test(s)) fail(E.notInt)
  const n = Number(s)
  if (!Number.isSafeInteger(n)) fail(E.notInt)
  return n
}
function parseFloatArg(s: string): number {
  const t = s.toLowerCase()
  if (t === 'inf' || t === '+inf') return Infinity
  if (t === '-inf') return -Infinity
  if (!/^[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(s)) fail(E.notFloat)
  return Number(s)
}
/** How Redis prints a double (INCRBYFLOAT, ZSCORE): up to 17 significant digits, no trailing zeros. */
export function formatFloat(n: number): string {
  if (n === Infinity) return 'inf'
  if (n === -Infinity) return '-inf'
  if (Number.isInteger(n) && Math.abs(n) < 1e17) return String(n)
  return String(Number(n.toPrecision(17)))
}

/** Glob patterns as KEYS / SCAN MATCH use them: * ? [abc] [^a] [a-z] and \ escapes. */
export function globToRegExp(pattern: string): RegExp {
  let out = ''
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i]!
    if (c === '*') out += '.*'
    else if (c === '?') out += '.'
    else if (c === '\\' && i + 1 < pattern.length) out += '\\' + pattern[++i]
    else if (c === '[') {
      const end = pattern.indexOf(']', i + 1)
      if (end < 0) {
        out += '\\['
        continue
      }
      let body = pattern.slice(i + 1, end)
      if (body.startsWith('^')) body = '^' + body.slice(1).replace(/[\\\]]/g, '\\$&')
      else body = body.replace(/[\\\]^]/g, '\\$&')
      out += `[${body}]`
      i = end
    } else out += c.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')
  }
  return new RegExp(`^${out}$`, 's')
}

/** Rough bytes a key takes, like MEMORY USAGE: the key, the value and some bookkeeping. */
function sizeOf(key: string, value: Value): number {
  const s = (x: string) => new TextEncoder().encode(x).length
  let n = 56 + s(key)
  switch (value.type) {
    case 'string':
      n += s(value.v)
      break
    case 'list':
      for (const x of value.v) n += 11 + s(x)
      break
    case 'set':
      for (const x of value.v) n += 16 + s(x)
      break
    case 'hash':
      for (const [k, x] of value.v) n += 24 + s(k) + s(x)
      break
    case 'zset':
      for (const [m] of value.v) n += 32 + s(m)
      break
    case 'stream':
      for (const e of value.v.entries) n += 32 + e.fields.reduce((a, f) => a + s(f) + 2, 0)
      break
  }
  return n
}

export function humanBytes(n: number): string {
  if (n < 1024) return `${n}B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(2)}K`
  return `${(n / 1024 / 1024).toFixed(2)}M`
}

/** Commands that may add data: refused when memory is full and nothing can be evicted. */
const DENY_OOM = new Set(
  'set setnx setex psetex mset msetnx append incr decr incrby decrby incrbyfloat getset lpush rpush lpushx rpushx linsert lset hset hsetnx hmset hincrby hincrbyfloat sadd smove sinterstore sunionstore sdiffstore zadd zincrby zunionstore zinterstore xadd rename renamenx copy'.split(
    ' ',
  ),
)

/** Commands that change nothing (no save needed, no WATCH touched). */
const READ_ONLY = new Set(
  'ping echo get mget strlen getrange exists type keys scan hscan sscan zscan lpos xpending xinfo ttl pttl expiretime dbsize lrange llen lindex hget hmget hgetall hexists hlen hkeys hvals hstrlen smembers sismember smismember scard sinter sunion sdiff srandmember zscore zmscore zrank zrevrank zrange zrevrange zrangebyscore zrevrangebyscore zcard zcount xlen xrange xrevrange xread info memory config randomkey object time command'.split(
    ' ',
  ),
)

/** A command that only looks (CONFIG GET counts, CONFIG SET does not: judged by name only). */
export const redisReadOnly = (name: string) => READ_ONLY.has(name.toLowerCase()) && name.toLowerCase() !== 'config'

export const SUPPORTED = [
  ...READ_ONLY,
  ...'set setnx setex psetex mset msetnx getset getdel append incr decr incrby decrby incrbyfloat del unlink rename renamenx expire pexpire expireat pexpireat persist flushdb flushall copy lpush rpush lpushx rpushx lpop rpop lrem ltrim lset linsert hset hmset hsetnx hdel hincrby hincrbyfloat sadd srem spop smove sinterstore sunionstore sdiffstore zadd zincrby zunionstore zinterstore zrem zremrangebyscore zremrangebyrank xadd xdel xtrim multi exec discard watch unwatch zpopmin zpopmax lmove rpoplpush getex xgroup xreadgroup xack xclaim'.split(
    ' ',
  ),
].filter((c) => !['object', 'command'].includes(c))

export class Redis {
  private data = new Map<string, Entry>()
  private versions = new Map<string, number>()
  private tick = 0
  private seed = 1
  maxmemory = 0
  policy: EvictionPolicy = 'noeviction'
  stats = { expired: 0, evicted: 0, commands: 0 }
  /** Something changed since the last save. */
  dirty = false

  private now: () => number

  constructor(now: () => number = () => Date.now()) {
    this.now = now
  }

  // ---- keys ----

  private touch(key: string) {
    this.versions.set(key, (this.versions.get(key) ?? 0) + 1)
    this.dirty = true
  }

  private alive(key: string): Entry | undefined {
    const e = this.data.get(key)
    if (!e) return undefined
    if (e.expireAt !== undefined && e.expireAt <= this.now()) {
      this.data.delete(key)
      this.stats.expired += 1
      this.touch(key)
      return undefined
    }
    return e
  }

  /** Expire everything due (Redis does this in the background too). */
  sweep() {
    for (const key of [...this.data.keys()]) this.alive(key)
  }

  private get<T extends RedisType>(key: string, type: T): Extract<Value, { type: T }> | undefined {
    const e = this.alive(key)
    if (!e) return undefined
    if (e.value.type !== type) fail(E.wrongType)
    e.used = ++this.tick
    return e.value as Extract<Value, { type: T }>
  }

  /**
   * ZUNIONSTORE / ZINTERSTORE: numkeys keys, then WEIGHTS and AGGREGATE SUM|MIN|MAX.
   * Plain sets count as sorted sets whose members all score 1.
   */
  private zsetOp(name: string, a: string[]): Map<string, number> {
    const n = parseInt64(a[1]!)
    if (n < 1) fail(`ERR at least 1 input key is needed for '${name}' command`)
    if (a.length < 2 + n) fail(E.syntax)
    const keys = a.slice(2, 2 + n)
    const weights = keys.map(() => 1)
    let agg: 'sum' | 'min' | 'max' = 'sum'
    for (let i = 2 + n; i < a.length; i++) {
      const o = a[i]!.toLowerCase()
      if (o === 'weights' && i + n < a.length) {
        for (let k = 0; k < n; k++) {
          const w = a[i + 1 + k]!
          if (!/^([-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?|[-+]?inf)$/i.test(w)) fail('ERR weight value is not a float')
          weights[k] = parseFloatArg(w)
        }
        i += n
      } else if (o === 'aggregate' && a[i + 1] !== undefined) {
        const v = a[++i]!.toLowerCase()
        if (v !== 'sum' && v !== 'min' && v !== 'max') return fail(E.syntax)
        agg = v
      } else fail(E.syntax)
    }
    const inputs = keys.map((k) => {
      const e = this.alive(k)
      if (!e) return new Map<string, number>()
      if (e.value.type === 'zset') return e.value.v
      if (e.value.type === 'set') return new Map([...e.value.v].map((m): [string, number] => [m, 1]))
      return fail(E.wrongType)
    })
    const out = new Map<string, number>()
    const combine = (x: number, y: number) => {
      if (agg === 'min') return Math.min(x, y)
      if (agg === 'max') return Math.max(x, y)
      const sum = x + y
      return Number.isNaN(sum) ? 0 : sum
    }
    inputs.forEach((m, i) => {
      for (const [member, score] of m) {
        const w = score * weights[i]!
        const v = Number.isNaN(w) ? 0 : w
        out.set(member, out.has(member) ? combine(out.get(member)!, v) : v)
      }
    })
    if (name === 'zinterstore')
      for (const member of [...out.keys()]) if (!inputs.every((m) => m.has(member))) out.delete(member)
    return out
  }

  private getOrCreate<T extends RedisType>(key: string, type: T, make: () => Extract<Value, { type: T }>['v']) {
    const found = this.get(key, type)
    if (found) return found
    const value = { type, v: make() } as unknown as Extract<Value, { type: T }>
    this.data.set(key, { value, used: ++this.tick })
    return value
  }

  /** Empty lists, sets, hashes and sorted sets are removed, as in Redis. */
  private dropIfEmpty(key: string) {
    const e = this.data.get(key)
    if (!e) return
    const v = e.value
    const size =
      v.type === 'string'
        ? 1
        : v.type === 'list'
          ? v.v.length
          : v.type === 'stream'
            ? 1
            : (v.v as { size: number }).size
    if (size === 0) this.data.delete(key)
  }

  private del(key: string): boolean {
    if (!this.alive(key)) return false
    this.data.delete(key)
    this.touch(key)
    return true
  }

  keys(): string[] {
    this.sweep()
    return [...this.data.keys()]
  }

  typeOf(key: string): RedisType | 'none' {
    return this.alive(key)?.value.type ?? 'none'
  }

  ttlOf(key: string): number {
    const e = this.alive(key)
    if (!e) return -2
    if (e.expireAt === undefined) return -1
    return Math.max(0, Math.round((e.expireAt - this.now()) / 1000))
  }

  memoryOf(key: string): number | null {
    const e = this.alive(key)
    return e ? sizeOf(key, e.value) : null
  }

  usedMemory(): number {
    let n = 0
    for (const [k, e] of this.data) n += sizeOf(k, e.value)
    return n
  }

  /** A string value, for tests and mission checks. */
  peek(key: string): string | null {
    const e = this.alive(key)
    return e?.value.type === 'string' ? e.value.v : null
  }

  /** Any value as plain JSON (mission checks). */
  view(key: string): unknown {
    const e = this.alive(key)
    return e ? encodeValue(e.value) : null
  }

  // ---- memory ----

  /** Make room before a write, as maxmemory-policy says. False: no room (OOM). */
  private makeRoom(): boolean {
    if (!this.maxmemory) return true
    while (this.usedMemory() > this.maxmemory) {
      const victim = this.pickVictim()
      if (victim === null) return false
      this.data.delete(victim)
      this.touch(victim)
      this.stats.evicted += 1
    }
    return true
  }

  private pickVictim(): string | null {
    const all = [...this.data.entries()]
    const pool =
      this.policy === 'volatile-lru' || this.policy === 'volatile-ttl'
        ? all.filter(([, e]) => e.expireAt !== undefined)
        : this.policy === 'noeviction'
          ? []
          : all
    if (!pool.length) return null
    if (this.policy === 'volatile-ttl') return pool.reduce((a, b) => (b[1].expireAt! < a[1].expireAt! ? b : a))[0]
    if (this.policy === 'allkeys-random') {
      this.seed = (this.seed * 1103515245 + 12345) % 2147483648
      return pool[this.seed % pool.length]![0]
    }
    return pool.reduce((a, b) => (b[1].used < a[1].used ? b : a))[0]
  }

  // ---- saving ----

  dump(): RedisDump {
    this.sweep()
    return {
      keys: [...this.data].map(([k, e]) => [k, encodeValue(e.value), e.expireAt ?? null]),
      config: { maxmemory: this.maxmemory, policy: this.policy },
      stats: { ...this.stats },
      versions: Object.fromEntries(this.versions),
    }
  }

  load(d: RedisDump) {
    this.data.clear()
    for (const [k, v, exp] of d.keys) {
      const value = decodeValue(v)
      if (value) this.data.set(k, { value, expireAt: exp ?? undefined, used: ++this.tick })
    }
    this.maxmemory = d.config?.maxmemory ?? 0
    this.policy = d.config?.policy ?? 'noeviction'
    this.stats = { expired: d.stats?.expired ?? 0, evicted: d.stats?.evicted ?? 0, commands: d.stats?.commands ?? 0 }
    this.versions = new Map(Object.entries(d.versions ?? {}))
    this.dirty = false
  }

  // ---- running commands ----

  /** Run one command for a client. */
  run(argv: string[], session: Session = newSession()): Reply {
    if (!argv.length) return err('ERR empty command')
    const name = argv[0]!.toLowerCase()
    const args = argv.slice(1)
    const known = SUPPORTED.includes(name)

    if (session.multi) {
      if (name === 'exec') return this.exec(session)
      if (name === 'discard') {
        session.multi = null
        session.multiError = false
        session.watched.clear()
        return ok
      }
      if (name === 'multi') return err('ERR MULTI calls can not be nested')
      if (name === 'watch') return err('ERR WATCH inside MULTI is not allowed')
      if (!known) {
        session.multiError = true
        return unknown(argv)
      }
      const arity = checkArity(name, args.length)
      if (arity) {
        session.multiError = true
        return arity
      }
      session.multi.push(argv)
      return { t: 'status', v: 'QUEUED' }
    }

    switch (name) {
      case 'multi':
        if (args.length) return err(E.arity('multi'))
        session.multi = []
        session.multiError = false
        return ok
      case 'exec':
        return err('ERR EXEC without MULTI')
      case 'discard':
        return err('ERR DISCARD without MULTI')
      case 'watch':
        if (!args.length) return err(E.arity('watch'))
        this.sweep()
        for (const k of args) session.watched.set(k, this.versions.get(k) ?? 0)
        return ok
      case 'unwatch':
        session.watched.clear()
        return ok
    }
    if (!known) return unknown(argv)
    return this.call(name, args)
  }

  private exec(session: Session): Reply {
    const queued = session.multi!
    const aborted = session.multiError
    session.multi = null
    session.multiError = false
    if (aborted) {
      session.watched.clear()
      return err('EXECABORT Transaction discarded because of previous errors.')
    }
    this.sweep()
    const changed = [...session.watched].some(([k, v]) => (this.versions.get(k) ?? 0) !== v)
    session.watched.clear()
    if (changed) return nilArray
    return arr(queued.map((argv) => this.call(argv[0]!.toLowerCase(), argv.slice(1))))
  }

  /** One command, past MULTI handling. Errors inside a command become error replies. */
  private call(name: string, args: string[]): Reply {
    const arity = checkArity(name, args.length)
    if (arity) return arity
    this.stats.commands += 1
    this.dirty = true // the counter is saved too
    if (DENY_OOM.has(name) && !this.makeRoom()) return err(E.oom)
    try {
      return this.dispatch(name, args)
    } catch (e) {
      if (e instanceof RedisError) return err(e.message)
      throw e
    }
  }

  private dispatch(name: string, a: string[]): Reply {
    const now = this.now()
    switch (name) {
      // ---- connection / server ----
      case 'ping':
        return a.length ? bulk(a[0]!) : { t: 'status', v: 'PONG' }
      case 'echo':
        return bulk(a[0]!)
      case 'time': {
        const ms = now
        return bulks([String(Math.floor(ms / 1000)), String((ms % 1000) * 1000)])
      }
      case 'dbsize':
        return int(this.keys().length)
      case 'flushdb':
      case 'flushall':
        for (const k of [...this.data.keys()]) this.touch(k)
        this.data.clear()
        this.dirty = true
        return ok
      case 'info':
        return { t: 'text', v: this.info(a[0]?.toLowerCase()) }
      case 'memory': {
        const sub = a[0]!.toLowerCase()
        if (sub === 'usage') {
          if (a.length < 2) fail(E.arity('memory|usage'))
          const n = this.memoryOf(a[1]!)
          return n === null ? nil : int(n)
        }
        if (sub === 'stats') return { t: 'text', v: this.info('memory') }
        return err(`ERR unknown subcommand '${a[0]}'. Try MEMORY HELP.`)
      }
      case 'config': {
        const sub = a[0]!.toLowerCase()
        if (sub === 'get') {
          if (a.length !== 2) fail(E.arity('config|get'))
          const re = globToRegExp(a[1]!.toLowerCase())
          const out: string[] = []
          if (re.test('maxmemory')) out.push('maxmemory', String(this.maxmemory))
          if (re.test('maxmemory-policy')) out.push('maxmemory-policy', this.policy)
          return bulks(out)
        }
        if (sub === 'set') {
          if (a.length !== 3) fail(E.arity('config|set'))
          const key = a[1]!.toLowerCase()
          if (key === 'maxmemory') {
            const n = parseMemory(a[2]!)
            if (n === null)
              fail(`ERR CONFIG SET failed (possibly related to argument 'maxmemory') - argument must be a memory value`)
            this.maxmemory = n!
          } else if (key === 'maxmemory-policy') {
            const p = a[2]!.toLowerCase() as EvictionPolicy
            if (!POLICIES.includes(p))
              fail(
                `ERR CONFIG SET failed (possibly related to argument 'maxmemory-policy') - argument(s) must be one of the following: ${POLICIES.join(', ')}`,
              )
            this.policy = p
          } else fail(`ERR Unknown option or number of arguments for CONFIG SET - '${a[1]}'`)
          this.dirty = true
          return ok
        }
        return err(`ERR unknown subcommand '${a[0]}'. Try CONFIG HELP.`)
      }

      // ---- keys ----
      case 'del':
      case 'unlink':
        return int(a.filter((k) => this.del(k)).length)
      case 'exists':
        return int(a.filter((k) => this.alive(k)).length)
      case 'type':
        return { t: 'status', v: this.typeOf(a[0]!) }
      case 'keys': {
        const re = globToRegExp(a[0]!)
        return bulks(this.keys().filter((k) => re.test(k)))
      }
      case 'randomkey': {
        const ks = this.keys()
        return ks.length ? bulk(ks[0]!) : nil
      }
      case 'scan':
        return this.scan(a)
      case 'rename':
      case 'renamenx': {
        const e = this.alive(a[0]!)
        if (!e) fail(E.noKey)
        if (name === 'renamenx' && this.alive(a[1]!)) return int(0)
        if (a[0] === a[1]) return name === 'rename' ? ok : int(0)
        this.data.delete(a[0]!)
        this.data.set(a[1]!, e!)
        this.touch(a[0]!)
        this.touch(a[1]!)
        return name === 'rename' ? ok : int(1)
      }
      case 'copy': {
        const e = this.alive(a[0]!)
        const replace = a.slice(2).some((x) => x.toLowerCase() === 'replace')
        if (!e || (this.alive(a[1]!) && !replace)) return int(0)
        this.data.set(a[1]!, { value: decodeValue(encodeValue(e.value))!, expireAt: e.expireAt, used: ++this.tick })
        this.touch(a[1]!)
        return int(1)
      }
      case 'expire':
      case 'pexpire':
      case 'expireat':
      case 'pexpireat': {
        const e = this.alive(a[0]!)
        const n = parseInt64(a[1]!)
        const flag = a[2]?.toLowerCase()
        if (flag && !['nx', 'xx', 'gt', 'lt'].includes(flag)) fail(`ERR Unsupported option ${a[2]}`)
        if (!e) return int(0)
        const at =
          name === 'expire' ? now + n * 1000 : name === 'pexpire' ? now + n : name === 'expireat' ? n * 1000 : n
        const cur = e.expireAt
        if (flag === 'nx' && cur !== undefined) return int(0)
        if (flag === 'xx' && cur === undefined) return int(0)
        if (flag === 'gt' && (cur === undefined || at <= cur)) return int(0)
        if (flag === 'lt' && cur !== undefined && at >= cur) return int(0)
        if (at <= now) {
          this.data.delete(a[0]!)
          this.touch(a[0]!)
          return int(1)
        }
        e.expireAt = at
        this.touch(a[0]!)
        return int(1)
      }
      case 'ttl':
        return int(this.ttlOf(a[0]!))
      case 'pttl': {
        const e = this.alive(a[0]!)
        if (!e) return int(-2)
        return int(e.expireAt === undefined ? -1 : Math.max(0, e.expireAt - now))
      }
      case 'expiretime': {
        const e = this.alive(a[0]!)
        if (!e) return int(-2)
        return int(e.expireAt === undefined ? -1 : Math.floor(e.expireAt / 1000))
      }
      case 'persist': {
        const e = this.alive(a[0]!)
        if (!e || e.expireAt === undefined) return int(0)
        e.expireAt = undefined
        this.touch(a[0]!)
        return int(1)
      }

      // ---- strings ----
      case 'get': {
        const v = this.get(a[0]!, 'string')
        return v ? bulk(v.v) : nil
      }
      case 'getdel': {
        const v = this.get(a[0]!, 'string')
        if (!v) return nil
        this.del(a[0]!)
        return bulk(v.v)
      }
      case 'set':
        return this.set(a, now)
      case 'setnx':
        if (this.alive(a[0]!)) return int(0)
        this.putString(a[0]!, a[1]!)
        return int(1)
      case 'setex':
      case 'psetex': {
        const n = parseInt64(a[1]!)
        if (n <= 0) fail(`ERR invalid expire time in '${name}' command`)
        this.putString(a[0]!, a[2]!, now + (name === 'setex' ? n * 1000 : n))
        return ok
      }
      case 'getset': {
        const v = this.get(a[0]!, 'string')
        this.putString(a[0]!, a[1]!)
        return v ? bulk(v.v) : nil
      }
      case 'mset':
      case 'msetnx': {
        if (a.length % 2) fail(E.arity(name))
        if (name === 'msetnx' && a.some((k, i) => i % 2 === 0 && this.alive(k))) return int(0)
        for (let i = 0; i < a.length; i += 2) this.putString(a[i]!, a[i + 1]!)
        return name === 'mset' ? ok : int(1)
      }
      case 'mget':
        return arr(
          a.map((k) => {
            const e = this.alive(k)
            return e?.value.type === 'string' ? bulk(e.value.v) : nil
          }),
        )
      case 'append': {
        const v = this.get(a[0]!, 'string')
        const next = (v?.v ?? '') + a[1]!
        this.putString(a[0]!, next, this.alive(a[0]!)?.expireAt)
        return int(new TextEncoder().encode(next).length)
      }
      case 'strlen': {
        const v = this.get(a[0]!, 'string')
        return int(v ? new TextEncoder().encode(v.v).length : 0)
      }
      case 'getrange': {
        const v = this.get(a[0]!, 'string')?.v ?? ''
        const [s, e] = range(parseInt64(a[1]!), parseInt64(a[2]!), v.length)
        return bulk(s > e ? '' : v.slice(s, e + 1))
      }
      case 'incr':
      case 'decr':
      case 'incrby':
      case 'decrby': {
        const by = name === 'incr' ? 1 : name === 'decr' ? -1 : (name === 'incrby' ? 1 : -1) * parseInt64(a[1]!)
        const v = this.get(a[0]!, 'string')
        const cur = v ? parseInt64(v.v) : 0
        const next = cur + by
        if (!Number.isSafeInteger(next)) fail('ERR increment or decrement would overflow')
        this.putString(a[0]!, String(next), this.alive(a[0]!)?.expireAt)
        return int(next)
      }
      case 'incrbyfloat': {
        const v = this.get(a[0]!, 'string')
        const cur = v ? parseFloatArg(v.v) : 0
        const next = cur + parseFloatArg(a[1]!)
        if (!Number.isFinite(next)) fail('ERR increment would produce NaN or Infinity')
        const s = formatFloat(next)
        this.putString(a[0]!, s, this.alive(a[0]!)?.expireAt)
        return bulk(s)
      }

      // ---- lists ----
      case 'lpush':
      case 'rpush':
      case 'lpushx':
      case 'rpushx': {
        if (name.endsWith('x') && !this.alive(a[0]!)) {
          this.get(a[0]!, 'list')
          return int(0)
        }
        const l = this.getOrCreate(a[0]!, 'list', () => [])
        for (const x of a.slice(1)) {
          if (name.startsWith('l')) l.v.unshift(x)
          else l.v.push(x)
        }
        this.touch(a[0]!)
        return int(l.v.length)
      }
      case 'lpop':
      case 'rpop': {
        const l = this.get(a[0]!, 'list')
        const count = a[1] === undefined ? null : parseInt64(a[1])
        if (count !== null && count < 0) fail('ERR value is out of range, must be positive')
        if (!l) return count === null ? nil : { t: 'nil' }
        const n = count ?? 1
        const out = name === 'lpop' ? l.v.splice(0, n) : l.v.splice(Math.max(0, l.v.length - n)).reverse()
        this.dropIfEmpty(a[0]!)
        this.touch(a[0]!)
        return count === null ? bulk(out[0]!) : bulks(out)
      }
      case 'llen':
        return int(this.get(a[0]!, 'list')?.v.length ?? 0)
      case 'lrange': {
        const l = this.get(a[0]!, 'list')?.v ?? []
        const [s, e] = range(parseInt64(a[1]!), parseInt64(a[2]!), l.length)
        return bulks(s > e ? [] : l.slice(s, e + 1))
      }
      case 'lindex': {
        const l = this.get(a[0]!, 'list')?.v ?? []
        let i = parseInt64(a[1]!)
        if (i < 0) i += l.length
        return i >= 0 && i < l.length ? bulk(l[i]!) : nil
      }
      case 'lset': {
        const l = this.get(a[0]!, 'list')
        if (!l) fail(E.noKey)
        let i = parseInt64(a[1]!)
        if (i < 0) i += l!.v.length
        if (i < 0 || i >= l!.v.length) fail('ERR index out of range')
        l!.v[i] = a[2]!
        this.touch(a[0]!)
        return ok
      }
      case 'lrem': {
        const l = this.get(a[0]!, 'list')
        const count = parseInt64(a[1]!)
        if (!l) return int(0)
        let removed = 0
        const idx = l.v.map((x, i) => (x === a[2] ? i : -1)).filter((i) => i >= 0)
        const pick = count > 0 ? idx.slice(0, count) : count < 0 ? idx.slice(count) : idx
        for (const i of [...pick].reverse()) {
          l.v.splice(i, 1)
          removed += 1
        }
        this.dropIfEmpty(a[0]!)
        if (removed) this.touch(a[0]!)
        return int(removed)
      }
      case 'ltrim': {
        const l = this.get(a[0]!, 'list')
        if (!l) return ok
        const [s, e] = range(parseInt64(a[1]!), parseInt64(a[2]!), l.v.length)
        l.v = s > e ? [] : l.v.slice(s, e + 1)
        this.dropIfEmpty(a[0]!)
        this.touch(a[0]!)
        return ok
      }
      case 'linsert': {
        const where = a[1]!.toLowerCase()
        if (where !== 'before' && where !== 'after') fail(E.syntax)
        const l = this.get(a[0]!, 'list')
        if (!l) return int(0)
        const i = l.v.indexOf(a[2]!)
        if (i < 0) return int(-1)
        l.v.splice(where === 'before' ? i : i + 1, 0, a[3]!)
        this.touch(a[0]!)
        return int(l.v.length)
      }

      // ---- hashes ----
      case 'hset':
      case 'hmset': {
        if (a.length % 2 === 0) fail(E.arity(name))
        const h = this.getOrCreate(a[0]!, 'hash', () => new Map())
        let added = 0
        for (let i = 1; i < a.length; i += 2) {
          if (!h.v.has(a[i]!)) added += 1
          h.v.set(a[i]!, a[i + 1]!)
        }
        this.touch(a[0]!)
        return name === 'hset' ? int(added) : ok
      }
      case 'hsetnx': {
        const h = this.getOrCreate(a[0]!, 'hash', () => new Map())
        if (h.v.has(a[1]!)) return int(0)
        h.v.set(a[1]!, a[2]!)
        this.touch(a[0]!)
        return int(1)
      }
      case 'hget': {
        const x = this.get(a[0]!, 'hash')?.v.get(a[1]!)
        return x === undefined ? nil : bulk(x)
      }
      case 'hmget': {
        const h = this.get(a[0]!, 'hash')
        return arr(a.slice(1).map((f) => (h?.v.has(f) ? bulk(h.v.get(f)!) : nil)))
      }
      case 'hgetall':
        return bulks([...(this.get(a[0]!, 'hash')?.v ?? [])].flat())
      case 'hkeys':
        return bulks([...(this.get(a[0]!, 'hash')?.v.keys() ?? [])])
      case 'hvals':
        return bulks([...(this.get(a[0]!, 'hash')?.v.values() ?? [])])
      case 'hlen':
        return int(this.get(a[0]!, 'hash')?.v.size ?? 0)
      case 'hexists':
        return int(this.get(a[0]!, 'hash')?.v.has(a[1]!) ? 1 : 0)
      case 'hstrlen':
        return int(new TextEncoder().encode(this.get(a[0]!, 'hash')?.v.get(a[1]!) ?? '').length)
      case 'hdel': {
        const h = this.get(a[0]!, 'hash')
        if (!h) return int(0)
        const n = a.slice(1).filter((f) => h.v.delete(f)).length
        this.dropIfEmpty(a[0]!)
        if (n) this.touch(a[0]!)
        return int(n)
      }
      case 'hincrby':
      case 'hincrbyfloat': {
        const h = this.getOrCreate(a[0]!, 'hash', () => new Map())
        const cur = h.v.get(a[1]!)
        if (name === 'hincrby') {
          if (cur !== undefined && !/^-?\d+$/.test(cur)) fail('ERR hash value is not an integer')
          const next = Number(cur ?? 0) + parseInt64(a[2]!)
          h.v.set(a[1]!, String(next))
          this.touch(a[0]!)
          return int(next)
        }
        const base = cur === undefined ? 0 : Number(cur)
        if (cur !== undefined && Number.isNaN(base)) fail('ERR hash value is not a float')
        const s = formatFloat(base + parseFloatArg(a[2]!))
        h.v.set(a[1]!, s)
        this.touch(a[0]!)
        return bulk(s)
      }

      // ---- sets ----
      case 'sadd': {
        const s = this.getOrCreate(a[0]!, 'set', () => new Set())
        const n = a.slice(1).filter((m) => !s.v.has(m) && s.v.add(m)).length
        this.touch(a[0]!)
        return int(n)
      }
      case 'srem': {
        const s = this.get(a[0]!, 'set')
        if (!s) return int(0)
        const n = a.slice(1).filter((m) => s.v.delete(m)).length
        this.dropIfEmpty(a[0]!)
        if (n) this.touch(a[0]!)
        return int(n)
      }
      case 'smembers':
        return bulks([...(this.get(a[0]!, 'set')?.v ?? [])].sort())
      case 'sismember':
        return int(this.get(a[0]!, 'set')?.v.has(a[1]!) ? 1 : 0)
      case 'smismember': {
        const s = this.get(a[0]!, 'set')
        return arr(a.slice(1).map((m) => int(s?.v.has(m) ? 1 : 0)))
      }
      case 'scard':
        return int(this.get(a[0]!, 'set')?.v.size ?? 0)
      case 'srandmember':
      case 'spop': {
        const s = this.get(a[0]!, 'set')
        const count = a[1] === undefined ? null : parseInt64(a[1])
        const members = [...(s?.v ?? [])].sort()
        const picked = members.slice(0, count === null ? 1 : Math.abs(count))
        if (name === 'spop' && s) {
          for (const m of picked) s.v.delete(m)
          this.dropIfEmpty(a[0]!)
          if (picked.length) this.touch(a[0]!)
        }
        if (count === null) return picked.length ? bulk(picked[0]!) : nil
        return bulks(picked)
      }
      case 'smove': {
        const src = this.get(a[0]!, 'set')
        this.get(a[1]!, 'set')
        if (!src?.v.has(a[2]!)) return int(0)
        src.v.delete(a[2]!)
        this.dropIfEmpty(a[0]!)
        this.getOrCreate(a[1]!, 'set', () => new Set()).v.add(a[2]!)
        this.touch(a[0]!)
        this.touch(a[1]!)
        return int(1)
      }
      case 'sinter':
      case 'sunion':
      case 'sdiff':
        return bulks([...this.setOp(name, a)].sort())
      case 'sinterstore':
      case 'sunionstore':
      case 'sdiffstore': {
        const out = this.setOp(name.replace('store', ''), a.slice(1))
        this.del(a[0]!)
        if (out.size) this.data.set(a[0]!, { value: { type: 'set', v: out }, used: ++this.tick })
        this.touch(a[0]!)
        return int(out.size)
      }

      // ---- sorted sets ----
      case 'zadd':
        return this.zadd(a)
      case 'zunionstore':
      case 'zinterstore': {
        const out = this.zsetOp(name, a)
        this.del(a[0]!)
        if (out.size) this.data.set(a[0]!, { value: { type: 'zset', v: out }, used: ++this.tick })
        this.touch(a[0]!)
        return int(out.size)
      }
      case 'zincrby': {
        const z = this.getOrCreate(a[0]!, 'zset', () => new Map())
        const next = (z.v.get(a[2]!) ?? 0) + parseFloatArg(a[1]!)
        if (Number.isNaN(next)) fail('ERR resulting score is not a number (NaN)')
        z.v.set(a[2]!, next)
        this.touch(a[0]!)
        return bulk(formatFloat(next))
      }
      case 'zscore': {
        const s = this.get(a[0]!, 'zset')?.v.get(a[1]!)
        return s === undefined ? nil : bulk(formatFloat(s))
      }
      case 'zmscore': {
        const z = this.get(a[0]!, 'zset')
        return arr(a.slice(1).map((m) => (z?.v.has(m) ? bulk(formatFloat(z.v.get(m)!)) : nil)))
      }
      case 'zcard':
        return int(this.get(a[0]!, 'zset')?.v.size ?? 0)
      case 'zrank':
      case 'zrevrank': {
        const z = this.get(a[0]!, 'zset')
        const order = sortedZ(z?.v)
        if (name === 'zrevrank') order.reverse()
        const i = order.findIndex(([m]) => m === a[1])
        return i < 0 ? nil : int(i)
      }
      case 'zrange':
      case 'zrevrange':
        return this.zrange(name, a)
      case 'zrangebyscore':
      case 'zrevrangebyscore': {
        const rev = name === 'zrevrangebyscore'
        return this.zrange('zrange', [a[0]!, a[1]!, a[2]!, 'BYSCORE', ...(rev ? ['REV'] : []), ...a.slice(3)])
      }
      case 'zcount': {
        const lo = scoreBound(a[1]!)
        const hi = scoreBound(a[2]!)
        return int(sortedZ(this.get(a[0]!, 'zset')?.v).filter(([, s]) => inBound(s, lo, hi)).length)
      }
      case 'zrem': {
        const z = this.get(a[0]!, 'zset')
        if (!z) return int(0)
        const n = a.slice(1).filter((m) => z.v.delete(m)).length
        this.dropIfEmpty(a[0]!)
        if (n) this.touch(a[0]!)
        return int(n)
      }
      case 'zremrangebyscore':
      case 'zremrangebyrank': {
        const z = this.get(a[0]!, 'zset')
        if (!z) return int(0)
        const order = sortedZ(z.v)
        let gone: [string, number][]
        if (name === 'zremrangebyscore') {
          const lo = scoreBound(a[1]!)
          const hi = scoreBound(a[2]!)
          gone = order.filter(([, s]) => inBound(s, lo, hi))
        } else {
          const [s, e] = range(parseInt64(a[1]!), parseInt64(a[2]!), order.length)
          gone = s > e ? [] : order.slice(s, e + 1)
        }
        for (const [m] of gone) z.v.delete(m)
        this.dropIfEmpty(a[0]!)
        if (gone.length) this.touch(a[0]!)
        return int(gone.length)
      }

      // ---- streams ----
      case 'xadd':
        return this.xadd(a, now)
      case 'xlen':
        return int(this.get(a[0]!, 'stream')?.v.entries.length ?? 0)
      case 'xrange':
      case 'xrevrange': {
        const st = this.get(a[0]!, 'stream')
        let [lo, hi] = [a[1]!, a[2]!]
        if (name === 'xrevrange') [lo, hi] = [hi, lo]
        let count = Infinity
        if (a[3] !== undefined) {
          if (a[3].toLowerCase() !== 'count' || a[4] === undefined) fail(E.syntax)
          count = parseInt64(a[4]!)
        }
        const from = lo === '-' ? [0, 0] : parseId(lo, 0)
        const to = hi === '+' ? [Infinity, Infinity] : parseId(hi, Infinity)
        let list = (st?.v.entries ?? []).filter(
          (e) => cmpId(parseId(e.id, 0), from) >= 0 && cmpId(parseId(e.id, 0), to) <= 0,
        )
        if (name === 'xrevrange') list = [...list].reverse()
        return arr(list.slice(0, count).map(entryReply))
      }
      case 'xread':
        return this.xread(a)
      case 'xgroup':
        return this.xgroup(a, now)
      case 'xreadgroup':
        return this.xreadgroup(a, now)
      case 'xack': {
        const g = this.group(a[0]!, a[1]!, 'XACK')
        if (!g) return int(0)
        const ids = new Set(a.slice(2).map((id) => idText(parseId(id, 0))))
        const before = g.pel.length
        g.pel = g.pel.filter((p) => !ids.has(p.id))
        const n = before - g.pel.length
        if (n) this.touch(a[0]!)
        return int(n)
      }
      case 'xpending':
        return this.xpending(a, now)
      case 'xclaim':
        return this.xclaim(a, now)
      case 'xinfo':
        return this.xinfo(a, now)

      // ---- walking a collection, popping and moving ----
      case 'hscan': {
        const h = this.get(a[0]!, 'hash')
        const novalues = a.some((x, i) => i > 1 && x.toLowerCase() === 'novalues')
        const rest = a.filter((x, i) => !(i > 1 && x.toLowerCase() === 'novalues'))
        return scanItems(
          [...(h?.v ?? [])].map(([f, v]) => (novalues ? [f] : [f, v])),
          rest,
        )
      }
      case 'sscan':
        return scanItems(
          [...(this.get(a[0]!, 'set')?.v ?? [])].sort().map((m) => [m]),
          a,
        )
      case 'zscan':
        return scanItems(
          sortedZ(this.get(a[0]!, 'zset')?.v).map(([m, sc]) => [m, formatFloat(sc)]),
          a,
        )
      case 'zpopmin':
      case 'zpopmax': {
        const z = this.get(a[0]!, 'zset')
        const count = a[1] === undefined ? 1 : parseInt64(a[1])
        if (count < 0) fail('ERR value is out of range, must be positive')
        if (!z) return arr([])
        const order = sortedZ(z.v)
        if (name === 'zpopmax') order.reverse()
        const picked = order.slice(0, count)
        for (const [m] of picked) z.v.delete(m)
        this.dropIfEmpty(a[0]!)
        if (picked.length) this.touch(a[0]!)
        return bulks(picked.flatMap(([m, sc]) => [m, formatFloat(sc)]))
      }
      case 'lmove':
      case 'rpoplpush': {
        const [from, to] = name === 'lmove' ? [a[2]!.toLowerCase(), a[3]!.toLowerCase()] : ['right', 'left']
        if (![from, to].every((w) => w === 'left' || w === 'right')) fail(E.syntax)
        const src = this.get(a[0]!, 'list')
        this.get(a[1]!, 'list') // WRONGTYPE before anything moves
        if (!src) return nil
        const x = from === 'left' ? src.v.shift()! : src.v.pop()!
        this.dropIfEmpty(a[0]!)
        const dst = this.getOrCreate(a[1]!, 'list', () => [])
        if (to === 'left') dst.v.unshift(x)
        else dst.v.push(x)
        this.touch(a[0]!)
        this.touch(a[1]!)
        return bulk(x)
      }
      case 'lpos':
        return this.lpos(a)
      case 'getex': {
        const v = this.get(a[0]!, 'string')
        const o = a[1]?.toLowerCase()
        let at: number | undefined | null = null // null: leave the TTL alone
        if (o === 'persist') {
          if (a.length !== 2) fail(E.syntax)
          at = undefined
        } else if (o && ['ex', 'px', 'exat', 'pxat'].includes(o)) {
          if (a.length !== 3) fail(E.syntax)
          const n = parseInt64(a[2]!)
          if (n <= 0) fail(`ERR invalid expire time in 'getex' command`)
          at = o === 'ex' ? now + n * 1000 : o === 'px' ? now + n : o === 'exat' ? n * 1000 : n
        } else if (o) fail(E.syntax)
        if (!v) return nil
        if (at !== null) {
          const e = this.data.get(a[0]!)!
          if (at !== undefined && at <= now) this.del(a[0]!)
          else {
            e.expireAt = at
            this.touch(a[0]!)
          }
        }
        return bulk(v.v)
      }
      case 'xdel': {
        const st = this.get(a[0]!, 'stream')
        if (!st) return int(0)
        const before = st.v.entries.length
        st.v.entries = st.v.entries.filter((e) => !a.slice(1).includes(e.id))
        const n = before - st.v.entries.length
        if (n) this.touch(a[0]!)
        return int(n)
      }
      case 'xtrim': {
        const st = this.get(a[0]!, 'stream')
        const rest = a.slice(1).filter((x) => x !== '~' && x !== '=')
        if (rest[0]?.toLowerCase() !== 'maxlen' || rest[1] === undefined) fail(E.syntax)
        if (!st) return int(0)
        const max = parseInt64(rest[1]!)
        const n = Math.max(0, st.v.entries.length - max)
        st.v.entries = st.v.entries.slice(n)
        if (n) this.touch(a[0]!)
        return int(n)
      }
    }
    return unknown([name, ...a])
  }

  private putString(key: string, v: string, expireAt?: number) {
    this.data.set(key, { value: { type: 'string', v }, expireAt, used: ++this.tick })
    this.touch(key)
  }

  private set(a: string[], now: number): Reply {
    const [key, value] = [a[0]!, a[1]!]
    let nx = false
    let xx = false
    let get = false
    let keepTtl = false
    let expireAt: number | undefined
    for (let i = 2; i < a.length; i++) {
      const o = a[i]!.toLowerCase()
      if (o === 'nx') nx = true
      else if (o === 'xx') xx = true
      else if (o === 'get') get = true
      else if (o === 'keepttl') keepTtl = true
      else if (['ex', 'px', 'exat', 'pxat'].includes(o)) {
        if (expireAt !== undefined || a[i + 1] === undefined) fail(E.syntax)
        const n = parseInt64(a[++i]!)
        if (n <= 0) fail(`ERR invalid expire time in 'set' command`)
        expireAt = o === 'ex' ? now + n * 1000 : o === 'px' ? now + n : o === 'exat' ? n * 1000 : n
      } else fail(E.syntax)
    }
    if ((nx && xx) || (keepTtl && expireAt !== undefined)) fail(E.syntax)
    const cur = this.alive(key)
    if (get && cur && cur.value.type !== 'string') fail(E.wrongType)
    const old: Reply = cur?.value.type === 'string' ? bulk(cur.value.v) : nil
    if ((nx && cur) || (xx && !cur)) return get ? old : nil
    this.putString(key, value, keepTtl ? cur?.expireAt : expireAt)
    return get ? old : ok
  }

  private scan(a: string[]): Reply {
    const cursor = parseInt64(a[0]!)
    let match: RegExp | null = null
    let count = 10
    let type: string | null = null
    for (let i = 1; i < a.length; i += 2) {
      const o = a[i]!.toLowerCase()
      const v = a[i + 1]
      if (v === undefined) fail(E.syntax)
      if (o === 'match') match = globToRegExp(v!)
      else if (o === 'count') {
        count = parseInt64(v!)
        if (count < 1) fail(E.syntax)
      } else if (o === 'type') type = v!.toLowerCase()
      else fail(E.syntax)
    }
    const all = this.keys()
    const page = all.slice(cursor, cursor + count)
    const next = cursor + count >= all.length ? 0 : cursor + count
    const keys = page.filter((k) => (!match || match.test(k)) && (!type || this.typeOf(k) === type))
    return arr([bulk(String(next)), bulks(keys)])
  }

  private setOp(op: string, keys: string[]): Set<string> {
    const sets = keys.map((k) => this.get(k, 'set')?.v ?? new Set<string>())
    const [first, ...rest] = sets
    if (op === 'sunion') return new Set(sets.flatMap((s) => [...s]))
    if (op === 'sinter') return new Set([...first!].filter((m) => rest.every((s) => s.has(m))))
    return new Set([...first!].filter((m) => !rest.some((s) => s.has(m))))
  }

  private zadd(a: string[]): Reply {
    const key = a[0]!
    const flags = new Set<string>()
    let i = 1
    while (i < a.length && ['nx', 'xx', 'gt', 'lt', 'ch', 'incr'].includes(a[i]!.toLowerCase()))
      flags.add(a[i++]!.toLowerCase())
    const pairs = a.slice(i)
    if (!pairs.length || pairs.length % 2) fail(E.syntax)
    if (flags.has('nx') && (flags.has('xx') || flags.has('gt') || flags.has('lt')))
      fail('ERR XX and NX options at the same time are not compatible')
    if (flags.has('gt') && flags.has('lt')) fail('ERR GT, LT, and/or NX options at the same time are not compatible')
    if (flags.has('incr') && pairs.length !== 2) fail('ERR INCR option supports a single increment-element pair')
    const scores = pairs.filter((_, j) => j % 2 === 0).map(parseFloatArg)
    const z = this.getOrCreate(key, 'zset', () => new Map())
    let added = 0
    let changed = 0
    let incrResult: Reply = nil
    scores.forEach((score, j) => {
      const m = pairs[j * 2 + 1]!
      const cur = z.v.get(m)
      if (flags.has('nx') && cur !== undefined) return
      if (flags.has('xx') && cur === undefined) return
      const next = flags.has('incr') ? (cur ?? 0) + score : score
      if (cur !== undefined && flags.has('gt') && next <= cur) return
      if (cur !== undefined && flags.has('lt') && next >= cur) return
      if (cur === undefined) added += 1
      else if (cur !== next) changed += 1
      z.v.set(m, next)
      incrResult = bulk(formatFloat(next))
    })
    this.dropIfEmpty(key)
    if (added || changed) this.touch(key)
    if (flags.has('incr')) return incrResult
    return int(flags.has('ch') ? added + changed : added)
  }

  private zrange(name: string, a: string[]): Reply {
    const z = this.get(a[0]!, 'zset')
    let order = sortedZ(z?.v)
    let byScore = false
    let rev = name === 'zrevrange'
    let withScores = false
    let limit: [number, number] | null = null
    for (let i = 3; i < a.length; i++) {
      const o = a[i]!.toLowerCase()
      if (o === 'withscores') withScores = true
      else if (o === 'rev') rev = true
      else if (o === 'byscore') byScore = true
      else if (o === 'limit') {
        if (a[i + 2] === undefined) fail(E.syntax)
        limit = [parseInt64(a[++i]!), parseInt64(a[++i]!)]
      } else fail(E.syntax)
    }
    if (limit && !byScore) fail('ERR syntax error, LIMIT is only supported in combination with either BYSCORE or BYLEX')
    let picked: [string, number][]
    if (byScore) {
      // With REV the bounds come high first: ZRANGE key 100 0 BYSCORE REV.
      const [lo, hi] = rev ? [scoreBound(a[2]!), scoreBound(a[1]!)] : [scoreBound(a[1]!), scoreBound(a[2]!)]
      picked = order.filter(([, s]) => inBound(s, lo, hi))
      if (rev) picked.reverse()
      if (limit) picked = picked.slice(limit[0], limit[1] < 0 ? undefined : limit[0] + limit[1])
    } else {
      if (rev) order = order.reverse()
      const [s, e] = range(parseInt64(a[1]!), parseInt64(a[2]!), order.length)
      picked = s > e ? [] : order.slice(s, e + 1)
    }
    return bulks(withScores ? picked.flatMap(([m, s]) => [m, formatFloat(s)]) : picked.map(([m]) => m))
  }

  private xadd(a: string[], now: number): Reply {
    const key = a[0]!
    let i = 1
    let maxlen: number | null = null
    let nomkstream = false
    for (;;) {
      const o = a[i]?.toLowerCase()
      if (o === 'nomkstream') {
        nomkstream = true
        i += 1
      } else if (o === 'maxlen') {
        i += 1
        if (a[i] === '~' || a[i] === '=') i += 1
        maxlen = parseInt64(a[i++] ?? fail(E.syntax))
      } else break
    }
    const id = a[i++]
    const fields = a.slice(i)
    if (id === undefined || !fields.length || fields.length % 2) fail(E.arity('xadd'))
    if (nomkstream && !this.alive(key)) return nil
    const st = this.getOrCreate(key, 'stream', () => ({ last: '0-0', entries: [] }))
    const last = parseId(st.v.last, 0)
    let next: [number, number]
    if (id === '*') {
      next = now > last[0] ? [now, 0] : [last[0], last[1] + 1]
    } else if (/^\d+-\*$/.test(id!)) {
      const ms = Number(id!.split('-')[0])
      next = ms === last[0] ? [ms, last[1] + 1] : [ms, 0]
    } else {
      if (!/^\d+(-\d+)?$/.test(id!)) fail('ERR Invalid stream ID specified as stream command argument')
      next = parseId(id!, 0) as [number, number]
    }
    if (next[0] === 0 && next[1] === 0) fail('ERR The ID specified in XADD must be greater than 0-0')
    if (cmpId(next, last) <= 0) fail('ERR The ID specified in XADD is equal or smaller than the target stream top item')
    const sid = `${next[0]}-${next[1]}`
    st.v.last = sid
    st.v.entries.push({ id: sid, fields })
    if (maxlen !== null && st.v.entries.length > maxlen) st.v.entries = st.v.entries.slice(st.v.entries.length - maxlen)
    this.touch(key)
    return bulk(sid)
  }

  private xread(a: string[]): Reply {
    let i = 0
    let count = Infinity
    while (i < a.length && a[i]!.toLowerCase() !== 'streams') {
      const o = a[i]!.toLowerCase()
      if (o === 'count') count = parseInt64(a[++i] ?? fail(E.syntax))
      else if (o === 'block') {
        i += 1 // nothing waits here: answers right away
      } else fail(E.syntax)
      i += 1
    }
    const rest = a.slice(i + 1)
    if (i >= a.length || !rest.length || rest.length % 2)
      fail("ERR Unbalanced 'xread' list of streams: for each stream key an ID or '$' must be specified.")
    const half = rest.length / 2
    const out: Reply[] = []
    for (let j = 0; j < half; j++) {
      const key = rest[j]!
      const st = this.get(key, 'stream')
      if (!st) continue
      const from = rest[half + j] === '$' ? parseId(st.v.last, 0) : parseId(rest[half + j]!, 0)
      const list = st.v.entries.filter((e) => cmpId(parseId(e.id, 0), from) > 0).slice(0, count)
      if (list.length) out.push(arr([bulk(key), arr(list.map(entryReply))]))
    }
    return out.length ? arr(out) : nilArray
  }

  /** LPOS key element [RANK r] [COUNT n] [MAXLEN m] */
  private lpos(a: string[]): Reply {
    let rank = 1
    let count: number | null = null
    let maxlen = 0
    for (let i = 2; i < a.length; i += 2) {
      const o = a[i]!.toLowerCase()
      const v = a[i + 1]
      if (v === undefined) fail(E.syntax)
      const n = parseInt64(v!)
      if (o === 'rank') {
        if (n === 0)
          fail(
            "ERR RANK can't be zero: use 1 to start from the first match, 2 from the second ... or use negative to start from the end of the list",
          )
        rank = n
      } else if (o === 'count') {
        if (n < 0) fail("ERR COUNT can't be negative")
        count = n
      } else if (o === 'maxlen') {
        if (n < 0) fail("ERR MAXLEN can't be negative")
        maxlen = n
      } else fail(E.syntax)
    }
    const l = this.get(a[0]!, 'list')?.v ?? []
    const order = rank > 0 ? l.map((_, i) => i) : l.map((_, i) => l.length - 1 - i)
    const look = maxlen ? order.slice(0, maxlen) : order
    let skip = Math.abs(rank) - 1
    const hits: number[] = []
    for (const i of look) {
      if (l[i] !== a[1]) continue
      if (skip > 0) {
        skip -= 1
        continue
      }
      hits.push(i)
      if (count === null || (count > 0 && hits.length >= count)) break
    }
    if (count === null) return hits.length ? int(hits[0]!) : nil
    return arr(hits.map(int))
  }

  /** The stream and its group; NOGROUP when either is missing (null for XACK-like quiet misses). */
  private group(key: string, name: string, cmd: string): StreamGroup | null {
    const st = this.get(key, 'stream')
    const g = st?.v.groups?.find((x) => x.name === name)
    if (g) return g
    if (cmd === 'XACK') return null
    if (cmd === 'XREADGROUP')
      return fail(`NOGROUP No such key '${key}' or consumer group '${name}' in XREADGROUP with GROUP option`)
    return fail(`NOGROUP No such key '${key}' or consumer group '${name}'`)
  }

  private consumer(g: StreamGroup, name: string, now: number): boolean {
    const c = g.consumers.find((x) => x.name === name)
    if (c) {
      c.seen = now
      return false
    }
    g.consumers.push({ name, seen: now })
    return true
  }

  private xgroup(a: string[], now: number): Reply {
    const sub = a[0]!.toLowerCase()
    const key = a[1]
    const need: Record<string, number> = { create: 4, destroy: 3, createconsumer: 4, delconsumer: 4, setid: 4 }
    if (!(sub in need)) return err(`ERR unknown subcommand '${a[0]}'. Try XGROUP HELP.`)
    if (a.length < need[sub]!) fail(E.arity(`xgroup|${sub}`))
    if (sub === 'create') {
      const mk = a.slice(4).some((x) => x.toLowerCase() === 'mkstream')
      if (!this.alive(key!)) {
        if (!mk)
          fail(
            'ERR The XGROUP subcommand requires the key to exist. Note that for CREATE you may want to use the MKSTREAM option to create an empty stream automatically.',
          )
        this.getOrCreate(key!, 'stream', () => ({ last: '0-0', entries: [] }))
      }
      const st = this.get(key!, 'stream')!
      st.v.groups ??= []
      if (st.v.groups.some((g) => g.name === a[2])) fail('BUSYGROUP Consumer Group name already exists')
      const from = a[3] === '$' ? st.v.last : idText(parseId(a[3]!, 0))
      st.v.groups.push({ name: a[2]!, last: from, consumers: [], pel: [] })
      this.touch(key!)
      return ok
    }
    const st = this.get(key!, 'stream')
    if (!st)
      fail(
        'ERR The XGROUP subcommand requires the key to exist. Note that for CREATE you may want to use the MKSTREAM option to create an empty stream automatically.',
      )
    if (sub === 'destroy') {
      const before = st!.v.groups?.length ?? 0
      st!.v.groups = (st!.v.groups ?? []).filter((g) => g.name !== a[2])
      const n = before - st!.v.groups.length
      if (n) this.touch(key!)
      return int(n)
    }
    const g = st!.v.groups?.find((x) => x.name === a[2])
    if (!g) return fail(`NOGROUP No such consumer group '${a[2]}' for key name '${key}'`)
    this.touch(key!)
    if (sub === 'setid') {
      g.last = a[3] === '$' ? st!.v.last : idText(parseId(a[3]!, 0))
      return ok
    }
    if (sub === 'createconsumer') return int(this.consumer(g, a[3]!, now) ? 1 : 0)
    // delconsumer: its pending entries go with it; the reply is how many.
    const pending = g.pel.filter((p) => p.consumer === a[3]).length
    g.pel = g.pel.filter((p) => p.consumer !== a[3])
    g.consumers = g.consumers.filter((c) => c.name !== a[3])
    return int(pending)
  }

  private xreadgroup(a: string[], now: number): Reply {
    if (a[0]!.toLowerCase() !== 'group' || a.length < 3) fail(E.syntax)
    const [gname, cname] = [a[1]!, a[2]!]
    let i = 3
    let count = Infinity
    let noack = false
    while (i < a.length && a[i]!.toLowerCase() !== 'streams') {
      const o = a[i]!.toLowerCase()
      if (o === 'count') count = parseInt64(a[++i] ?? fail(E.syntax))
      else if (o === 'block')
        i += 1 // nothing waits here: answers right away
      else if (o === 'noack') noack = true
      else fail(E.syntax)
      i += 1
    }
    const rest = a.slice(i + 1)
    if (i >= a.length || !rest.length || rest.length % 2)
      fail("ERR Unbalanced 'xreadgroup' list of streams: for each stream key an ID or '>' must be specified.")
    const half = rest.length / 2
    const out: Reply[] = []
    let any = false
    for (let j = 0; j < half; j++) {
      const key = rest[j]!
      const g = this.group(key, gname, 'XREADGROUP')!
      const st = this.get(key, 'stream')!
      this.consumer(g, cname, now)
      const want = rest[half + j]!
      if (want === '>') {
        const after = parseId(g.last, 0)
        const list = st.v.entries.filter((e) => cmpId(parseId(e.id, 0), after) > 0).slice(0, count)
        if (!list.length) continue
        g.last = list[list.length - 1]!.id
        if (!noack)
          for (const e of list) {
            g.pel = g.pel.filter((p) => p.id !== e.id)
            g.pel.push({ id: e.id, consumer: cname, at: now, count: 1 })
          }
        any = true
        out.push(arr([bulk(key), arr(list.map(entryReply))]))
      } else {
        // History: this consumer's own pending entries after the id (deleted ones come back as nil).
        const from = parseId(want, 0)
        const mine = g.pel
          .filter((p) => p.consumer === cname && cmpId(parseId(p.id, 0), from) > 0)
          .sort((x, y) => cmpId(parseId(x.id, 0), parseId(y.id, 0)))
          .slice(0, count)
        for (const p of mine) {
          p.at = now
          p.count += 1
        }
        any = true
        out.push(
          arr([
            bulk(key),
            arr(
              mine.map((p) => {
                const e = st.v.entries.find((x) => x.id === p.id)
                return e ? entryReply(e) : arr([bulk(p.id), nil])
              }),
            ),
          ]),
        )
      }
      this.touch(key)
    }
    return any ? arr(out) : nilArray
  }

  /** XPENDING key group: the summary; with start end count [consumer]: one row per entry. */
  private xpending(a: string[], now: number): Reply {
    const g = this.group(a[0]!, a[1]!, 'XPENDING')!
    const sorted = [...g.pel].sort((x, y) => cmpId(parseId(x.id, 0), parseId(y.id, 0)))
    if (a.length === 2) {
      if (!sorted.length) return arr([int(0), nil, nil, nil])
      const per = new Map<string, number>()
      for (const p of sorted) per.set(p.consumer, (per.get(p.consumer) ?? 0) + 1)
      return arr([
        int(sorted.length),
        bulk(sorted[0]!.id),
        bulk(sorted[sorted.length - 1]!.id),
        arr([...per].map(([c, n]) => bulks([c, String(n)]))),
      ])
    }
    let i = 2
    let minIdle = 0
    if (a[i]?.toLowerCase() === 'idle') {
      minIdle = parseInt64(a[i + 1] ?? fail(E.syntax))
      i += 2
    }
    if (a.length < i + 3 || a.length > i + 4) fail(E.syntax)
    const lo = a[i] === '-' ? [0, 0] : parseId(a[i]!, 0)
    const hi = a[i + 1] === '+' ? [Infinity, Infinity] : parseId(a[i + 1]!, Infinity)
    const count = parseInt64(a[i + 2]!)
    const who = a[i + 3]
    const rows = sorted
      .filter((p) => cmpId(parseId(p.id, 0), lo) >= 0 && cmpId(parseId(p.id, 0), hi) <= 0)
      .filter((p) => (!who || p.consumer === who) && now - p.at >= minIdle)
      .slice(0, Math.max(0, count))
    return arr(rows.map((p) => arr([bulk(p.id), bulk(p.consumer), int(now - p.at), int(p.count)])))
  }

  /** XCLAIM key group consumer min-idle-time id... [JUSTID]: take over entries idle long enough. */
  private xclaim(a: string[], now: number): Reply {
    const g = this.group(a[0]!, a[1]!, 'XCLAIM')!
    const st = this.get(a[0]!, 'stream')!
    const minIdle = parseInt64(a[3]!)
    const rest = a.slice(4)
    const justId = rest.some((x) => x.toLowerCase() === 'justid')
    const ids = rest.filter((x) => x.toLowerCase() !== 'justid').map((id) => idText(parseId(id, 0)))
    this.consumer(g, a[2]!, now)
    const out: Reply[] = []
    for (const id of ids) {
      const p = g.pel.find((x) => x.id === id)
      if (!p || now - p.at < minIdle) continue
      const e = st.v.entries.find((x) => x.id === id)
      if (!e) {
        g.pel = g.pel.filter((x) => x !== p) // deleted from the stream: dropped from the list too
        continue
      }
      p.consumer = a[2]!
      p.at = now
      if (!justId) p.count += 1
      out.push(justId ? bulk(id) : entryReply(e))
    }
    this.touch(a[0]!)
    return arr(out)
  }

  /** XINFO STREAM key · XINFO GROUPS key · XINFO CONSUMERS key group */
  private xinfo(a: string[], now: number): Reply {
    const sub = a[0]!.toLowerCase()
    if (!['stream', 'groups', 'consumers'].includes(sub))
      return err(`ERR unknown subcommand '${a[0]}'. Try XINFO HELP.`)
    if (sub === 'consumers' && a.length !== 3) fail(E.arity('xinfo|consumers'))
    if (sub !== 'consumers' && a.length !== 2) fail(E.arity(`xinfo|${sub}`))
    const st = this.get(a[1]!, 'stream')
    if (!st) fail(E.noKey)
    const v = st!.v
    const groups = v.groups ?? []
    if (sub === 'stream') {
      const first = v.entries[0]
      const last = v.entries[v.entries.length - 1]
      return arr([
        bulk('length'),
        int(v.entries.length),
        bulk('last-generated-id'),
        bulk(v.last),
        bulk('groups'),
        int(groups.length),
        bulk('first-entry'),
        first ? entryReply(first) : nil,
        bulk('last-entry'),
        last ? entryReply(last) : nil,
      ])
    }
    if (sub === 'groups')
      return arr(
        groups.map((g) =>
          arr([
            bulk('name'),
            bulk(g.name),
            bulk('consumers'),
            int(g.consumers.length),
            bulk('pending'),
            int(g.pel.length),
            bulk('last-delivered-id'),
            bulk(g.last),
          ]),
        ),
      )
    const g = groups.find((x) => x.name === a[2])
    if (!g) return fail(`NOGROUP No such consumer group '${a[2]}' for key name '${a[1]}'`)
    return arr(
      g.consumers.map((c) =>
        arr([
          bulk('name'),
          bulk(c.name),
          bulk('pending'),
          int(g.pel.filter((p) => p.consumer === c.name).length),
          bulk('idle'),
          int(Math.max(0, now - c.seen)),
        ]),
      ),
    )
  }

  private info(section?: string): string {
    const used = this.usedMemory()
    const keys = this.keys()
    const expires = keys.filter((k) => this.data.get(k)!.expireAt !== undefined).length
    const parts: Record<string, string[]> = {
      server: ['redis_version:7.2.4', 'redis_mode:standalone', 'tcp_port:6379'],
      memory: [
        `used_memory:${used}`,
        `used_memory_human:${humanBytes(used)}`,
        `maxmemory:${this.maxmemory}`,
        `maxmemory_human:${humanBytes(this.maxmemory)}`,
        `maxmemory_policy:${this.policy}`,
      ],
      stats: [
        `total_commands_processed:${this.stats.commands}`,
        `expired_keys:${this.stats.expired}`,
        `evicted_keys:${this.stats.evicted}`,
      ],
      keyspace: keys.length ? [`db0:keys=${keys.length},expires=${expires},avg_ttl=0`] : [],
    }
    const names = section && section !== 'all' && section !== 'everything' ? [section] : Object.keys(parts)
    return names
      .filter((n) => parts[n])
      .map((n) => [`# ${n[0]!.toUpperCase()}${n.slice(1)}`, ...parts[n]!].join('\n'))
      .join('\n\n')
  }
}

/** A nil array (EXEC after WATCH fired, XREAD with nothing new): redis-cli prints (nil). */
const nilArray: Reply = { t: 'nil' }

function unknown(argv: string[]): Reply {
  const rest = argv
    .slice(1)
    .map((x) => `'${x}' `)
    .join('')
  return err(`ERR unknown command '${argv[0]}', with args beginning with: ${rest}`)
}

/** Argument counts after the command name: n means at least n, -n exactly n (-0: none). */
// prettier-ignore
const ARITY: Record<string, number> = {
  ping: 0, echo: -1, time: -0, dbsize: -0, flushdb: 0, flushall: 0, info: 0, memory: 1, config: 1,
  del: 1, unlink: 1, exists: 1, type: -1, keys: -1, randomkey: -0, scan: 1, rename: -2, renamenx: -2, copy: 2,
  expire: 2, pexpire: 2, expireat: 2, pexpireat: 2, ttl: -1, pttl: -1, expiretime: -1, persist: -1,
  get: -1, getdel: -1, set: 2, setnx: -2, setex: -3, psetex: -3, getset: -2, mset: 2, msetnx: 2, mget: 1,
  append: -2, strlen: -1, getrange: -3, incr: -1, decr: -1, incrby: -2, decrby: -2, incrbyfloat: -2,
  lpush: 2, rpush: 2, lpushx: 2, rpushx: 2, lpop: 1, rpop: 1, llen: -1, lrange: -3, lindex: -2, lset: -3,
  lrem: -3, ltrim: -3, linsert: -4,
  hset: 3, hmset: 3, hsetnx: -3, hget: -2, hmget: 2, hgetall: -1, hkeys: -1, hvals: -1, hlen: -1,
  hexists: -2, hstrlen: -2, hdel: 2, hincrby: -3, hincrbyfloat: -3,
  sadd: 2, srem: 2, smembers: -1, sismember: -2, smismember: 2, scard: -1, srandmember: 1, spop: 1,
  smove: -3, sinter: 1, sunion: 1, sdiff: 1, sinterstore: 2, sunionstore: 2, sdiffstore: 2,
  zadd: 3, zincrby: -3, zscore: -2, zmscore: 2, zcard: -1, zrank: -2, zrevrank: -2, zrange: 3,
  zrevrange: 3, zrangebyscore: 3, zrevrangebyscore: 3, zcount: -3, zrem: 2, zremrangebyscore: -3,
  zremrangebyrank: -3, zunionstore: 3, zinterstore: 3,
  xadd: 4, xlen: -1, xrange: 3, xrevrange: 3, xread: 3, xdel: 2, xtrim: 3,
  hscan: 2, sscan: 2, zscan: 2, zpopmin: 1, zpopmax: 1, lmove: -4, rpoplpush: -2, lpos: 2, getex: 1,
  xgroup: 1, xreadgroup: 6, xack: 3, xpending: 2, xclaim: 5, xinfo: 2,
}
/** Most a command takes (when more than the minimum is allowed but not unlimited). */
// prettier-ignore
const MAX: Record<string, number> = {
  ping: 1, info: 1, scan: 7, copy: 4, expire: 3, pexpire: 3, expireat: 3, pexpireat: 3,
  lpop: 2, rpop: 2, srandmember: 2, spop: 2, xrange: 5, xrevrange: 5,
  zpopmin: 2, zpopmax: 2, getex: 3, hscan: 7, sscan: 6, zscan: 6, xinfo: 3,
}

function checkArity(name: string, n: number): Reply | null {
  const a = ARITY[name]
  if (a === undefined) return null
  const exact = a < 0 || Object.is(a, -0)
  const need = Math.abs(a)
  if (exact ? n !== need : n < need || (MAX[name] !== undefined && n > MAX[name]!)) return err(E.arity(name))
  return null
}

/** Redis start/stop ranges: negatives count from the end, both ends inclusive. */
function range(start: number, stop: number, len: number): [number, number] {
  let s = start < 0 ? Math.max(0, len + start) : start
  let e = stop < 0 ? len + stop : Math.min(stop, len - 1)
  if (s >= len) s = len
  if (e < 0) e = -1
  return [s, e]
}

function sortedZ(z?: Map<string, number>): [string, number][] {
  return [...(z ?? [])].sort((x, y) => x[1] - y[1] || (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0))
}

type Bound = { v: number; open: boolean }
function scoreBound(s: string): Bound {
  const open = s.startsWith('(')
  const v = parseFloatOr(open ? s.slice(1) : s)
  return { v, open }
}
function parseFloatOr(s: string): number {
  try {
    return parseFloatArg(s)
  } catch {
    return fail('ERR min or max is not a float')
  }
}
function inBound(s: number, lo: Bound, hi: Bound) {
  return (lo.open ? s > lo.v : s >= lo.v) && (hi.open ? s < hi.v : s <= hi.v)
}

function parseId(id: string, missingSeq: number): [number, number] {
  const m = /^(\d+)(?:-(\d+))?$/.exec(id)
  if (!m) return fail('ERR Invalid stream ID specified as stream command argument')
  return [Number(m[1]), m[2] === undefined ? missingSeq : Number(m[2])]
}
function cmpId(a: number[], b: number[]) {
  return a[0]! - b[0]! || a[1]! - b[1]!
}
const entryReply = (e: StreamEntry): Reply => arr([bulk(e.id), bulks(e.fields)])
const idText = (id: number[]) => `${id[0]}-${id[1]}`

/**
 * HSCAN / SSCAN / ZSCAN key cursor [MATCH p] [COUNT n]. Like the real server, a small collection
 * (up to 128 items, kept as one listpack) comes back whole with cursor 0; bigger ones page by COUNT.
 */
function scanItems(items: string[][], a: string[]): Reply {
  const cursor = parseInt64(a[1]!)
  let match: RegExp | null = null
  let count = 10
  for (let i = 2; i < a.length; i += 2) {
    const o = a[i]!.toLowerCase()
    const v = a[i + 1]
    if (v === undefined) fail(E.syntax)
    if (o === 'match') match = globToRegExp(v!)
    else if (o === 'count') {
      count = parseInt64(v!)
      if (count < 1) fail(E.syntax)
    } else fail(E.syntax)
  }
  const small = items.length <= 128
  const page = small ? (cursor === 0 ? items : []) : items.slice(cursor, cursor + count)
  const next = small || cursor + count >= items.length ? 0 : cursor + count
  const kept = page.filter((it) => !match || match.test(it[0]!))
  return arr([bulk(String(next)), bulks(kept.flat())])
}

/** maxmemory values: 100, 100kb, 1mb, 2gb (Redis units: k=1000, kb=1024). */
function parseMemory(s: string): number | null {
  const m = /^(\d+)(k|kb|m|mb|g|gb)?$/i.exec(s)
  if (!m) return null
  const units: Record<string, number> = { k: 1e3, kb: 1024, m: 1e6, mb: 1024 ** 2, g: 1e9, gb: 1024 ** 3 }
  return Number(m[1]) * (m[2] ? units[m[2].toLowerCase()]! : 1)
}

function encodeValue(v: Value): unknown {
  switch (v.type) {
    case 'string':
      return { string: v.v }
    case 'list':
      return { list: [...v.v] }
    case 'hash':
      return { hash: Object.fromEntries(v.v) }
    case 'set':
      return { set: [...v.v].sort() }
    case 'zset':
      return { zset: sortedZ(v.v) }
    case 'stream':
      return {
        stream: {
          last: v.v.last,
          entries: v.v.entries.map((e) => [e.id, ...e.fields]),
          ...(v.v.groups?.length
            ? { groups: v.v.groups.map((g) => ({ ...g, consumers: [...g.consumers], pel: [...g.pel] })) }
            : {}),
        },
      }
  }
}

function decodeValue(raw: unknown): Value | null {
  const o = raw as Record<string, unknown>
  if (typeof o?.string === 'string') return { type: 'string', v: o.string }
  if (Array.isArray(o?.list)) return { type: 'list', v: o.list.map(String) }
  if (o?.hash && typeof o.hash === 'object')
    return { type: 'hash', v: new Map(Object.entries(o.hash as Record<string, string>)) }
  if (Array.isArray(o?.set)) return { type: 'set', v: new Set(o.set.map(String)) }
  if (Array.isArray(o?.zset)) return { type: 'zset', v: new Map(o.zset as [string, number][]) }
  const s = o?.stream as { last: string; entries: string[][]; groups?: StreamGroup[] } | undefined
  if (s)
    return {
      type: 'stream',
      v: {
        last: s.last,
        entries: s.entries.map(([id, ...fields]) => ({ id: id!, fields })),
        ...(s.groups?.length
          ? {
              groups: s.groups.map((g) => ({
                name: g.name,
                last: g.last,
                consumers: (g.consumers ?? []).map((c) => ({ ...c })),
                pel: (g.pel ?? []).map((p) => ({ ...p })),
              })),
            }
          : {}),
      },
    }
  return null
}
