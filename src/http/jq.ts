/**
 * A small jq (1.7): the filters a backend developer types every day on API answers.
 * Paths (`.a.b`, `.a[0]`, `.[]`, `.a?`), pipes, `,`, `//`, comparisons, `and` / `or`, `+ - * /`,
 * array and object construction, string interpolation is left out. Built-ins: length, keys,
 * values, map, select, sort, sort_by, group_by, unique, unique_by, min, max, min_by, max_by,
 * add, first, last, reverse, has, contains, to_entries, from_entries, tostring, tonumber,
 * type, not, empty, join, split, ascii_downcase, ascii_upcase, test, startswith, endswith,
 * limit, range, any, all, flatten, del, paths-free. Output is like jq: two-space indent,
 * `-c` compact, `-r` raw strings, `-e` exit 1 on false / null.
 */

export interface JqResult {
  out: string
  err: string
  code: number
}

type Json = null | boolean | number | string | Json[] | { [k: string]: Json }

export class JqError extends Error {}

// ---------- tokens ----------

type Tok =
  | { t: 'num'; v: number }
  | { t: 'str'; v: string }
  | { t: 'id'; v: string }
  | { t: 'field'; v: string }
  | { t: 'op'; v: string }

function tokenize(src: string): Tok[] {
  const toks: Tok[] = []
  let i = 0
  while (i < src.length) {
    const c = src[i]!
    if (/\s/.test(c)) {
      i++
      continue
    }
    if (c === '#') {
      while (i < src.length && src[i] !== '\n') i++
      continue
    }
    if (c === '"') {
      let s = ''
      i++
      while (i < src.length && src[i] !== '"') {
        if (src[i] === '\\') {
          const n = src[i + 1]
          s += n === 'n' ? '\n' : n === 't' ? '\t' : (n ?? '')
          i += 2
        } else s += src[i++]
      }
      if (src[i] !== '"') throw new JqError('syntax error, unexpected end of file (unterminated string)')
      i++
      toks.push({ t: 'str', v: s })
      continue
    }
    if (/[0-9]/.test(c)) {
      const m = src.slice(i).match(/^\d+(\.\d+)?([eE][+-]?\d+)?/)!
      toks.push({ t: 'num', v: Number(m[0]) })
      i += m[0].length
      continue
    }
    if (c === '.' && /[A-Za-z_]/.test(src[i + 1] ?? '')) {
      const m = src.slice(i + 1).match(/^[A-Za-z_][A-Za-z0-9_]*/)!
      toks.push({ t: 'field', v: m[0] })
      i += 1 + m[0].length
      continue
    }
    if (c === '.' && src[i + 1] === '"') {
      // ."key with space"
      const end = src.indexOf('"', i + 2)
      if (end < 0) throw new JqError('syntax error, unexpected end of file (unterminated string)')
      toks.push({ t: 'field', v: src.slice(i + 2, end) })
      i = end + 1
      continue
    }
    if (/[A-Za-z_$]/.test(c)) {
      const m = src.slice(i).match(/^\$?[A-Za-z_][A-Za-z0-9_]*/)!
      toks.push({ t: 'id', v: m[0] })
      i += m[0].length
      continue
    }
    const two = src.slice(i, i + 2)
    if (['==', '!=', '<=', '>=', '//', '|='].includes(two)) {
      toks.push({ t: 'op', v: two })
      i += 2
      continue
    }
    if ('.|,()[]{}:<>+-*/?;%'.includes(c)) {
      toks.push({ t: 'op', v: c })
      i++
      continue
    }
    throw new JqError(`syntax error, unexpected INVALID_CHARACTER (${c})`)
  }
  return toks
}

// ---------- tree ----------

type Node =
  | { k: 'id' }
  | { k: 'lit'; v: Json }
  | { k: 'index'; of: Node; key: Node | null; opt: boolean } // key null = .[]
  | { k: 'slice'; of: Node; from: Node | null; to: Node | null }
  | { k: 'pipe'; a: Node; b: Node }
  | { k: 'comma'; a: Node; b: Node }
  | { k: 'bin'; op: string; a: Node; b: Node }
  | { k: 'neg'; a: Node }
  | { k: 'arr'; of: Node | null }
  | { k: 'obj'; fields: { key: Node; val: Node | null }[] }
  | { k: 'call'; name: string; args: Node[] }
  | { k: 'try'; a: Node }

