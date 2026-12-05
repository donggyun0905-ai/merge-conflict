import { MongoError } from './values'

/**
 * The part of mongosh's JavaScript the shell understands, parsed without eval:
 * literals ({ a: 1 }, [..], 'str', /re/i, numbers, true/false/null), constructor calls
 * (ObjectId('..'), ISODate('..'), new Date()), member access and calls (db.users.find({}).limit(5)),
 * plus the shell words `show …`, `use …` and `it`.
 */

export type Node =
  | { k: 'lit'; v: unknown }
  | { k: 'regex'; source: string; flags: string }
  | { k: 'obj'; entries: [string, Node][] }
  | { k: 'arr'; items: Node[] }
  | { k: 'id'; name: string }
  | { k: 'member'; of: Node; name: string }
  | { k: 'call'; fn: Node; args: Node[] }
  | { k: 'new'; name: string; args: Node[] }
  | { k: 'neg'; of: Node }

export type Statement = { k: 'show'; what: string } | { k: 'use'; db: string } | { k: 'it' } | { k: 'expr'; e: Node }

type Tok =
  | { t: 'id'; v: string }
  | { t: 'num'; v: number }
  | { t: 'str'; v: string }
  | { t: 'regex'; source: string; flags: string }
  | { t: 'p'; v: string }

const syntax = (msg: string) => new MongoError('SyntaxError', msg)

function tokenize(src: string): Tok[] {
  const out: Tok[] = []
  let i = 0
  /** A / starts a regex where a value is expected (not after a value). */
  const valueBefore = () => {
    const last = out[out.length - 1]
    return !!last && (last.t !== 'p' || last.v === ')' || last.v === ']' || last.v === '}')
  }
  while (i < src.length) {
    const c = src[i]!
    if (/\s/.test(c)) {
      i++
      continue
    }
    if (c === '/' && src[i + 1] === '/') break // a comment to the end of the line
    if (/[A-Za-z_$]/.test(c)) {
      let j = i + 1
      while (j < src.length && /[\w$]/.test(src[j]!)) j++
      out.push({ t: 'id', v: src.slice(i, j) })
      i = j
      continue
    }
    if (/\d/.test(c) || (c === '.' && /\d/.test(src[i + 1] ?? ''))) {
      const m = /^(0x[0-9a-f]+|\d*\.?\d+(e[-+]?\d+)?|\d+\.)/i.exec(src.slice(i))!
      out.push({ t: 'num', v: Number(m[0]) })
      i += m[0].length
      continue
    }
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1
      let s = ''
      while (j < src.length && src[j] !== c) {
        if (src[j] === '\\' && j + 1 < src.length) {
          const n = src[j + 1]!
          s += ({ n: '\n', t: '\t', r: '\r', '0': '\0' } as Record<string, string>)[n] ?? n
          j += 2
        } else s += src[j++]
      }
      if (j >= src.length) throw syntax('Unterminated string constant.')
      out.push({ t: 'str', v: s })
      i = j + 1
      continue
    }
    if (c === '/' && !valueBefore()) {
      let j = i + 1
      let inClass = false
      while (j < src.length && (src[j] !== '/' || inClass)) {
        if (src[j] === '\\') j++
        else if (src[j] === '[') inClass = true
        else if (src[j] === ']') inClass = false
        j++
      }
      if (j >= src.length) throw syntax('Unterminated regular expression.')
      const source = src.slice(i + 1, j)
      let k = j + 1
      while (k < src.length && /[a-z]/i.test(src[k]!)) k++
      out.push({ t: 'regex', source, flags: src.slice(j + 1, k) })
      i = k
      continue
    }
    if ('{}[](),:.;-+'.includes(c)) {
      out.push({ t: 'p', v: c })
      i++
      continue
    }
    throw syntax(`Unexpected character '${c}'.`)
  }
  return out
}

class Parser {
  private i = 0
  private toks: Tok[]
  constructor(toks: Tok[]) {
    this.toks = toks
  }

  private peek(): Tok | undefined {
    return this.toks[this.i]
  }
  private is(v: string) {
    const t = this.peek()
    return t?.t === 'p' && t.v === v
  }
  private take(v: string) {
    if (!this.is(v)) {
      const t = this.peek()
      throw syntax(
        t
          ? `Unexpected token '${'v' in t ? t.v : t.t}', expected '${v}'.`
          : `Unexpected end of input, expected '${v}'.`,
      )
    }
    this.i++
  }
  done() {
    return this.i >= this.toks.length
  }

