import type { Disk } from '../terminal/fs'
import { resolvePath } from '../terminal/io'
import { readState as readCloud } from '../objstore/engine'
import { TfError, format, parse } from './hcl'
import {
  LOCK,
  PROVIDER,
  PROVIDER_VERSION,
  STATE,
  TF_VERSION,
  apply,
  cannotImport,
  counts,
  dropFrom,
  hasWork,
  held,
  parseAddress,
  plan,
  putInto,
  readConfig,
  readTfState,
  same,
  sources,
  writeTfState,
} from './engine'
import type { Change, Plan, PlanOptions } from './engine'
import { TYPES, UNKNOWN, canonical } from './resources'
import type { Attrs, Value } from './resources'

/**
 * The `terraform` command (1.10 wording) over ./engine. The terminal and the 클라우드 콘솔's Terraform tab
 * both call `runTerraform`; when it wants a yes, it returns `confirm`, which takes the answer.
 */
export interface TfResult {
  lines: string[]
  code: number
  /** Waiting for "yes" (apply and destroy without -auto-approve). */
  confirm?: (answer: string) => Promise<TfResult>
}

const HELP = [
  'Usage: terraform [global options] <subcommand> [args]',
  '',
  'Main commands:',
  '  init          작업 폴더 준비 (provider 받기). 맨 처음 한 번',
  '  validate      설정 (*.tf) 이 말이 되는지',
  '  plan          무엇이 바뀔지 보기만. -out=파일 로 저장',
  '  apply         바꾸기. 저장한 plan 파일을 주면 그대로 실행',
  '  destroy       이 설정으로 만든 것을 모두 지우기',
  '',
  'All other commands:',
  '  fmt           *.tf 를 정해진 모양으로 (-check 는 보기만)',
  '  import        이미 있는 것을 상태에 들이기: import <주소> <id>',
  '  output        output 값 보기',
  '  show          상태에 있는 것 보기',
  '  state         state list · show · mv · rm',
  '  force-unlock  남은 잠금 풀기: force-unlock <LOCK_ID>',
  '  version       버전',
]

const quote = (v: Value): string =>
  v === UNKNOWN
    ? '(known after apply)'
    : v === null
      ? 'null'
      : typeof v === 'string'
        ? JSON.stringify(v)
        : typeof v === 'object'
          ? JSON.stringify(v)
          : String(v)

const isMap = (v: Value | undefined): v is Record<string, Value> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)
/** A repeated block (`rule { … }`) is kept as a list of objects. */
const isBlocks = (v: Value | undefined): v is Attrs[] => Array.isArray(v) && v.length > 0 && v.every(isMap)

/** One side of a resource, line by line: all `+`, all `-`, or plain (state show). */
function body(a: Attrs, mark: '+' | '-' | ' ', pad: string): string[] {
  const out: string[] = []
  const plain = Object.entries(a).filter(([, v]) => v !== null && !isBlocks(v))
  const w = Math.max(0, ...plain.map(([k]) => k.length))
  const gone = mark === '-' ? ' -> null' : ''
  for (const [k, v] of plain.sort(([x], [y]) => (x < y ? -1 : 1))) {
    if (isMap(v)) {
      const keys = Object.keys(v).sort()
      const kw = Math.max(0, ...keys.map((x) => x.length + 2))
      out.push(`${pad}${mark} ${k.padEnd(w)} = {`)
      for (const x of keys) out.push(`${pad}    ${mark} ${`"${x}"`.padEnd(kw)} = ${quote(v[x]!)}${gone}`)
      out.push(`${pad}  }${gone}`)
    } else if (k === 'policy' && typeof v === 'string') out.push(...policy(k.padEnd(w), v, mark, pad), ...[])
    else out.push(`${pad}${mark} ${k.padEnd(w)} = ${quote(v)}${gone}`)
  }
  for (const [k, v] of Object.entries(a).sort(([x], [y]) => (x < y ? -1 : 1)))
    if (isBlocks(v))
      for (const one of v) out.push('', `${pad}${mark} ${k} {`, ...body(one, mark, pad + '    '), `${pad}  }`)
  return out
}