function parse(src: string): Node {
  const toks = tokenize(src)
  let p = 0
  const peek = () => toks[p]
  const isOp = (v: string) => {
    const t = toks[p]
    return t?.t === 'op' && t.v === v
  }
  const isId = (v: string) => {
    const t = toks[p]
    return t?.t === 'id' && t.v === v
  }
  const expect = (v: string) => {
    if (!isOp(v)) {
      const t = peek()
      throw new JqError(`syntax error, unexpected ${t ? `'${String(t.v)}'` : 'end of file'}, expecting '${v}'`)
    }
    p++
  }

  function pipe(): Node {
    let a = comma()
    while (isOp('|')) {
      p++
      a = { k: 'pipe', a, b: comma() }
    }
    return a
  }
  function comma(): Node {
    let a = alt()
    while (isOp(',')) {
      p++
      a = { k: 'comma', a, b: alt() }
    }
    return a
  }
  function alt(): Node {
    let a = or()
    while (isOp('//')) {
      p++
      a = { k: 'bin', op: '//', a, b: or() }
    }
    return a
  }
  function or(): Node {
    let a = and()
    while (isId('or')) {
      p++
      a = { k: 'bin', op: 'or', a, b: and() }
    }
    return a
  }
  function and(): Node {
    let a = cmp()
    while (isId('and')) {
      p++
      a = { k: 'bin', op: 'and', a, b: cmp() }
    }
    return a
  }
  function cmp(): Node {
    const a = add()
    for (const op of ['==', '!=', '<=', '>=', '<', '>'])
      if (isOp(op)) {
        p++
        return { k: 'bin', op, a, b: add() }
      }
    return a
  }
  function add(): Node {
    let a = mul()
    while (isOp('+') || isOp('-')) {
      const op = (peek() as { v: string }).v
      p++
      a = { k: 'bin', op, a, b: mul() }
    }
    return a
  }
  function mul(): Node {
    let a = unary()
    while (isOp('*') || isOp('/') || isOp('%')) {
      const op = (peek() as { v: string }).v
      p++
      a = { k: 'bin', op, a, b: unary() }
    }
    return a
  }
  function unary(): Node {
    if (isOp('-')) {
      p++
      return { k: 'neg', a: postfix() }
    }
    return postfix()
  }
  function brackets(of: Node): Node {
    // after '['
    if (isOp(']')) {
      p++
      return { k: 'index', of, key: null, opt: false }
    }
    if (isOp(':')) {
      p++
      const to = pipe()
      expect(']')
      return { k: 'slice', of, from: null, to }
    }
    const key = pipe()
    if (isOp(':')) {
      p++
      const to = isOp(']') ? null : pipe()
      expect(']')
      return { k: 'slice', of, from: key, to }
    }
    expect(']')
    return { k: 'index', of, key, opt: false }
  }
  function postfix(): Node {
    let n = primary()
    for (;;) {
      const t = peek()
      if (t?.t === 'field') {
        p++
        n = { k: 'index', of: n, key: { k: 'lit', v: t.v }, opt: false }
      } else if (isOp('.') && toks[p + 1]?.t === 'op' && (toks[p + 1] as { v: string }).v === '[') {
        p += 2
        n = brackets(n)
      } else if (isOp('.') && toks[p + 1]?.t === 'str') {
        p++
        const key = (toks[p++] as { v: string }).v
        n = { k: 'index', of: n, key: { k: 'lit', v: key }, opt: false }
      } else if (isOp('[')) {
        p++
        n = brackets(n)
      } else if (isOp('?')) {
        p++
        n = n.k === 'index' ? { ...n, opt: true } : { k: 'try', a: n }
      } else return n
    }
  }
  function primary(): Node {
    const t = peek()
    if (!t) throw new JqError('syntax error, unexpected end of file')
    if (t.t === 'num') {
      p++
      return { k: 'lit', v: t.v }
    }
    if (t.t === 'str') {
      p++
      return { k: 'lit', v: t.v }
    }
    if (t.t === 'field') {
      p++
      return { k: 'index', of: { k: 'id' }, key: { k: 'lit', v: t.v }, opt: false }
    }
    if (t.t === 'id') {
      p++
      if (t.v === 'null') return { k: 'lit', v: null }
      if (t.v === 'true') return { k: 'lit', v: true }
      if (t.v === 'false') return { k: 'lit', v: false }
      if (t.v === 'if') {
        const c = pipe()
        if (!isId('then')) throw new JqError("syntax error, expecting 'then'")
        p++
        const a = pipe()
        let b: Node = { k: 'id' }
        if (isId('elif')) throw new JqError('elif 는 이 연습용 jq 에서 안 돼요: if … then … else (if …) end 로 써요')
        if (isId('else')) {
          p++
          b = pipe()
        }
        if (!isId('end')) throw new JqError("syntax error, expecting 'end'")
        p++
        return { k: 'call', name: '__if', args: [c, a, b] }
      }
      const args: Node[] = []
      if (isOp('(')) {
        p++
        args.push(pipe())
        while (isOp(';')) {
          p++
          args.push(pipe())
        }
        expect(')')
      }
      return { k: 'call', name: t.v, args }
    }
    if (t.v === '.') {
      p++
      const n = peek()
      if (n?.t === 'op' && n.v === '[') {
        p++
        return brackets({ k: 'id' })
      }
      if (n?.t === 'str') {
        p++
        return { k: 'index', of: { k: 'id' }, key: { k: 'lit', v: n.v }, opt: false }
      }
      return { k: 'id' }
    }
    if (t.v === '(') {
      p++
      const n = pipe()
      expect(')')
      return n
    }
    if (t.v === '[') {
      p++
      if (isOp(']')) {
        p++
        return { k: 'arr', of: null }
      }
      const n = pipe()
      expect(']')
      return { k: 'arr', of: n }
    }
    if (t.v === '{') {
      p++
      const fields: { key: Node; val: Node | null }[] = []
      while (!isOp('}')) {
        const kt = peek()
        let key: Node
        if (kt?.t === 'id' || kt?.t === 'str') {
          p++
          key = { k: 'lit', v: kt.v }
        } else if (kt?.t === 'op' && kt.v === '(') {
          p++
          key = pipe()
          expect(')')
        } else throw new JqError(`syntax error, unexpected ${kt ? `'${String(kt.v)}'` : 'end of file'} in object`)
        let val: Node | null = null
        if (isOp(':')) {
          p++
          val = alt()
        }
        fields.push({ key, val })
        if (!isOp(',')) break
        p++
      }
      expect('}')
      return { k: 'obj', fields }
    }
    throw new JqError(`syntax error, unexpected '${t.v}'`)
  }

  const n = pipe()
  if (p < toks.length) throw new JqError(`syntax error, unexpected '${String(toks[p]!.v)}', expecting end of file`)
  return n
}

