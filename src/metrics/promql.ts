import { RETENTION, STEP } from './series'
import type { Labels, SeriesDef } from './series'

/**
 * A small PromQL (docs/GAPS_PLAN.md G-5a): selectors with = != =~ !~ matchers and [5m] ranges,
 * rate · increase · irate · *_over_time · histogram_quantile · abs · round · clamp_min, the
 * aggregations sum · avg · min · max · count · topk · bottomk with by (…) / without (…), arithmetic
 * and comparisons (`bool` too) between vectors and numbers. Errors read like Prometheus's.
 */
export class PromQLError extends Error {}

export interface Sample {
  labels: Labels
  value: number
}
export type Value = { kind: 'scalar'; value: number } | { kind: 'vector'; samples: Sample[] }

// ── parsing ──

type Matcher = { name: string; op: '=' | '!=' | '=~' | '!~'; value: string }
type Node =
  | { t: 'num'; v: number }
  | { t: 'sel'; name: string | null; matchers: Matcher[]; range: number | null }
  | { t: 'call'; fn: string; args: Node[] }
  | { t: 'agg'; op: string; by: string[] | null; without: string[] | null; param: Node | null; arg: Node }
  | { t: 'bin'; op: string; bool: boolean; l: Node; r: Node }
  | { t: 'neg'; arg: Node }

const AGGS = ['sum', 'avg', 'min', 'max', 'count', 'topk', 'bottomk']
const RANGE_FNS = ['rate', 'increase', 'irate', 'avg_over_time', 'max_over_time', 'min_over_time', 'sum_over_time']
const FNS = [...RANGE_FNS, 'histogram_quantile', 'abs', 'round', 'clamp_min', 'clamp_max', 'vector', 'scalar']

type Tok = { k: 'id' | 'num' | 'str' | 'op' | 'dur'; v: string; at: number }

function lex(src: string): Tok[] {
  const out: Tok[] = []
  let i = 0
  while (i < src.length) {
    const c = src[i]!
    if (/\s/.test(c)) {
      i++
      continue
    }
    const rest = src.slice(i)
    let m: RegExpMatchArray | null
    if ((m = rest.match(/^\[(\d+)(ms|s|m|h|d)\]/))) {
      const n = Number(m[1])
      const mult = { ms: 0.001, s: 1, m: 60, h: 3600, d: 86400 }[m[2] as 'ms' | 's' | 'm' | 'h' | 'd']
      out.push({ k: 'dur', v: String(n * mult), at: i })
      i += m[0].length
    } else if ((m = rest.match(/^\d+(\.\d+)?(e[+-]?\d+)?/i))) {
      out.push({ k: 'num', v: m[0], at: i })
      i += m[0].length
    } else if ((m = rest.match(/^[a-zA-Z_:][a-zA-Z0-9_:]*/))) {
      out.push({ k: 'id', v: m[0], at: i })
      i += m[0].length
    } else if (c === '"' || c === "'" || c === '`') {
      const end = src.indexOf(c, i + 1)
      if (end < 0) throw new PromQLError(`1:${i + 1}: parse error: unterminated quoted string ${c}`)
      out.push({ k: 'str', v: src.slice(i + 1, end), at: i })
      i = end + 1
    } else if ((m = rest.match(/^(==|!=|>=|<=|=~|!~|[-+*/%^(){},=<>])/))) {
      out.push({ k: 'op', v: m[0], at: i })
      i += m[0].length
    } else if (c === '[') {
      throw new PromQLError(`1:${i + 1}: parse error: bad duration syntax: "${rest.slice(1, rest.indexOf(']'))}"`)
    } else throw new PromQLError(`1:${i + 1}: parse error: unexpected character: '${c}'`)
  }
  return out
}

const PREC: Record<string, number> = {
  '==': 1,
  '!=': 1,
  '>': 1,
  '<': 1,
  '>=': 1,
  '<=': 1,
  '+': 2,
  '-': 2,
  '*': 3,
  '/': 3,
  '%': 3,
  '^': 4,
}

