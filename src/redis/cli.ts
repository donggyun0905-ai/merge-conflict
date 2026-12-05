import type { Disk } from '../terminal/fs'
import { Redis } from './engine'
import type { RedisDump, Reply, Session } from './engine'

/** Where the server keeps its data on each disk (a JSON stand-in for dump.rdb). */
export const REDIS_DIR = '/var/lib/redis'
export const REDIS_DUMP = `${REDIS_DIR}/dump.json`
export const PROMPT = '127.0.0.1:6379>'

/**
 * Split a line the way redis-cli does: spaces separate, "double quotes" take \n \t \" \\ \xNN escapes,
 * 'single quotes' are literal. Null: an unclosed quote.
 */
export function splitArgs(line: string): string[] | null {
  const out: string[] = []
  let i = 0
  while (i < line.length) {
    while (i < line.length && /\s/.test(line[i]!)) i++
    if (i >= line.length) break
    let word = ''
    let quoted = false
    while (i < line.length && !/\s/.test(line[i]!)) {
      const c = line[i]!
      if (c === '"' || c === "'") {
        quoted = true
        const end = c
        i++
        let closed = false
        while (i < line.length) {
          const d = line[i]!
          if (d === end) {
            closed = true
            i++
            break
          }
          if (end === '"' && d === '\\' && i + 1 < line.length) {
            const n = line[i + 1]!
            if (n === 'x' && /^[0-9a-fA-F]{2}$/.test(line.slice(i + 2, i + 4))) {
              word += String.fromCharCode(parseInt(line.slice(i + 2, i + 4), 16))
              i += 4
              continue
            }
            word += ({ n: '\n', r: '\r', t: '\t', b: '\b', a: '\x07' } as Record<string, string>)[n] ?? n
            i += 2
            continue
          }
          if (end === "'" && d === '\\' && line[i + 1] === "'") {
            word += "'"
            i += 2
            continue
          }
          word += d
          i++
        }
        if (!closed) return null
        // A closing quote must be followed by a space or the end.
        if (i < line.length && !/\s/.test(line[i]!)) return null
        break
      }
      word += c
      i++
    }
    if (word || quoted) out.push(word)
  }
  return out
}

/** A bulk string as redis-cli shows it: in quotes, with control characters escaped. */
function quote(s: string): string {
  let out = '"'
  for (const ch of s) {
    const code = ch.charCodeAt(0)
    if (ch === '"' || ch === '\\') out += '\\' + ch
    else if (ch === '\n') out += '\\n'
    else if (ch === '\r') out += '\\r'
    else if (ch === '\t') out += '\\t'
    else if (code < 32 || code === 127) out += `\\x${code.toString(16).padStart(2, '0')}`
    else out += ch
  }
  return out + '"'
}

/** A reply in redis-cli's own layout, as lines. `raw` is redis-cli --raw (and what pipes get). */
export function formatReply(r: Reply, raw = false): string[] {
  switch (r.t) {
    case 'status':
      return [r.v]
    case 'error':
      return [raw ? r.v : `(error) ${r.v}`]
    case 'int':
      return [raw ? String(r.v) : `(integer) ${r.v}`]
    case 'bulk':
      return [raw ? r.v : quote(r.v)]
    case 'nil':
      return [raw ? '' : '(nil)']
    case 'text':
      return r.v.split('\n')
    case 'array': {
      if (!r.v.length) return [raw ? '' : '(empty array)']
      if (raw) return r.v.flatMap((x) => formatReply(x, true))
      const width = String(r.v.length).length
      return r.v.flatMap((item, i) => {
        const head = `${String(i + 1).padStart(width)}) `
        const lines = formatReply(item)
        return lines.map((l, j) => (j === 0 ? head + l : ' '.repeat(head.length) + l))
      })
    }
  }
}

/** One Redis server per disk; calls take turns so two windows never interleave. */
const queues = new Map<string, Promise<unknown>>()

/** Open the server on a disk, run `fn`, and save if anything changed. */
export function withRedis<T>(disk: Disk, fn: (r: Redis) => T | Promise<T>, now?: () => number): Promise<T> {
  const before = queues.get(disk.name) ?? Promise.resolve()
  const run = before.then(async () => {
    const r = new Redis(now)
    if (await disk.exists(REDIS_DUMP)) {
      try {
        r.load(JSON.parse(await disk.readText(REDIS_DUMP)) as RedisDump)
      } catch {
        // A broken dump starts empty, like a server that could not read its RDB file.
      }
    }
    r.sweep()
    const out = await fn(r)
    if (r.dirty) {
      await disk.mkdirp(REDIS_DIR)
      await disk.writeText(REDIS_DUMP, JSON.stringify(r.dump()))
    }
    return out
  })
  queues.set(
    disk.name,
    run.catch(() => undefined),
  )
  return run
}

/** Run one typed line for a client: the reply (or a redis-cli message) as lines. */
export async function runLine(disk: Disk, line: string, session: Session, raw = false): Promise<string[]> {
  const argv = splitArgs(line)
  if (argv === null) return ['Invalid argument(s)']
  if (!argv.length) return []
  return withRedis(disk, (r) => {
    const reply = r.run(argv, session)
    const lines = formatReply(reply, raw)
    const hint = reply.t === 'error' && reply.v.startsWith('ERR unknown command') ? unsupportedHint(argv[0]!) : null
    return hint ? [...lines, hint] : lines
  })
}

/** Hints for the commands players reach for that this server does not have. */
export function unsupportedHint(name: string): string | null {
  const n = name.toLowerCase()
  if (['subscribe', 'psubscribe', 'publish', 'monitor'].includes(n))
    return 'Pub/Sub 와 MONITOR 는 이 콘솔에서 지원하지 않아요. 메시지를 남기려면 Streams(XADD · XREAD)를 써 보세요.'
  if (['eval', 'evalsha', 'script', 'function', 'fcall'].includes(n))
    return 'Lua 스크립트는 지원하지 않아요. 여러 명령을 한 번에 하려면 MULTI · EXEC 를 써 보세요.'
  if (['blpop', 'brpop', 'bzpopmin', 'bzpopmax', 'blmove'].includes(n))
    return '기다리는(blocking) 명령은 지원하지 않아요.'
  if (['select', 'move', 'swapdb'].includes(n)) return '이 서버는 db 0 하나만 있어요.'
  if (['xgroup', 'xreadgroup', 'xack', 'xpending', 'xclaim', 'xautoclaim', 'xinfo'].includes(n))
    return '컨슈머 그룹은 아직 지원하지 않아요. 그룹은 이벤트 콘솔(Kafka)에서 다뤄요.'
  return null
}