function policy(name: string, json: string, mark: string, pad: string): string[] {
  const lines = JSON.stringify(JSON.parse(canonical(json) || '{}'), null, 2).split('\n')
  return [`${pad}${mark} ${name} = jsonencode(`, ...lines.map((l) => `${pad}      ${l}`), `${pad}  )`]
}

/** The differences only: `~` changed, `+` new, `-` gone, and how many lines are left out. */
function difference(before: Attrs, after: Attrs, pad: string, forced: string[] = []): string[] {
  const out: string[] = []
  const names = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()
  const plain = names.filter((k) => !isBlocks(before[k]) && !isBlocks(after[k]))
  const shown = plain.filter((k) => !same(before[k], after[k]) || k === 'id' || k === 'bucket' || k === 'name')
  const w = Math.max(0, ...shown.map((k) => k.length))
  const hidden = plain.filter((k) => !shown.includes(k) && (before[k] ?? null) !== null).length
  for (const k of shown) {
    const [b, a] = [before[k] ?? null, after[k] ?? null]
    const force = forced.includes(k) ? ' # forces replacement' : ''
    if (same(b, a)) {
      if (b !== null) out.push(`${pad}  ${k.padEnd(w)} = ${quote(b)}`)
    } else if (isMap(b) || isMap(a)) {
      const [bm, am] = [isMap(b) ? b : {}, isMap(a) ? a : {}]
      const keys = [...new Set([...Object.keys(bm), ...Object.keys(am)])].sort()
      const kw = Math.max(0, ...keys.map((x) => x.length + 2))
      const left = keys.filter((x) => same(bm[x], am[x])).length
      out.push(`${pad}${b === null ? '+' : a === null ? '-' : '~'} ${k.padEnd(w)} = {`)
      for (const x of keys) {
        const key = `"${x}"`.padEnd(kw)
        if (!(x in am)) out.push(`${pad}    - ${key} = ${quote(bm[x]!)} -> null`)
        else if (!(x in bm)) out.push(`${pad}    + ${key} = ${quote(am[x]!)}`)
        else if (!same(bm[x], am[x])) out.push(`${pad}    ~ ${key} = ${quote(bm[x]!)} -> ${quote(am[x]!)}`)
      }
      if (left) out.push(`${pad}      # (${left} unchanged element${left > 1 ? 's' : ''} hidden)`)
      out.push(`${pad}  }`)
    } else if (k === 'policy' && typeof b === 'string' && typeof a === 'string') {
      out.push(...policy(k.padEnd(w), b, '-', pad), ...policy(k.padEnd(w), a, '+', pad))
    } else if (b === null) out.push(`${pad}+ ${k.padEnd(w)} = ${quote(a)}${force}`)
    else if (a === null) out.push(`${pad}- ${k.padEnd(w)} = ${quote(b)} -> null${force}`)
    else out.push(`${pad}~ ${k.padEnd(w)} = ${quote(b)} -> ${quote(a)}${force}`)
  }
  if (hidden) out.push(`${pad}  # (${hidden} unchanged attribute${hidden > 1 ? 's' : ''} hidden)`)
  for (const k of names) {
    const [b, a] = [isBlocks(before[k]) ? before[k] : [], isBlocks(after[k]) ? after[k] : []]
    let left = 0
    for (let i = 0; i < Math.max(b.length, a.length); i++) {
      const [x, y] = [b[i], a[i]]
      if (x && y && same(x, y)) left++
      else if (x && y) out.push('', `${pad}~ ${k} {`, ...difference(x, y, pad + '    '), `${pad}  }`)
      else if (y) out.push('', `${pad}+ ${k} {`, ...body(y, '+', pad + '    '), `${pad}  }`)
      else if (x) out.push('', `${pad}- ${k} {`, ...body(x, '-', pad + '    '), `${pad}  }`)
    }
    if (left) out.push('', `${pad}  # (${left} unchanged block${left > 1 ? 's' : ''} hidden)`)
  }
  return out
}