export function parse(src: string): Node {
  const toks = lex(src)
  let p = 0
  const peek = () => toks[p]
  const fail = (msg: string): never => {
    throw new PromQLError(`1:${(peek()?.at ?? src.length) + 1}: parse error: ${msg}`)
  }
  const eat = (v: string) => {
    if (peek()?.v !== v) fail(`unexpected ${peek() ? `"${peek()!.v}"` : 'end of input'}, expected "${v}"`)
    p++
  }
  const labelList = (): string[] => {
    eat('(')
    const names: string[] = []
    while (peek() && peek()!.v !== ')') {
      const t = toks[p++]!
      if (t.k !== 'id') fail(`unexpected "${t.v}" in grouping opts, expected label`)
      names.push(t.v)
      if (peek()?.v === ',') p++
    }
    eat(')')
    return names
  }
  const matchers = (): Matcher[] => {
    eat('{')
    const ms: Matcher[] = []
    while (peek() && peek()!.v !== '}') {
      const name = toks[p++]!
      if (name.k !== 'id') fail(`unexpected "${name.v}" in label matching, expected label`)
      const op = toks[p++]
      if (!op || !['=', '!=', '=~', '!~'].includes(op.v)) fail('unexpected character inside braces')
      const val = toks[p++]
      if (!val || val.k !== 'str') fail(`unexpected "${val?.v ?? ''}" in label matching, expected string`)
      ms.push({ name: name.v, op: op!.v as Matcher['op'], value: val!.v })
      if (peek()?.v === ',') p++
    }
    eat('}')
    return ms
  }
  const primary = (): Node => {
    const t = peek()
    if (!t) return fail('unexpected end of input')
    if (t.v === '(') {
      p++
      const e = expr(0)
      eat(')')
      return e
    }
    if (t.v === '-') {
      p++
      return { t: 'neg', arg: primary() }
    }
    if (t.k === 'num') {
      p++
      return { t: 'num', v: Number(t.v) }
    }
    if (t.v === '{') return selectorRest(null)
    if (t.k === 'id') {
      p++
      if (AGGS.includes(t.v)) {
        let by: string[] | null = null
        let without: string[] | null = null
        const grouping = () => {
          if (peek()?.v === 'by') {
            p++
            by = labelList()
          } else if (peek()?.v === 'without') {
            p++
            without = labelList()
          }
        }
        grouping()
        eat('(')
        let param: Node | null = null
        if (t.v === 'topk' || t.v === 'bottomk') {
          param = expr(0)
          eat(',')
        }
        const arg = expr(0)
        eat(')')
        if (!by && !without) grouping()
        return { t: 'agg', op: t.v, by, without, param, arg }
      }
      if (peek()?.v === '(') {
        if (!FNS.includes(t.v)) throw new PromQLError(`1:${t.at + 1}: parse error: unknown function with name "${t.v}"`)
        p++
        const args: Node[] = []
        while (peek() && peek()!.v !== ')') {
          args.push(expr(0))
          if (peek()?.v === ',') p++
        }
        eat(')')
        return { t: 'call', fn: t.v, args }
      }
      return selectorRest(t.v)
    }
    return fail(`unexpected "${t.v}"`)
  }
  const selectorRest = (name: string | null): Node => {
    const ms = peek()?.v === '{' ? matchers() : []
    if (!name && !ms.some((m) => (m.op === '=' && m.value !== '') || (m.op === '=~' && m.value !== '.*')))
      fail('vector selector must contain at least one non-empty matcher')
    let range: number | null = null
    if (peek()?.k === 'dur') range = Number(toks[p++]!.v)
    return { t: 'sel', name, matchers: ms, range }
  }
  const expr = (min: number): Node => {
    let l = primary()
    for (;;) {
      const t = peek()
      if (!t || t.k !== 'op' || !(t.v in PREC) || PREC[t.v]! < min) break
      const prec = PREC[t.v]!
      p++
      let bool = false
      if (peek()?.v === 'bool') {
        p++
        bool = true
      }
      const r = expr(t.v === '^' ? prec : prec + 1)
      l = { t: 'bin', op: t.v, bool, l, r }
    }
    return l
  }
  const node = expr(0)
  if (p < toks.length) fail(`unexpected "${toks[p]!.v}"`)
  return node
}

// ── evaluation ──

const key = (l: Labels) =>
  JSON.stringify(
    Object.keys(l)
      .sort()
      .map((k) => [k, l[k]]),
  )
const dropName = (l: Labels) => {
  const rest = { ...l }
  delete rest.__name__
  return rest
}

function matches(l: Labels, name: string | null, ms: Matcher[]) {
  if (name && l.__name__ !== name) return false
  return ms.every((m) => {
    const v = l[m.name] ?? ''
    if (m.op === '=') return v === m.value
    if (m.op === '!=') return v !== m.value
    const re = new RegExp(`^(?:${m.value})$`)
    return m.op === '=~' ? re.test(v) : !re.test(v)
  })
}