// ---------- evaluation ----------

const typeOf = (v: Json): string =>
  v === null ? 'null' : Array.isArray(v) ? 'array' : typeof v === 'object' ? 'object' : (typeof v as string)

const show = (v: Json) => {
  const s = JSON.stringify(v)
  return s.length > 11 ? `${s.slice(0, 10)}...` : s
}

const truthy = (v: Json) => v !== null && v !== false

function order(v: Json): number {
  return ['null', 'boolean', 'number', 'string', 'array', 'object'].indexOf(typeOf(v))
}

/** jq's total order: null < false < true < numbers < strings < arrays < objects. */
export function compare(a: Json, b: Json): number {
  const oa = order(a)
  const ob = order(b)
  if (oa !== ob) return oa - ob
  if (typeof a === 'boolean') return Number(a) - Number(b as boolean)
  if (typeof a === 'number') return a - (b as number)
  if (typeof a === 'string') return a < (b as string) ? -1 : a > (b as string) ? 1 : 0
  if (Array.isArray(a)) {
    const bb = b as Json[]
    for (let i = 0; i < Math.min(a.length, bb.length); i++) {
      const c = compare(a[i]!, bb[i]!)
      if (c) return c
    }
    return a.length - bb.length
  }
  if (a === null) return 0
  const ka = Object.keys(a).sort()
  const kb = Object.keys(b as object).sort()
  const c = compare(ka, kb)
  if (c) return c
  for (const k of ka) {
    const d = compare((a as Record<string, Json>)[k]!, (b as Record<string, Json>)[k]!)
    if (d) return d
  }
  return 0
}

const equal = (a: Json, b: Json) => compare(a, b) === 0

function index(v: Json, key: Json): Json {
  if (v === null) return null
  if (typeof key === 'string') {
    if (typeof v !== 'object' || Array.isArray(v)) throw new JqError(`Cannot index ${typeOf(v)} with "${key}"`)
    return (v as Record<string, Json>)[key] ?? null
  }
  if (typeof key === 'number') {
    if (!Array.isArray(v)) throw new JqError(`Cannot index ${typeOf(v)} with number`)
    const i = Math.floor(key)
    return v[i < 0 ? v.length + i : i] ?? null
  }
  throw new JqError(`Cannot index ${typeOf(v)} with ${typeOf(key)}`)
}

