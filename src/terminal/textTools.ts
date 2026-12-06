/**
 * The text tools of the shell (sort · uniq · cut · sed · awk · diff) as plain functions on lines,
 * so they can be tested without a disk. Each returns the output lines, or throws a `ToolError`
 * whose message is what the real tool would print.
 */

export class ToolError extends Error {}

/**
 * Options of one command: `-rn`, `-k 2`, `-k2`, `-t,` (letters in `withValue` take a value).
 * `stopAtWord`: everything from the first plain word on is left as it is (xargs <명령> <its options>).
 */
export function options(args: string[], withValue = '', stopAtWord = false) {
  const flags = new Set<string>()
  const values = new Map<string, string>()
  const rest: string[] = []
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!
    if (!/^-[a-zA-Z]/.test(a) || a === '-') {
      if (stopAtWord) {
        rest.push(...args.slice(i))
        break
      }
      rest.push(a)
      continue
    }
    for (let j = 1; j < a.length; j++) {
      const ch = a[j]!
      if (withValue.includes(ch)) {
        const value = a.slice(j + 1) || args[++i]
        if (value === undefined) throw new ToolError(`option requires an argument -- '${ch}'`)
        values.set(ch, value)
        break
      }
      flags.add(ch)
    }
  }
  return { flags, values, rest }
}

// ── sort · uniq · cut ──

const leadingNumber = (s: string) => {
  const m = /^\s*(-?\d+(?:\.\d+)?)/.exec(s)
  return m ? Number(m[1]) : 0
}

export interface SortOptions {
  reverse?: boolean
  numeric?: boolean
  unique?: boolean
  /** 1-based field to sort by (`-k`). */
  key?: number
  /** Field separator (`-t`); blanks when not given. */
  sep?: string
}

export function sortLines(lines: string[], o: SortOptions = {}): string[] {
  const keyOf = (line: string) => {
    if (!o.key) return line
    const fields = o.sep !== undefined ? line.split(o.sep) : line.trim().split(/\s+/)
    return fields.slice(o.key - 1).join(o.sep ?? ' ')
  }
  const compare = (a: string, b: string) => {
    const ka = keyOf(a)
    const kb = keyOf(b)
    const c = o.numeric ? leadingNumber(ka) - leadingNumber(kb) : ka < kb ? -1 : ka > kb ? 1 : 0
    // Equal keys: whole lines decide, as GNU sort does.
    return c || (a < b ? -1 : a > b ? 1 : 0)
  }
  let out = [...lines].sort(compare)
  if (o.reverse) out.reverse()
  if (o.unique) out = out.filter((l, i) => i === 0 || compare(out[i - 1]!, l) !== 0)
  return out
}

/** `uniq`: only neighbouring duplicates fold together (that is why it usually follows `sort`). */
export function uniqLines(
  lines: string[],
  o: { count?: boolean; repeated?: boolean; unique?: boolean } = {},
): string[] {
  const groups: { line: string; n: number }[] = []
  for (const line of lines) {
    const last = groups.at(-1)
    if (last && last.line === line) last.n++
    else groups.push({ line, n: 1 })
  }
  return groups
    .filter((g) => (o.repeated ? g.n > 1 : o.unique ? g.n === 1 : true))
    .map((g) => (o.count ? `${String(g.n).padStart(7)} ${g.line}` : g.line))
}

/** `1,3` · `2-4` · `-2` · `3-` → which 1-based positions to keep. */
export function parseList(list: string): (n: number) => boolean {
  const ranges = list.split(',').map((part) => {
    const m = /^(\d*)(-?)(\d*)$/.exec(part)
    if (!m || (!m[1] && !m[3])) throw new ToolError(`invalid field value '${part}'`)
    const from = m[1] ? Number(m[1]) : 1
    const to = m[2] ? (m[3] ? Number(m[3]) : Infinity) : from
    if (from < 1) throw new ToolError('fields are numbered from 1')
    return [from, to] as const
  })
  return (n) => ranges.some(([a, b]) => n >= a && n <= b)
}

export function cutLines(lines: string[], o: { fields?: string; chars?: string; delim?: string }): string[] {
  if (o.chars) {
    const keep = parseList(o.chars)
    return lines.map((l) => [...l].filter((_, i) => keep(i + 1)).join(''))
  }
  if (!o.fields) throw new ToolError('you must specify a list of bytes, characters, or fields')
  const keep = parseList(o.fields)
  const d = o.delim ?? '\t'
  if (d.length !== 1) throw new ToolError('the delimiter must be a single character')
  return lines.map((l) => {
    if (!l.includes(d)) return l // lines without the delimiter come through whole
    return l
      .split(d)
      .filter((_, i) => keep(i + 1))
      .join(d)
  })
}

