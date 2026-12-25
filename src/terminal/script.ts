import { escaped } from './io'
import { ToolError } from './textTools'

/**
 * The shell's grammar above one command: `;` `&&` `||`, and `if` · `while` · `until` · `for` over one
 * line or several. The shell (shell.ts) runs what `parseScript` reads; a line that is not finished yet
 * (`if …` without its `fi`) is `null`, so the prompt can ask for the rest.
 */
export type Op = ';' | '&&' | '||' | '|'
export type ScriptNode = {
  /** What joins it to the one before (`|`: that one's output is its input). */
  op: Op
  /** What follows `fi` · `done`: `> file`, `< file`, `| sort`. */
  rest: string
} & (
  | { kind: 'cmd'; text: string }
  | { kind: 'if'; arms: { cond: ScriptNode[]; body: ScriptNode[] }[]; other: ScriptNode[] }
  | { kind: 'while'; until: boolean; cond: ScriptNode[]; body: ScriptNode[] }
  | { kind: 'for'; name: string; list: string; body: ScriptNode[] }
)

type Quote = string | null

/** Just past the `)` that closes a `$(` whose command starts at `from`: it has quotes and brackets of its own. */
export function closing(line: string, from: number): number {
  let quote: Quote = null
  let depth = 1
  let i = from
  for (; i < line.length && depth; i++) {
    const ch = line[i]!
    if (escaped(ch, line[i + 1], quote)) i++
    else if (ch === '$' && line[i + 1] === '(' && quote !== "'") i = closing(line, i + 2) - 1
    else if (quote) {
      if (ch === quote) quote = null
    } else if (ch === '"' || ch === "'") quote = ch
    else if (ch === '(') depth++
    else if (ch === ')') depth--
  }
  return i
}

/** Where a test that keeps its own `&&` and `<` ends (`[[ … ]]`, `(( … ))`), or 0 when none starts at `i`. */
function testEnd(line: string, i: number): number {
  const [open, close] = /^\[\[\s/.test(line.slice(i, i + 3))
    ? ['[[', /\s\]\](?=\s|;|&|\||$)/g]
    : line.startsWith('((', i)
      ? ['((', /\)\)(?=\s|;|&|\||$)/g]
      : ['', null]
  if (!open || !close) return 0
  close.lastIndex = i + 2
  const m = close.exec(line)
  return m ? m.index + m[0].length : 0
}

/** The parts between ; && || and new lines, outside quotes (and before a `| while`). */
function split(line: string): { text: string; op: Op }[] {
  const parts: { text: string; op: Op }[] = []
  let cur = ''
  let quote: Quote = null
  let op: Op = ';'
  const cut = (next: Op) => {
    if (cur.trim()) parts.push({ text: cur.trim(), op })
    // A new line after && or || goes on with the same list.
    if (cur.trim() || next !== ';') op = next
    cur = ''
  }
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!
    if (escaped(ch, line[i + 1], quote)) {
      cur += ch + line[++i]!
      continue
    }
    if (ch === '$' && line[i + 1] === '(' && quote !== "'") {
      const end = closing(line, i + 2)
      cur += line.slice(i, end)
      i = end - 1
      continue
    }
    if (quote) {
      if (ch === quote) quote = null
      cur += ch
      continue
    }
    const end = /(^|\s)$/.test(cur) ? testEnd(line, i) : 0
    if (end) {
      cur += line.slice(i, end)
      i = end - 1
    } else if (ch === '"' || ch === "'") {
      quote = ch
      cur += ch
    } else if (ch === ';' || ch === '\n') cut(';')
    else if ((ch === '&' || ch === '|') && line[i + 1] === ch) {
      cut(ch === '&' ? '&&' : '||')
      i++
    } else if (ch === '|' && /^\s*(while|until|for|if)\s/.test(line.slice(i + 1))) cut('|')
    else cur += ch
  }
  cut(';')
  return parts
}

type Token = { op: Op; word: string | null; text: string }
const KEYWORD = /^(if|then|elif|else|fi|while|until|do|done|for)(?=\s|$)\s*/

/** The parts with their leading keywords taken off (`then echo hi` is `then`, `echo hi`). */
function tokens(line: string): Token[] {
  const out: Token[] = []
  for (const part of split(line)) {
    let { text, op } = part
    for (;;) {
      const word = KEYWORD.exec(text)?.[1]
      if (!word) {
        if (text) out.push({ op, word: null, text })
        break
      }
      text = text.replace(KEYWORD, '')
      // What follows these belongs to them: `for x in a b`, `done > file`.
      if (word === 'for' || word === 'fi' || word === 'done') {
        out.push({ op, word, text })
        break
      }
      out.push({ op, word, text: '' })
      op = ';'
      if (!text) break
    }
  }
  return out
}