function each(v: Json): Json[] {
  if (Array.isArray(v)) return v
  if (v !== null && typeof v === 'object') return Object.values(v)
  throw new JqError(`Cannot iterate over ${typeOf(v)}${v === null ? '' : ` (${show(v)})`}`)
}

function arith(op: string, a: Json, b: Json): Json {
  if (op === '+') {
    if (a === null) return b
    if (b === null) return a
    if (typeof a === 'number' && typeof b === 'number') return a + b
    if (typeof a === 'string' && typeof b === 'string') return a + b
    if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b]
    if (typeOf(a) === 'object' && typeOf(b) === 'object') return { ...(a as object), ...(b as object) } as Json
  } else if (op === '-') {
    if (typeof a === 'number' && typeof b === 'number') return a - b
    if (Array.isArray(a) && Array.isArray(b)) return a.filter((x) => !b.some((y) => equal(x, y)))
  } else if (op === '*') {
    if (typeof a === 'number' && typeof b === 'number') return a * b
  } else if (op === '/') {
    if (typeof a === 'number' && typeof b === 'number') {
      if (b === 0) throw new JqError(`${a} and ${b} cannot be divided because the divisor is zero`)
      return a / b
    }
    if (typeof a === 'string' && typeof b === 'string') return a.split(b)
  } else if (op === '%') {
    if (typeof a === 'number' && typeof b === 'number') {
      if (Math.trunc(b) === 0) throw new JqError(`${a} and ${b} cannot be divided because the divisor is zero`)
      return Math.trunc(a) % Math.trunc(b)
    }
  }
  const verb = { '+': 'added', '-': 'subtracted', '*': 'multiplied', '/': 'divided', '%': 'divided' }[op]
  throw new JqError(`${typeOf(a)} (${show(a)}) and ${typeOf(b)} (${show(b)}) cannot be ${verb}`)
}

function length(v: Json): number {
  if (v === null) return 0
  if (typeof v === 'boolean') throw new JqError(`boolean (${v}) has no length`)
  if (typeof v === 'number') return Math.abs(v)
  if (typeof v === 'string') return [...v].length
  if (Array.isArray(v)) return v.length
  return Object.keys(v).length
}

function needArray(name: string, v: Json): Json[] {
  if (!Array.isArray(v)) throw new JqError(`Cannot ${name} ${typeOf(v)}${v === null ? '' : ` (${show(v)})`}`)
  return v
}

function one(n: Node, v: Json): Json {
  const r = run(n, v)
  return r[0] ?? null
}

function run(n: Node, v: Json): Json[] {
  switch (n.k) {
    case 'id':
      return [v]
    case 'lit':
      return [n.v]
    case 'pipe':
      return run(n.a, v).flatMap((x) => run(n.b, x))
    case 'comma':
      return [...run(n.a, v), ...run(n.b, v)]
    case 'neg':
      return run(n.a, v).map((x) => {
        if (typeof x !== 'number') throw new JqError(`${typeOf(x)} (${show(x)}) cannot be negated`)
        return -x
      })
    case 'index':
      return run(n.of, v).flatMap((x) => {
        try {
          if (!n.key) return each(x)
          return run(n.key, v).map((k) => index(x, k))
        } catch (e) {
          if (n.opt && e instanceof JqError) return []
          throw e
        }
      })
    case 'slice':
      return run(n.of, v).map((x) => {
        if (x === null) return null
        if (typeof x !== 'string' && !Array.isArray(x)) throw new JqError(`Cannot index ${typeOf(x)} with object`)
        const from = n.from ? (one(n.from, v) as number) : 0
        const to = n.to ? (one(n.to, v) as number) : x.length
        return x.slice(from, to) as Json
      })
    case 'try':
      try {
        return run(n.a, v)
      } catch (e) {
        if (e instanceof JqError) return []
        throw e
      }
    case 'arr':
      return [n.of ? run(n.of, v) : []]
    case 'obj': {
      let outs: Record<string, Json>[] = [{}]
      for (const f of n.fields) {
        const keys = run(f.key, v)
        const next: Record<string, Json>[] = []
        for (const o of outs)
          for (const k of keys) {
            if (typeof k !== 'string') throw new JqError(`Object keys must be strings`)
            const vals = f.val ? run(f.val, v) : [index(v, k)]
            for (const val of vals) next.push({ ...o, [k]: val })
          }
        outs = next
      }
      return outs
    }
    case 'bin': {
      if (n.op === 'and' || n.op === 'or') {
        return run(n.a, v).flatMap((a) => {
          if (n.op === 'and' && !truthy(a)) return [false]
          if (n.op === 'or' && truthy(a)) return [true]
          return run(n.b, v).map((b) => truthy(b))
        })
      }
      if (n.op === '//') {
        let got: Json[] = []
        try {
          got = run(n.a, v).filter(truthy)
        } catch (e) {
          if (!(e instanceof JqError)) throw e
        }
        return got.length ? got : run(n.b, v)
      }
      const out: Json[] = []
      for (const b of run(n.b, v))
        for (const a of run(n.a, v)) {
          const c = compare(a, b)
          if (n.op === '==') out.push(c === 0)
          else if (n.op === '!=') out.push(c !== 0)
          else if (n.op === '<') out.push(c < 0)
          else if (n.op === '<=') out.push(c <= 0)
          else if (n.op === '>') out.push(c > 0)
          else if (n.op === '>=') out.push(c >= 0)
          else out.push(arith(n.op, a, b))
        }
      return out
    }
    case 'call':
      return call(n.name, n.args, v)
  }
}