// ── sed ──

type Address = { line: number } | { last: true } | { re: RegExp }

interface SedScript {
  from: Address | null
  to: Address | null
  cmd: 'p' | 'd' | 's'
  re?: RegExp
  replacement?: string
  global?: boolean
  print?: boolean
}

function sedRegex(source: string, flags: string): RegExp {
  // Basic regular expressions: \( \) \{ \} \+ \? \| are the special ones; ( ) { } + ? | are literal.
  let js = ''
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!
    if (ch === '\\' && i + 1 < source.length) {
      const next = source[++i]!
      js += '(){}+?|'.includes(next) ? next : `\\${next}`
    } else js += '(){}+?|'.includes(ch) ? `\\${ch}` : ch
  }
  try {
    return new RegExp(js, flags)
  } catch {
    throw new ToolError(`-e expression #1: invalid regular expression: ${source}`)
  }
}

/** Split `s/a/b/g` on its delimiter (any character; `\` escapes it). */
function splitOn(text: string, delim: string): string[] {
  const parts: string[] = ['']
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (ch === '\\' && text[i + 1] === delim) {
      parts[parts.length - 1] += delim
      i++
    } else if (ch === delim) parts.push('')
    else parts[parts.length - 1] += ch
  }
  return parts
}

function parseAddress(text: string): { addr: Address | null; rest: string } {
  if (text.startsWith('$')) return { addr: { last: true }, rest: text.slice(1) }
  const n = /^\d+/.exec(text)
  if (n) return { addr: { line: Number(n[0]) }, rest: text.slice(n[0].length) }
  if (text.startsWith('/')) {
    const end = text.indexOf('/', 1)
    if (end < 0) throw new ToolError('-e expression #1: unterminated address regex')
    return { addr: { re: sedRegex(text.slice(1, end), '') }, rest: text.slice(end + 1) }
  }
  return { addr: null, rest: text }
}

export function parseSed(script: string): SedScript {
  const first = parseAddress(script.trim())
  let rest = first.rest
  let to: Address | null = null
  if (first.addr && rest.startsWith(',')) {
    const second = parseAddress(rest.slice(1))
    if (!second.addr) throw new ToolError('-e expression #1: unexpected `,`')
    to = second.addr
    rest = second.rest
  }
  rest = rest.trim()
  const cmd = rest[0]
  if (cmd === 'p' || cmd === 'd') {
    if (rest.length > 1) throw new ToolError(`-e expression #1: extra characters after command`)
    return { from: first.addr, to, cmd }
  }
  if (cmd !== 's') throw new ToolError(`-e expression #1: unknown command: \`${cmd ?? ''}'`)
  const delim = rest[1]
  if (!delim) throw new ToolError("-e expression #1: unterminated `s' command")
  const parts = splitOn(rest.slice(2), delim)
  if (parts.length < 3) throw new ToolError("-e expression #1: unterminated `s' command")
  const [pattern, replacement, flags] = parts as [string, string, string]
  if (!/^[gip]*$/.test(flags)) throw new ToolError(`-e expression #1: unknown option to \`s'`)
  return {
    from: first.addr,
    to,
    cmd: 's',
    re: sedRegex(pattern, flags.includes('i') ? 'i' : ''),
    replacement,
    global: flags.includes('g'),
    print: flags.includes('p'),
  }
}

/** sed's replacement text: `&` is the match, `\1`… the groups, `\&` a literal `&`. */
function replaceWith(replacement: string) {
  return (match: string, ...groups: unknown[]) =>
    replacement.replace(/\\(\d)|\\(.)|&/g, (_all, digit: string | undefined, other: string | undefined) => {
      if (digit !== undefined) return String(groups[Number(digit) - 1] ?? '')
      if (other !== undefined) return other === 'n' ? '\n' : other
      return match
    })
}

