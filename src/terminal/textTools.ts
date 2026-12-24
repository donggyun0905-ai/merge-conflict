/**
 * The text tools of the shell (sort · uniq · cut · sed · diff; awk is in awk.ts) as plain functions on lines,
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

/** One `-k`: fields `from` to `to` (to the end of the line when not given), with its own `n` · `r`. */
export interface SortKey {
  from: number
  to?: number
  numeric?: boolean
  reverse?: boolean
}

export interface SortOptions {
  reverse?: boolean
  numeric?: boolean
  unique?: boolean
  /** The fields to sort by (`-k`), the first one that differs decides. */
  keys?: SortKey[]
  /** Field separator (`-t`); blanks when not given. */
  sep?: string
}

/** `3` · `3nr` · `1,1` · `3,3nr` → a key; throws the way sort complains. */
export function sortKey(text: string): SortKey {
  const m = /^(\d+)([nr]*)(?:,(\d+)([nr]*))?$/.exec(text)
  if (!m || Number(m[1]) < 1) throw new ToolError(`invalid number at field start: invalid count at start of '${text}'`)
  const flags = m[2]! + (m[4] ?? '')
  return {
    from: Number(m[1]),
    ...(m[3] ? { to: Number(m[3]) } : {}),
    ...(flags ? { numeric: flags.includes('n'), reverse: flags.includes('r') } : {}),
  }
}

export function sortLines(lines: string[], o: SortOptions = {}): string[] {
  const fieldsOf = (line: string, k: SortKey) =>
    (o.sep !== undefined ? line.split(o.sep) : line.trim().split(/\s+/)).slice(k.from - 1, k.to).join(o.sep ?? ' ')
  const order = (a: string, b: string, numeric = false) =>
    numeric ? leadingNumber(a) - leadingNumber(b) : a < b ? -1 : a > b ? 1 : 0
  const compareKeys = (a: string, b: string) => {
    if (!o.keys?.length) return order(a, b, o.numeric) * (o.reverse ? -1 : 1)
    for (const k of o.keys) {
      // A key with its own letters does not take the options given to the whole command.
      const own = k.numeric !== undefined || k.reverse !== undefined
      const c = order(fieldsOf(a, k), fieldsOf(b, k), own ? k.numeric : o.numeric)
      if (c) return (own ? k.reverse : o.reverse) ? -c : c
    }
    return 0
  }
  // Equal keys: whole lines decide, as GNU sort does.
  const compare = (a: string, b: string) => compareKeys(a, b) || order(a, b) * (o.reverse ? -1 : 1)
  const out = [...lines].sort(compare)
  return o.unique ? out.filter((l, i) => i === 0 || compareKeys(out[i - 1]!, l) !== 0) : out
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

function sedRegex(source: string, flags: string, extended: boolean): RegExp {
  // Basic regular expressions: \( \) \{ \} \+ \? \| are the special ones; ( ) { } + ? | are literal.
  let js = extended ? source : ''
  for (let i = 0; i < source.length && !extended; i++) {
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

function parseAddress(text: string, extended: boolean): { addr: Address | null; rest: string } {
  if (text.startsWith('$')) return { addr: { last: true }, rest: text.slice(1) }
  const n = /^\d+/.exec(text)
  if (n) return { addr: { line: Number(n[0]) }, rest: text.slice(n[0].length) }
  if (text.startsWith('/')) {
    const end = text.indexOf('/', 1)
    if (end < 0) throw new ToolError('-e expression #1: unterminated address regex')
    return { addr: { re: sedRegex(text.slice(1, end), '', extended) }, rest: text.slice(end + 1) }
  }
  return { addr: null, rest: text }
}

/** `extended` is -E: ( ) { } + ? | mean something without a backslash. */
export function parseSed(script: string, extended = false): SedScript {
  const first = parseAddress(script.trim(), extended)
  let rest = first.rest
  let to: Address | null = null
  if (first.addr && rest.startsWith(',')) {
    const second = parseAddress(rest.slice(1), extended)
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
    re: sedRegex(pattern, flags.includes('i') ? 'i' : '', extended),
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
export function runSed(lines: string[], script: string, quiet = false, extended = false): string[] {
  const s = parseSed(script, extended)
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