function sortBy(arr: Json[], keyOf: (x: Json) => Json): Json[] {
  return arr
    .map((x, i) => ({ x, k: keyOf(x), i }))
    .sort((a, b) => compare(a.k, b.k) || a.i - b.i)
    .map((e) => e.x)
}

function call(name: string, args: Node[], v: Json): Json[] {
  const arg = (i: number) => args[i]!
  const arity = (n: number) => {
    if (args.length !== n) throw new JqError(`${name}/${args.length} is not defined`)
  }
  switch (name) {
    case '__if':
      return run(arg(0), v).flatMap((c) => run(truthy(c) ? arg(1) : arg(2), v))
    case 'empty':
      return []
    case 'error':
      throw new JqError(args.length ? String(one(arg(0), v)) : `${show(v)} (not a string)`)
    case 'not':
      return [!truthy(v)]
    case 'length':
      arity(0)
      return [length(v)]
    case 'utf8bytelength':
      return [new TextEncoder().encode(String(v)).length]
    case 'keys':
    case 'keys_unsorted': {
      if (Array.isArray(v)) return [v.map((_, i) => i)]
      if (v === null || typeof v !== 'object') throw new JqError(`${typeOf(v)} (${show(v)}) has no keys`)
      const ks = Object.keys(v)
      return [name === 'keys' ? ks.sort() : ks]
    }
    case 'values':
      return v === null ? [] : [v]
    case 'has': {
      const k = one(arg(0), v)
      if (Array.isArray(v)) return [typeof k === 'number' && k >= 0 && k < v.length]
      if (v !== null && typeof v === 'object') return [typeof k === 'string' && k in v]
      throw new JqError(`Cannot check whether ${typeOf(v)} has a ${typeOf(k)} key`)
    }
    case 'map':
      arity(1)
      return [each(v).flatMap((x) => run(arg(0), x))]
    case 'map_values': {
      if (Array.isArray(v)) return [v.map((x) => one(arg(0), x))]
      const o: Record<string, Json> = {}
      for (const [k, x] of Object.entries(v as Record<string, Json>)) o[k] = one(arg(0), x)
      return [o]
    }
    case 'select':
      arity(1)
      return run(arg(0), v).some(truthy) ? [v] : []
    case 'sort':
      return [sortBy(needArray('sort', v), (x) => x)]
    case 'sort_by':
      return [sortBy(needArray('sort', v), (x) => run(arg(0), x))]
    case 'group_by': {
      const sorted = sortBy(needArray('group', v), (x) => run(arg(0), x))
      const groups: Json[][] = []
      let last: Json = null
      for (const x of sorted) {
        const k = run(arg(0), x)
        if (!groups.length || !equal(k, last)) groups.push([])
        groups[groups.length - 1]!.push(x)
        last = k
      }
      return [groups]
    }
    case 'unique':
    case 'unique_by': {
      const keyOf = (x: Json) => (name === 'unique' ? x : run(arg(0), x))
      const sorted = sortBy(needArray('unique', v), keyOf)
      const out: Json[] = []
      for (const x of sorted) if (!out.length || !equal(keyOf(out[out.length - 1]!), keyOf(x))) out.push(x)
      return [out]
    }
    case 'min':
    case 'max':
    case 'min_by':
    case 'max_by': {
      const arr = needArray(name, v)
      if (!arr.length) return [null]
      const keyOf = (x: Json) => (args.length ? run(arg(0), x) : x)
      const sorted = sortBy(arr, keyOf)
      return [name.startsWith('min') ? sorted[0]! : sorted[sorted.length - 1]!]
    }
    case 'add': {
      const arr = each(v)
      return [arr.reduce<Json>((a, b) => arith('+', a, b), null)]
    }
    case 'IN':
      arity(1)
      return [run(arg(0), v).some((x) => equal(x, v))]
    case 'any':
      return [each(v).some((x) => (args.length ? run(arg(0), x).some(truthy) : truthy(x)))]
    case 'all':
      return [each(v).every((x) => (args.length ? run(arg(0), x).some(truthy) : truthy(x)))]
    case 'flatten': {
      const depth = args.length ? (one(arg(0), v) as number) : 1e9
      const flat = (a: Json[], d: number): Json[] =>
        a.flatMap((x) => (Array.isArray(x) && d > 0 ? flat(x, d - 1) : [x]))
      return [flat(needArray('flatten', v), depth)]
    }
    case 'first':
      return args.length ? run(arg(0), v).slice(0, 1) : [index(v, 0)]
    case 'last':
      return args.length ? run(arg(0), v).slice(-1) : [index(v, -1)]
    case 'limit': {
      const n = one(arg(0), v) as number
      return run(arg(1), v).slice(0, Math.max(0, n))
    }
    case 'range': {
      const from = args.length > 1 ? (one(arg(0), v) as number) : 0
      const to = one(arg(args.length > 1 ? 1 : 0), v) as number
      const out: number[] = []
      for (let i = from; i < to; i++) out.push(i)
      return out
    }
    case 'reverse':
      if (typeof v === 'string') return [[...v].reverse().join('')]
      return [v === null ? [] : [...needArray('reverse', v)].reverse()]
    case 'contains': {
      const b = one(arg(0), v)
      const has = (a: Json, b: Json): boolean => {
        if (typeof a === 'string' && typeof b === 'string') return a.includes(b)
        if (Array.isArray(a) && Array.isArray(b)) return b.every((y) => a.some((x) => has(x, y)))
        if (typeOf(a) === 'object' && typeOf(b) === 'object')
          return Object.entries(b as Record<string, Json>).every(
            ([k, y]) => k in (a as object) && has((a as Record<string, Json>)[k]!, y),
          )
        if (typeOf(a) !== typeOf(b))
          throw new JqError(
            `${typeOf(a)} (${show(a)}) and ${typeOf(b)} (${show(b)}) cannot have their containment checked`,
          )
        return equal(a, b)
      }
      return [has(v, b)]
    }
    case 'to_entries':
      return [Object.entries(v as Record<string, Json>).map(([key, value]) => ({ key, value }))]
    case 'from_entries': {
      const o: Record<string, Json> = {}
      for (const e of needArray('from_entries', v) as Record<string, Json>[])
        o[String(e.key ?? e.k ?? e.name)] = e.value ?? e.v ?? null
      return [o]
    }
    case 'with_entries':
      return call(
        'from_entries',
        [],
        one({ k: 'call', name: 'map', args }, one({ k: 'call', name: 'to_entries', args: [] }, v)),
      )
    case 'del': {
      const target = args[0]!
      if (target.k !== 'index' || target.of.k !== 'id' || !target.key) throw new JqError('del 은 del(.키) 모양만 돼요')
      const key = one(target.key, v)
      if (Array.isArray(v)) return [v.filter((_, i) => i !== key)]
      const o = { ...(v as Record<string, Json>) }
      delete o[String(key)]
      return [o]
    }
    case 'tostring':
      return [typeof v === 'string' ? v : JSON.stringify(v)]
    case 'tonumber': {
      if (typeof v === 'number') return [v]
      const n = Number(v)
      if (typeof v !== 'string' || v.trim() === '' || Number.isNaN(n))
        throw new JqError(`Cannot parse '${String(v)}' as JSON`)
      return [n]
    }
    case 'type':
      return [typeOf(v)]
    case 'join': {
      const sep = String(one(arg(0), v))
      return [
        needArray('join', v)
          .map((x) => (x === null ? '' : typeof x === 'object' ? JSON.stringify(x) : String(x)))
          .join(sep),
      ]
    }
    case 'split':
      return [String(v).split(String(one(arg(0), v)))]
    case 'ascii_downcase':
      return [String(v).toLowerCase()]
    case 'ascii_upcase':
      return [String(v).toUpperCase()]
    case 'ltrimstr': {
      const s = String(one(arg(0), v))
      return [typeof v === 'string' && v.startsWith(s) ? v.slice(s.length) : v]
    }
    case 'rtrimstr': {
      const s = String(one(arg(0), v))
      return [typeof v === 'string' && v.endsWith(s) ? v.slice(0, v.length - s.length) : v]
    }
    case 'startswith':
      if (typeof v !== 'string') throw new JqError('startswith() requires string inputs')
      return [v.startsWith(String(one(arg(0), v)))]
    case 'endswith':
      if (typeof v !== 'string') throw new JqError('endswith() requires string inputs')
      return [v.endsWith(String(one(arg(0), v)))]
    case 'test': {
      if (typeof v !== 'string') throw new JqError(`${typeOf(v)} (${show(v)}) cannot be matched, as it is not a string`)
      const flags = args.length > 1 ? String(one(arg(1), v)) : ''
      return [new RegExp(String(one(arg(0), v)), flags.replace(/[^imsu]/g, '')).test(v)]
    }
    case 'tojson':
      return [JSON.stringify(v)]
    case 'fromjson':
      return [JSON.parse(String(v)) as Json]
    case 'floor':
      return [Math.floor(v as number)]
    case 'round':
      return [Math.round(v as number)]
    case 'sqrt':
      return [Math.sqrt(v as number)]
    case 'now':
      return [Date.now() / 1000]
    case 'paths':
    case 'env':
    case '$ENV':
      return [{}]
  }
  throw new JqError(`${name}/${args.length} is not defined`)
}