/** Run one sed script over lines. `quiet` is `-n` (print only what `p` prints). */
export function runSed(lines: string[], script: string, quiet = false): string[] {
  const s = parseSed(script)
  const out: string[] = []
  const hits = (a: Address, line: string, n: number) =>
    'line' in a ? n === a.line : 'last' in a ? n === lines.length : a.re.test(line)
  let inRange = false
  lines.forEach((line, i) => {
    const n = i + 1
    let selected: boolean
    if (!s.from) selected = true
    else if (!s.to) selected = hits(s.from, line, n)
    else if (inRange) {
      selected = true
      const end = s.to
      if ('line' in end ? n >= end.line : hits(end, line, n)) inRange = false
    } else if (hits(s.from, line, n)) {
      selected = true
      // A line-number end that is already behind closes the range at once.
      inRange = !('line' in s.to && s.to.line <= n)
    } else selected = false

    let text = line
    if (selected && s.cmd === 'd') return
    if (selected && s.cmd === 's') {
      const re = s.global ? new RegExp(s.re!.source, s.re!.flags + 'g') : s.re!
      const changed = re.test(text)
      re.lastIndex = 0
      text = text.replace(re, replaceWith(s.replacement!))
      if (changed && s.print) out.push(text)
    }
    if (selected && s.cmd === 'p') out.push(text)
    if (!quiet) out.push(text)
  })
  return out
}

// ── awk (the everyday part: fields, patterns, print, sums) ──

type Value = string | number

interface AwkBlock {
  kind: 'begin' | 'main' | 'end'
  pattern: string | null
  body: string[]
}

/** Split on `sep` outside double quotes and slashes. */
function splitOutside(text: string, sep: string): string[] {
  const out: string[] = ['']
  let quote: string | null = null
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (quote) {
      if (ch === '\\') {
        out[out.length - 1] += ch + (text[++i] ?? '')
        continue
      }
      if (ch === quote) quote = null
    } else if (ch === '"') quote = ch
    else if (text.startsWith(sep, i)) {
      out.push('')
      i += sep.length - 1
      continue
    }
    out[out.length - 1] += ch
  }
  return out
}

function parseAwk(program: string): AwkBlock[] {
  const blocks: AwkBlock[] = []
  let i = 0
  const src = program.trim()
  while (i < src.length) {
    while (/[\s;]/.test(src[i] ?? '')) i++
    if (i >= src.length) break
    const open = (() => {
      let quote: string | null = null
      for (let j = i; j < src.length; j++) {
        const ch = src[j]
        if (quote) {
          if (ch === '\\') j++
          else if (ch === quote) quote = null
        } else if (ch === '"' || (ch === '/' && j === i)) quote = ch
        else if (ch === '{') return j
      }
      return -1
    })()
    const head = (open < 0 ? src.slice(i) : src.slice(i, open)).trim()
    let body: string[] = ['print $0']
    if (open >= 0) {
      const close = src.indexOf('}', open)
      if (close < 0) throw new ToolError(`syntax error at source line 1: missing }`)
      body = splitOutside(src.slice(open + 1, close), ';')
        .map((s) => s.trim())
        .filter(Boolean)
      i = close + 1
    } else i = src.length
    if (head === 'BEGIN') blocks.push({ kind: 'begin', pattern: null, body })
    else if (head === 'END') blocks.push({ kind: 'end', pattern: null, body })
    else blocks.push({ kind: 'main', pattern: head || null, body })
  }
  return blocks
}

const isNumeric = (v: Value) => typeof v === 'number' || /^\s*-?\d+(\.\d+)?\s*$/.test(v)
const num = (v: Value) => (typeof v === 'number' ? v : Number.parseFloat(v) || 0)
const str = (v: Value) => (typeof v === 'number' ? String(Number.isInteger(v) ? v : Number(v.toPrecision(6))) : v)