interface Range {
  labels: Labels
  points: [number, number][]
}

export class Engine {
  readonly series: SeriesDef[]
  readonly now: number
  constructor(series: SeriesDef[], now: number) {
    this.series = series
    this.now = now
  }

  /** The time series in the store whose labels match (no evaluation). */
  select(name: string | null, ms: Matcher[]) {
    return this.series.filter((s) => matches(s.labels, name, ms))
  }

  /** Is a sample time inside what the store keeps? */
  private kept(t: number) {
    return t <= this.now && t > this.now - RETENTION
  }

  private rangeAt(n: Extract<Node, { t: 'sel' }>, t: number): Range[] {
    const out: Range[] = []
    const from = t - n.range!
    for (const s of this.select(n.name, n.matchers)) {
      const points: [number, number][] = []
      for (let u = Math.ceil((from + 0.001) / STEP) * STEP; u <= t; u += STEP)
        if (this.kept(u)) points.push([u, s.at(u)])
      if (points.length) out.push({ labels: s.labels, points })
    }
    return out
  }

  eval(n: Node, t: number): Value {
    switch (n.t) {
      case 'num':
        return { kind: 'scalar', value: n.v }
      case 'neg': {
        const v = this.eval(n.arg, t)
        return v.kind === 'scalar'
          ? { kind: 'scalar', value: -v.value }
          : { kind: 'vector', samples: v.samples.map((s) => ({ labels: dropName(s.labels), value: -s.value })) }
      }
      case 'sel': {
        if (n.range !== null)
          throw new PromQLError(
            'invalid expression type "range vector" for range query, must be Scalar or instant Vector (rate(…[5m]) 처럼 함수로 감싸요)',
          )
        const at = Math.floor(t / STEP) * STEP
        if (!this.kept(at)) return { kind: 'vector', samples: [] }
        return {
          kind: 'vector',
          samples: this.select(n.name, n.matchers).map((s) => ({ labels: s.labels, value: s.at(at) })),
        }
      }
      case 'call':
        return this.call(n, t)
      case 'agg':
        return this.agg(n, t)
      case 'bin':
        return this.bin(n, t)
    }
  }

  private vec(n: Node, t: number, where: string): Sample[] {
    const v = this.eval(n, t)
    if (v.kind !== 'vector') throw new PromQLError(`expected type instant vector in ${where}, got scalar`)
    return v.samples
  }

  private call(n: Extract<Node, { t: 'call' }>, t: number): Value {
    const fn = n.fn
    if (RANGE_FNS.includes(fn)) {
      const a = n.args[0]
      if (n.args.length !== 1) throw new PromQLError(`expected 1 argument(s) in call to "${fn}", got ${n.args.length}`)
      if (!a || a.t !== 'sel' || a.range === null)
        throw new PromQLError(`expected type range vector in call to function "${fn}", got instant vector`)
      const samples: Sample[] = []
      for (const r of this.rangeAt(a, t)) {
        const vs = r.points
        let value: number | null = null
        if (fn === 'avg_over_time') value = vs.reduce((s, [, v]) => s + v, 0) / vs.length
        else if (fn === 'max_over_time') value = Math.max(...vs.map(([, v]) => v))
        else if (fn === 'min_over_time') value = Math.min(...vs.map(([, v]) => v))
        else if (fn === 'sum_over_time') value = vs.reduce((s, [, v]) => s + v, 0)
        else if (vs.length >= 2) {
          // Counter resets (a restart) count from zero again.
          const pts = fn === 'irate' ? vs.slice(-2) : vs
          let inc = 0
          for (let i = 1; i < pts.length; i++) {
            const d = pts[i]![1] - pts[i - 1]![1]
            inc += d < 0 ? pts[i]![1] : d
          }
          const span = pts.at(-1)![0] - pts[0]![0]
          value = fn === 'increase' ? (inc / span) * a.range! : inc / span
        }
        if (value !== null) samples.push({ labels: dropName(r.labels), value })
      }
      return { kind: 'vector', samples }
    }
    if (fn === 'histogram_quantile') {
      if (n.args.length !== 2)
        throw new PromQLError(`expected 2 argument(s) in call to "histogram_quantile", got ${n.args.length}`)
      const q = this.eval(n.args[0]!, t)
      if (q.kind !== 'scalar') throw new PromQLError('expected type scalar in call to function "histogram_quantile"')
      const groups = new Map<string, { labels: Labels; buckets: [number, number][] }>()
      for (const s of this.vec(n.args[1]!, t, 'call to function "histogram_quantile"')) {
        if (s.labels.le === undefined) continue
        const { le, ...rest } = dropName(s.labels)
        const k = key(rest)
        const g = groups.get(k) ?? { labels: rest, buckets: [] }
        g.buckets.push([le === '+Inf' ? Infinity : Number(le), s.value])
        groups.set(k, g)
      }
      const samples: Sample[] = []
      for (const g of groups.values()) samples.push({ labels: g.labels, value: quantile(q.value, g.buckets) })
      return { kind: 'vector', samples }
    }
    if (fn === 'vector') {
      const v = this.eval(n.args[0]!, t)
      return { kind: 'vector', samples: [{ labels: {}, value: v.kind === 'scalar' ? v.value : NaN }] }
    }
    if (fn === 'scalar') {
      const v = this.vec(n.args[0]!, t, 'call to function "scalar"')
      return { kind: 'scalar', value: v.length === 1 ? v[0]!.value : NaN }
    }
    const v = this.vec(n.args[0]!, t, `call to function "${fn}"`)
    const k = n.args[1] ? this.eval(n.args[1], t) : null
    const kv = k?.kind === 'scalar' ? k.value : 0
    const f =
      fn === 'abs'
        ? Math.abs
        : fn === 'round'
          ? (x: number) => (k ? Math.round(x / kv) * kv : Math.round(x))
          : fn === 'clamp_min'
            ? (x: number) => Math.max(x, kv)
            : (x: number) => Math.min(x, kv)
    return { kind: 'vector', samples: v.map((s) => ({ labels: dropName(s.labels), value: f(s.value) })) }
  }