// ---------- input and output ----------

/** Read every JSON value in a text (jq takes a stream: several values one after another). */
export function readValues(text: string): Json[] {
  const out: Json[] = []
  let i = 0
  let line = 1
  let col = 0
  const fail = (msg: string): never => {
    throw new JqError(`parse error: ${msg} at line ${line}, column ${col}`)
  }
  while (i < text.length) {
    while (i < text.length && /\s/.test(text[i]!)) {
      if (text[i] === '\n') {
        line++
        col = 0
      } else col++
      i++
    }
    if (i >= text.length) break
    // Find where this value ends by bracket depth (strings skipped), then JSON.parse it.
    const start = i
    let depth = 0
    let inStr = false
    for (; i < text.length; i++) {
      const c = text[i]!
      col++
      if (c === '\n') {
        line++
        col = 0
      }
      if (inStr) {
        if (c === '\\') i++
        else if (c === '"') {
          inStr = false
          if (depth === 0) {
            i++
            break
          }
        }
        continue
      }
      if (c === '"') inStr = true
      else if (c === '{' || c === '[') depth++
      else if (c === '}' || c === ']') {
        depth--
        if (depth === 0) {
          i++
          break
        }
      } else if (depth === 0 && /\s/.test(c)) break
    }
    const chunk = text.slice(start, i)
    try {
      out.push(JSON.parse(chunk) as Json)
    } catch {
      if (/^[A-Za-z<]/.test(chunk)) fail('Invalid literal')
      fail(/^[-0-9]/.test(chunk) ? 'Invalid numeric literal' : 'Unfinished JSON term')
    }
  }
  return out
}

