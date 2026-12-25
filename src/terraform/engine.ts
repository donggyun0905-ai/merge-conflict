import type { Disk } from '../terminal/fs'
import { readState as readCloud, saveState as saveCloud } from '../objstore/engine'
import type { CloudState } from '../objstore/engine'
import { TfError, parse, refsOf } from './hcl'
import type { Attr, Block, Expr } from './hcl'
import { TYPES, UNKNOWN, canonical, idOf } from './resources'
import type { Attrs, BlockSpec, Value } from './resources'

/**
 * Terraform on the game's cloud account: the configuration (every *.tf in the folder), the state file
 * (terraform.tfstate, format 4) and the real buckets and users are compared, and the difference is the plan.
 * A plan always looks at the real cloud first, so what someone clicked in the console shows up as a change.
 */
export const TF_VERSION = '1.10.3'
export const PROVIDER = 'registry.terraform.io/hashicorp/aws'
export const PROVIDER_VERSION = '5.82.2'
export const STATE = 'terraform.tfstate'
export const LOCK = '.terraform.tfstate.lock.info'

export interface Instance {
  index_key?: string | number
  attributes: Attrs
  dependencies?: string[]
}
export interface StateResource {
  mode: 'managed'
  type: string
  name: string
  provider: string
  instances: Instance[]
}
export interface TfState {
  version: 4
  terraform_version: string
  serial: number
  lineage: string
  outputs: Record<string, { value: Value; type?: string }>
  resources: StateResource[]
}

export interface Resource {
  type: string
  name: string
  block: Block
  forEach?: Attr
  count?: Attr
  prevent: boolean
  ignore: string[]
  deps: string[]
}
export interface Config {
  resources: Resource[]
  variables: Record<string, Block>
  locals: Record<string, Attr & { file: string }>
  outputs: Block[]
  moved: { from: string; to: string; block: Block }[]
  imports: { to: string; id: Expr; block: Block }[]
}

export type Action = 'create' | 'update' | 'replace' | 'delete' | 'noop'
export interface Change {
  addr: string
  type: string
  name: string
  key?: string | number
  action: Action
  before: Attrs | null
  after: Attrs | null
  /** The attributes that make a new resource necessary. */
  forced: string[]
  /** The address it had before a `moved` block. */
  movedFrom?: string
  /** Taken into the state from the cloud by an `import` block. */
  imported?: string
  deps: string[]
  why?: string
}
export interface Plan {
  changes: Change[]
  outputs: { name: string; before: Value | undefined; after: Value | undefined }[]
  state: TfState
  warnings: string[]
}

export const address = (type: string, name: string, key?: string | number) =>
  `${type}.${name}${key === undefined ? '' : typeof key === 'number' ? `[${key}]` : `["${key}"]`}`

const where = (b: Block, line = b.line) => ({ file: b.file, line, text: b.type })
const isObj = (v: Value | undefined): v is Record<string, Value> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
export const same = (a: Value | undefined, b: Value | undefined): boolean => {
  if (a === UNKNOWN || b === UNKNOWN) return false
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]))
  if (isObj(a) && isObj(b)) return Object.keys({ ...a, ...b }).every((k) => same(a[k] ?? null, b[k] ?? null))
  return (a ?? null) === (b ?? null)
}

// ── the configuration ────────────────────────────────────────────────────────────────

export async function sources(disk: Disk, dir: string): Promise<Record<string, string>> {
  const out: Record<string, string> = {}
  if (!(await disk.isDir(dir))) return out
  for (const f of (await disk.pfs.readdir(dir)).sort())
    if (f.endsWith('.tf') || f.endsWith('.tfvars')) out[f] = await disk.readText(`${dir}/${f}`)
  return out
}