function describe(c: Change): string[] {
  const open = `resource "${c.type}" "${c.name}" {`
  const from = c.movedFrom ? [`  # (moved from ${c.movedFrom})`] : []
  const taken = c.imported ? [`  # (imported from "${c.imported}")`] : []
  switch (c.action) {
    case 'create':
      return [`  # ${c.addr} will be created`, `  + ${open}`, ...body(c.after!, '+', '      '), '    }', '']
    case 'delete':
      return [
        `  # ${c.addr} will be destroyed`,
        ...(c.why === 'config' ? [`  # (because ${c.type}.${c.name} is not in configuration)`] : []),
        ...(c.why === 'key' ? [`  # (because key ${c.addr.slice(c.addr.indexOf('['))} is not in for_each map)`] : []),
        `  - ${open}`,
        ...body(c.before!, '-', '      '),
        '    }',
        '',
      ]
    case 'replace':
      return [
        `  # ${c.addr} ${c.why === 'asked' ? 'will be replaced, as requested' : 'must be replaced'}`,
        ...from,
        `-/+ ${open}`,
        ...difference(c.before!, c.after!, '      ', c.forced),
        '    }',
        '',
      ]
    case 'update':
      return [
        `  # ${c.addr} will be updated in-place`,
        ...from,
        ...taken,
        `  ~ ${open}`,
        ...difference(c.before!, c.after!, '      '),
        '    }',
        '',
      ]
    case 'noop':
      if (c.movedFrom)
        return [
          `  # ${c.movedFrom} has moved to ${c.addr}`,
          `    ${open}`,
          `        id = ${quote(c.before!.id!)}`,
          '    }',
          '',
        ]
      if (c.imported)
        return [`  # ${c.addr} will be imported`, `    ${open}`, ...body(c.before!, ' ', '      '), '    }', '']
      return []
  }
}

/** What `terraform plan` prints. */
export function planText(p: Plan): string[] {
  const out: string[] = []
  const kinds = new Set(p.changes.map((c) => c.action))
  const known = held(p.state).filter((h) => !p.changes.some((c) => c.addr === h.addr && (c.movedFrom || c.imported)))
  for (const h of known) out.push(`${h.addr}: Refreshing state... [id=${String(h.inst.attributes.id)}]`)
  if (known.length) out.push('')
  if (!hasWork(p))
    return [
      ...out,
      'No changes. Your infrastructure matches the configuration.',
      '',
      'Terraform has compared your real infrastructure against your configuration and found no differences, so no changes are needed.',
    ]
  const doing = p.changes.flatMap(describe)
  if (doing.length) {
    const signs = [
      kinds.has('create') && '  + create',
      kinds.has('update') && '  ~ update in-place',
      kinds.has('delete') && '  - destroy',
      kinds.has('replace') && '-/+ destroy and then create replacement',
    ].filter((x): x is string => !!x)
    if (signs.length)
      out.push(
        'Terraform used the selected providers to generate the following execution plan. Resource actions are indicated with the following symbols:',
        ...signs,
        '',
      )
    out.push('Terraform will perform the following actions:', '', ...doing)
    const n = counts(p)
    out.push(
      `Plan: ${n.imported ? `${n.imported} to import, ` : ''}${n.add} to add, ${n.change} to change, ${n.destroy} to destroy.`,
    )
  }
  const outs = p.outputs.filter((o) => !same(o.before, o.after))
  if (outs.length) {
    const w = Math.max(...outs.map((o) => o.name.length))
    out.push('', 'Changes to Outputs:')
    for (const o of outs)
      out.push(
        o.before === undefined
          ? `  + ${o.name.padEnd(w)} = ${quote(o.after!)}`
          : o.after === undefined
            ? `  - ${o.name.padEnd(w)} = ${quote(o.before)} -> null`
            : `  ~ ${o.name.padEnd(w)} = ${quote(o.before)} -> ${quote(o.after)}`,
      )
  }
  return out
}

function errorBox(e: TfError): string[] {
  const at = e.at
    ? [
        '│ ',
        `│   on ${e.at.file} line ${e.at.line}:`,
        ...(e.at.text ? [`│   ${String(e.at.line).padStart(2)}: ${e.at.text}`] : []),
      ]
    : []
  return [
    '╷',
    `│ Error: ${e.message}`,
    ...at,
    ...(e.detail ? ['│ ', ...e.detail.split('\n').map((l) => `│ ${l}`)] : []),
    '╵',
  ]
}

interface SavedPlan {
  practice: 'terraform-plan'
  serial: number
  files: Record<string, string>
  opt: PlanOptions
}

const usage = (text: string): TfResult => ({ lines: [text], code: 1 })
const okay = (lines: string[], code = 0): TfResult => ({ lines, code })