function stringify(v: Json, compact: boolean, indent = ''): string {
  if (v === null || typeof v !== 'object') return JSON.stringify(v)
  if (compact) return JSON.stringify(v)
  const inner = `${indent}  `
  if (Array.isArray(v)) {
    if (!v.length) return '[]'
    return `[\n${v.map((x) => inner + stringify(x, false, inner)).join(',\n')}\n${indent}]`
  }
  const entries = Object.entries(v)
  if (!entries.length) return '{}'
  return `{\n${entries.map(([k, x]) => `${inner}${JSON.stringify(k)}: ${stringify(x, false, inner)}`).join(',\n')}\n${indent}}`
}

export const JQ_VERSION = 'jq-1.7.1'

const USAGE = `Usage:\tjq [OPTIONS] FILTER [FILES...]

  -r, --raw-output    문자열을 따옴표 없이 출력
  -c, --compact-output  한 줄로 출력
  -e, --exit-status   마지막 결과가 false · null 이면 종료 코드 1
  -n, --null-input    입력 없이 null 하나로 시작
  -s, --slurp         입력 값들을 배열 하나로
  -R, --raw-input     입력을 JSON 이 아니라 글자로 (줄마다 하나, -s 와 같이 쓰면 통째로)
  --arg 이름 값       $이름 으로 쓸 문자열

자주 쓰는 필터: .  .필드  .[0]  .[]  .a.b  length  keys  map(.x)  select(.x > 1)  sort_by(.x)  [ .[] | .x ]  {이름: .x}
(연습용 jq: 문자열 안 \\( ) · 변수 정의 · reduce 는 없어요)`

