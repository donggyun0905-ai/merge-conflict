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

/** `paste -d, a b`: the files side by side; `-s`: each file's lines on one line. */
export function pasteLines(files: string[][], o: { delim?: string; serial?: boolean } = {}): string[] {
  const seps = [...(o.delim ?? '\t').replace(/\\t/g, '\t').replace(/\\n/g, '\n')]
  const joined = (cells: string[]) =>
    cells.reduce((line, cell, i) => line + (i ? (seps[(i - 1) % seps.length] ?? '') : '') + cell, '')
  if (o.serial) return files.map(joined)
  return Array.from({ length: Math.max(0, ...files.map((f) => f.length)) }, (_, i) =>
    joined(files.map((f) => f[i] ?? '')),
  )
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
  cmd: 'p' | 'd' | 's' | 'a' | 'i' | 'c'
  re?: RegExp
  /** The line of `a` · `i` · `c`. */
  text?: string
  replacement?: string
  global?: boolean
  print?: boolean
}

const CLASSES: Record<string, string> = {
  digit: '0-9',
  alpha: 'A-Za-z',
  alnum: 'A-Za-z0-9',
  upper: 'A-Z',
  lower: 'a-z',
  space: '\\s',
  blank: ' \\t',
  punct: '!-\\/:-@\\[-`{-~',
  xdigit: '0-9A-Fa-f',
}

/**
 * A grep · sed pattern as a JavaScript one. In a basic pattern `\(` `\)` `\{` `\}` `\+` `\?` `\|` are the special
 * ones and ( ) { } + ? | are plain letters; an extended one (-E) is the other way round. `[...]` is a set in both.
 */
export function posixRegex(source: string, extended: boolean): string {
  let js = ''
  for (let i = 0; i < source.length; i++) {
    const ch = source[i]!
    if (ch === '[') {
      const set = /^\[\^?\]?(?:\[:\w+:\]|[^\]])*\]/.exec(source.slice(i))?.[0]
      if (set) {
        js += set
          .replace(/^(\[\^?)\]/, '$1\\]')
          .replace(/\[:(\w+):\]/g, (_, n: string) => CLASSES[n] ?? '')
          .replace(/^(\[\^?)([^]*)\]$/, (_, open: string, inner: string) => `${open}${inner.replace(/\[/g, '\\[')}]`)
        i += set.length - 1
        continue
      }
    }
    if (ch === '\\' && i + 1 < source.length) {
      const next = source[++i]!
      if (next === '<' || next === '>') js += '\\b'
      else js += !extended && '(){}+?|'.includes(next) ? next : `\\${next}`
    } else js += !extended && '(){}+?|'.includes(ch) ? `\\${ch}` : ch
  }
  return js
}

function sedRegex(source: string, flags: string, extended: boolean): RegExp {
  try {
    return new RegExp(posixRegex(source, extended), flags)
  } catch {
    throw new ToolError(`-e expression #1: invalid regular expression: ${source}`)
  }
}

/** Reads `a/b/` of `s/a/b/g` up to its delimiter (any character; `\` escapes it), and what follows. */
function readPart(text: string, delim: string): { part: string; rest: string } {
  let part = ''
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (ch === '\\' && text[i + 1] === delim) {
      part += delim
      i++
    } else if (ch === '\\') part += ch + (text[++i] ?? '')
    else if (ch === delim) return { part, rest: text.slice(i + 1) }
    else part += ch
  }
  throw new ToolError("-e expression #1: unterminated `s' command")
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