  private agg(n: Extract<Node, { t: 'agg' }>, t: number): Value {
    const v = this.vec(n.arg, t, `aggregation expression`)
    const groupOf = (l: Labels): Labels => {
      if (n.by) return Object.fromEntries(n.by.filter((k) => l[k] !== undefined).map((k) => [k, l[k]!]))
      if (n.without) {
        const out = dropName(l)
        for (const k of n.without) delete out[k]
        return out
      }
      return {}
    }
    const groups = new Map<string, { labels: Labels; items: Sample[] }>()
    for (const s of v) {
      const g = groupOf(s.labels)
      const k = key(g)
      const e = groups.get(k) ?? { labels: g, items: [] }
      e.items.push(s)
      groups.set(k, e)
    }
    if (n.op === 'topk' || n.op === 'bottomk') {
      const k = this.eval(n.param!, t)
      if (k.kind !== 'scalar')
        throw new PromQLError(`expected type scalar in aggregation parameter, got instant vector`)
      const out: Sample[] = []
      for (const g of groups.values()) {
        const sorted = [...g.items].sort((a, b) => (n.op === 'topk' ? b.value - a.value : a.value - b.value))
        out.push(...sorted.slice(0, Math.max(0, Math.floor(k.value))))
      }
      return { kind: 'vector', samples: out }
    }
    const samples: Sample[] = []
    for (const g of groups.values()) {
      const xs = g.items.map((s) => s.value)
      const value =
        n.op === 'sum'
          ? xs.reduce((a, b) => a + b, 0)
          : n.op === 'avg'
            ? xs.reduce((a, b) => a + b, 0) / xs.length
            : n.op === 'min'
              ? Math.min(...xs)
              : n.op === 'max'
                ? Math.max(...xs)
                : xs.length
      samples.push({ labels: g.labels, value })
    }
    return { kind: 'vector', samples }
  }

