import { ToolError } from './textTools'

/**
 * awk for the game shell: a small parser and interpreter of the everyday language. Patterns
 * (BEGIN · END · conditions with && || !), fields, arrays, if · for · while, printf and the common
 * string functions. Not here: functions of your own, getline, pipes and files inside the program.
 */
type Value = string | number
/** Text that came from the input: compared as a number when it looks like one, as awk does. */
interface FieldText {
  field: string
}
type Raw = Value | FieldText

type Expr =
  | { t: 'num'; v: number }
  | { t: 'str'; v: string }
  | { t: 're'; v: RegExp }
  | { t: 'var'; name: string }
  | { t: 'index'; name: string; keys: Expr[] }
  | { t: 'field'; of: Expr }
  | { t: 'assign'; op: string; to: Expr; value: Expr }
  | { t: 'step'; to: Expr; by: 1 | -1; prefix: boolean }
  | { t: 'bin'; op: string; a: Expr; b: Expr }
  | { t: 'un'; op: string; a: Expr }
  | { t: 'cond'; a: Expr; b: Expr; c: Expr }
  | { t: 'in'; keys: Expr[]; name: string }
  | { t: 'call'; name: string; args: Expr[] }

type Stmt =
  | { t: 'block'; body: Stmt[] }
  | { t: 'expr'; e: Expr }
  | { t: 'print'; args: Expr[] }
  | { t: 'printf'; args: Expr[] }
  | { t: 'if'; test: Expr; then: Stmt; other?: Stmt }
  | { t: 'while'; test: Expr; body: Stmt }
  | { t: 'for'; init?: Stmt; test?: Expr; next?: Stmt; body: Stmt }
  | { t: 'forIn'; name: string; array: string; body: Stmt }
  | { t: 'delete'; name: string; keys?: Expr[] }
  | { t: 'jump'; kind: 'next' | 'exit' | 'break' | 'continue' }

interface Rule {
  kind: 'begin' | 'main' | 'end'
  pattern?: Expr
  /** `a, b`: from a line where `a` holds to one where `b` does. */
  until?: Expr
  open?: boolean
  body: Stmt
}

interface Token {
  k: 'num' | 'str' | 're' | 'name' | 'call' | 'op' | 'nl' | 'end'
  v: string
}

const FUNCS = ['length', 'substr', 'index', 'split', 'sub', 'gsub', 'match', 'toupper', 'tolower', 'int', 'sprintf']
const WORDS = 'BEGIN END if else while for in print printf delete next exit break continue'.split(' ')
const MISSING = ['getline', 'function', 'func', 'system', 'close', 'return']
const OPS = '&& || ++ -- += -= *= /= %= ^= == != <= >= !~ { } ( ) [ ] ; , < > ~ ! + - * / % ^ = ? : $'.split(' ')
const fail = (near: string): never => {
  throw new ToolError(`syntax error at source line 1: ${near || '프로그램이 끝나지 않았어요'}`)
}

const ESCAPES: Record<string, string> = { n: '\n', t: '\t', '"': '"', '\\': '\\', '/': '/' }