function checkBody(b: Pick<Block, 'attrs' | 'blocks'>, spec: BlockSpec, at: Block, meta: boolean) {
  const known = Object.keys(spec.attrs).filter((k) => !spec.attrs[k]!.computed || k === 'id')
  for (const a of b.attrs) {
    if (meta && ['for_each', 'count', 'depends_on', 'provider'].includes(a.name)) continue
    const s = spec.attrs[a.name]
    if (s && !s.computed) continue
    if (s?.computed)
      throw new TfError(`Invalid or unknown key`, `${a.name} 은 AWS 가 정해 줘요. 설정에는 못 써요.`, {
        file: at.file,
        line: a.line,
        text: at.type,
      })
    if (spec.blocks?.[a.name])
      throw new TfError('Unsupported argument', `"${a.name}" 은 블록이에요: \`${a.name} { … }\` (= 없이).`, {
        file: at.file,
        line: a.line,
        text: at.type,
      })
    throw new TfError(
      'Unsupported argument',
      `An argument named "${a.name}" is not expected here. 쓸 수 있는 것: ${[...known.filter((k) => k !== 'id' || !spec.attrs.id?.computed), ...Object.keys(spec.blocks ?? {})].join(' · ')}`,
      { file: at.file, line: a.line, text: at.type },
    )
  }
  for (const [name, s] of Object.entries(spec.attrs))
    if (s.need && !b.attrs.some((a) => a.name === name))
      throw new TfError(
        'Missing required argument',
        `The argument "${name}" is required, but no definition was found.`,
        where(at),
      )
  for (const x of b.blocks) {
    if (meta && x.type === 'lifecycle') continue
    if (meta && ['provisioner', 'connection', 'dynamic', 'timeouts'].includes(x.type))
      throw new TfError('Unsupported block type', `${x.type} 블록은 이 연습용 Terraform 에 없어요.`, where(x))
    const s = spec.blocks?.[x.type]
    if (!s)
      throw new TfError(
        'Unsupported block type',
        `Blocks of type "${x.type}" are not expected here.${spec.attrs[x.type] ? ` \`${x.type} = …\` 로 써요.` : ''}`,
        where(x),
      )
    checkBody(x, s, x, false)
  }
  for (const [name, s] of Object.entries(spec.blocks ?? {})) {
    const n = b.blocks.filter((x) => x.type === name).length
    if (s.need && !n)
      throw new TfError(`Insufficient ${name} blocks`, `At least 1 "${name}" blocks are required.`, where(at))
    if (!s.many && n > 1)
      throw new TfError(`Too many ${name} blocks`, `No more than 1 "${name}" blocks are allowed.`, where(at))
  }
}

const allExprs = (b: Pick<Block, 'attrs' | 'blocks'>): Expr[] => [
  ...b.attrs.map((a) => a.expr),
  ...b.blocks.flatMap((x) => allExprs(x)),
]

/** `aws_s3_bucket.logs` as written in moved · depends_on · ignore_changes, as text. */
function addressOf(e: Expr | undefined, at: Block): string {
  if (e?.k === 'ref' && e.path.length === 2) return e.path.join('.')
  if (e?.k === 'index' && e.of.k === 'ref' && e.of.path.length === 2 && e.at.k === 'lit')
    return address(e.of.path[0]!, e.of.path[1]!, e.at.v as string | number)
  throw new TfError('Invalid address', '따옴표 없이 `aws_s3_bucket.이름` 처럼 써요.', where(at))
}

export function readConfig(files: Record<string, string>): Config {
  const c: Config = { resources: [], variables: {}, locals: {}, outputs: [], moved: [], imports: [] }
  for (const [file, src] of Object.entries(files)) {
    if (!file.endsWith('.tf')) continue
    const top = parse(src, file)
    if (top.attrs[0])
      throw new TfError(
        'Unsupported argument',
        `"${top.attrs[0].name}" 은 블록 안에 써야 해요 (resource · variable · locals …). 값만 쓰는 파일은 terraform.tfvars 예요.`,
        { file, line: top.attrs[0].line },
      )
    for (const b of top.blocks) {
      const attr = (n: string) => b.attrs.find((a) => a.name === n)
      if (b.type === 'resource') {
        const [type, name] = b.labels
        if (!type || !name)
          throw new TfError('Missing name for resource', '`resource "종류" "이름" {` 처럼 이름표가 둘이에요.', where(b))
        const spec = TYPES[type]
        if (!spec)
          throw new TfError(
            'Invalid resource type',
            `The provider hashicorp/aws does not support resource type "${type}". 이 연습용에 있는 것: ${Object.keys(TYPES).join(' · ')}`,
            where(b),
          )
        const twin = c.resources.find((r) => r.type === type && r.name === name)
        if (twin)
          throw new TfError(
            `Duplicate resource "${type}" configuration`,
            `A ${type} resource named "${name}" was already declared at ${twin.block.file}:${twin.block.line}. Resource names must be unique per type in each module.`,
            where(b),
          )
        checkBody(b, spec, b, true)
        const life = b.blocks.find((x) => x.type === 'lifecycle')
        const ignore = life?.attrs.find((a) => a.name === 'ignore_changes')?.expr
        const prevent = life?.attrs.find((a) => a.name === 'prevent_destroy')?.expr
        c.resources.push({
          type,
          name,
          block: b,
          forEach: attr('for_each'),
          count: attr('count'),
          prevent: prevent?.k === 'lit' && prevent.v === true,
          ignore:
            ignore?.k === 'list'
              ? ignore.items.flatMap((x) => (x.k === 'ref' ? [x.path[0]!] : []))
              : ignore?.k === 'ref' && ignore.path[0] === 'all'
                ? Object.keys(spec.attrs)
                : [],
          deps: [],
        })
      } else if (b.type === 'variable') c.variables[b.labels[0] ?? ''] = b
      else if (b.type === 'locals') for (const a of b.attrs) c.locals[a.name] = { ...a, file }
      else if (b.type === 'output') {
        if (!attr('value'))
          throw new TfError('Missing required argument', 'output 에는 value 가 있어야 해요.', where(b))
        c.outputs.push(b)
      } else if (b.type === 'moved')
        c.moved.push({ from: addressOf(attr('from')?.expr, b), to: addressOf(attr('to')?.expr, b), block: b })
      else if (b.type === 'import') {
        if (!attr('id'))
          throw new TfError('Missing required argument', 'import 블록에는 to 와 id 가 있어야 해요.', where(b))
        c.imports.push({ to: addressOf(attr('to')?.expr, b), id: attr('id')!.expr, block: b })
      } else if (b.type === 'data' || b.type === 'module' || b.type === 'removed' || b.type === 'check')
        throw new TfError('Unsupported block type', `${b.type} 블록은 이 연습용 Terraform 에 없어요.`, where(b))
      else if (b.type !== 'terraform' && b.type !== 'provider')
        throw new TfError(
          'Unsupported block type',
          `Blocks of type "${b.type}" are not expected here. (resource · variable · locals · output · moved · import)`,
          where(b),
        )
    }
  }
  // What each resource reads, through locals too.
  const reach = (es: Expr[], at: Block, seen = new Set<string>()): string[] =>
    es.flatMap((e) =>
      refsOf(e).flatMap((path) => {
        const [head, name] = path
        if (head === 'local' && name && !seen.has(name)) {
          seen.add(name)
          return c.locals[name] ? reach([c.locals[name].expr], at, seen) : []
        }
        if (!head || !TYPES[head]) return []
        if (!c.resources.some((r) => r.type === head && r.name === name))
          throw new TfError(
            'Reference to undeclared resource',
            `A managed resource "${head}" "${name ?? ''}" has not been declared in the root module.`,
            where(at),
          )
        return [`${head}.${name}`]
      }),
    )
  for (const r of c.resources) {
    r.deps = [...new Set(reach(allExprs(r.block), r.block))].filter((d) => d !== `${r.type}.${r.name}`)
  }
  for (const o of c.outputs) reach(allExprs(o), o)
  // Dependencies first.
  const done: Resource[] = []
  const visit = (r: Resource, path: string[]) => {
    const me = `${r.type}.${r.name}`
    if (path.includes(me)) throw new TfError(`Cycle: ${[...path.slice(path.indexOf(me)), me].join(', ')}`)
    if (done.includes(r)) return
    for (const d of r.deps)
      visit(
        c.resources.find((x) => `${x.type}.${x.name}` === d)!,
        [...path, me],
      )
    done.push(r)
  }
  for (const r of c.resources) visit(r, [])
  c.resources = done
  return c
}

// ── working expressions out ──────────────────────────────────────────────────────────

/** Lists that came out of `toset`: only these (and maps) can be a for_each. */
const sets = new WeakSet<Value[]>()

interface Env {
  vars: Record<string, Value>
  config: Config
  /** `type.name` → its attributes, or key → attributes for for_each · count. */
  made: Record<string, Value>
  each?: { key: Value; value: Value }
  index?: number
  at: Block
  locals: Record<string, Value>
  files: Record<string, string>
}

const hasUnknown = (v: Value): boolean =>
  v === UNKNOWN || (Array.isArray(v) ? v.some(hasUnknown) : isObj(v) ? Object.values(v).some(hasUnknown) : false)

function toText(v: Value, env: Env): string {
  if (v === null || typeof v === 'object')
    throw new TfError(
      'Invalid template interpolation value',
      v === null
        ? '값이 null 이라 글자에 넣을 수 없어요.'
        : '목록이나 맵은 글자에 바로 못 넣어요. jsonencode(…) 나 join(…) 을 써요.',
      where(env.at),
    )
  return String(v)
}

function evaluate(e: Expr, env: Env): Value {
  const ev = (x: Expr) => evaluate(x, env)
  const fail = (title: string, detail: string) => new TfError(title, detail, where(env.at))
  switch (e.k) {
    case 'lit':
      return e.v
    case 'tpl': {
      const parts = e.parts.map((p) => (typeof p === 'string' ? p : ev(p)))
      if (parts.length === 1) return parts[0]!
      return parts.includes(UNKNOWN) ? UNKNOWN : parts.map((p) => toText(p, env)).join('')
    }
    case 'list':
      return e.items.map(ev)
    case 'obj':
      return Object.fromEntries(e.entries.map(([k, v]) => [String(ev(k)), ev(v)]))
    case 'not': {
      const v = ev(e.a)
      return v === UNKNOWN ? v : v !== true
    }
    case 'neg': {
      const v = ev(e.a)
      return v === UNKNOWN ? v : -Number(v)
    }
    case 'if': {
      const c = ev(e.c)
      return c === UNKNOWN ? UNKNOWN : ev(c === true ? e.a : e.b)
    }
    case 'bin': {
      const a = ev(e.a)
      const b = ev(e.b)
      if (e.op === '&&' && (a === false || b === false)) return false
      if (e.op === '||' && (a === true || b === true)) return true
      if (hasUnknown(a) || hasUnknown(b)) return UNKNOWN
      const [x, y] = [Number(a), Number(b)]
      const ops: Record<string, () => Value> = {
        '==': () => same(a, b),
        '!=': () => !same(a, b),
        '&&': () => a === true && b === true,
        '||': () => a === true || b === true,
        '<': () => x < y,
        '>': () => x > y,
        '<=': () => x <= y,
        '>=': () => x >= y,
        '+': () => x + y,
        '-': () => x - y,
        '*': () => x * y,
        '/': () => x / y,
        '%': () => x % y,
      }
      if (['+', '-', '*', '/', '%'].includes(e.op) && (Number.isNaN(x) || Number.isNaN(y)))
        throw fail('Invalid operand', `숫자가 아니라 ${e.op} 를 못 해요. 글자를 이을 때는 "\${a}\${b}" 로 써요.`)
      return ops[e.op]!()
    }
    case 'index': {
      const of = ev(e.of)
      const at = ev(e.at)
      if (of === UNKNOWN || at === UNKNOWN) return UNKNOWN
      const v = Array.isArray(of) ? of[Number(at)] : isObj(of) ? of[String(at)] : undefined
      if (v === undefined) throw fail('Invalid index', `그 자리에 값이 없어요: [${JSON.stringify(at)}]`)
      return v
    }
    case 'get':
      return pick(ev(e.of), [e.name], env)
    case 'call':
      return call(e.fn, e.args.map(ev), env)
    case 'ref':
      return reference(e.path, env)
  }
}

function pick(v: Value, path: string[], env: Env): Value {
  for (const p of path) {
    if (v === UNKNOWN) return UNKNOWN
    if (!isObj(v) || !(p in v))
      throw new TfError(
        'Unsupported attribute',
        `This object does not have an attribute named "${p}".${isObj(v) ? ` 있는 것: ${Object.keys(v).slice(0, 8).join(' · ')}` : ''}`,
        where(env.at),
      )
    v = v[p]!
  }
  return v
}

function reference(path: string[], env: Env): Value {
  const [head, name, ...rest] = path
  const fail = (title: string, detail: string) => new TfError(title, detail, where(env.at))
  if (head === 'var') {
    if (!(name! in env.vars))
      throw fail(
        'Reference to undeclared input variable',
        `An input variable with the name "${name}" has not been declared. This variable can be declared with a variable "${name}" {} block.`,
      )
    return pick(env.vars[name!]!, rest, env)
  }
  if (head === 'local') {
    if (!(name! in env.locals)) {
      const l = env.config.locals[name!]
      if (!l)
        throw fail(
          'Reference to undeclared local value',
          `A local value with the name "${name}" has not been declared.`,
        )
      env.locals[name!] = evaluate(l.expr, env)
    }
    return pick(env.locals[name!]!, rest, env)
  }
  if (head === 'each') {
    if (!env.each)
      throw fail('Reference to "each" in context without for_each', 'for_each 가 있는 resource 안에서만 써요.')
    return pick(name === 'key' ? env.each.key : env.each.value, rest, env)
  }
  if (head === 'count') {
    if (env.index === undefined)
      throw fail('Reference to "count" in non-counted context', 'count 가 있는 resource 안에서만 써요.')
    return env.index
  }
  if (head === 'path') return '.'
  const me = `${head}.${name ?? ''}`
  if (me in env.made) return pick(env.made[me]!, rest, env)
  if (head && TYPES[head]) return UNKNOWN
  throw fail(
    'Invalid reference',
    `"${path.join('.')}" 를 모르겠어요. 글자면 큰따옴표로 감싸고, 변수는 var.이름, 리소스는 종류.이름.속성 으로 써요.`,
  )
}

function call(fn: string, a: Value[], env: Env): Value {
  if (a.some(hasUnknown) && fn !== 'length') return UNKNOWN
  const list = (v: Value | undefined): Value[] => (Array.isArray(v) ? v : [])
  const fns: Record<string, () => Value> = {
    jsonencode: () => JSON.stringify(a[0]),
    jsondecode: () => JSON.parse(String(a[0])) as Value,
    file: () => {
      const f = String(a[0]).replace(/^\.\//, '')
      if (!(f in env.files))
        throw new TfError(
          'Invalid function argument',
          `Invalid value for "path" parameter: no file exists at "${f}".`,
          where(env.at),
        )
      return env.files[f]!
    },
    merge: () => Object.assign({}, ...a.map((x) => x ?? {})) as Value,
    lower: () => String(a[0]).toLowerCase(),
    upper: () => String(a[0]).toUpperCase(),
    replace: () => String(a[0]).replaceAll(String(a[1]), String(a[2])),
    length: () => (Array.isArray(a[0]) ? a[0].length : isObj(a[0]) ? Object.keys(a[0]).length : String(a[0]).length),
    toset: () => {
      const s = [...new Set(list(a[0]))].sort()
      sets.add(s)
      return s
    },
    tolist: () => list(a[0]),
    tostring: () => String(a[0]),
    tonumber: () => Number(a[0]),
    keys: () => Object.keys((a[0] ?? {}) as object).sort(),
    values: () => {
      const o = (a[0] ?? {}) as Record<string, Value>
      return Object.keys(o)
        .sort()
        .map((k) => o[k]!)
    },
    join: () => list(a[1]).join(String(a[0])),
    split: () => String(a[1]).split(String(a[0])),
    concat: () => a.flatMap(list),
    contains: () => list(a[0]).some((x) => same(x, a[1])),
    lookup: () => (a[0] as Record<string, Value>)[String(a[1])] ?? a[2] ?? null,
    coalesce: () => a.find((x) => x !== null && x !== '') ?? null,
    format: () => {
      let i = 1
      return String(a[0]).replace(/%(0?\d*)([sdv%])/g, (_, w: string, k: string) =>
        k === '%' ? '%' : String(a[i++]).padStart(Number(w) || 0, w.startsWith('0') ? '0' : ' '),
      )
    },
  }
  if (!fns[fn])
    throw new TfError(
      'Call to unknown function',
      `There is no function named "${fn}". 이 연습용에 있는 것: ${Object.keys(fns).join(' · ')}`,
      where(env.at),
    )
  return fns[fn]()
}

/** The attributes a block asks for, with defaults; blocks become lists of objects. */
function bodyValues(b: Pick<Block, 'attrs' | 'blocks'>, spec: BlockSpec, env: Env): Attrs {
  const out: Attrs = {}
  for (const [name, s] of Object.entries(spec.attrs)) {
    if (s.computed) {
      out[name] = UNKNOWN
      continue
    }
    const a = b.attrs.find((x) => x.name === name)
    let v = a ? evaluate(a.expr, env) : null
    if (v === null && s.fallback !== undefined) v = s.fallback
    if (v !== null && v !== UNKNOWN) {
      const wrong = (want: string) =>
        new TfError(
          'Incorrect attribute value type',
          `Inappropriate value for attribute "${name}": ${want} required.`,
          {
            file: env.at.file,
            line: a?.line ?? env.at.line,
            text: env.at.type,
          },
        )
      if (s.type === 'map') {
        if (!isObj(v)) throw wrong('map of string')
        v = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === UNKNOWN ? x : String(x)]))
      } else if (typeof v === 'object') throw wrong(s.type)
      else if (s.type === 'string') v = String(v)
      else if (s.type === 'number') {
        if (Number.isNaN(Number(v))) throw wrong('a number is')
        v = Number(v)
      } else if (s.type === 'bool') {
        if (!['true', 'false'].includes(String(v))) throw wrong('a bool is')
        v = String(v) === 'true'
      }
    }
    if (v !== null || !s.need) out[name] = v
  }
  for (const [name, s] of Object.entries(spec.blocks ?? {})) {
    const found = b.blocks.filter((x) => x.type === name)
    if (found.length) out[name] = found.map((x) => bodyValues(x, s, env) as Value)
  }
  return out
}

/** Variables: defaults, then terraform.tfvars · *.auto.tfvars, then -var. */
export function variables(
  c: Config,
  files: Record<string, string>,
  given: Record<string, string>,
): Record<string, Value> {
  const out: Record<string, Value> = {}
  const blank = (at: Block): Env => ({ vars: {}, config: c, made: {}, at, locals: {}, files })
  for (const [name, b] of Object.entries(c.variables)) {
    const d = b.attrs.find((a) => a.name === 'default')
    if (d) out[name] = evaluate(d.expr, blank(b))
  }
  for (const [file, src] of Object.entries(files)) {
    if (file !== 'terraform.tfvars' && !file.endsWith('.auto.tfvars')) continue
    for (const a of parse(src, file).attrs)
      if (a.name in c.variables) out[a.name] = evaluate(a.expr, blank(c.variables[a.name]!))
  }
  for (const [k, v] of Object.entries(given)) {
    if (!(k in c.variables))
      throw new TfError(
        'Value for undeclared variable',
        `A variable named "${k}" was assigned on the command line, but the root module does not declare a variable of that name.`,
      )
    out[k] = /^\s*[[{]/.test(v) ? evaluate(parse(`x = ${v}`, '-var').attrs[0]!.expr, blank(c.variables[k]!)) : v
  }
  for (const [name, b] of Object.entries(c.variables))
    if (!(name in out))
      throw new TfError(
        'No value for required variable',
        `The root module input variable "${name}" is not set, and has no default value. Use a -var or -var-file command line argument to provide a value for this variable. (terraform.tfvars 에 \`${name} = …\` 로 써도 돼요)`,
        where(b),
      )
  return out
}

// ── the state ────────────────────────────────────────────────────────────────────────

export const emptyState = (): TfState => ({
  version: 4,
  terraform_version: TF_VERSION,
  serial: 0,
  lineage: '',
  outputs: {},
  resources: [],
})

export async function readTfState(disk: Disk, dir: string): Promise<TfState> {
  if (!(await disk.exists(`${dir}/${STATE}`))) return emptyState()
  try {
    return JSON.parse(await disk.readText(`${dir}/${STATE}`)) as TfState
  } catch {
    throw new TfError(
      'Error refreshing state',
      `${STATE} 를 읽을 수 없어요 (JSON 이 깨졌어요). 직접 고치지 말고 terraform.tfstate.backup 에서 되돌려요.`,
    )
  }
}

export async function writeTfState(disk: Disk, dir: string, s: TfState) {
  const path = `${dir}/${STATE}`
  if (await disk.exists(path)) await disk.writeText(`${path}.backup`, await disk.readText(path))
  s.serial += 1
  s.lineage ||= 'b7c1f0de-5a51-4e0f-9d0a-2f6f0c9a7e11'
  s.terraform_version = TF_VERSION
  await disk.writeText(path, JSON.stringify(s, null, 2) + '\n')
}

export interface Held {
  addr: string
  type: string
  name: string
  inst: Instance
}
export const held = (s: TfState): Held[] =>
  s.resources.flatMap((r) =>
    r.instances.map((inst) => ({ addr: address(r.type, r.name, inst.index_key), type: r.type, name: r.name, inst })),
  )

export function parseAddress(text: string) {
  const m = /^(\w+)\.([\w-]+)(?:\[(?:"([^"]*)"|'([^']*)'|(\d+))\])?$/.exec(text.trim())
  if (!m) return null
  const key = m[5] !== undefined ? Number(m[5]) : (m[3] ?? m[4])
  return { type: m[1]!, name: m[2]!, key }
}

export function dropFrom(s: TfState, addr: string): Instance | null {
  const a = parseAddress(addr)
  if (!a) return null
  const r = s.resources.find((x) => x.type === a.type && x.name === a.name)
  const at = r?.instances.findIndex((i) => i.index_key === a.key) ?? -1
  if (!r || at < 0) return null
  const [inst] = r.instances.splice(at, 1)
  if (!r.instances.length) s.resources = s.resources.filter((x) => x !== r)
  return inst!
}

export function putInto(s: TfState, addr: string, inst: Omit<Instance, 'index_key'>) {
  const a = parseAddress(addr)!
  dropFrom(s, addr)
  let r = s.resources.find((x) => x.type === a.type && x.name === a.name)
  if (!r) {
    r = { mode: 'managed', type: a.type, name: a.name, provider: `provider["${PROVIDER}"]`, instances: [] }
    s.resources.push(r)
    s.resources.sort((x, y) => (`${x.type}.${x.name}` < `${y.type}.${y.name}` ? -1 : 1))
  }
  r.instances.push(a.key === undefined ? { ...inst } : { index_key: a.key, ...inst })
}

/** The real resource as it is now. force_destroy lives only in the state. */
function refreshed(cloud: CloudState, type: string, old: Attrs): Attrs | null {
  const now = TYPES[type]?.read(cloud, String(old.id)) ?? null
  if (now && 'force_destroy' in now) now.force_destroy = old.force_destroy ?? false
  return now
}

// ── plan ─────────────────────────────────────────────────────────────────────────────

export interface PlanOptions {
  vars?: Record<string, string>
  destroy?: boolean
  replace?: string[]
}

function instancesOf(r: Resource, env: Env): { key?: string | number; each?: Env['each']; index?: number }[] {
  if (r.forEach) {
    const v = evaluate(r.forEach.expr, env)
    if (hasUnknown(v))
      throw new TfError(
        'Invalid for_each argument',
        'The "for_each" set includes values derived from resource attributes that cannot be determined until apply. 키는 미리 아는 글자로 써요.',
        where(r.block, r.forEach.line),
      )
    if (Array.isArray(v) && !sets.has(v))
      throw new TfError(
        'Invalid for_each argument',
        'The given "for_each" argument value is unsuitable: "for_each" supports maps and sets of strings, but you have provided a value of type tuple. `toset([ … ])` 로 감싸요.',
        where(r.block, r.forEach.line),
      )
    return Array.isArray(v)
      ? v.map((x) => ({ key: String(x), each: { key: x, value: x } }))
      : Object.keys(v as object)
          .sort()
          .map((k) => ({ key: k, each: { key: k, value: (v as Record<string, Value>)[k]! } }))
  }
  if (r.count) {
    const n = Number(evaluate(r.count.expr, env))
    return Array.from({ length: n }, (_, i) => ({ key: i, index: i }))
  }
  return [{}]
}

export async function plan(
  disk: Disk,
  files: Record<string, string>,
  dir: string,
  opt: PlanOptions = {},
): Promise<Plan> {
  const config = readConfig(files)
  const vars = variables(config, files, opt.vars ?? {})
  const state = await readTfState(disk, dir)
  const cloud = await readCloud(disk)
  const changes: Change[] = []
  const movedFrom: Record<string, string> = {}

  for (const m of config.moved) {
    const from = parseAddress(m.from)!
    const to = parseAddress(m.to)!
    if (from.type !== to.type)
      throw new TfError('Resource type mismatch', `종류가 다르면 옮길 수 없어요: ${m.from} → ${m.to}`, where(m.block))
    for (const h of held(state)) {
      if (h.type !== from.type || h.name !== from.name) continue
      if (from.key !== undefined && h.inst.index_key !== from.key) continue
      const key = from.key === undefined && to.key === undefined ? h.inst.index_key : to.key
      const target = address(to.type, to.name, key)
      if (held(state).some((x) => x.addr === target)) continue
      dropFrom(state, h.addr)
      putInto(state, target, { attributes: h.inst.attributes, dependencies: h.inst.dependencies })
      movedFrom[target] = h.addr
    }
  }

  const env = (at: Block): Env => ({ vars, config, made, at, locals: {}, files })
  const made: Record<string, Value> = {}
  const wanted = new Set<string>()
  const imported: Record<string, string> = {}

  if (!opt.destroy) {
    for (const im of config.imports) {
      const a = parseAddress(im.to)!
      if (!config.resources.some((r) => r.type === a.type && r.name === a.name))
        throw new TfError(
          'Configuration for import target does not exist',
          `The configuration for the given import target ${im.to} does not exist. resource 블록을 먼저 써요.`,
          where(im.block),
        )
      if (held(state).some((h) => h.addr === im.to)) continue
      const id = String(evaluate(im.id, env(im.block)))
      const real = TYPES[a.type]!.read(cloud, id)
      if (!real) throw cannotImport(im.to, id)
      putInto(state, im.to, { attributes: real })
      imported[im.to] = id
    }

    for (const r of config.resources) {
      const spec = TYPES[r.type]!
      const all: Record<string, Value> = {}
      let single: Value | undefined
      for (const one of instancesOf(r, env(r.block))) {
        const addr = address(r.type, r.name, one.key)
        wanted.add(addr)
        const after = bodyValues(r.block, spec, { ...env(r.block), each: one.each, index: one.index })
        const old = held(state).find((h) => h.addr === addr)
        const before = old ? refreshed(cloud, r.type, old.inst.attributes) : null
        const base = { addr, type: r.type, name: r.name, key: one.key, deps: r.deps }
        let c: Change
        if (!before) c = { ...base, action: 'create', before: null, after, forced: [] }
        else {
          for (const [k, s] of Object.entries(spec.attrs)) if (s.computed) after[k] = before[k]!
          for (const k of r.ignore) after[k] = before[k] ?? null
          if (typeof after.policy === 'string' && canonical(after.policy) === canonical(String(before.policy)))
            after.policy = before.policy!
          const off = Object.keys({ ...before, ...after }).filter((k) => !same(before[k], after[k]))
          const forced = off.filter((k) => spec.attrs[k]?.force)
          const again = opt.replace?.includes(addr)
          if (forced.length || again) {
            for (const [k, s] of Object.entries(spec.attrs)) if (s.computed) after[k] = UNKNOWN
            c = { ...base, action: 'replace', before, after, forced, why: again ? 'asked' : undefined }
          } else c = { ...base, action: off.length ? 'update' : 'noop', before, after, forced: [] }
        }
        if (movedFrom[addr]) c.movedFrom = movedFrom[addr]
        if (imported[addr]) c.imported = imported[addr]
        if (c.action === 'replace' && r.prevent) throw prevented(addr, r.block)
        changes.push(c)
        if (one.key === undefined) single = after
        else all[String(one.key)] = after
      }
      made[`${r.type}.${r.name}`] = single ?? all
    }
  }

  // In the state but no longer in the configuration (or everything, for destroy).
  for (const h of held(state)) {
    if (wanted.has(h.addr)) continue
    const before = refreshed(cloud, h.type, h.inst.attributes)
    if (!before) continue
    const r = config.resources.find((x) => x.type === h.type && x.name === h.name)
    if (r?.prevent) throw prevented(h.addr, r.block)
    changes.push({
      addr: h.addr,
      type: h.type,
      name: h.name,
      key: h.inst.index_key,
      action: 'delete',
      before,
      after: null,
      forced: [],
      deps: h.inst.dependencies ?? [],
      why: opt.destroy ? undefined : r ? 'key' : 'config',
    })
  }

  const outputs = opt.destroy
    ? Object.entries(state.outputs).map(([name, o]) => ({ name, before: o.value, after: undefined }))
    : [
        ...config.outputs.map((b) => ({
          name: b.labels[0]!,
          before: state.outputs[b.labels[0]!]?.value,
          after: evaluate(b.attrs.find((a) => a.name === 'value')!.expr, env(b)),
        })),
        ...Object.entries(state.outputs)
          .filter(([n]) => !config.outputs.some((b) => b.labels[0] === n))
          .map(([name, o]) => ({ name, before: o.value, after: undefined })),
      ]
  changes.sort((a, b) => (a.addr < b.addr ? -1 : a.addr > b.addr ? 1 : 0))
  return { changes, outputs, state, warnings: [] }
}

export const cannotImport = (addr: string, id: string) =>
  new TfError(
    'Cannot import non-existent remote object',
    `While attempting to import an existing object to "${addr}", the provider detected that no object exists with the given id. (id = ${id}) 이 종류의 id 는 ${TYPES[parseAddress(addr)!.type]!.importAs}이에요.`,
  )

const prevented = (addr: string, b: Block) =>
  new TfError(
    'Instance cannot be destroyed',
    `Resource ${addr} has lifecycle.prevent_destroy set, but the plan calls for this resource to be destroyed. To avoid this error and continue with the plan, either disable lifecycle.prevent_destroy or reduce the scope of the plan using the -target option.`,
    where(b),
  )

export const counts = (p: Plan) => {
  const n = (...a: Action[]) => p.changes.filter((c) => a.includes(c.action)).length
  return {
    imported: p.changes.filter((c) => c.imported).length,
    add: n('create', 'replace'),
    change: n('update'),
    destroy: n('delete', 'replace'),
  }
}
/** Something to do: to the cloud, or only to the state (moved, imported, outputs). */
export const hasWork = (p: Plan) =>
  p.changes.some((c) => c.action !== 'noop' || c.movedFrom || c.imported) ||
  p.outputs.some((o) => !same(o.before, o.after))

// ── apply ────────────────────────────────────────────────────────────────────────────

export interface Applied {
  log: string[]
  error: TfError | null
  outputs: Record<string, Value>
}

export async function apply(
  disk: Disk,
  files: Record<string, string>,
  dir: string,
  p: Plan,
  opt: PlanOptions,
  now: number,
): Promise<Applied> {
  const config = readConfig(files)
  const vars = variables(config, files, opt.vars ?? {})
  const cloud = await readCloud(disk)
  const state = p.state
  const log: string[] = []
  let error: TfError | null = null
  const block = (c: Change) => config.resources.find((r) => r.type === c.type && r.name === c.name)?.block

  // Removals first, what depends on a thing before the thing itself.
  const gone = p.changes.filter((c) => c.action === 'delete' || c.action === 'replace')
  const depth = (c: Change, seen: string[] = []): number =>
    seen.includes(c.addr)
      ? 0
      : 1 +
        Math.max(
          -1,
          ...p.changes.filter((d) => c.deps.includes(`${d.type}.${d.name}`)).map((d) => depth(d, [...seen, c.addr])),
        )
  gone.sort((a, b) => depth(b) - depth(a))
  const removed = new Set<string>()
  for (const c of gone) {
    log.push(`${c.addr}: Destroying... [id=${String(c.before!.id)}]`)
    const said = TYPES[c.type]!.remove(cloud, c.before!)
    if (said) {
      const b = block(c)
      error = new TfError(said, '', b && where(b))
      break
    }
    dropFrom(state, c.addr)
    removed.add(c.addr)
    log.push(`${c.addr}: Destruction complete after 0s`)
  }

  const made: Record<string, Value> = {}
  const env = (at: Block): Env => ({ vars, config, made, at, locals: {}, files })
  if (!opt.destroy)
    for (const r of config.resources) {
      const spec = TYPES[r.type]!
      const all: Record<string, Value> = {}
      let single: Value | undefined
      for (const one of instancesOf(r, env(r.block))) {
        const addr = address(r.type, r.name, one.key)
        const c = p.changes.find((x) => x.addr === addr)!
        let attrs = removed.has(addr) ? null : c.before
        if (!error && c.action !== 'noop') {
          attrs = bodyValues(r.block, spec, { ...env(r.block), each: one.each, index: one.index })
          for (const k of r.ignore) if (c.before) attrs[k] = c.before[k] ?? null
          const fresh = c.action !== 'update'
          log.push(`${addr}: ${fresh ? 'Creating...' : `Modifying... [id=${String(c.before!.id)}]`}`)
          const said = fresh ? spec.create(cloud, attrs, now) : spec.update(cloud, attrs, now)
          if (said) {
            error = new TfError(said, '', where(r.block))
            attrs = null
          } else {
            attrs = {
              ...attrs,
              ...TYPES[r.type]!.read(cloud, idOf(r.type, attrs)),
              ...('force_destroy' in attrs ? { force_destroy: attrs.force_destroy! } : {}),
            }
            log.push(
              `${addr}: ${fresh ? 'Creation' : 'Modifications'} complete after ${fresh ? 1 : 0}s [id=${String(attrs.id)}]`,
            )
          }
        }
        if (attrs) {
          putInto(state, addr, { attributes: attrs, dependencies: r.deps })
          if (one.key === undefined) single = attrs
          else all[String(one.key)] = attrs
        }
      }
      made[`${r.type}.${r.name}`] = single ?? (r.forEach || r.count ? all : UNKNOWN)
    }

  const outputs: Record<string, Value> = {}
  if (!error) {
    for (const b of opt.destroy ? [] : config.outputs)
      outputs[b.labels[0]!] = evaluate(b.attrs.find((a) => a.name === 'value')!.expr, env(b))
    state.outputs = Object.fromEntries(Object.entries(outputs).map(([k, value]) => [k, { value }]))
  }
  // What was done stays done, even when a later step failed.
  await saveCloud(disk, cloud)
  await writeTfState(disk, dir, state)
  return { log, error, outputs }
}

/** The plan of a folder as it is now, or null when its configuration does not hold together yet (for missions). */
export async function planNow(disk: Disk, dir: string): Promise<Plan | null> {
  try {
    const files = await sources(disk, dir)
    return Object.keys(files).length ? await plan(disk, files, dir) : null
  } catch (e) {
    if (e instanceof TfError) return null
    throw e
  }
}