export function runAwk(lines: string[], program: string, sep?: string): string[] {
  const blocks = parseAwk(program)
  const vars: Record<string, Value> = {}
  const out: string[] = []
  let fields: string[] = []
  let record = ''
  let nr = 0

  const split = (line: string) =>
    sep === undefined || sep === ' ' ? line.trim().split(/\s+/).filter(Boolean) : line.split(sep)

  /** One term: $N · $NF · NR · NF · "text" · number · variable. */
  function term(t: string): Value {
    if (t.startsWith('"')) return t.slice(1, -1).replace(/\\t/g, '\t').replace(/\\n/g, '\n').replace(/\\"/g, '"')
    if (/^-?\d+(\.\d+)?$/.test(t)) return Number(t)
    if (t === 'NR') return nr
    if (t === 'NF') return fields.length
    if (t.startsWith('$')) {
      const inner = t.slice(1)
      const n = inner === 'NF' ? fields.length : inner.startsWith('(') ? num(expr(inner.slice(1, -1))) : Number(inner)
      if (!Number.isInteger(n) || n < 0) throw new ToolError(`syntax error at source line 1: ${t}`)
      return n === 0 ? record : (fields[n - 1] ?? '')
    }
    if (/^[A-Za-z_]\w*$/.test(t)) return vars[t] ?? ''
    throw new ToolError(`syntax error at source line 1: ${t}`)
  }

  /** Terms joined by + - * / or written side by side (joined as text). */
  function expr(text: string): Value {
    // Functions first: int(x) drops the fraction, length(x) counts characters (length alone: $0).
    const call = /\b(int|length)\(/.exec(text)
    if (call) {
      let depth = 1
      let end = call.index + call[0].length
      for (; end < text.length && depth; end++) depth += text[end] === '(' ? 1 : text[end] === ')' ? -1 : 0
      const inner = expr(text.slice(call.index + call[0].length, end - 1))
      const value = call[1] === 'int' ? Math.trunc(num(inner)) : str(inner).length
      return expr(text.slice(0, call.index) + String(value) + text.slice(end))
    }
    if (/\blength\b/.test(text)) return expr(text.replace(/\blength\b/, String(record.length)))
    const tokens = text.match(/"(?:[^"\\]|\\.)*"|\$\([^)]*\)|\$?[A-Za-z_]\w*|\$?\d+(?:\.\d+)?|[-+*/%]/g) ?? []
    let result: Value | null = null
    let op: string | null = null
    for (const tok of tokens) {
      if (/^[-+*/%]$/.test(tok)) {
        op = tok
        continue
      }
      const v = term(tok)
      if (result === null) result = v
      else if (op) {
        const a = num(result)
        const b = num(v)
        result = op === '+' ? a + b : op === '-' ? a - b : op === '*' ? a * b : op === '/' ? a / b : a % b
      } else result = str(result) + str(v)
      op = null
    }
    return result ?? ''
  }

  function test(pattern: string): boolean {
    const negate = pattern.startsWith('!')
    const p = negate ? pattern.slice(1).trim() : pattern
    let ok: boolean
    if (p.startsWith('/') && p.endsWith('/')) ok = new RegExp(p.slice(1, -1)).test(record)
    else {
      const m = /^(.+?)\s*(==|!=|>=|<=|>|<|~)\s*(.+)$/.exec(p)
      if (!m) ok = !!str(expr(p)) && expr(p) !== 0
      else {
        const [, l, cmp, r] = m as unknown as [string, string, string, string]
        if (cmp === '~') ok = new RegExp(r.replace(/^\/|\/$/g, '')).test(str(expr(l)))
        else {
          const a = expr(l)
          const b = expr(r)
          const both = isNumeric(a) && isNumeric(b)
          const x = both ? num(a) : str(a)
          const y = both ? num(b) : str(b)
          ok =
            cmp === '=='
              ? x === y
              : cmp === '!='
                ? x !== y
                : cmp === '>'
                  ? x > y
                  : cmp === '<'
                    ? x < y
                    : cmp === '>='
                      ? x >= y
                      : x <= y
        }
      }
    }
    return ok !== negate
  }

  function exec(stmt: string) {
    if (stmt === 'print') return void out.push(record)
    if (stmt.startsWith('print ') || stmt.startsWith('print(')) {
      const args = stmt.startsWith('print(') ? stmt.slice(6).replace(/\)$/, '') : stmt.slice(6)
      return void out.push(
        splitOutside(args, ',')
          .map((a) => str(expr(a.trim())))
          .join(' '),
      )
    }
    const inc = /^([A-Za-z_]\w*)(\+\+|--)$/.exec(stmt)
    if (inc) return void (vars[inc[1]!] = num(vars[inc[1]!] ?? 0) + (inc[2] === '++' ? 1 : -1))
    const assign = /^([A-Za-z_]\w*)\s*([-+*/]?=)\s*(.+)$/.exec(stmt)
    if (assign) {
      const [, name, op, rhs] = assign as unknown as [string, string, string, string]
      const v = expr(rhs)
      const cur = num(vars[name] ?? 0)
      vars[name] =
        op === '='
          ? v
          : op === '+='
            ? cur + num(v)
            : op === '-='
              ? cur - num(v)
              : op === '*='
                ? cur * num(v)
                : cur / num(v)
      return
    }
    throw new ToolError(`syntax error at source line 1: ${stmt}`)
  }

  for (const b of blocks) if (b.kind === 'begin') b.body.forEach(exec)
  for (const line of lines) {
    nr++
    record = line
    fields = split(line)
    for (const b of blocks) if (b.kind === 'main' && (!b.pattern || test(b.pattern))) b.body.forEach(exec)
  }
  record = ''
  fields = []
  for (const b of blocks) if (b.kind === 'end') b.body.forEach(exec)
  return out
}