function lex(src: string): Token[] {
  const out: Token[] = []
  let i = 0
  while (i < src.length) {
    const ch = src[i]!
    if (ch === '\n') {
      out.push({ k: 'nl', v: '\n' })
      i++
    } else if (/\s/.test(ch)) i++
    else if (ch === '#') while (i < src.length && src[i] !== '\n') i++
    else if (ch === '"') {
      let v = ''
      for (i++; src[i] !== '"'; i++) {
        if (i >= src.length) fail('"')
        if (src[i] === '\\') {
          i++
          // \047 · \x27: a character by its number (how a quote gets into '…').
          const byNumber = /^(?:x([\da-fA-F]{1,2})|([0-7]{1,3}))/.exec(src.slice(i))
          if (byNumber) {
            v += String.fromCharCode(byNumber[1] ? parseInt(byNumber[1], 16) : parseInt(byNumber[2]!, 8))
            i += byNumber[0].length - 1
          } else v += ESCAPES[src[i] ?? ''] ?? `\\${src[i] ?? ''}`
        } else v += src[i]
      }
      i++
      out.push({ k: 'str', v })
    } else if (ch === '/' && !divides(out.at(-1))) {
      let v = ''
      let inSet = false
      for (i++; src[i] !== '/' || inSet; i++) {
        if (i >= src.length) fail('/')
        if (src[i] === '\\') v += src[i++]
        else if (src[i] === '[') inSet = true
        else if (src[i] === ']') inSet = false
        v += src[i] ?? ''
      }
      i++
      out.push({ k: 're', v })
    } else {
      const rest = src.slice(i)
      const number = /^(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?/.exec(rest)?.[0]
      const name = /^[A-Za-z_]\w*/.exec(rest)?.[0]
      const op = OPS.find((o) => rest.startsWith(o))
      const v = number ?? name ?? op ?? fail(ch)
      out.push({ k: number ? 'num' : name ? (FUNCS.includes(name) ? 'call' : 'name') : 'op', v })
      i += v.length
    }
  }
  out.push({ k: 'end', v: '' })
  return out
}

/** After a value, `/` divides; anywhere else it opens a pattern. */
const divides = (t?: Token) =>
  !!t &&
  (t.k === 'num' ||
    t.k === 'str' ||
    t.k === 'call' ||
    (t.k === 'name' && !WORDS.includes(t.v)) ||
    (t.k === 'op' && [')', ']', '$', '++', '--'].includes(t.v)))

function regex(source: string): RegExp {
  try {
    return new RegExp(source.replace(/\[:(\w+):\]/g, (_, n: string) => CLASSES[n] ?? ''))
  } catch {
    return fail(`/${source}/`)
  }
}
const CLASSES: Record<string, string> = {
  digit: '0-9',
  alpha: 'A-Za-z',
  alnum: 'A-Za-z0-9',
  upper: 'A-Z',
  lower: 'a-z',
  space: '\\s',
}

function parse(src: string): Rule[] {
  const toks = lex(src)
  let at = 0
  /** Inside a print's own arguments a bare `>` would write a file, which this awk does not do. */
  let printing = false
  const peek = (v: string) => (toks[at]!.k === 'op' || toks[at]!.k === 'name') && toks[at]!.v === v
  const take = (v: string) => peek(v) && !!++at
  const need = (v: string) => take(v) || fail(toks[at]!.v)
  const newlines = () => {
    while (toks[at]!.k === 'nl') at++
  }
  const ends = () => {
    while (toks[at]!.k === 'nl' || peek(';')) at++
  }
  const word = () => {
    const t = toks[at]!
    if (MISSING.includes(t.v)) fail(`${t.v} 는 이 셸의 awk 에 없어요`)
    return t.k === 'name' && !WORDS.includes(t.v) ? toks[at++]!.v : fail(t.v)
  }

  function rule(): Rule {
    if (take('BEGIN')) return { kind: 'begin', body: block() }
    if (take('END')) return { kind: 'end', body: block() }
    const pattern = peek('{') ? undefined : expr()
    const until = pattern && take(',') ? expr() : undefined
    return { kind: 'main', pattern, until, body: peek('{') ? block() : { t: 'print', args: [] } }
  }
  function block(): Stmt {
    need('{')
    const body: Stmt[] = []
    for (ends(); !take('}'); ends()) {
      if (toks[at]!.k === 'end') fail('missing }')
      body.push(statement())
    }
    return { t: 'block', body }
  }
  /** What an `if` or a loop runs: a block or one statement. */
  function inner(): Stmt {
    newlines()
    if (take(';')) return { t: 'block', body: [] }
    return statement()
  }
  function statement(): Stmt {
    if (peek('{')) return block()
    if (take('if')) {
      need('(')
      const test = expr()
      need(')')
      const then = inner()
      const back = at
      ends()
      if (take('else')) return { t: 'if', test, then, other: inner() }
      at = back
      return { t: 'if', test, then }
    }
    if (take('while')) {
      need('(')
      const test = expr()
      need(')')
      return { t: 'while', test, body: inner() }
    }
    if (take('for')) return loop()
    const s = simple()
    if (toks[at]!.k !== 'nl' && toks[at]!.k !== 'end' && !peek(';') && !peek('}')) fail(toks[at]!.v)
    return s
  }
  function loop(): Stmt {
    need('(')
    if (toks[at]!.k === 'name' && toks[at + 1]!.v === 'in' && toks[at + 3]?.v === ')') {
      const name = word()
      need('in')
      const array = word()
      need(')')
      return { t: 'forIn', name, array, body: inner() }
    }
    const init = peek(';') ? undefined : simple()
    need(';')
    const test = peek(';') ? undefined : expr()
    need(';')
    const next = peek(')') ? undefined : simple()
    need(')')
    return { t: 'for', init, test, next, body: inner() }
  }
  function simple(): Stmt {
    for (const kind of ['next', 'exit', 'break', 'continue'] as const) if (take(kind)) return { t: 'jump', kind }
    for (const t of ['print', 'printf'] as const)
      if (take(t)) {
        const none = toks[at]!.k === 'nl' || toks[at]!.k === 'end' || peek(';') || peek('}')
        if (none && t === 'printf') fail('printf')
        return { t, args: none ? [] : printArgs() }
      }
    if (take('delete')) {
      const name = word()
      return { t: 'delete', name, keys: take('[') ? list(']') : undefined }
    }
    return { t: 'expr', e: expr() }
  }
  /** `print a, b` or `print(a, b)`; `print (a) b` is one value, so the brackets are tried first. */
  function printArgs(): Expr[] {
    const start = at
    if (take('(')) {
      const args = list(')')
      if (toks[at]!.k === 'nl' || toks[at]!.k === 'end' || peek(';') || peek('}')) return args
      at = start
    }
    printing = true
    const args = [expr()]
    while (take(',')) args.push(expr())
    printing = false
    return args
  }
  function list(close: string): Expr[] {
    const out: Expr[] = []
    if (take(close)) return out
    const outer = printing
    printing = false
    do {
      newlines()
      out.push(expr())
    } while (take(','))
    need(close)
    printing = outer
    return out
  }

  // Loosest first: assignment · ?: · || · && · in · ~ · comparison · joining · + - · * / % · ! - · ^ · ++ · $
  function expr(): Expr {
    const a = cond()
    const op = ['=', '+=', '-=', '*=', '/=', '%=', '^='].find((o) => peek(o))
    if (!op) return a
    if (a.t !== 'var' && a.t !== 'index' && a.t !== 'field') return fail(op)
    at++
    return { t: 'assign', op: op.slice(0, -1), to: a, value: expr() }
  }
  function cond(): Expr {
    const a = or()
    if (!take('?')) return a
    const b = expr()
    need(':')
    return { t: 'cond', a, b, c: expr() }
  }
  function chain(ops: string[], next: () => Expr, breaks = false): () => Expr {
    return () => {
      let a = next()
      for (let op = ops.find(peek); op; op = ops.find(peek)) {
        at++
        if (breaks) newlines()
        a = { t: 'bin', op, a, b: next() }
      }
      return a
    }
  }
  const or = () => chain(['||'], and, true)()
  const and = () => chain(['&&'], member, true)()
  function member(): Expr {
    let a = matches()
    while (take('in')) a = { t: 'in', keys: [a], name: word() }
    return a
  }
  const matches = () => chain(['~', '!~'], compare)()
  function compare(): Expr {
    const a = joined()
    const op = ['<=', '>=', '==', '!=', '<', '>'].find(peek)
    if (!op) return a
    if (printing && op === '>') fail('awk 안에서 파일에 쓰기는 없어요. 바깥에서 > 파일 을 쓰세요')
    at++
    return { t: 'bin', op, a, b: joined() }
  }
  const startsValue = () => {
    const t = toks[at]!
    if (t.k === 'num' || t.k === 'str' || t.k === 'call') return true
    if (t.k === 'name') return !WORDS.includes(t.v)
    return t.k === 'op' && ['$', '(', '++', '--'].includes(t.v)
  }
  function joined(): Expr {
    let a = add()
    while (startsValue()) a = { t: 'bin', op: ' ', a, b: add() }
    return a
  }
  const add = () => chain(['+', '-'], mul)()
  const mul = () => chain(['*', '/', '%'], unary)()
  function unary(): Expr {
    for (const op of ['!', '-', '+']) if (take(op)) return { t: 'un', op, a: unary() }
    return power()
  }
  function power(): Expr {
    const a = step()
    return take('^') ? { t: 'bin', op: '^', a, b: unary() } : a
  }
  function step(): Expr {
    for (const op of ['++', '--'])
      if (take(op)) return { t: 'step', to: atom(), by: op === '++' ? 1 : -1, prefix: true }
    const a = atom()
    if (a.t !== 'var' && a.t !== 'index' && a.t !== 'field') return a
    for (const op of ['++', '--']) if (take(op)) return { t: 'step', to: a, by: op === '++' ? 1 : -1, prefix: false }
    return a
  }
  function atom(): Expr {
    const t = toks[at]!
    if (take('$')) {
      if (take('++')) return { t: 'field', of: { t: 'step', to: atom(), by: 1, prefix: true } }
      return { t: 'field', of: take('-') ? { t: 'un', op: '-', a: atom() } : atom() }
    }
    if (take('(')) {
      const all = list(')')
      if (all.length > 1) return need('in') ? { t: 'in', keys: all, name: word() } : fail(t.v)
      return all[0] ? { t: 'un', op: '()', a: all[0] } : fail(')')
    }
    at++
    if (t.k === 'num') return { t: 'num', v: Number(t.v) }
    if (t.k === 'str') return { t: 'str', v: t.v }
    if (t.k === 're') return { t: 're', v: regex(t.v) }
    if (t.k === 'call') return { t: 'call', name: t.v, args: take('(') ? list(')') : [] }
    at--
    const name = word()
    return take('[') ? { t: 'index', name, keys: list(']') } : { t: 'var', name }
  }

  const rules: Rule[] = []
  for (ends(); toks[at]!.k !== 'end'; ends()) rules.push(rule())
  return rules
}

const looksNumber = (s: string) => /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/.test(s)
const plain = (v: Raw): Value => (typeof v === 'object' ? v.field : v)
const num = (r: Raw) => {
  const v = plain(r)
  return typeof v === 'number' ? v : Number.parseFloat(v) || 0
}
const str = (r: Raw) => {
  const v = plain(r)
  return typeof v === 'number' ? String(Number.isInteger(v) ? v : Number(v.toPrecision(6))) : v
}

/** printf: %d %i %s %c %f %e %g %x %o %%, with - 0 + flags, width and precision. */
export function awkFormat(format: string, args: Raw[]): string {
  let i = 0
  return format.replace(/%([-0+ ]*)(\d+)?(?:\.(\d+))?([a-zA-Z%])/g, (all, flags: string, w, p, kind: string) => {
    if (kind === '%') return '%'
    const arg = args[i++] ?? ''
    const digits = p === undefined ? undefined : Number(p)
    let s: string
    if (kind === 'd' || kind === 'i') s = String(Math.trunc(num(arg)))
    else if (kind === 'f') s = num(arg).toFixed(digits ?? 6)
    else if (kind === 'e') s = num(arg).toExponential(digits ?? 6)
    else if (kind === 'g') s = String(Number(num(arg).toPrecision(digits || 6)))
    else if (kind === 'x' || kind === 'o') s = Math.trunc(num(arg)).toString(kind === 'x' ? 16 : 8)
    else if (kind === 'c') s = str(arg).slice(0, 1)
    else if (kind === 's') s = str(arg).slice(0, digits)
    else return all
    const number = 'difegxo'.includes(kind)
    if (number && flags.includes('+') && !s.startsWith('-')) s = `+${s}`
    const width = Number(w ?? 0)
    if (flags.includes('-')) return s.padEnd(width)
    if (!number || !flags.includes('0')) return s.padStart(width)
    const sign = /^[-+]/.exec(s)?.[0] ?? ''
    return sign + s.slice(sign.length).padStart(width - sign.length, '0')
  })
}

class Jump {
  readonly kind: 'next' | 'exit' | 'break' | 'continue'
  constructor(kind: Jump['kind']) {
    this.kind = kind
  }
}
/** A loop that never ends would freeze the page. */
const MAX_STEPS = 2_000_000

export function runAwk(
  lines: string[],
  program: string,
  sep?: string,
  assigns: Record<string, string> = {},
  /** Where each file's lines begin, for FNR and FILENAME (`NR == FNR` reads the first of two files). */
  files: { name: string; from: number }[] = [],
): string[] {
  const rules = parse(program)
  const vars: Record<string, Raw> = Object.create(null) as Record<string, Raw>
  Object.assign(vars, { FS: sep ?? ' ', OFS: ' ', ORS: '\n', SUBSEP: '\x1c', NR: 0 })
  for (const [k, v] of Object.entries(assigns)) vars[k] = { field: v }
  const arrays = new Map<string, Map<string, Raw>>()
  const array = (name: string) => {
    if (!arrays.has(name)) arrays.set(name, new Map())
    return arrays.get(name)!
  }
  let out = ''
  let record = ''
  let fields: string[] = []
  let steps = 0

  const cut = (text: string, by: string) => {
    if (by === ' ') return text.trim().split(/\s+/).filter(Boolean)
    if (text === '') return []
    return text.split(by.length === 1 ? by : regex(by))
  }
  const setRecord = (text: string) => {
    record = text
    fields = cut(text, str(vars.FS!))
  }
  const key = (keys: Expr[]) => keys.map((k) => str(value(k))).join(str(vars.SUBSEP!))
  const truth = (r: Raw) => {
    if (typeof r === 'object') return looksNumber(r.field) ? num(r) !== 0 : r.field !== ''
    return typeof r === 'number' ? r !== 0 : r !== ''
  }
  const pattern = (e: Expr) => (e.t === 're' ? e.v : regex(str(value(e))))

  function assign(to: Expr, v: Raw): Raw {
    if (to.t === 'index') array(to.name).set(key(to.keys), v)
    else if (to.t === 'field') {
      const n = Math.trunc(num(value(to.of)))
      if (n < 0) fail(`$${n}`)
      if (n === 0) setRecord(str(v))
      else {
        while (fields.length < n) fields.push('')
        fields[n - 1] = str(v)
        record = fields.join(str(vars.OFS!))
      }
    } else if (to.t === 'var') {
      if (to.name === 'NF') {
        fields = Array.from({ length: Math.max(0, Math.trunc(num(v))) }, (_, i) => fields[i] ?? '')
        record = fields.join(str(vars.OFS!))
      } else vars[to.name] = v
    } else fail('=')
    return v
  }

  function compare(op: string, a: Raw, b: Raw): boolean {
    const asNumber = (r: Raw) => r === UNSET || typeof r === 'number' || (typeof r === 'object' && looksNumber(r.field))
    const both = asNumber(a) && asNumber(b)
    const x = both ? num(a) : str(a)
    const y = both ? num(b) : str(b)
    if (op === '==') return x === y
    if (op === '!=') return x !== y
    if (op === '<') return x < y
    if (op === '>') return x > y
    return op === '<=' ? x <= y : x >= y
  }
  function math(op: string, a: number, b: number): number {
    if ((op === '/' || op === '%') && b === 0) throw new ToolError('division by zero')
    return op === '+'
      ? a + b
      : op === '-'
        ? a - b
        : op === '*'
          ? a * b
          : op === '/'
            ? a / b
            : op === '%'
              ? a % b
              : a ** b
  }

  function value(e: Expr): Raw {
    switch (e.t) {
      case 'num':
      case 'str':
        return e.v
      case 're':
        return e.v.test(record) ? 1 : 0
      case 'var':
        // A name never set is both "" and 0: compared as a number with numbers.
        return e.name === 'NF' ? fields.length : (vars[e.name] ?? UNSET)
      case 'index': {
        const a = array(e.name)
        const k = key(e.keys)
        if (!a.has(k)) a.set(k, UNSET)
        return a.get(k)!
      }
      case 'field': {
        const n = Math.trunc(num(value(e.of)))
        if (n < 0) return fail(`$${n}`)
        return { field: n === 0 ? record : (fields[n - 1] ?? '') }
      }
      case 'assign': {
        const v = value(e.value)
        return assign(e.to, e.op ? math(e.op, num(value(e.to)), num(v)) : v)
      }
      case 'step': {
        const before = num(value(e.to))
        assign(e.to, before + e.by)
        return e.prefix ? before + e.by : before
      }
      case 'un': {
        const v = value(e.a)
        return e.op === '()' ? v : e.op === '!' ? (truth(v) ? 0 : 1) : e.op === '-' ? -num(v) : num(v)
      }
      case 'cond':
        return truth(value(e.a)) ? value(e.b) : value(e.c)
      case 'in':
        return array(e.name).has(key(e.keys)) ? 1 : 0
      case 'call':
        return call(e.name, e.args)
      case 'bin': {
        if (e.op === '&&') return truth(value(e.a)) && truth(value(e.b)) ? 1 : 0
        if (e.op === '||') return truth(value(e.a)) || truth(value(e.b)) ? 1 : 0
        if (e.op === '~' || e.op === '!~') return pattern(e.b).test(str(value(e.a))) === (e.op === '~') ? 1 : 0
        const a = value(e.a)
        const b = value(e.b)
        if (e.op === ' ') return str(a) + str(b)
        if (/[<>=]/.test(e.op)) return compare(e.op, a, b) ? 1 : 0
        return math(e.op, num(a), num(b))
      }
    }
  }

  function call(name: string, args: Expr[]): Raw {
    const text = (i: number) => (args[i] ? str(value(args[i])) : '')
    if (name === 'length') {
      const a = args[0]
      if (a?.t === 'var' && arrays.has(a.name)) return array(a.name).size
      return (a ? text(0) : record).length
    }
    if (!args.length) return fail(name)
    if (name === 'int') return Math.trunc(num(value(args[0]!)))
    if (name === 'toupper') return text(0).toUpperCase()
    if (name === 'tolower') return text(0).toLowerCase()
    if (name === 'index') return text(0).indexOf(text(1)) + 1
    if (name === 'sprintf') return awkFormat(text(0), args.slice(1).map(value))
    if (name === 'substr') {
      const from = Math.round(num(value(args[1]!)))
      const to = args[2] ? from + Math.round(num(value(args[2]))) : Infinity
      return text(0).slice(Math.max(0, from - 1), Math.max(0, to - 1))
    }
    if (name === 'match') {
      const m = pattern(args[1]!).exec(text(0))
      vars.RSTART = m ? m.index + 1 : 0
      vars.RLENGTH = m ? m[0].length : -1
      return vars.RSTART
    }
    if (name === 'split') {
      const to = args[1]
      if (to?.t !== 'var') return fail('split')
      const by = args[2]
      const source = text(0)
      const parts = by?.t === 're' ? (source ? source.split(by.v) : []) : cut(source, by ? text(2) : str(vars.FS!))
      arrays.set(to.name, new Map(parts.map((p, i) => [String(i + 1), { field: p }])))
      return parts.length
    }
    // sub · gsub: `&` in the new text is what was found.
    const target: Expr = args[2] ?? { t: 'field', of: { t: 'num', v: 0 } }
    const found = pattern(args[0]!)
    const fresh = text(1)
    let n = 0
    const next = str(value(target)).replace(new RegExp(found.source, name === 'gsub' ? 'g' : ''), (m) => {
      n++
      return fresh.replace(/\\&|&/g, (x) => (x === '&' ? m : '&'))
    })
    if (n) assign(target, next)
    return n
  }

  function loop(body: Stmt): boolean {
    if (++steps > MAX_STEPS) throw new ToolError('반복이 끝나지 않아 멈췄어요')
    try {
      run(body)
    } catch (j) {
      if (j instanceof Jump && j.kind === 'break') return false
      if (!(j instanceof Jump && j.kind === 'continue')) throw j
    }
    return true
  }
  function run(s: Stmt): void {
    switch (s.t) {
      case 'block':
        return s.body.forEach(run)
      case 'expr':
        return void value(s.e)
      case 'print':
        out += (s.args.length ? s.args.map((a) => str(value(a))).join(str(vars.OFS!)) : record) + str(vars.ORS!)
        return
      case 'printf': {
        const [format, ...rest] = s.args.map(value)
        out += awkFormat(str(format!), rest)
        return
      }
      case 'if':
        if (truth(value(s.test))) run(s.then)
        else if (s.other) run(s.other)
        return
      case 'while':
        while (truth(value(s.test)) && loop(s.body));
        return
      case 'for':
        if (s.init) run(s.init)
        while ((!s.test || truth(value(s.test))) && loop(s.body)) if (s.next) run(s.next)
        return
      case 'forIn':
        for (const k of [...array(s.array).keys()]) {
          vars[s.name] = { field: k }
          if (!loop(s.body)) break
        }
        return
      case 'delete':
        if (s.keys) array(s.name).delete(key(s.keys))
        else array(s.name).clear()
        return
      case 'jump':
        throw new Jump(s.kind)
    }
  }

  function applies(r: Rule): boolean {
    if (!r.pattern) return true
    if (!r.until) return truth(value(r.pattern))
    if (!r.open && !truth(value(r.pattern))) return false
    r.open = !truth(value(r.until))
    return true
  }
  /** Runs the rules of one kind. False when the program said `exit`. */
  function phase(kind: Rule['kind']): boolean {
    try {
      for (const r of rules) if (r.kind === kind && applies(r)) run(r.body)
    } catch (j) {
      if (!(j instanceof Jump)) throw j
      return j.kind !== 'exit'
    }
    return true
  }

  if (phase('begin') && rules.some((r) => r.kind !== 'begin'))
    for (const [i, line] of lines.entries()) {
      vars.NR = num(vars.NR!) + 1
      const file = files.filter((f) => f.from <= i).at(-1)
      vars.FNR = file ? i - file.from + 1 : vars.NR
      if (file) vars.FILENAME = file.name
      setRecord(line)
      if (!phase('main')) break
    }
  phase('end')
  if (!out) return []
  return (out.endsWith('\n') ? out.slice(0, -1) : out).split('\n')
}

const UNSET: FieldText = { field: '' }