/** jq [options] filter [file…]. `files` are already read (name → text) by the caller. */
export function jq(args: string[], stdin: string | null, files: (name: string) => string | null): JqResult {
  let raw = false
  let compact = false
  let exitStatus = false
  let nullInput = false
  let slurp = false
  let rawInput = false
  let filter: string | null = null
  const names: string[] = []
  const vars: Record<string, string> = {}
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!
    if (a === '--version' || a === '-V') return { out: JQ_VERSION, err: '', code: 0 }
    if (a === '-h' || a === '--help') return { out: USAGE, err: '', code: 0 }
    if (a === '--arg') {
      vars[args[i + 1] ?? ''] = args[i + 2] ?? ''
      i += 2
      continue
    }
    if (/^-[a-zA-Z]+$/.test(a) && filter === null) {
      for (const f of a.slice(1)) {
        if (f === 'r') raw = true
        else if (f === 'c') compact = true
        else if (f === 'e') exitStatus = true
        else if (f === 'n') nullInput = true
        else if (f === 's') slurp = true
        else if (f === 'R') rawInput = true
        else if (f === 'j') raw = true
        else return { out: '', err: `jq: Unknown option: ${a}\n${USAGE.split('\n')[0]}`, code: 2 }
      }
      continue
    }
    if (a === '--raw-output') raw = true
    else if (a === '--compact-output') compact = true
    else if (a === '--exit-status') exitStatus = true
    else if (a === '--null-input') nullInput = true
    else if (a === '--slurp') slurp = true
    else if (a === '--raw-input') rawInput = true
    else if (filter === null) filter = a
    else names.push(a)
  }
  if (filter === null) filter = '.'
  let tree: Node
  try {
    let src = filter
    for (const [k, val] of Object.entries(vars)) src = src.split(`$${k}`).join(JSON.stringify(val))
    tree = parse(src)
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    return { out: '', err: `jq: error: ${msg}:\n${filter}\njq: 1 compile error`, code: 3 }
  }
  let text = stdin ?? ''
  if (names.length) {
    text = ''
    for (const n of names) {
      const t = files(n)
      if (t === null) return { out: '', err: `jq: error: Could not open ${n}: No such file or directory`, code: 2 }
      text += rawInput || t.endsWith('\n') ? t : `${t}\n`
    }
  }
  let inputs: Json[]
  try {
    if (nullInput) inputs = [null]
    else if (rawInput) inputs = slurp ? [text] : text.replace(/\n$/, '').split('\n')
    else inputs = readValues(text)
  } catch (e) {
    return { out: '', err: `jq: ${(e as Error).message}`, code: 2 }
  }
  if (slurp && !rawInput) inputs = [inputs]
  const lines: string[] = []
  let last: Json | undefined
  for (const input of inputs) {
    try {
      for (const r of run(tree, input)) {
        last = r
        lines.push(raw && typeof r === 'string' ? r : stringify(r, compact))
      }
    } catch (e) {
      if (!(e instanceof JqError)) throw e
      return {
        out: lines.join('\n'),
        err: `jq: error (at <stdin>:${text.split('\n').length - 1}): ${e.message}`,
        code: 5,
      }
    }
  }
  const code = exitStatus ? (last === undefined ? 4 : truthy(last) ? 0 : 1) : 0
  return { out: lines.join('\n'), err: '', code }
}

/** For the API client app: pretty-print a body if it is JSON, otherwise as it is. */
export function pretty(body: string): string {
  try {
    return stringify(JSON.parse(body) as Json, false)
  } catch {
    return body
  }
}