class Unfinished extends Error {}

/** Read a line or a script; null when it stops in the middle of an `if` or a loop. */
export function parseScript(line: string): ScriptNode[] | null {
  const all = tokens(line)
  let at = 0
  const wrong = (t: Token): never => {
    throw new ToolError(`예기치 않은 토큰 '${t.word ?? t.text}' 근처에서 구문 오류`)
  }
  const list = (stop: string[], empty = false): ScriptNode[] => {
    const nodes: ScriptNode[] = []
    for (;;) {
      const t = all[at]
      if (!t) {
        if (stop.length) throw new Unfinished()
        return nodes
      }
      if (t.word && stop.includes(t.word)) {
        if (!nodes.length && !empty) wrong(t)
        return nodes
      }
      at++
      if (!t.word) nodes.push({ kind: 'cmd', op: t.op, text: t.text, rest: '' })
      else if (t.word === 'if') nodes.push(branch(t.op))
      else if (t.word === 'while' || t.word === 'until') {
        const cond = list(['do'])
        at++
        const body = list(['done'])
        nodes.push({ kind: 'while', op: t.op, until: t.word === 'until', cond, body, rest: rest() })
      } else if (t.word === 'for') {
        const m = /^([A-Za-z_]\w*)(?:\s+in(?:\s+([\s\S]*))?)?$/.exec(t.text)
        if (!m) return wrong({ ...t, word: null, text: t.text || 'for' })
        if (!all[at]) throw new Unfinished()
        if (all[at]!.word !== 'do') wrong(all[at]!)
        at++
        const body = list(['done'])
        nodes.push({
          kind: 'for',
          op: t.op,
          name: m[1]!,
          list: /\sin(\s|$)/.test(t.text) ? (m[2] ?? '') : '"$@"',
          body,
          rest: rest(),
        })
      } else wrong(t)
    }
  }
  /** What follows the `fi` or `done` it stands on. */
  const rest = () => {
    const t = all[at++]!
    if (t.text && !/^(\||[12]?>|<)/.test(t.text)) wrong({ ...t, word: null })
    return t.text
  }
  const branch = (op: Op): ScriptNode => {
    const arms: { cond: ScriptNode[]; body: ScriptNode[] }[] = []
    let other: ScriptNode[] = []
    for (;;) {
      const cond = list(['then'])
      at++
      const body = list(['elif', 'else', 'fi'])
      arms.push({ cond, body })
      if (all[at]!.word !== 'elif') break
      at++
    }
    if (all[at]!.word === 'else') {
      at++
      other = list(['fi'])
    }
    return { kind: 'if', op, arms, other, rest: rest() }
  }
  try {
    return list([])
  } catch (e) {
    if (e instanceof Unfinished) return null
    throw e
  }
}

/**
 * A script's lines as the statements to run one after another: an `if` or a loop over several lines is
 * one, comment lines are left out, and a line that ends in `\` goes on in the next.
 */
export function statements(text: string): string[] {
  const out: string[] = []
  let open = ''
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    open = open.endsWith('\\') ? `${open.slice(0, -1)} ${line}` : open ? `${open}\n${line}` : line
    if (open.endsWith('\\')) continue
    let done = true
    try {
      done = parseScript(open) !== null
    } catch {
      // The shell says what is wrong when it gets there.
    }
    if (!done) continue
    out.push(open)
    open = ''
  }
  if (open) out.push(open.replace(/\\$/, ''))
  return out
}

/** What a test needs to know about the disk. */
export interface TestFiles {
  /** 'file' · 'dir' · null (not there). */
  kind(path: string): Promise<'file' | 'dir' | null>
  size(path: string): Promise<number>
  executable(path: string): Promise<boolean>
}
export interface TestWord {
  text: string
  quoted: boolean
}

const NUMBER: Record<string, (a: number, b: number) => boolean> = {
  '-eq': (a, b) => a === b,
  '-ne': (a, b) => a !== b,
  '-lt': (a, b) => a < b,
  '-le': (a, b) => a <= b,
  '-gt': (a, b) => a > b,
  '-ge': (a, b) => a >= b,
}
const TEXT = ['=', '==', '!=', '<', '>', '=~']