  expr(): Node {
    let node = this.primary()
    for (;;) {
      if (this.is('.')) {
        this.i++
        const t = this.peek()
        if (t?.t !== 'id') throw syntax("Unexpected token after '.'.")
        this.i++
        node = { k: 'member', of: node, name: t.v }
      } else if (this.is('(')) {
        node = { k: 'call', fn: node, args: this.args() }
      } else if (this.is('[')) {
        this.i++
        const key = this.expr()
        this.take(']')
        if (key.k !== 'lit' || (typeof key.v !== 'string' && typeof key.v !== 'number'))
          throw syntax('Only literal keys are supported in [ ].')
        node = { k: 'member', of: node, name: String(key.v) }
      } else return node
    }
  }

  private args(): Node[] {
    this.take('(')
    const out: Node[] = []
    while (!this.is(')')) {
      out.push(this.expr())
      if (!this.is(')')) this.take(',')
    }
    this.take(')')
    return out
  }

  private primary(): Node {
    const t = this.peek()
    if (!t) throw syntax('Unexpected end of input.')
    this.i++
    if (t.t === 'num') return { k: 'lit', v: t.v }
    if (t.t === 'str') return { k: 'lit', v: t.v }
    if (t.t === 'regex') return { k: 'regex', source: t.source, flags: t.flags }
    if (t.t === 'id') {
      if (t.v === 'true' || t.v === 'false') return { k: 'lit', v: t.v === 'true' }
      if (t.v === 'null') return { k: 'lit', v: null }
      if (t.v === 'undefined') return { k: 'lit', v: undefined }
      if (t.v === 'new') {
        const name = this.peek()
        if (name?.t !== 'id') throw syntax("Unexpected token after 'new'.")
        this.i++
        return { k: 'new', name: name.v, args: this.is('(') ? this.args() : [] }
      }
      return { k: 'id', name: t.v }
    }
    if (t.v === '-' || t.v === '+') {
      const of = this.primary()
      return t.v === '-' ? { k: 'neg', of } : of
    }
    if (t.v === '(') {
      const e = this.expr()
      this.take(')')
      return e
    }
    if (t.v === '[') {
      const items: Node[] = []
      while (!this.is(']')) {
        items.push(this.expr())
        if (!this.is(']')) this.take(',')
      }
      this.take(']')
      return { k: 'arr', items }
    }
    if (t.v === '{') {
      const entries: [string, Node][] = []
      while (!this.is('}')) {
        const key = this.peek()
        if (!key || (key.t !== 'id' && key.t !== 'str' && key.t !== 'num'))
          throw syntax('Unexpected token in object, expected a key.')
        this.i++
        const name = String(key.v)
        if (key.t === 'id' && (this.is(',') || this.is('}'))) {
          throw syntax(`'${name}' needs a value: { ${name}: … }.`)
        }
        this.take(':')
        entries.push([name, this.expr()])
        if (!this.is('}')) this.take(',')
      }
      this.take('}')
      return { k: 'obj', entries }
    }
    throw syntax(`Unexpected token '${t.v}'.`)
  }
}

/** Split a line into statements at top-level `;`. */
export function parse(line: string): Statement[] {
  const text = line.trim()
  const word = /^(show|use)\s+([\w.-]+)\s*;?\s*$/.exec(text)
  if (word) return [word[1] === 'show' ? { k: 'show', what: word[2]! } : { k: 'use', db: word[2]! }]
  if (/^it\s*;?$/.test(text)) return [{ k: 'it' }]
  const toks = tokenize(text)
  const out: Statement[] = []
  let start = 0
  let depth = 0
  for (let i = 0; i <= toks.length; i++) {
    const t = toks[i]
    if (t?.t === 'p' && '([{'.includes(t.v)) depth++
    if (t?.t === 'p' && ')]}'.includes(t.v)) depth--
    if (i === toks.length || (depth === 0 && t?.t === 'p' && t.v === ';')) {
      const part = toks.slice(start, i)
      start = i + 1
      if (!part.length) continue
      const p = new Parser(part)
      const e = p.expr()
      if (!p.done()) throw syntax('Unexpected token: one statement per line, or separate them with ;')
      out.push({ k: 'expr', e })
    }
  }
  return out
}
