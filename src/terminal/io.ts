import { HOME } from './fs'

/** A full-screen program (vim) that takes every key until it closes. */
export interface KeyApp {
  key(data: string): Promise<{ done: boolean }>
  render(): string
  resize?(rows: number, cols: number): void
}

export interface TermIO {
  write(text: string): void
  clear(): void
  /** A real terminal only: hand the keys to `app` until it is done (resolves then). */
  attach?(app: KeyApp): Promise<void>
  /** A real terminal only: its size in cells. */
  size?(): { rows: number; cols: number }
}

export function println(io: TermIO, text = '') {
  io.write(text.replace(/\r?\n/g, '\r\n') + '\r\n')
}

const wrap = (code: number) => (s: string) => `\x1b[${code}m${s}\x1b[0m`
export const color = {
  red: wrap(31),
  green: wrap(32),
  yellow: wrap(33),
  blue: wrap(94),
  cyan: wrap(36),
  dim: wrap(2),
  bold: wrap(1),
}

export function resolvePath(input: string | undefined, cwd: string): string {
  if (!input || input === '~') return HOME
  let path = input
  if (path.startsWith('~/')) path = HOME + path.slice(1)
  const parts = path.startsWith('/') ? [] : cwd.split('/').filter(Boolean)
  for (const seg of path.split('/')) {
    if (!seg || seg === '.') continue
    if (seg === '..') parts.pop()
    else parts.push(seg)
  }
  return '/' + parts.join('/')
}

export function displayPath(path: string): string {
  if (path === HOME) return '~'
  if (path.startsWith(HOME + '/')) return '~' + path.slice(HOME.length)
  return path
}

/** Outside '…' a backslash keeps a quote or a $ (in "…" also a backtick) as a plain letter. */
export const escaped = (ch: string, next: string | undefined, quote: string | null): boolean =>
  ch === '\\' && next !== undefined && (quote === null ? `"'$` : quote === '"' ? '"$`' : '').includes(next)

/** Split a command line into words, honouring single and double quotes. */
export function tokenize(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let quote: string | null = null
  let has = false
  const chars = [...line]
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!
    if (escaped(ch, chars[i + 1], quote)) {
      cur += chars[++i]!
    } else if (quote) {
      if (ch === quote) quote = null
      else cur += ch
    } else if (ch === '"' || ch === "'") {
      quote = ch
      has = true
    } else if (/\s/.test(ch)) {
      if (has || cur) out.push(cur)
      cur = ''
      has = false
    } else {
      cur += ch
    }
  }
  if (has || cur) out.push(cur)
  return out
}

const WIDE = /[ᄀ-ᅟ⺀-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/
export function charWidth(ch: string): number {
  return WIDE.test(ch) ? 2 : 1
}

export interface Word {
  text: string
  /** Any part was quoted. */
  quoted: boolean
  /** It has a `*` or `?` outside quotes, so it is a file pattern (`"$dir"/*.csv`). */
  glob?: boolean
}

/**
 * Split a command line into pipeline stages and an optional output redirect.
 * `|`, `>` and `>>` count only outside quotes, with or without spaces around them.
 */
export function parseLine(line: string): { stages: Word[][]; redirect: { append: boolean; file: string } | null } {
  const stages: Word[][] = [[]]
  let redirect: { append: boolean; file: string } | null = null
  let pendingRedirect: boolean | null = null // append?
  let cur = ''
  let quoted = false
  let glob = false
  let has = false
  let quote: string | null = null
  const flush = () => {
    if (!has && !cur) return
    if (pendingRedirect !== null) {
      redirect = { append: pendingRedirect, file: cur }
      pendingRedirect = null
    } else stages.at(-1)!.push({ text: cur, quoted, ...(glob && { glob }) })
    cur = ''
    quoted = false
    glob = false
    has = false
  }
  const chars = [...line]
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!
    if (escaped(ch, chars[i + 1], quote)) {
      cur += chars[++i]!
    } else if (quote) {
      if (ch === quote) quote = null
      else cur += ch
    } else if (ch === '"' || ch === "'") {
      quote = ch
      quoted = true
      has = true
    } else if (/\s/.test(ch)) {
      flush()
    } else if (ch === '|') {
      flush()
      stages.push([])
    } else if (ch === '>' && cur === '2' && !quoted) {
      // 2>/dev/null, 2>&1: errors already go to the screen, so the redirect is dropped.
      cur = ''
      has = false
      if (chars[i + 1] === '&') i += 2
      else {
        while (chars[i + 1] === ' ') i++
        while (i + 1 < chars.length && !/[\s|;&]/.test(chars[i + 1]!)) i++
      }
    } else if (ch === '>') {
      flush()
      const append = chars[i + 1] === '>'
      if (append) i++
      pendingRedirect = append
    } else {
      if (ch === '*' || ch === '?') glob = true
      cur += ch
    }
  }
  flush()
  return { stages: stages.filter((s, i) => s.length || i === 0), redirect }
}

/** Terminal output as plain text: colours removed, line ends normalised. */
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g')
export const plainText = (s: string) => s.replace(ANSI, '').replace(/\r\n/g, '\n')

/** Glob pattern → regex for one path segment (`*`, `?`). */
export const globRegex = (pattern: string) =>
  new RegExp(
    '^' +
      pattern
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')
        .replace(/\?/g, '.') +
      '$',
  )

/** Sizes as `ls -lh` / `df -h` print them. */
export function humanSize(bytes: number): string {
  const units = ['B', 'K', 'M', 'G', 'T']
  let n = bytes
  let u = 0
  while (n >= 1000 && u < units.length - 1) {
    n /= 1000
    u++
  }
  return u === 0 ? `${n}` : `${n < 10 ? n.toFixed(1) : Math.round(n)}${units[u]}`
}
