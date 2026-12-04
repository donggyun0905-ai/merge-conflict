import { store } from '../game/store'
import { HOME } from './fs'

export interface TermIO {
  write(text: string): void
  clear(): void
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

export function resolvePath(input: string | undefined, cwd = store.cwd): string {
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

/** Split a command line into words, honouring single and double quotes. */
export function tokenize(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let quote: string | null = null
  let has = false
  for (const ch of line) {
    if (quote) {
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