export async function runTerraform(disk: Disk, cwd: string, args: string[], now = Date.now()): Promise<TfResult> {
  let dir = cwd
  const rest = [...args]
  while (rest[0]?.startsWith('-chdir=')) dir = resolvePath(rest.shift()!.slice('-chdir='.length), cwd)
  const sub = rest.shift()
  try {
    return await dispatch(disk, dir, sub, rest, now)
  } catch (e) {
    if (e instanceof TfError) return okay(errorBox(e), 1)
    throw e
  }
}

async function dispatch(
  disk: Disk,
  dir: string,
  sub: string | undefined,
  rest: string[],
  now: number,
): Promise<TfResult> {
  if (!sub || sub === '-help' || sub === '--help' || sub === '-h' || sub === 'help') return okay(HELP, sub ? 0 : 127)
  if (sub === 'version' || sub === '-version' || sub === '--version' || sub === '-v')
    return okay([`Terraform v${TF_VERSION}`, 'on linux_amd64', `+ provider ${PROVIDER} v${PROVIDER_VERSION}`])

  // Flags: `-name`, `-name=value` and, for -var, `-var name=value`. Two dashes work as well.
  const flags: Record<string, string> = {}
  const vars: Record<string, string> = {}
  const replace: string[] = []
  const words: string[] = []
  for (let i = 0; i < rest.length; i++) {
    const m = /^--?([a-z][\w-]*)(?:=([\s\S]*))?$/.exec(rest[i]!)
    if (!m) {
      words.push(rest[i]!)
      continue
    }
    const [, name, value] = m
    if (name === 'var') {
      const pair = value ?? rest[++i] ?? ''
      const cut = pair.indexOf('=')
      if (cut < 1) return usage('-var 는 -var="이름=값" 처럼 써요.')
      vars[pair.slice(0, cut)] = pair.slice(cut + 1)
    } else if (name === 'replace') replace.push(value ?? rest[++i] ?? '')
    else if (name === 'out' && value === undefined) flags.out = rest[++i] ?? ''
    else flags[name!] = value ?? 'true'
  }
  const allowed: Record<string, string[]> = {
    init: ['upgrade', 'reconfigure', 'input'],
    fmt: ['check', 'diff', 'recursive'],
    validate: ['json'],
    plan: ['out', 'destroy', 'detailed-exitcode', 'refresh', 'input', 'compact-warnings', 'no-color'],
    apply: ['auto-approve', 'destroy', 'input', 'no-color'],
    destroy: ['auto-approve', 'no-color'],
    output: ['json', 'raw'],
    'force-unlock': ['force'],
  }
  const unknown = Object.keys(flags).find((f) => !(allowed[sub] ?? []).includes(f))
  if (unknown && ['target', 'var-file', 'refresh-only', 'backend-config'].includes(unknown))
    return usage(`-${unknown} 은 이 연습용 Terraform 에 없어요. (terraform -help)`)
  if (unknown && allowed[sub])
    return okay(
      errorBox(new TfError('Failed to parse command-line flags', `flag provided but not defined: -${unknown}`)),
      1,
    )

  const files = await sources(disk, dir)
  const ready = await disk.exists(`${dir}/.terraform/providers.json`)
  const none = !Object.keys(files).some((f) => f.endsWith('.tf'))

  if (sub === 'init') {
    if (none)
      return okay([
        'Terraform initialized in an empty directory!',
        '',
        'The directory has no Terraform configuration files. (*.tf 가 있는 폴더로 cd 해서 다시 해 봐요)',
      ])
    readConfig(files)
    await disk.mkdirp(`${dir}/.terraform`)
    await disk.writeText(`${dir}/.terraform/providers.json`, JSON.stringify({ [PROVIDER]: PROVIDER_VERSION }) + '\n')
    const lock = `${dir}/.terraform.lock.hcl`
    const had = await disk.exists(lock)
    if (!had)
      await disk.writeText(
        lock,
        `# This file is maintained automatically by "terraform init".\n# Manual edits may be lost in future updates.\n\nprovider "${PROVIDER}" {\n  version = "${PROVIDER_VERSION}"\n}\n`,
      )
    return okay([
      'Initializing the backend...',
      'Initializing provider plugins...',
      had
        ? '- Reusing previous version of hashicorp/aws from the dependency lock file'
        : '- Finding latest version of hashicorp/aws...',
      `- Installing hashicorp/aws v${PROVIDER_VERSION}...`,
      `- Installed hashicorp/aws v${PROVIDER_VERSION} (signed by HashiCorp)`,
      '',
      'Terraform has been successfully initialized!',
      '',
      'You may now begin working with Terraform. Try running "terraform plan" to see',
      'any changes that are required for your infrastructure.',
    ])
  }

  if (sub === 'fmt') {
    const changed: string[] = []
    const only = words[0]?.replace(/^\.\//, '')
    for (const [f, src] of Object.entries(files)) {
      if (only && only !== '.' && f !== only) continue
      if (f.endsWith('.tf')) parse(src, f)
      const nice = format(src)
      if (nice === src) continue
      changed.push(f)
      if (!flags.check) await disk.writeText(`${dir}/${f}`, nice)
    }
    return okay(changed, flags.check && changed.length ? 3 : 0)
  }

  if (!['validate', 'plan', 'apply', 'destroy', 'output', 'show', 'state', 'import', 'force-unlock'].includes(sub))
    return usage(
      `Terraform has no command named "${sub}".\n\nTo see all of Terraform's top-level commands, run:\n  terraform -help`,
    )

  if (sub === 'force-unlock') {
    const path = `${dir}/${LOCK}`
    if (!(await disk.exists(path))) throw new TfError('Failed to unlock state', '잠겨 있지 않아요.')
    const { ID } = JSON.parse(await disk.readText(path)) as { ID: string }
    if (words[0] !== ID)
      throw new TfError('Failed to unlock state', `lock id "${words[0] ?? ''}" does not match existing lock id "${ID}"`)
    await disk.pfs.unlink(path)
    return okay(['Terraform state has been successfully unlocked!'])
  }

  if (sub === 'output' || sub === 'show' || sub === 'state') {
    const s = await readTfState(disk, dir)
    if (sub === 'output') {
      const all = Object.entries(s.outputs)
      if (words[0]) {
        const o = s.outputs[words[0]]
        if (!o) throw new TfError(`Output "${words[0]}" not found`, 'output 블록을 쓰고 apply 한 다음에 보여요.')
        return okay([flags.raw ? String(o.value) : quote(o.value)])
      }
      if (flags.json) return okay(JSON.stringify(s.outputs, null, 2).split('\n'))
      if (!all.length) return okay(['Warning: No outputs found', '', 'output 블록을 쓰고 apply 한 다음에 보여요.'])
      return okay(all.map(([k, o]) => `${k} = ${quote(o.value)}`))
    }
    const show = (h: ReturnType<typeof held>[number]) => [
      `# ${h.addr}:`,
      `resource "${h.type}" "${h.name}" {`,
      ...body(h.inst.attributes, ' ', '  '),
      '}',
    ]
    if (sub === 'show') return okay(held(s).length ? held(s).flatMap((h) => [...show(h), '']) : ['No state.'])
    const what = words.shift()
    if (what === 'list') return okay(held(s).map((h) => h.addr))
    if (what === 'pull') return okay(JSON.stringify(s, null, 2).split('\n'))
    if (what === 'show') {
      const h = held(s).find((x) => x.addr === words[0])
      if (!h)
        throw new TfError(
          'No instance found for the given address!',
          'This command requires that the address references one specific instance. (terraform state list 로 주소를 봐요. ["키"] 가 있으면 작은따옴표로 감싸요)',
        )
      return okay(show(h))
    }
    await unlocked(disk, dir)
    if (what === 'rm') {
      if (!words.length) return usage('Usage: terraform state rm ADDRESS...')
      for (const w of words)
        if (!held(s).some((h) => h.addr === w))
          throw new TfError('Invalid target address', `No matching objects found: ${w} (terraform state list)`)
      for (const w of words) dropFrom(s, w)
      await writeTfState(disk, dir, s)
      return okay([...words.map((w) => `Removed ${w}`), `Successfully removed ${words.length} resource instance(s).`])
    }
    if (what === 'mv') {
      const [from, to] = words
      if (!from || !to) return usage('Usage: terraform state mv SOURCE DESTINATION')
      const [a, b] = [parseAddress(from), parseAddress(to)]
      if (!b) throw new TfError('Invalid destination address', `주소는 종류.이름 이에요: ${to}`)
      const moving = held(s).filter(
        (h) => h.addr === from || (a && a.key === undefined && h.type === a.type && h.name === a.name),
      )
      if (!moving.length)
        throw new TfError(
          'Invalid source address',
          `Cannot move ${from}: does not match anything in the current state.`,
        )
      if (a!.type !== b.type) throw new TfError('Invalid state move request', `종류가 달라요: ${a!.type} → ${b.type}`)
      const done: string[] = []
      for (const h of moving) {
        const target = h.addr === from ? to : h.addr.replace(from, to)
        if (held(s).some((x) => x.addr === target))
          throw new TfError(
            'Invalid target address',
            `Cannot move to ${target}: there is already a resource instance at that address in the current state.`,
          )
        dropFrom(s, h.addr)
        putInto(s, target, { attributes: h.inst.attributes, dependencies: h.inst.dependencies })
        done.push(`Move "${h.addr}" to "${target}"`)
      }
      await writeTfState(disk, dir, s)
      return okay([...done, `Successfully moved ${done.length} object(s).`])
    }
    return usage('Usage: terraform state <list|show|mv|rm|pull> [args]')
  }

  // A saved plan carries its own configuration.
  if (sub === 'apply' && words[0]) {
    const path = resolvePath(words[0], dir)
    let saved: SavedPlan | null = null
    try {
      saved = JSON.parse(await disk.readText(path)) as SavedPlan
    } catch {
      /* said below */
    }
    if (saved?.practice !== 'terraform-plan')
      throw new TfError(
        `Failed to load "${words[0]}" as a plan file`,
        `terraform plan -out=${words[0]} 로 먼저 만들어요.`,
      )
    await unlocked(disk, dir)
    if ((await readTfState(disk, dir)).serial !== saved.serial)
      throw new TfError(
        'Saved plan is stale',
        'The given plan file can no longer be applied because the state was changed by another operation after the plan was created. plan 을 다시 만들어요.',
      )
    return carryOut(disk, dir, saved.files, saved.opt, now)
  }

  if (none)
    throw new TfError('No configuration files', `이 폴더에는 *.tf 가 없어요. 설정이 있는 폴더로 cd 해서 다시 해 봐요.`)
  if (!ready)
    throw new TfError(
      'Inconsistent dependency lock file',
      'provider registry.terraform.io/hashicorp/aws: required by this configuration but no version is selected\n\nTo make the initial dependency selections that will initialize the dependency lock file, run:\n  terraform init',
    )

  if (sub === 'validate') {
    readConfig(files)
    return okay(['Success! The configuration is valid.'])
  }

  await unlocked(disk, dir)
  if (sub === 'import') {
    const [to, id] = words
    const a = to ? parseAddress(to) : null
    if (!a || !id)
      return usage('Usage: terraform import <주소> <id>   (예: terraform import aws_s3_bucket.logs mc-access-logs)')
    if (!readConfig(files).resources.some((r) => r.type === a.type && r.name === a.name))
      throw new TfError(
        `resource address "${to}" does not exist in the configuration.`,
        `Before importing this resource, please create its configuration in the root module. For example:\n\nresource "${a.type}" "${a.name}" {\n  # (resource arguments)\n}`,
      )
    const s = await readTfState(disk, dir)
    if (held(s).some((h) => h.addr === to))
      throw new TfError(
        'Resource already managed by Terraform',
        `Terraform is already managing a remote object for ${to}. To import to this address you must first remove the existing object from the state.`,
      )
    const real = TYPES[a.type]!.read(await readCloud(disk), id)
    if (!real) throw cannotImport(to!, id)
    putInto(s, to!, { attributes: real })
    await writeTfState(disk, dir, s)
    return okay([
      `${to}: Importing from ID "${id}"...`,
      `${to}: Import prepared!`,
      `  Prepared ${a.type} for import`,
      `${to}: Refreshing state... [id=${id}]`,
      '',
      'Import successful!',
      '',
      'The resources that were imported are shown above. These resources are now in',
      'your Terraform state and will henceforth be managed by Terraform.',
    ])
  }

  const opt: PlanOptions = { vars, replace, destroy: sub === 'destroy' || flags.destroy === 'true' }
  if (sub === 'plan') {
    const serial = (await readTfState(disk, dir)).serial
    const p = await plan(disk, files, dir, opt)
    const out = planText(p)
    if (flags.out) {
      const saved: SavedPlan = { practice: 'terraform-plan', serial, files, opt }
      await disk.writeText(resolvePath(flags.out, dir), JSON.stringify(saved) + '\n')
      out.push(
        '',
        '─'.repeat(60),
        '',
        `Saved the plan to: ${flags.out}`,
        '',
        'To perform exactly these actions, run the following command to apply:',
        `    terraform apply "${flags.out}"`,
      )
    } else if (hasWork(p))
      out.push(
        '',
        '─'.repeat(60),
        '',
        `Note: You didn't use the -out option to save this plan, so Terraform can't guarantee to take exactly these actions if you run "terraform apply" now.`,
      )
    return okay(out, flags['detailed-exitcode'] && hasWork(p) ? 2 : 0)
  }

  // apply · destroy
  const p = await plan(disk, files, dir, opt)
  if (!hasWork(p)) {
    if (opt.destroy)
      return okay(['No changes. No objects need to be destroyed.', '', 'Destroy complete! Resources: 0 destroyed.'])
    return okay([...planText(p), '', 'Apply complete! Resources: 0 added, 0 changed, 0 destroyed.'])
  }
  if (flags['auto-approve']) {
    const r = await carryOut(disk, dir, files, opt, now)
    return { ...r, lines: [...planText(p), '', ...r.lines] }
  }
  return {
    lines: [
      ...planText(p),
      '',
      ...(opt.destroy
        ? [
            'Do you really want to destroy all resources?',
            '  Terraform will destroy all your managed infrastructure, as shown above.',
            "  There is no undo. Only 'yes' will be accepted to confirm.",
          ]
        : [
            'Do you want to perform these actions?',
            '  Terraform will perform the actions described above.',
            "  Only 'yes' will be accepted to approve.",
          ]),
      '',
    ],
    code: 0,
    confirm: async (answer) => {
      if (answer.trim() !== 'yes') return okay(['', opt.destroy ? 'Destroy cancelled.' : 'Apply cancelled.'], 1)
      try {
        return await carryOut(disk, dir, files, opt, now)
      } catch (e) {
        if (e instanceof TfError) return okay(errorBox(e), 1)
        throw e
      }
    },
  }
}

async function carryOut(disk: Disk, dir: string, files: Record<string, string>, opt: PlanOptions, now: number) {
  const p = await plan(disk, files, dir, opt)
  const n = counts(p)
  const r = await apply(disk, files, dir, p, opt, now)
  if (r.error) return okay([...r.log, ...errorBox(r.error)], 1)
  const out = [
    ...r.log,
    '',
    opt.destroy
      ? `Destroy complete! Resources: ${n.destroy} destroyed.`
      : `Apply complete! Resources: ${n.imported ? `${n.imported} imported, ` : ''}${n.add} added, ${n.change} changed, ${n.destroy} destroyed.`,
  ]
  const outs = Object.entries(r.outputs)
  if (outs.length) out.push('', 'Outputs:', '', ...outs.map(([k, v]) => `${k} = ${quote(v)}`))
  return okay(out)
}

async function unlocked(disk: Disk, dir: string) {
  const path = `${dir}/${LOCK}`
  if (!(await disk.exists(path))) return
  const l = JSON.parse(await disk.readText(path)) as { ID: string; Operation: string; Who: string; Created: string }
  throw new TfError(
    'Error acquiring the state lock',
    [
      'Error message: resource temporarily unavailable',
      'Lock Info:',
      `  ID:        ${l.ID}`,
      `  Path:      ${STATE}`,
      `  Operation: ${l.Operation}`,
      `  Who:       ${l.Who}`,
      `  Version:   ${TF_VERSION}`,
      `  Created:   ${l.Created}`,
      '',
      'Terraform acquires a state lock to protect the state from being written',
      'by multiple users at the same time. 그 사람이 정말 끝났는지 먼저 확인하고, 끝났으면 terraform force-unlock <ID>.',
    ].join('\n'),
  )
}
