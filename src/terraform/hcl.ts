/**
 * HCL, as far as a Terraform configuration of buckets and IAM users needs it: blocks with labels,
 * attributes, strings with `${…}`, heredocs, lists, objects, references, function calls, the
 * conditional and the usual operators. `parse` keeps expressions as trees: they are worked out later
 * (engine.ts), when it is known which values exist already and which only after the apply.
 */
export type Expr =
  | { k: 'lit'; v: string | number | boolean | null }
  | { k: 'tpl'; parts: (string | Expr)[] }
  | { k: 'ref'; path: string[] }
  | { k: 'index'; of: Expr; at: Expr }
  | { k: 'get'; of: Expr; name: string }
  | { k: 'list'; items: Expr[] }
  | { k: 'obj'; entries: [Expr, Expr][] }
  | { k: 'call'; fn: string; args: Expr[] }
  | { k: 'bin'; op: string; a: Expr; b: Expr }
  | { k: 'not'; a: Expr }
  | { k: 'neg'; a: Expr }
  | { k: 'if'; c: Expr; a: Expr; b: Expr }

export interface Attr {
  name: string
  expr: Expr
  line: number
}
export interface Block {
  type: string
  labels: string[]
  attrs: Attr[]
  blocks: Block[]
  file: string
  line: number
}

/** A mistake in the configuration, printed the way Terraform prints it (with the file and the line). */
export class TfError extends Error {
  readonly detail: string
  readonly at?: { file: string; line: number; text?: string }
  constructor(title: string, detail = '', at?: { file: string; line: number; text?: string }) {
    super(title)
    this.detail = detail
    this.at = at
  }
}

interface Tok {
  t: 'id' | 'num' | 'str' | 'op' | 'nl' | 'end'
  v: string
  line: number
  parts?: (string | Expr)[]
}

const OPS = ['==', '!=', '<=', '>=', '&&', '||', '=>', '...']