// ── diff ──

export type DiffOp = { t: ' ' | '-' | '+'; s: string }

/** Line-by-line edit script (longest common subsequence). */
export function lineDiff(a: string[], b: string[]): DiffOp[] {
  const n = a.length
  const m = b.length
  const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0))
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
  const out: DiffOp[] = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({ t: ' ', s: a[i++] })
      j++
    } else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ t: '-', s: a[i++] })
    else out.push({ t: '+', s: b[j++] })
  }
  while (i < n) out.push({ t: '-', s: a[i++] })
  while (j < m) out.push({ t: '+', s: b[j++] })
  return out
}

/** Runs of changed lines, with where they sit in both files (1-based, 0 = before the first line). */
function changes(ops: DiffOp[]) {
  const out: { aStart: number; aLines: string[]; bStart: number; bLines: string[] }[] = []
  let ai = 0
  let bi = 0
  let cur: (typeof out)[number] | null = null
  for (const op of ops) {
    if (op.t === ' ') {
      cur = null
      ai++
      bi++
      continue
    }
    if (!cur) {
      cur = { aStart: ai, aLines: [], bStart: bi, bLines: [] }
      out.push(cur)
    }
    if (op.t === '-') {
      cur.aLines.push(op.s)
      ai++
    } else {
      cur.bLines.push(op.s)
      bi++
    }
  }
  return out
}

const range = (start: number, count: number) => (count > 1 ? `${start + 1},${start + count}` : `${start + count}`)

/** `diff a b`: the classic format (`3c3`, `< old`, `---`, `> new`). */
export function normalDiff(a: string[], b: string[]): string[] {
  const out: string[] = []
  for (const c of changes(lineDiff(a, b))) {
    const kind = !c.aLines.length ? 'a' : !c.bLines.length ? 'd' : 'c'
    const left = kind === 'a' ? String(c.aStart) : range(c.aStart, c.aLines.length)
    const right = kind === 'd' ? String(c.bStart) : range(c.bStart, c.bLines.length)
    out.push(`${left}${kind}${right}`)
    c.aLines.forEach((l) => out.push(`< ${l}`))
    if (kind === 'c') out.push('---')
    c.bLines.forEach((l) => out.push(`> ${l}`))
  }
  return out
}

/** `diff -u a b` (and git): hunks with three lines of context. Empty when the files are the same. */
export function unifiedDiff(a: string[], b: string[], context = 3): string[] {
  const ops = lineDiff(a, b)
  const out: string[] = []
  let k = 0
  while (k < ops.length) {
    if (ops[k]!.t === ' ') {
      k++
      continue
    }
    // Grow a hunk from this change until there are more than 2*context equal lines in a row.
    const start = Math.max(0, k - context)
    let end = k
    let quiet = 0
    for (let j = k; j < ops.length; j++) {
      if (ops[j]!.t === ' ') quiet++
      else {
        quiet = 0
        end = j
      }
      if (quiet > context * 2) break
    }
    const stop = Math.min(ops.length, end + context + 1)
    const before = ops.slice(0, start)
    const aFrom = before.filter((o) => o.t !== '+').length
    const bFrom = before.filter((o) => o.t !== '-').length
    const hunk = ops.slice(start, stop)
    const aCount = hunk.filter((o) => o.t !== '+').length
    const bCount = hunk.filter((o) => o.t !== '-').length
    const head = (from: number, count: number) =>
      count === 0 ? `${from},0` : count === 1 ? `${from + 1}` : `${from + 1},${count}`
    out.push(`@@ -${head(aFrom, aCount)} +${head(bFrom, bCount)} @@`)
    hunk.forEach((o) => out.push(`${o.t}${o.s}`))
    k = stop
  }
  return out
}