  private bin(n: Extract<Node, { t: 'bin' }>, t: number): Value {
    const l = this.eval(n.l, t)
    const r = this.eval(n.r, t)
    const cmp = ['==', '!=', '>', '<', '>=', '<='].includes(n.op)
    const f = (a: number, b: number): number => {
      switch (n.op) {
        case '+':
          return a + b
        case '-':
          return a - b
        case '*':
          return a * b
        case '/':
          return a / b
        case '%':
          return a % b
        case '^':
          return a ** b
        case '==':
          return Number(a === b)
        case '!=':
          return Number(a !== b)
        case '>':
          return Number(a > b)
        case '<':
          return Number(a < b)
        case '>=':
          return Number(a >= b)
        default:
          return Number(a <= b)
      }
    }
    if (l.kind === 'scalar' && r.kind === 'scalar') {
      if (cmp && !n.bool) throw new PromQLError('comparisons between scalars must use BOOL modifier')
      return { kind: 'scalar', value: f(l.value, r.value) }
    }
    const one = (s: Sample, other: number, left: boolean): Sample | null => {
      const res = left ? f(s.value, other) : f(other, s.value)
      if (cmp && !n.bool) return res ? { labels: s.labels, value: s.value } : null
      return { labels: dropName(s.labels), value: res }
    }
    if (l.kind === 'vector' && r.kind === 'scalar')
      return { kind: 'vector', samples: l.samples.map((s) => one(s, r.value, true)).filter((s) => !!s) }
    if (l.kind === 'scalar' && r.kind === 'vector')
      return { kind: 'vector', samples: r.samples.map((s) => one(s, l.value, false)).filter((s) => !!s) }
    // Vector with vector: one-to-one on the same labels (the metric name aside).
    const rv = (r as { samples: Sample[] }).samples
    const right = new Map<string, Sample>()
    for (const s of rv) {
      const k = key(dropName(s.labels))
      if (right.has(k))
        throw new PromQLError(
          'found duplicate series for the match group on the right hand-side of the operation: many-to-many matching not allowed: matching labels must be unique on one side (sum by (…) 로 양쪽 라벨을 맞춰요)',
        )
      right.set(k, s)
    }
    const out: Sample[] = []
    for (const s of (l as { samples: Sample[] }).samples) {
      const o = right.get(key(dropName(s.labels)))
      if (!o) continue
      const res = f(s.value, o.value)
      if (cmp && !n.bool) {
        if (res) out.push({ labels: s.labels, value: s.value })
      } else out.push({ labels: dropName(s.labels), value: res })
    }
    return { kind: 'vector', samples: out }
  }
}

/** Prometheus's bucketQuantile: linear inside the bucket the rank falls in. */
function quantile(q: number, buckets: [number, number][]): number {
  if (q < 0) return -Infinity
  if (q > 1) return Infinity
  const bs = [...buckets].sort((a, b) => a[0] - b[0])
  if (bs.length < 2 || bs.at(-1)![0] !== Infinity) return NaN
  const total = bs.at(-1)![1]
  if (total === 0) return NaN
  const rank = q * total
  let i = bs.findIndex(([, c]) => c >= rank)
  if (i === bs.length - 1) return bs[bs.length - 2]![0]
  if (i < 0) i = bs.length - 1
  const [upper, count] = bs[i]!
  const [lower, prev] = i === 0 ? [0, 0] : bs[i - 1]!
  if (count === prev) return upper
  return lower + ((upper - lower) * (rank - prev)) / (count - prev)
}

/** Evaluate an expression at one time (seconds). */
export function instant(series: SeriesDef[], now: number, expr: string, at: number = now): Value {
  return new Engine(series, now).eval(parse(expr), at)
}

/** Evaluate at every step from start to end: one line of points per label set. */
export function range(series: SeriesDef[], now: number, expr: string, start: number, end: number, step: number) {
  const e = new Engine(series, now)
  const node = parse(expr)
  const lines = new Map<string, { labels: Labels; points: [number, number][] }>()
  for (let t = start; t <= end; t += step) {
    const v = e.eval(node, t)
    const samples = v.kind === 'scalar' ? [{ labels: {}, value: v.value }] : v.samples
    for (const s of samples) {
      const k = key(s.labels)
      const line = lines.get(k) ?? { labels: s.labels, points: [] }
      line.points.push([t, s.value])
      lines.set(k, line)
    }
  }
  return [...lines.values()]
}

/** `up{instance="web-01:8080", job="commute-api"}` (name first, labels sorted). */
export function seriesName(l: Labels) {
  const rest = Object.keys(l)
    .filter((k) => k !== '__name__')
    .sort()
    .map((k) => `${k}="${l[k]}"`)
    .join(', ')
  return `${l.__name__ ?? ''}{${rest}}`
}

/** A value as Prometheus prints it (shortest exact form, Inf · NaN). */
export function showValue(v: number) {
  if (Number.isNaN(v)) return 'NaN'
  if (v === Infinity) return '+Inf'
  if (v === -Infinity) return '-Inf'
  return String(Math.round(v * 1e9) / 1e9)
}