function lex(src: string, file: string, line0 = 1): Tok[] {
  const out: Tok[] = []
  let i = 0
  let line = line0
  const rows = src.split('\n')
  const fail = (title: string, detail: string) =>
    new TfError(title, detail, { file, line, text: rows[line - line0]?.trim() })

  /** From just after the opening quote (or the heredoc's text): literal pieces and `${…}` parts. */
  const template = (stop: (at: number) => boolean, escapes: boolean) => {
    const parts: (string | Expr)[] = []
    let text = ''
    while (!stop(i)) {
      if (i >= src.length) throw fail('Unterminated template string', '따옴표 (") 를 닫지 않았어요.')
      const c = src[i]!
      if (c === '$' && src[i + 1] === '$' && src[i + 2] === '{') {
        text += '${'
        i += 3
      } else if (c === '$' && src[i + 1] === '{') {
        let depth = 1
        let j = i + 2
        while (j < src.length && depth) {
          if (src[j] === '{') depth++
          else if (src[j] === '}') depth--
          j++
        }
        if (depth) throw fail('Unclosed template interpolation sequence', '${ 를 } 로 닫지 않았어요.')
        if (text) parts.push(text)
        text = ''
        parts.push(new Parser(lex(src.slice(i + 2, j - 1), file, line), file).only())
        i = j
      } else if (escapes && c === '\\') {
        const n = src[i + 1]
        text += n === 'n' ? '\n' : n === 't' ? '\t' : (n ?? '')
        i += 2
      } else {
        if (c === '\n') {
          if (escapes) throw fail('Invalid multi-line string', '따옴표 문자열은 한 줄이에요. 여러 줄은 <<EOF 로 써요.')
          line++
        }
        text += c
        i++
      }
    }
    if (text || !parts.length) parts.push(text)
    return parts
  }

  while (i < src.length) {
    const c = src[i]!
    if (c === '\n') {
      out.push({ t: 'nl', v: '\n', line })
      line++
      i++
    } else if (/\s/.test(c)) i++
    else if (c === '#' || (c === '/' && src[i + 1] === '/')) while (i < src.length && src[i] !== '\n') i++
    else if (c === '/' && src[i + 1] === '*') {
      const end = src.indexOf('*/', i)
      const upTo = end < 0 ? src.length : end + 2
      line += src.slice(i, upTo).split('\n').length - 1
      i = upTo
    } else if (c === '"') {
      i++
      const start = line
      const parts = template((at) => src[at] === '"', true)
      i++
      out.push({ t: 'str', v: '', parts, line: start })
    } else if (c === '<' && src[i + 1] === '<') {
      const m = /^<<(-?)([A-Za-z_]\w*)[ \t]*\n/.exec(src.slice(i))
      if (!m) throw fail('Invalid expression', '<<EOF 다음은 줄을 바꿔요.')
      const start = line
      i += m[0].length
      line++
      const rest = src.slice(i)
      const close = new RegExp(`^[ \\t]*${m[2]}[ \\t]*$`, 'm').exec(rest)
      if (!close) throw fail('Unterminated template string', `여러 줄 글이 ${m[2]} 로 끝나지 않았어요.`)
      const stopAt = i + close.index
      const from = i
      if (m[1]) {
        // <<- : the smallest indent is taken off every line.
        const body = rest.slice(0, close.index)
        const pad = Math.min(
          ...body
            .split('\n')
            .filter((l) => l.trim())
            .map((l) => /^[ \t]*/.exec(l)![0].length),
        )
        const flat = body.replace(new RegExp(`^[ \\t]{0,${Number.isFinite(pad) ? pad : 0}}`, 'gm'), '')
        const inner = lex(`"${flat.replace(/[\\"]/g, '\\$&').replaceAll('\n', '\\n')}"`, file, line)
        out.push({ t: 'str', v: '', parts: inner[0]!.parts, line: start })
        line += body.split('\n').length - 1
      } else out.push({ t: 'str', v: '', parts: template((at) => at >= stopAt, false), line: start })
      i = from + close.index + close[0].length
    } else if (/\d/.test(c)) {
      const m = /^\d+(\.\d+)?/.exec(src.slice(i))![0]
      out.push({ t: 'num', v: m, line })
      i += m.length
    } else if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][\w-]*/.exec(src.slice(i))![0]
      out.push({ t: 'id', v: m, line })
      i += m.length
    } else {
      const two = OPS.find((o) => src.startsWith(o, i))
      const v = two ?? c
      if (!two && !'{}[]()=,.:?!<>+-*/%'.includes(c))
        throw fail(
          'Invalid character',
          `이 글자는 여기에 쓸 수 없어요: ${c}${c === "'" ? ' (HCL 의 문자열은 큰따옴표만)' : ''}`,
        )
      out.push({ t: 'op', v, line })
      i += v.length
    }
  }
  out.push({ t: 'end', v: '', line })
  return out
}

const PRECEDENCE = [['||'], ['&&'], ['==', '!='], ['<', '>', '<=', '>='], ['+', '-'], ['*', '/', '%']]

class Parser {
  private i = 0
  /** Inside ( ) and [ ] a line break means nothing. */
  private deep = 0
  private readonly toks: Tok[]
  private readonly file: string
  private readonly rows: string[]
  constructor(toks: Tok[], file: string, rows: string[] = []) {
    this.toks = toks
    this.file = file
    this.rows = rows
  }

  private get cur() {
    if (this.deep) while (this.toks[this.i]!.t === 'nl') this.i++
    return this.toks[this.i]!
  }
  private is(v: string) {
    return this.cur.t === 'op' && this.cur.v === v
  }
  private take(v: string) {
    if (!this.is(v)) return false
    this.i++
    return true
  }
  private need(v: string, what: string) {
    if (!this.take(v)) throw this.bad(what)
  }
  private lines() {
    while (this.toks[this.i]!.t === 'nl') this.i++
  }
  private bad(detail: string, title = 'Invalid expression') {
    const line = this.toks[this.i]!.line
    return new TfError(title, detail, { file: this.file, line, text: this.rows[line - 1]?.trim() })
  }

  /** The whole text is one expression (what stands in `${…}`). */
  only(): Expr {
    this.deep++
    const e = this.expr()
    if (this.cur.t !== 'end') throw this.bad('${ } 안의 식을 읽을 수 없어요.')
    return e
  }