/** The commands of a script, one after another: `s/a/b/; /c/d`. `extended` is -E: ( ) { } + ? | need no backslash. */
export function parseSed(script: string, extended = false): SedScript[] {
  const out: SedScript[] = []
  let rest = script
  while ((rest = rest.replace(/^[\s;]+/, ''))) {
    const first = parseAddress(rest, extended)
    rest = first.rest
    let to: Address | null = null
    if (first.addr && rest.startsWith(',')) {
      const second = parseAddress(rest.slice(1), extended)
      if (!second.addr) throw new ToolError('-e expression #1: unexpected `,`')
      to = second.addr
      rest = second.rest
    }
    rest = rest.trimStart()
    const cmd = rest[0]
    const at = { from: first.addr, to }
    if (cmd === 'a' || cmd === 'i' || cmd === 'c') {
      // The text runs to the end of the line, `;` and all.
      const [, text = '', after = ''] = /^.\\?\s*([^\n]*)\n?([\s\S]*)$/.exec(rest)!
      if (!text) throw new ToolError("-e expression #1: expected \\ after `a', `c' or `i'")
      out.push({ ...at, cmd, text })
      rest = after
      continue
    }
    if (cmd === 'p' || cmd === 'd') {
      out.push({ ...at, cmd })
      rest = rest.slice(1)
    } else if (cmd === 's') {
      const delim = rest[1]
      if (!delim) throw new ToolError("-e expression #1: unterminated `s' command")
      const pattern = readPart(rest.slice(2), delim)
      const replacement = readPart(pattern.rest, delim)
      const flags = /^\w*/.exec(replacement.rest)![0]
      if (!/^[gip]*$/i.test(flags)) throw new ToolError("-e expression #1: unknown option to `s'")
      out.push({
        ...at,
        cmd: 's',
        re: sedRegex(pattern.part, /i/i.test(flags) ? 'i' : '', extended),
        replacement: replacement.part,
        global: flags.includes('g'),
        print: flags.includes('p'),
      })
      rest = replacement.rest.slice(flags.length)
    } else throw new ToolError(`-e expression #1: unknown command: \`${cmd ?? ''}'`)
    if (/^[^\s;]/.test(rest.trimStart()) && !/^\s*[;\n]/.test(rest))
      throw new ToolError(
        cmd === 's' ? "-e expression #1: unknown option to `s'" : '-e expression #1: extra characters after command',
      )
  }
  if (!out.length && script.trim()) throw new ToolError("-e expression #1: unknown command: `;'")
  return out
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

/** Run a sed script over lines. `quiet` is `-n` (print only what `p` prints). */
export function runSed(lines: string[], script: string, quiet = false, extended = false): string[] {
  const commands = parseSed(script, extended).map((s) => ({ s, inRange: false }))
  const out: string[] = []
  const hits = (a: Address, line: string, n: number) =>
    'line' in a ? n === a.line : 'last' in a ? n === lines.length : a.re.test(line)

  /** Whether this command is for this line; a range remembers that it is open. */
  const selects = (c: (typeof commands)[number], line: string, n: number): boolean => {
    const { from, to } = c.s
    if (!from) return true
    if (!to) return hits(from, line, n)
    if (c.inRange) {
      if ('line' in to ? n >= to.line : hits(to, line, n)) c.inRange = false
      return true
    }
    if (!hits(from, line, n)) return false
    // A line-number end that is already behind closes the range at once.
    c.inRange = !('line' in to && to.line <= n)
    return true
  }

  lines.forEach((line, i) => {
    let text = line
    const after: string[] = []
    let deleted = false
    for (const c of commands) {
      if (!selects(c, text, i + 1)) continue
      const { s } = c
      if (s.cmd === 'c') out.push(s.text!)
      if (s.cmd === 'd' || s.cmd === 'c') {
        deleted = true
        break
      }
      if (s.cmd === 'a') after.push(s.text!)
      if (s.cmd === 'i') out.push(s.text!)
      if (s.cmd === 'p') out.push(text)
      if (s.cmd === 's') {
        const re = s.global ? new RegExp(s.re!.source, s.re!.flags + 'g') : s.re!
        const changed = re.test(text)
        re.lastIndex = 0
        text = text.replace(re, replaceWith(s.replacement!))
        if (changed && s.print) out.push(text)
      }
    }
    if (!deleted && !quiet) out.push(text)
    out.push(...after)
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