/** A shell pattern (`*.csv`) as a regex over the whole word. */
const pattern = (text: string) =>
  new RegExp(
    `^${text
      .replace(/[.+^${}()|\\]/g, '\\$&')
      .replace(/\*/g, '[\\s\\S]*')
      .replace(/\?/g, '[\\s\\S]')}$`,
  )

/** `[ … ]` (test) and `[[ … ]]` (`double`): true or false, or a ToolError as bash words it. */
export async function evalTest(words: TestWord[], files: TestFiles, double = false): Promise<boolean> {
  let at = 0
  const is = (text: string) => !!words[at] && !words[at]!.quoted && words[at]!.text === text
  const either = async (): Promise<boolean> => {
    let value = await both()
    while (is(double ? '||' : '-o')) {
      at++
      const right = await both()
      value = value || right
    }
    return value
  }
  const both = async (): Promise<boolean> => {
    let value = await one()
    while (is(double ? '&&' : '-a')) {
      at++
      const right = await one()
      value = value && right
    }
    return value
  }
  const one = async (): Promise<boolean> => {
    if (is('!') && words.length > at + 1) {
      at++
      return !(await one())
    }
    if (is('(')) {
      at++
      const value = await either()
      if (!is(')')) throw new ToolError("')' 가 있어야 합니다")
      at++
      return value
    }
    const left = words[at]
    if (!left) return false
    const op = words[at + 1]
    if (op && !op.quoted && (TEXT.includes(op.text) || op.text in NUMBER)) {
      const right = words[at + 2]
      if (!right) throw new ToolError(`${left.text}: 단항 연산자가 있어야 합니다`)
      at += 3
      return compare(left.text, op.text, right)
    }
    if (!left.quoted && /^-[a-zA-Z]$/.test(left.text) && op) {
      at += 2
      return unary(left.text, op.text)
    }
    if (op && !left.quoted && (TEXT.includes(left.text) || left.text in NUMBER))
      throw new ToolError(
        `${left.text}: 단항 연산자가 있어야 합니다 (앞의 변수가 비었나요? "$이름" 처럼 큰따옴표로 감싸요)`,
      )
    at++
    return left.text !== ''
  }
  const compare = (left: string, op: string, right: TestWord): boolean => {
    if (op in NUMBER) {
      const [a, b] = [left, right.text].map((x) => {
        if (/^\s*[-+]?\d+\s*$/.test(x)) return Number(x)
        if (double && !x) return 0
        throw new ToolError(`${x}: 정수 표현식이 있어야 합니다`)
      })
      return NUMBER[op]!(a!, b!)
    }
    if (op === '<') return left < right.text
    if (op === '>') return left > right.text
    if (op === '=~') {
      try {
        return right.quoted ? left.includes(right.text) : new RegExp(right.text).test(left)
      } catch {
        throw new ToolError(`${right.text}: 정규식이 잘못됐어요`)
      }
    }
    const same = double && !right.quoted ? pattern(right.text).test(left) : left === right.text
    return op === '!=' ? !same : same
  }
  const unary = async (op: string, text: string): Promise<boolean> => {
    if (op === '-z') return text === ''
    if (op === '-n') return text !== ''
    const kind = text ? await files.kind(text) : null
    if (op === '-e' || op === '-r' || op === '-w') return kind !== null
    if (op === '-f') return kind === 'file'
    if (op === '-d') return kind === 'dir'
    if (op === '-s') return kind === 'dir' || (kind === 'file' && (await files.size(text)) > 0)
    if (op === '-x') return kind === 'dir' || (kind === 'file' && (await files.executable(text)))
    throw new ToolError(`${op}: 이 터미널이 모르는 검사예요 (-z -n -e -f -d -s -r -w -x)`)
  }
  const value = await either()
  if (at < words.length) throw new ToolError('인수가 너무 많습니다 (빈칸이 든 변수는 "$이름" 처럼 감싸요)')
  return value
}

/** One line read into names (`read a b`): cut at `ifs`, the last name takes what is left. */
export function readFields(line: string, count: number, ifs: string | null): string[] {
  if (ifs === '') return [line, ...Array<string>(count - 1).fill('')]
  const space = ifs === null || !ifs.trim()
  let left = space ? line.trim() : line
  const out: string[] = []
  for (let i = 0; i < count - 1; i++) {
    const cut = space ? left.search(/\s/) : [...left].findIndex((c) => ifs!.includes(c))
    if (cut < 0) {
      out.push(left)
      left = ''
    } else {
      out.push(left.slice(0, cut))
      left = space ? left.slice(cut).trimStart() : left.slice(cut + 1)
    }
  }
  return [...out, left]
}