  body(end: '}' | 'end'): Pick<Block, 'attrs' | 'blocks'> {
    const attrs: Attr[] = []
    const blocks: Block[] = []
    for (;;) {
      this.lines()
      const t = this.toks[this.i]!
      if (end === 'end' ? t.t === 'end' : t.t === 'op' && t.v === '}') {
        this.i++
        return { attrs, blocks }
      }
      if (t.t === 'end') throw this.bad('블록을 } 로 닫지 않았어요.', 'Unclosed configuration block')
      if (t.t !== 'id')
        throw this.bad('여기에는 `이름 = 값` 이나 `블록 {` 이 와야 해요.', 'Argument or block definition required')
      this.i++
      if (this.take('=')) {
        const twin = attrs.find((a) => a.name === t.v)
        if (twin) throw this.bad(`"${t.v}" 를 두 번 썼어요 (${twin.line}번째 줄).`, 'Attribute redefined')
        attrs.push({ name: t.v, expr: this.expr(), line: t.line })
        const n = this.toks[this.i]!
        if (n.t !== 'nl' && n.t !== 'end' && !(n.t === 'op' && n.v === '}'))
          throw this.bad('값 다음에는 줄을 바꿔요. 한 줄에 하나씩 써요.', 'Missing newline after argument')
        continue
      }
      const labels: string[] = []
      for (;;) {
        const l = this.toks[this.i]!
        if (l.t === 'str') labels.push(l.parts!.join(''))
        else if (l.t === 'id') labels.push(l.v)
        else break
        this.i++
      }
      if (!this.take('{')) throw this.bad(`\`${t.v} = 값\` 이나 \`${t.v} { … }\` 로 써요.`, 'Invalid block definition')
      const kept = this.deep
      this.deep = 0
      blocks.push({ type: t.v, labels, ...this.body('}'), file: this.file, line: t.line })
      this.deep = kept
    }
  }

  expr(): Expr {
    const c = this.binary(0)
    if (!this.take('?')) return c
    const a = this.expr()
    this.need(':', '조건식은 `조건 ? 참일 때 : 거짓일 때` 예요.')
    return { k: 'if', c, a, b: this.expr() }
  }

  private binary(level: number): Expr {
    if (level === PRECEDENCE.length) return this.unary()
    let a = this.binary(level + 1)
    while (this.cur.t === 'op' && PRECEDENCE[level]!.includes(this.cur.v)) {
      const op = this.cur.v
      this.i++
      a = { k: 'bin', op, a, b: this.binary(level + 1) }
    }
    return a
  }

  private unary(): Expr {
    if (this.take('!')) return { k: 'not', a: this.unary() }
    if (this.take('-')) return { k: 'neg', a: this.unary() }
    let e = this.atom()
    for (;;) {
      if (this.is('.')) {
        this.i++
        const n = this.cur
        if (n.t !== 'id') throw this.bad('점 (.) 다음에는 이름이 와요.')
        this.i++
        e = e.k === 'ref' ? { k: 'ref', path: [...e.path, n.v] } : { k: 'get', of: e, name: n.v }
      } else if (this.is('[')) {
        this.i++
        this.deep++
        const at = this.expr()
        this.need(']', '] 로 닫아요.')
        this.deep--
        e = { k: 'index', of: e, at }
      } else return e
    }
  }

  private atom(): Expr {
    const t = this.cur
    if (t.t === 'num') {
      this.i++
      return { k: 'lit', v: Number(t.v) }
    }
    if (t.t === 'str') {
      this.i++
      return t.parts!.length === 1 && typeof t.parts![0] === 'string'
        ? { k: 'lit', v: t.parts![0] }
        : { k: 'tpl', parts: t.parts! }
    }
    if (this.take('(')) {
      this.deep++
      const e = this.expr()
      this.need(')', ') 로 닫아요.')
      this.deep--
      return e
    }
    if (this.take('[')) {
      this.deep++
      const items: Expr[] = []
      if (this.is('for') || (this.cur.t === 'id' && this.cur.v === 'for'))
        throw this.bad('[for …] 식은 이 연습용 Terraform 에 없어요. 목록을 그대로 써요.', 'Unsupported expression')
      while (!this.is(']')) {
        items.push(this.expr())
        if (!this.take(',')) break
      }
      this.need(']', '목록은 [a, b] 처럼 쉼표로 나누고 ] 로 닫아요.')
      this.deep--
      return { k: 'list', items }
    }
    if (this.take('{')) {
      const kept = this.deep
      this.deep = 0
      const entries: [Expr, Expr][] = []
      for (;;) {
        this.lines()
        if (this.take('}')) break
        const k = this.cur
        let key: Expr
        if (k.t === 'id') {
          this.i++
          key = { k: 'lit', v: k.v }
        } else key = this.atom()
        if (!this.take('=') && !this.take(':')) throw this.bad('`이름 = 값` 으로 써요.', 'Missing attribute value')
        entries.push([key, this.expr()])
        this.take(',')
        const n = this.toks[this.i]!
        if (n.t !== 'nl' && !(n.t === 'op' && n.v === '}') && this.toks[this.i - 1]!.v !== ',')
          throw this.bad('값마다 줄을 바꾸거나 쉼표로 나눠요.', 'Missing attribute separator')
      }
      this.deep = kept
      return { k: 'obj', entries }
    }
    if (t.t === 'id') {
      this.i++
      if (t.v === 'true' || t.v === 'false') return { k: 'lit', v: t.v === 'true' }
      if (t.v === 'null') return { k: 'lit', v: null }
      if (this.take('(')) {
        this.deep++
        const args: Expr[] = []
        while (!this.is(')')) {
          args.push(this.expr())
          if (!this.take(',')) break
        }
        this.need(')', '함수는 ) 로 닫아요.')
        this.deep--
        return { k: 'call', fn: t.v, args }
      }
      return { k: 'ref', path: [t.v] }
    }
    throw this.bad('여기에 값이 있어야 해요.')
  }
}

export function parse(src: string, file: string): Pick<Block, 'attrs' | 'blocks'> {
  return new Parser(lex(src, file), file, src.split('\n')).body('end')
}

/** Every reference in an expression: `aws_s3_bucket.logs.id` → ['aws_s3_bucket', 'logs', 'id']. */
export function refsOf(e: Expr): string[][] {
  switch (e.k) {
    case 'lit':
      return []
    case 'ref':
      return [e.path]
    case 'tpl':
      return e.parts.flatMap((p) => (typeof p === 'string' ? [] : refsOf(p)))
    case 'list':
      return e.items.flatMap(refsOf)
    case 'obj':
      return e.entries.flat().flatMap(refsOf)
    case 'call':
      return e.args.flatMap(refsOf)
    case 'index':
      return [...refsOf(e.of), ...refsOf(e.at)]
    case 'get':
      return refsOf(e.of)
    case 'bin':
      return [...refsOf(e.a), ...refsOf(e.b)]
    case 'not':
    case 'neg':
      return refsOf(e.a)
    case 'if':
      return [...refsOf(e.c), ...refsOf(e.a), ...refsOf(e.b)]
  }
}

/** `terraform fmt`: two spaces a level, and the `=` of neighbouring lines under each other. */
export function format(src: string): string {
  const out: string[] = []
  let depth = 0
  let heredoc: string | null = null
  let run: { at: number; left: string; right: string }[] = []
  const flush = () => {
    const w = Math.max(0, ...run.map((r) => r.left.length))
    for (const r of run) out[r.at] = `${r.left.padEnd(w)} = ${r.right}`
    run = []
  }
  for (const raw of src.replace(/\s+$/, '').split('\n')) {
    if (heredoc) {
      out.push(raw)
      if (raw.trim() === heredoc) heredoc = null
      continue
    }
    const text = raw.trim()
    const bare = text.replace(/"(?:[^"\\]|\\.)*"/g, '""').replace(/(#|\/\/).*$/, '')
    const closing = /^[}\])]/.test(bare)
    const net = (bare.match(/[{[(]/g) ?? []).length - (bare.match(/[}\])]/g) ?? []).length
    if (closing) flush()
    const level = Math.max(0, closing ? depth - 1 : depth)
    const pad = '  '.repeat(level)
    const m = /^([\w-]+|"[^"]*")\s*=(?![=>])\s*(.*)$/.exec(text)
    if (!text) {
      flush()
      if (out.length && out.at(-1) !== '') out.push('')
    } else if (m) {
      run.push({ at: out.length, left: pad + m[1], right: m[2]! })
      out.push('')
      // A value that opens lines of its own ends the column.
      if (net > 0) flush()
    } else {
      flush()
      out.push(pad + text.replace(/\s*\{$/, ' {').replace(/^\{$/, '{'))
    }
    depth = Math.max(0, depth + net)
    const h = /<<-?([A-Za-z_]\w*)$/.exec(text)
    if (h) {
      flush()
      heredoc = h[1]!
    }
  }
  flush()
  return out.join('\n') + '\n'
}
