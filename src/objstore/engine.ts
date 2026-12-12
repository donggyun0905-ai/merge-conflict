import type { Disk } from '../terminal/fs'
import { resolvePath } from '../terminal/io'

/**
 * A small cloud account (AWS-style, Seoul region): S3 buckets of objects, IAM users with JSON
 * policies, and a cost view. Objects keep their text (so `aws s3 cp s3://… -` prints it) and a size
 * of their own, so a one-line log can stand for 40 GiB. Storage classes, lifecycle rules (applied at
 * once here, S3 runs them once a day), Object Lock retention, bucket policies, Block Public Access,
 * tags and presigned URLs work the way a data engineer reads them. The terminal `aws` and the cloud
 * console app both call `aws()`.
 */
export const AWS_CLI_VERSION = '2.22.35'
export const STATE_FILE = '/var/lib/mc/cloud.json'
export const ACCOUNT = '123456789012'
export const REGION = 'ap-northeast-2'
/** My IAM user: the same login as the terminal prompt (`dev@dativus`), whatever my rank. */
export const ME = 'dev'
export const GiB = 1024 ** 3
export const DAY = 86_400_000
/** The longest a presigned URL may live (SigV4): 7 days. */
export const PRESIGN_MAX = 604_800

export const CLASSES = ['STANDARD', 'STANDARD_IA', 'GLACIER_IR', 'GLACIER', 'DEEP_ARCHIVE'] as const
export type StorageClass = (typeof CLASSES)[number]
/**
 * USD per GB-month in Asia Pacific (Seoul), from the AWS Price List API (AmazonS3 and
 * AmazonS3GlacierDeepArchive offers for ap-northeast-2, published 2026-12-10). STANDARD is the first
 * 50 TB tier (0.024 for the next 450 TB, 0.023 above 500 TB); the game's buckets stay under 50 TB.
 */
export const PRICE: Record<StorageClass, number> = {
  STANDARD: 0.025,
  STANDARD_IA: 0.0138,
  GLACIER_IR: 0.005,
  GLACIER: 0.0045,
  DEEP_ARCHIVE: 0.002,
}
/** The Cost Explorer usage type of each class. */
export const USAGE_TYPE: Record<StorageClass, string> = {
  STANDARD: 'APN2-TimedStorage-ByteHrs',
  STANDARD_IA: 'APN2-TimedStorage-SIA-ByteHrs',
  GLACIER_IR: 'APN2-TimedStorage-GIR-ByteHrs',
  GLACIER: 'APN2-TimedStorage-GlacierByteHrs',
  DEEP_ARCHIVE: 'APN2-TimedStorage-GDA-ByteHrs',
}
/** Classes that must be restored before a download. */
const ARCHIVED: StorageClass[] = ['GLACIER', 'DEEP_ARCHIVE']

export interface S3Object {
  text: string
  size: number
  cls: StorageClass
  mtime: number
}

export interface LifecycleRule {
  ID?: string
  Status: 'Enabled' | 'Disabled'
  Filter?: { Prefix?: string }
  Prefix?: string
  Transitions?: { Days: number; StorageClass: StorageClass }[]
  Expiration?: { Days: number }
}

export interface PublicAccessBlock {
  BlockPublicAcls: boolean
  IgnorePublicAcls: boolean
  BlockPublicPolicy: boolean
  RestrictPublicBuckets: boolean
}

export interface Bucket {
  created: number
  objects: Record<string, S3Object>
  /** The bucket policy as the JSON text it was put with. */
  policy: string | null
  pab: PublicAccessBlock | null
  tags: Record<string, string>
  lifecycle: LifecycleRule[] | null
  /** Object Lock default retention in days (compliance mode): younger objects can't be deleted. */
  lockDays: number | null
  /** Only keys under this prefix are locked (the writer set the retention on each object); '' or absent: all. */
  lockPrefix?: string
}

export interface IamUser {
  created: number
  /** Inline policies: name → JSON text. */
  policies: Record<string, string>
  /** Managed policies attached (names only, AWS-managed). */
  managed: string[]
}

export interface Presign {
  bucket: string
  key: string
  expires: number
  at: number
}

export interface CloudState {
  buckets: Record<string, Bucket>
  users: Record<string, IamUser>
  presigned: Presign[]
  /** Last month's bill per bucket and usage type (USD), as Cost Explorer shows it. */
  billed: Record<string, Record<string, number>> | null
}

export interface Statement {
  Sid?: string
  Effect: 'Allow' | 'Deny'
  Action?: string | string[]
  Resource?: string | string[]
  Principal?: string | { AWS?: string | string[] }
  Condition?: unknown
}

export const readOnlyMart = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Sid: 'ListMart', Effect: 'Allow', Action: 's3:ListBucket', Resource: 'arn:aws:s3:::mc-data-lake' },
    { Sid: 'ReadMart', Effect: 'Allow', Action: 's3:GetObject', Resource: 'arn:aws:s3:::mc-data-lake/mart/*' },
  ],
})

const etlPolicy = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    {
      Effect: 'Allow',
      Action: ['s3:GetObject', 's3:PutObject', 's3:ListBucket'],
      Resource: ['arn:aws:s3:::mc-data-lake', 'arn:aws:s3:::mc-data-lake/*'],
    },
    { Effect: 'Deny', Action: 's3:DeleteObject', Resource: 'arn:aws:s3:::mc-data-lake/raw/*' },
  ],
})

export function newBucket(now: number, tags: Record<string, string> = {}): Bucket {
  return { created: now, objects: {}, policy: null, pab: allBlocked(), tags, lifecycle: null, lockDays: null }
}

export const allBlocked = (): PublicAccessBlock => ({
  BlockPublicAcls: true,
  IgnorePublicAcls: true,
  BlockPublicPolicy: true,
  RestrictPublicBuckets: true,
})

export function freshState(now = Date.now()): CloudState {
  const lake = newBucket(now - 400 * DAY, { team: 'data', 'data-class': 'internal' })
  const put = (key: string, text: string, gib: number, days: number) =>
    (lake.objects[key] = { text, size: Math.round(gib * GiB), cls: 'STANDARD', mtime: now - days * DAY })
  put('raw/orders/dt=2026-03-14/orders.csv', 'order_id,user_id,amount\n3140001,u17,12000\n', 180, 2)
  put('raw/orders/dt=2026-03-15/orders.csv', 'order_id,user_id,amount\n3150001,u42,8000\n', 182, 1)
  put('mart/daily_sales/dt=2026-03-15/part-0.parquet', 'PAR1 daily_sales\n', 2, 1)
  put('mart/member_grade/part-0.parquet', 'PAR1 member_grade\n', 1, 3)
  return {
    buckets: { 'mc-data-lake': lake },
    users: {
      [ME]: { created: now - 20 * DAY, policies: {}, managed: ['AdministratorAccess'] },
      analyst: { created: now - 200 * DAY, policies: { 'mart-read-only': readOnlyMart }, managed: [] },
      'etl-batch': { created: now - 300 * DAY, policies: { 'lake-etl': etlPolicy }, managed: [] },
    },
    presigned: [],
    billed: null,
  }
}

export async function readState(disk: Disk): Promise<CloudState> {
  try {
    const s = JSON.parse(await disk.readText(STATE_FILE)) as CloudState
    // Saves from before my IAM user was renamed (intern → dev).
    if (s.users?.intern && !s.users[ME]) {
      s.users[ME] = s.users.intern
      delete s.users.intern
    }
    return s
  } catch {
    return freshState()
  }
}

export async function saveState(disk: Disk, s: CloudState) {
  await disk.mkdirp(STATE_FILE.slice(0, STATE_FILE.lastIndexOf('/')))
  await disk.writeText(STATE_FILE, JSON.stringify(s))
}

// ── lifecycle · lock · cost ───────────────────────────────────────────────────────────

export const ageDays = (o: S3Object, now: number) => Math.floor((now - o.mtime) / DAY)
export const locked = (b: Bucket, key: string, o: S3Object, now: number) =>
  b.lockDays !== null && key.startsWith(b.lockPrefix ?? '') && ageDays(o, now) < b.lockDays
const rulePrefix = (r: LifecycleRule) => r.Filter?.Prefix ?? r.Prefix ?? ''

/** Run the bucket's lifecycle rules as of `now` (S3 does it once a day). Returns whether anything changed. */
export function applyLifecycle(b: Bucket, now: number): boolean {
  if (!b.lifecycle) return false
  let changed = false
  for (const [key, o] of Object.entries(b.objects)) {
    const rules = b.lifecycle.filter((r) => r.Status === 'Enabled' && key.startsWith(rulePrefix(r)))
    const age = ageDays(o, now)
    if (rules.some((r) => r.Expiration && age >= r.Expiration.Days) && !locked(b, key, o, now)) {
      delete b.objects[key]
      changed = true
      continue
    }
    let to: StorageClass | null = null
    let best = -1
    for (const r of rules)
      for (const t of r.Transitions ?? [])
        if (age >= t.Days && t.Days >= best) {
          if (t.Days > best || CLASSES.indexOf(t.StorageClass) > CLASSES.indexOf(to ?? 'STANDARD')) to = t.StorageClass
          best = t.Days
        }
    if (to && CLASSES.indexOf(to) > CLASSES.indexOf(o.cls)) {
      o.cls = to
      changed = true
    }
  }
  return changed
}

/** USD a month for each usage type in one bucket, as it is now. */
export function bucketCost(b: Bucket): Record<string, number> {
  const out: Record<string, number> = {}
  for (const o of Object.values(b.objects)) {
    const t = USAGE_TYPE[o.cls]
    out[t] = (out[t] ?? 0) + (o.size / GiB) * PRICE[o.cls]
  }
  return out
}

const sum = (r: Record<string, number>) => Object.values(r).reduce((a, b) => a + b, 0)
export const money = (n: number) => (Math.round(n * 100) / 100).toFixed(2)

/** Next month's S3 bill: today's objects with the lifecycle rules applied (data arrives at the same pace). */
export function forecast(s: CloudState): Record<string, number> {
  return Object.fromEntries(Object.entries(s.buckets).map(([n, b]) => [n, sum(bucketCost(b))]))
}
export const forecastTotal = (s: CloudState) => sum(forecast(s))

/** Snapshot of the current costs as "last month's bill". */
export function bill(s: CloudState) {
  s.billed = Object.fromEntries(Object.entries(s.buckets).map(([n, b]) => [n, bucketCost(b)]))
}

// ── policies ─────────────────────────────────────────────────────────────────────────

const list = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x])
const wild = (pattern: string, flags = '') =>
  new RegExp(
    '^' +
      pattern
        .replace(/[.+^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '.*')
        .replace(/\?/g, '.') +
      '$',
    flags,
  )

export function statements(doc: string | null): Statement[] {
  if (!doc) return []
  try {
    return list((JSON.parse(doc) as { Statement?: Statement | Statement[] }).Statement)
  } catch {
    return []
  }
}

const anyone = (p: Statement['Principal']) =>
  p === '*' || (typeof p === 'object' && p !== null && list(p.AWS).includes('*'))

/** A statement that lets anyone on the internet in. */
export const publicStatement = (st: Statement) => st.Effect === 'Allow' && anyone(st.Principal) && !st.Condition

export function hasPublicPolicy(b: Bucket) {
  return statements(b.policy).some(publicStatement)
}

export function isPublic(b: Bucket) {
  return hasPublicPolicy(b) && !b.pab?.RestrictPublicBuckets
}

export type Decision = 'allowed' | 'explicitDeny' | 'implicitDeny'

export function evaluate(
  policies: Record<string, string>,
  action: string,
  resource: string,
): { decision: Decision; matched: string[] } {
  const hit = (st: Statement) =>
    list(st.Action).some((a) => wild(a, 'i').test(action)) && list(st.Resource).some((r) => wild(r).test(resource))
  const deny: string[] = []
  const allow: string[] = []
  for (const [name, doc] of Object.entries(policies))
    for (const st of statements(doc)) if (hit(st)) (st.Effect === 'Deny' ? deny : allow).push(name)
  if (deny.length) return { decision: 'explicitDeny', matched: deny }
  if (allow.length) return { decision: 'allowed', matched: allow }
  return { decision: 'implicitDeny', matched: [] }
}

/** What a user may do: AdministratorAccess allows everything. */
export function userDecision(s: CloudState, user: string, action: string, resource: string) {
  const u = s.users[user]
  if (!u) return { decision: 'implicitDeny' as Decision, matched: [] as string[] }
  const policies = { ...u.policies }
  if (u.managed.includes('AdministratorAccess'))
    policies.AdministratorAccess = JSON.stringify({ Statement: [{ Effect: 'Allow', Action: '*', Resource: '*' }] })
  return evaluate(policies, action, resource)
}

// ── output helpers ───────────────────────────────────────────────────────────────────

export interface AwsOut {
  out: string
  err: string
  code: number
}

interface Ctx {
  disk: Disk
  s: CloudState
  cwd: string
  now: number
  stdin: string | null
  out: string[]
  err: string[]
  code: number
  dirty: boolean
}

const two = (n: number) => String(n).padStart(2, '0')
export function stamp(t: number) {
  const d = new Date(t)
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`
}
const iso = (t: number) => new Date(t).toISOString().replace(/\.\d+Z$/, '+00:00')
const day = (t: number) => new Date(t).toISOString().slice(0, 10)
const json = (x: unknown) => JSON.stringify(x, null, 4)

export function human(bytes: number) {
  const units = ['Bytes', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB']
  let n = bytes
  let u = 0
  while (n >= 1024 && u < units.length - 1) {
    n /= 1024
    u++
  }
  return u ? `${n.toFixed(1)} ${units[u]}` : `${n} Bytes`
}

function fail(c: Ctx, code: string, op: string, msg: string, exit = 254) {
  c.err.push(`An error occurred (${code}) when calling the ${op} operation: ${msg}`)
  c.code = exit
}

function usage(c: Ctx, msg: string) {
  c.err.push(
    `usage: aws [options] <command> <subcommand> [<subcommand> ...] [parameters]\nTo see help text, you can run:\n\n  aws help\n  aws <command> help\n  aws <command> <subcommand> help\n\naws: error: ${msg}`,
  )
  c.code = 252
}

const FLAGS = new Set(['--recursive', '--human-readable', '--summarize', '--force', '--dryrun', '--quiet'])

function parse(args: string[]) {
  const pos: string[] = []
  const opt: Record<string, string> = {}
  const multi: Record<string, string[]> = {}
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!
    if (a.startsWith('--')) {
      if (FLAGS.has(a)) {
        opt[a] = 'true'
        continue
      }
      const vals: string[] = []
      while (i + 1 < args.length && !args[i + 1]!.startsWith('--')) vals.push(args[++i]!)
      opt[a] = vals[0] ?? ''
      multi[a] = vals
    } else pos.push(a)
  }
  return { pos, opt, multi }
}

/** s3://bucket/key → [bucket, key]. */
function s3url(u: string): [string, string] | null {
  const m = /^s3:\/\/([^/]+)\/?(.*)$/.exec(u)
  return m ? [m[1]!, m[2]!] : null
}

async function readArg(c: Ctx, v: string): Promise<string | null> {
  if (!v.startsWith('file://')) return v
  const p = resolvePath(v.slice(7), c.cwd)
  if (!(await c.disk.exists(p)) || (await c.disk.isDir(p))) {
    c.err.push(
      `\nError parsing parameter: Unable to load paramfile ${v}: [Errno 2] No such file or directory: '${v.slice(7)}'`,
    )
    c.code = 252
    return null
  }
  return c.disk.readText(p)
}

function bucketOr(c: Ctx, name: string | undefined, op: string): Bucket | null {
  if (!name) {
    usage(c, 'the following arguments are required: --bucket')
    return null
  }
  const b = c.s.buckets[name]
  if (!b) fail(c, 'NoSuchBucket', op, 'The specified bucket does not exist')
  return b ?? null
}

// ── aws s3 ───────────────────────────────────────────────────────────────────────────

const validName = (n: string) => /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(n) && !n.includes('..')
const baseName = (p: string) => p.slice(p.lastIndexOf('/') + 1)

function ls(c: Ctx, pos: string[], opt: Record<string, string>) {
  const fmt = (n: number) => (opt['--human-readable'] ? human(n).padStart(10) : String(n).padStart(10))
  if (!pos[0]) {
    for (const [n, b] of Object.entries(c.s.buckets).sort()) c.out.push(`${stamp(b.created)} ${n}`)
    return
  }
  const u = s3url(pos[0])
  if (!u) return usage(c, `Invalid argument type: ${pos[0]}`)
  const [name, prefix] = u
  const b = c.s.buckets[name]
  if (!b) {
    c.err.push(
      'An error occurred (NoSuchBucket) when calling the ListObjectsV2 operation: The specified bucket does not exist',
    )
    c.code = 254
    return
  }
  const keys = Object.keys(b.objects)
    .filter((k) => k.startsWith(prefix))
    .sort()
  let total = 0
  let count = 0
  if (opt['--recursive']) {
    for (const k of keys) {
      const o = b.objects[k]!
      c.out.push(`${stamp(o.mtime)} ${fmt(o.size)} ${k}`)
      total += o.size
      count++
    }
  } else {
    const dir = prefix.slice(0, prefix.lastIndexOf('/') + 1)
    const pres = new Set<string>()
    for (const k of keys) {
      const rest = k.slice(dir.length)
      const cut = rest.indexOf('/', prefix.length - dir.length)
      if (cut >= 0) {
        const p = rest.slice(0, cut + 1)
        if (!pres.has(p)) c.out.push(`${''.padStart(26)} PRE ${p}`)
        pres.add(p)
      } else {
        const o = b.objects[k]!
        c.out.push(`${stamp(o.mtime)} ${fmt(o.size)} ${rest}`)
        total += o.size
        count++
      }
    }
  }
  if (opt['--summarize'])
    c.out.push('', `Total Objects: ${count}`, `   Total Size: ${opt['--human-readable'] ? human(total) : total}`)
  if (!keys.length && pos[0] && !opt['--summarize']) c.code = 1
}

function mb(c: Ctx, pos: string[]) {
  const u = s3url(pos[0] ?? '')
  if (!u) return usage(c, 'the following arguments are required: path')
  const [name] = u
  if (!validName(name)) {
    c.err.push(
      `make_bucket failed: s3://${name} An error occurred (InvalidBucketName) when calling the CreateBucket operation: The specified bucket is not valid.`,
    )
    c.code = 1
    return
  }
  if (c.s.buckets[name]) {
    c.err.push(
      `make_bucket failed: s3://${name} An error occurred (BucketAlreadyOwnedByYou) when calling the CreateBucket operation: Your previous request to create the named bucket succeeded and you already own it.`,
    )
    c.code = 1
    return
  }
  c.s.buckets[name] = newBucket(c.now)
  c.dirty = true
  c.out.push(`make_bucket: ${name}`)
}

function rb(c: Ctx, pos: string[], opt: Record<string, string>) {
  const u = s3url(pos[0] ?? '')
  if (!u) return usage(c, 'the following arguments are required: path')
  const [name] = u
  const b = c.s.buckets[name]
  if (!b) {
    c.err.push(
      `remove_bucket failed: s3://${name} An error occurred (NoSuchBucket) when calling the DeleteBucket operation: The specified bucket does not exist`,
    )
    c.code = 1
    return
  }
  if (Object.keys(b.objects).length) {
    if (!opt['--force']) {
      c.err.push(
        `remove_bucket failed: s3://${name} An error occurred (BucketNotEmpty) when calling the DeleteBucket operation: The bucket you tried to delete is not empty`,
      )
      c.code = 1
      return
    }
    for (const k of Object.keys(b.objects)) if (!removeObject(c, name, k)) return
  }
  delete c.s.buckets[name]
  c.dirty = true
  c.out.push(`remove_bucket: ${name}`)
}

function removeObject(c: Ctx, name: string, key: string) {
  const b = c.s.buckets[name]!
  const o = b.objects[key]
  if (!o) return true
  if (locked(b, key, o, c.now)) {
    c.err.push(
      `delete failed: s3://${name}/${key} An error occurred (AccessDenied) when calling the DeleteObject operation: Access Denied because object protected by object lock.`,
    )
    c.code = 1
    return false
  }
  delete b.objects[key]
  c.dirty = true
  c.out.push(`delete: s3://${name}/${key}`)
  return true
}

function rm(c: Ctx, pos: string[], opt: Record<string, string>) {
  const u = s3url(pos[0] ?? '')
  if (!u) return usage(c, 'the following arguments are required: paths')
  const [name, key] = u
  const b = c.s.buckets[name]
  if (!b) {
    c.err.push(
      `fatal error: An error occurred (NoSuchBucket) when calling the ListObjectsV2 operation: The specified bucket does not exist`,
    )
    c.code = 1
    return
  }
  if (opt['--recursive']) {
    for (const k of Object.keys(b.objects).filter((k) => k.startsWith(key)))
      if (opt['--dryrun']) c.out.push(`(dryrun) delete: s3://${name}/${k}`)
      else removeObject(c, name, k)
    return
  }
  if (opt['--dryrun']) return void c.out.push(`(dryrun) delete: s3://${name}/${key}`)
  // S3 answers 204 for a key that isn't there too.
  if (!b.objects[key]) return void c.out.push(`delete: s3://${name}/${key}`)
  removeObject(c, name, key)
}

async function listLocal(disk: Disk, dir: string): Promise<string[]> {
  const out: string[] = []
  for (const n of (await disk.pfs.readdir(dir)) as string[]) {
    const p = `${dir}/${n}`
    if (await disk.isDir(p)) out.push(...(await listLocal(disk, p)))
    else out.push(p)
  }
  return out.sort()
}

function storageClass(c: Ctx, v: string | undefined): StorageClass | null | undefined {
  if (v === undefined) return undefined
  if ((CLASSES as readonly string[]).includes(v)) return v as StorageClass
  usage(c, `argument --storage-class: Invalid choice, valid choices are:\n\n${CLASSES.join(' | ')}`)
  return null
}

async function cp(c: Ctx, pos: string[], opt: Record<string, string>, move: boolean) {
  const verb = move ? 'move' : 'copy'
  const [src, dst] = pos
  if (!src || !dst) return usage(c, 'the following arguments are required: paths')
  const cls = storageClass(c, opt['--storage-class'])
  if (cls === null) return
  const from = s3url(src)
  const to = s3url(dst)
  if (!from && !to) return usage(c, 'Error: Invalid argument type')
  const recursive = !!opt['--recursive']

  // local → S3
  if (!from && to) {
    const [name, key] = to
    const b = c.s.buckets[name]
    if (!b) {
      c.err.push(
        `upload failed: ${src} to ${dst} An error occurred (NoSuchBucket) when calling the PutObject operation: The specified bucket does not exist`,
      )
      c.code = 1
      return
    }
    const put = (k: string, text: string, shown: string) => {
      b.objects[k] = { text, size: new TextEncoder().encode(text).length, cls: cls ?? 'STANDARD', mtime: c.now }
      c.dirty = true
      c.out.push(`${move ? 'move' : 'upload'}: ${shown} to s3://${name}/${k}`)
    }
    if (src === '-') return put(key, c.stdin ?? '', '-')
    const local = resolvePath(src, c.cwd)
    if (!(await c.disk.exists(local))) {
      c.err.push(`\nThe user-provided path ${src} does not exist.`)
      c.code = 255
      return
    }
    if (await c.disk.isDir(local)) {
      if (!recursive) {
        c.err.push(`upload failed: ${src} to ${dst} [Errno 21] Is a directory: '${src}'`)
        c.code = 1
        return
      }
      const pre = key && !key.endsWith('/') ? key + '/' : key
      for (const f of await listLocal(c.disk, local)) {
        put(
          pre + f.slice(local.length + 1),
          await c.disk.readText(f),
          `${src.replace(/\/$/, '')}${f.slice(local.length)}`,
        )
        if (move) await c.disk.pfs.unlink(f)
      }
      return
    }
    const k = !key || key.endsWith('/') ? key + baseName(local) : key
    put(k, await c.disk.readText(local), src)
    if (move) await c.disk.pfs.unlink(local)
    return
  }

  const [name, key] = from!
  const b = c.s.buckets[name]
  if (!b) {
    c.err.push(
      `fatal error: An error occurred (NoSuchBucket) when calling the ${recursive ? 'ListObjectsV2' : 'HeadObject'} operation: The specified bucket does not exist`,
    )
    c.code = 1
    return
  }
  const keys = recursive
    ? Object.keys(b.objects)
        .filter((k) => k.startsWith(key && !key.endsWith('/') ? key + '/' : key))
        .sort()
    : b.objects[key]
      ? [key]
      : []
  if (!keys.length) {
    if (!recursive) {
      c.err.push(
        `fatal error: An error occurred (404) when calling the HeadObject operation: Key "${key}" does not exist`,
      )
      c.code = 1
    }
    return
  }
  const rel = (k: string) => (recursive ? k.slice((key && !key.endsWith('/') ? key + '/' : key).length) : baseName(k))

  for (const k of keys) {
    const o = b.objects[k]!
    const shown = `s3://${name}/${k}`
    if (!to && ARCHIVED.includes(o.cls)) {
      c.err.push(
        `warning: Skipping file ${shown}. Object is of storage class ${o.cls}. Unable to perform download operations on ${o.cls} objects. You must restore the object to be able to perform the operation. See aws s3 download help for additional parameter options to ignore or force these transfers.`,
      )
      c.code = 2
      continue
    }
    if (to) {
      // S3 → S3
      const [tn, tk] = to
      const tb = c.s.buckets[tn]
      if (!tb) {
        c.err.push(
          `${verb} failed: ${shown} to ${dst} An error occurred (NoSuchBucket) when calling the CopyObject operation: The specified bucket does not exist`,
        )
        c.code = 1
        return
      }
      const target = recursive
        ? (tk && !tk.endsWith('/') ? tk + '/' : tk) + rel(k)
        : !tk || tk.endsWith('/')
          ? tk + baseName(k)
          : tk
      tb.objects[target] = { ...o, cls: cls ?? 'STANDARD', mtime: c.now }
      c.dirty = true
      c.out.push(`${verb}: ${shown} to s3://${tn}/${target}`)
    } else if (dst === '-') {
      c.out.push(o.text.replace(/\n$/, ''))
      continue
    } else {
      // S3 → local
      const local = resolvePath(dst, c.cwd)
      const d = dst.replace(/\/$/, '')
      let path: string
      let label: string
      if (recursive) [path, label] = [`${local}/${rel(k)}`, `${d}/${rel(k)}`]
      else if (dst.endsWith('/') || (await c.disk.isDir(local)))
        [path, label] = [`${local}/${baseName(k)}`, `${d}/${baseName(k)}`]
      else [path, label] = [local, dst]
      await c.disk.mkdirp(path.slice(0, path.lastIndexOf('/')))
      await c.disk.writeText(path, o.text)
      c.out.push(`${move ? 'move' : 'download'}: ${shown} to ${label}`)
    }
    if (move && !removeObjectQuiet(c, name, k)) return
  }
}

function removeObjectQuiet(c: Ctx, name: string, key: string) {
  const n = c.out.length
  const ok = removeObject(c, name, key)
  c.out.length = n
  return ok
}

function presign(c: Ctx, pos: string[], opt: Record<string, string>) {
  const u = s3url(pos[0] ?? '')
  if (!u || !u[1]) return usage(c, 'the following arguments are required: path')
  const [name, key] = u
  const expires = opt['--expires-in'] === undefined ? 3600 : Number(opt['--expires-in'])
  if (!Number.isInteger(expires) || expires < 1 || expires > PRESIGN_MAX) {
    c.err.push(
      `An error occurred (AuthorizationQueryParametersError): X-Amz-Expires must be less than a week (in seconds) that is 604800`,
    )
    c.code = 255
    return
  }
  let h = 0x811c9dc5
  for (const ch of `${name}/${key}${expires}${c.now}`) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193) >>> 0
  const sig = (h.toString(16).padStart(8, '0') + ((h ^ 0x5bd1e995) >>> 0).toString(16).padStart(8, '0')).repeat(4)
  const d = new Date(c.now).toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')
  c.s.presigned.push({ bucket: name, key, expires, at: c.now })
  c.dirty = true
  c.out.push(
    `https://${name}.s3.${REGION}.amazonaws.com/${key}?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Credential=AKIA4MCDEVXX7EXAMPLE%2F${d.slice(0, 8)}%2F${REGION}%2Fs3%2Faws4_request&X-Amz-Date=${d}&X-Amz-Expires=${expires}&X-Amz-SignedHeaders=host&X-Amz-Signature=${sig}`,
  )
}

async function s3(c: Ctx, args: string[]) {
  const [sub, ...rest] = args
  const { pos, opt } = parse(rest)
  switch (sub) {
    case 'ls':
      return ls(c, pos, opt)
    case 'mb':
      return mb(c, pos)
    case 'rb':
      return rb(c, pos, opt)
    case 'rm':
      return rm(c, pos, opt)
    case 'cp':
      return cp(c, pos, opt, false)
    case 'mv':
      return cp(c, pos, opt, true)
    case 'presign':
      return presign(c, pos, opt)
    default:
      usage(
        c,
        sub
          ? `argument subcommand: Invalid choice, valid choices are:\n\nls | mb | rb | rm | cp | mv | presign`
          : 'the following arguments are required: subcommand',
      )
  }
}

// ── aws s3api ────────────────────────────────────────────────────────────────────────

function parseJson(c: Ctx, text: string, param: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    c.err.push(`\nError parsing parameter '${param}': Invalid JSON: ${text.slice(0, 60)}`)
    c.code = 252
    return undefined
  }
}

const bool = (v: string | undefined) => v === 'true'

/** Shorthand `A=true,B=false` or JSON. */
function parsePab(c: Ctx, text: string): PublicAccessBlock | null {
  if (text.trim().startsWith('{')) {
    const j = parseJson(c, text, '--public-access-block-configuration') as Partial<PublicAccessBlock> | undefined
    if (!j) return null
    return {
      BlockPublicAcls: !!j.BlockPublicAcls,
      IgnorePublicAcls: !!j.IgnorePublicAcls,
      BlockPublicPolicy: !!j.BlockPublicPolicy,
      RestrictPublicBuckets: !!j.RestrictPublicBuckets,
    }
  }
  const kv = Object.fromEntries(text.split(',').map((p) => p.split('=').map((x) => x.trim()) as [string, string]))
  return {
    BlockPublicAcls: bool(kv.BlockPublicAcls),
    IgnorePublicAcls: bool(kv.IgnorePublicAcls),
    BlockPublicPolicy: bool(kv.BlockPublicPolicy),
    RestrictPublicBuckets: bool(kv.RestrictPublicBuckets),
  }
}

/** `TagSet=[{Key=a,Value=b},…]` or JSON `{"TagSet":[…]}`. */
function parseTags(c: Ctx, text: string): Record<string, string> | null {
  if (text.trim().startsWith('{')) {
    const j = parseJson(c, text, '--tagging') as { TagSet?: { Key: string; Value: string }[] } | undefined
    if (!j) return null
    return Object.fromEntries((j.TagSet ?? []).map((t) => [t.Key, t.Value]))
  }
  const out: Record<string, string> = {}
  for (const m of text.matchAll(/Key=([^,}\]]+),\s*Value=([^,}\]]*)/g)) out[m[1]!.trim()] = m[2]!.trim()
  if (!Object.keys(out).length) {
    c.err.push(`\nError parsing parameter '--tagging': Expected: 'TagSet=[{Key=...,Value=...}]', received: '${text}'`)
    c.code = 252
    return null
  }
  return out
}

function validateLifecycle(c: Ctx, j: unknown): LifecycleRule[] | null {
  const rules = (j as { Rules?: LifecycleRule[] } | undefined)?.Rules
  const bad = (msg: string) => {
    fail(c, 'MalformedXML', 'PutBucketLifecycleConfiguration', msg)
    return null
  }
  if (!Array.isArray(rules) || !rules.length)
    return bad('The XML you provided was not well-formed or did not validate against our published schema')
  for (const r of rules) {
    if (r.Status !== 'Enabled' && r.Status !== 'Disabled')
      return bad('The XML you provided was not well-formed or did not validate against our published schema')
    if (!r.Transitions?.length && !r.Expiration) {
      fail(
        c,
        'InvalidRequest',
        'PutBucketLifecycleConfiguration',
        'At least one action needs to be specified in a rule',
      )
      return null
    }
    for (const t of r.Transitions ?? []) {
      if (!(CLASSES as readonly string[]).includes(t.StorageClass) || t.StorageClass === 'STANDARD')
        return bad('The XML you provided was not well-formed or did not validate against our published schema')
      if (!Number.isInteger(t.Days) || t.Days < 0) {
        fail(
          c,
          'InvalidArgument',
          'PutBucketLifecycleConfiguration',
          "'Days' for Transition action must be a positive integer",
        )
        return null
      }
      if (t.StorageClass === 'STANDARD_IA' && t.Days < 30) {
        fail(
          c,
          'InvalidArgument',
          'PutBucketLifecycleConfiguration',
          "'Days' in Transition action must be greater than or equal to 30 for storageClass 'STANDARD_IA'",
        )
        return null
      }
    }
    const e = r.Expiration?.Days
    if (r.Expiration && (!Number.isInteger(e) || e! < 1)) {
      fail(
        c,
        'InvalidArgument',
        'PutBucketLifecycleConfiguration',
        "'Days' for Expiration action must be a positive integer",
      )
      return null
    }
    if (e !== undefined && (r.Transitions ?? []).some((t) => t.Days >= e)) {
      fail(
        c,
        'InvalidArgument',
        'PutBucketLifecycleConfiguration',
        "'Days' in the Expiration action for filter must be greater than 'Days' in the Transition action",
      )
      return null
    }
  }
  return rules
}

async function s3api(c: Ctx, args: string[]) {
  const [sub, ...rest] = args
  const { opt } = parse(rest)
  const name = opt['--bucket']
  const op = (sub ?? '')
    .split('-')
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join('')
  const need = (flag: string) => {
    if (opt[flag] === undefined) {
      usage(c, `the following arguments are required: ${flag}`)
      return false
    }
    return true
  }
  switch (sub) {
    case 'list-buckets':
      c.out.push(
        json({
          Buckets: Object.entries(c.s.buckets).map(([n, b]) => ({ Name: n, CreationDate: iso(b.created) })),
          Owner: { ID: 'a1b2c3d4e5f6' },
        }),
      )
      return
    case 'list-objects-v2': {
      const b = bucketOr(c, name, 'ListObjectsV2')
      if (!b) return
      const pre = opt['--prefix'] ?? ''
      const keys = Object.keys(b.objects)
        .filter((k) => k.startsWith(pre))
        .sort()
      const max = Number(opt['--max-items'] ?? keys.length)
      c.out.push(
        json({
          Contents: keys.slice(0, max).map((k) => {
            const o = b.objects[k]!
            return { Key: k, LastModified: iso(o.mtime), Size: o.size, StorageClass: o.cls }
          }),
          KeyCount: Math.min(max, keys.length),
          ...(max < keys.length ? { NextToken: 'eyJDb250aW51YXRpb25Ub2tlbiI6IG51bGx9' } : {}),
        }),
      )
      return
    }
    case 'head-object': {
      const b = bucketOr(c, name, 'HeadObject')
      if (!b || !need('--key')) return
      const o = b.objects[opt['--key']!]
      if (!o) return fail(c, '404', 'HeadObject', 'Not Found')
      c.out.push(
        json({
          AcceptRanges: 'bytes',
          LastModified: new Date(o.mtime).toUTCString(),
          ContentLength: o.size,
          ServerSideEncryption: 'AES256',
          ...(o.cls === 'STANDARD' ? {} : { StorageClass: o.cls }),
          ...(locked(b, opt['--key']!, o, c.now)
            ? { ObjectLockMode: 'COMPLIANCE', ObjectLockRetainUntilDate: iso(o.mtime + b.lockDays! * DAY) }
            : {}),
        }),
      )
      return
    }
    case 'get-bucket-policy': {
      const b = bucketOr(c, name, op)
      if (!b) return
      if (!b.policy) return fail(c, 'NoSuchBucketPolicy', op, 'The bucket policy does not exist')
      c.out.push(json({ Policy: b.policy }))
      return
    }
    case 'get-bucket-policy-status': {
      const b = bucketOr(c, name, op)
      if (!b) return
      if (!b.policy) return fail(c, 'NoSuchBucketPolicy', op, 'The bucket policy does not exist')
      c.out.push(json({ PolicyStatus: { IsPublic: isPublic(b) } }))
      return
    }
    case 'put-bucket-policy': {
      const b = bucketOr(c, name, op)
      if (!b || !need('--policy')) return
      const text = await readArg(c, opt['--policy']!)
      if (text === null) return
      const j = parseJson(c, text, '--policy') as { Statement?: unknown } | undefined
      if (!j) return
      if (!j.Statement) return fail(c, 'MalformedPolicy', op, 'Policy has invalid resource')
      const doc = JSON.stringify(j)
      if (b.pab?.BlockPublicPolicy && statements(doc).some(publicStatement))
        return fail(
          c,
          'AccessDenied',
          op,
          `User: arn:aws:iam::${ACCOUNT}:user/${ME} is not authorized to perform: s3:PutBucketPolicy on resource: "arn:aws:s3:::${name}" because public policies are blocked by the BlockPublicPolicy block public access setting.`,
        )
      b.policy = doc
      c.dirty = true
      return
    }
    case 'delete-bucket-policy': {
      const b = bucketOr(c, name, op)
      if (!b) return
      b.policy = null
      c.dirty = true
      return
    }
    case 'get-public-access-block': {
      const b = bucketOr(c, name, op)
      if (!b) return
      if (!b.pab)
        return fail(
          c,
          'NoSuchPublicAccessBlockConfiguration',
          op,
          'The public access block configuration was not found',
        )
      c.out.push(json({ PublicAccessBlockConfiguration: b.pab }))
      return
    }
    case 'put-public-access-block': {
      const b = bucketOr(c, name, op)
      if (!b || !need('--public-access-block-configuration')) return
      const text = await readArg(c, opt['--public-access-block-configuration']!)
      if (text === null) return
      const pab = parsePab(c, text)
      if (!pab) return
      b.pab = pab
      c.dirty = true
      return
    }
    case 'delete-public-access-block': {
      const b = bucketOr(c, name, op)
      if (!b) return
      b.pab = null
      c.dirty = true
      return
    }
    case 'get-bucket-tagging': {
      const b = bucketOr(c, name, op)
      if (!b) return
      if (!Object.keys(b.tags).length) return fail(c, 'NoSuchTagSet', op, 'The TagSet does not exist')
      c.out.push(json({ TagSet: Object.entries(b.tags).map(([Key, Value]) => ({ Key, Value })) }))
      return
    }
    case 'put-bucket-tagging': {
      const b = bucketOr(c, name, op)
      if (!b || !need('--tagging')) return
      const text = await readArg(c, opt['--tagging']!)
      if (text === null) return
      const tags = parseTags(c, text)
      if (!tags) return
      // PutBucketTagging replaces the whole set.
      b.tags = tags
      c.dirty = true
      return
    }
    case 'delete-bucket-tagging': {
      const b = bucketOr(c, name, op)
      if (!b) return
      b.tags = {}
      c.dirty = true
      return
    }
    case 'get-bucket-lifecycle-configuration': {
      const b = bucketOr(c, name, op)
      if (!b) return
      if (!b.lifecycle) return fail(c, 'NoSuchLifecycleConfiguration', op, 'The lifecycle configuration does not exist')
      c.out.push(json({ TransitionDefaultMinimumObjectSize: 'all_storage_classes_128K', Rules: b.lifecycle }))
      return
    }
    case 'put-bucket-lifecycle-configuration': {
      const b = bucketOr(c, name, op)
      if (!b || !need('--lifecycle-configuration')) return
      const text = await readArg(c, opt['--lifecycle-configuration']!)
      if (text === null) return
      const j = parseJson(c, text, '--lifecycle-configuration')
      if (j === undefined) return
      const rules = validateLifecycle(c, j)
      if (!rules) return
      b.lifecycle = rules
      c.dirty = true
      c.out.push(json({ TransitionDefaultMinimumObjectSize: 'all_storage_classes_128K' }))
      return
    }
    case 'delete-bucket-lifecycle': {
      const b = bucketOr(c, name, op)
      if (!b) return
      b.lifecycle = null
      c.dirty = true
      return
    }
    case 'get-object-lock-configuration': {
      const b = bucketOr(c, name, op)
      if (!b) return
      if (b.lockDays === null)
        return fail(
          c,
          'ObjectLockConfigurationNotFoundError',
          op,
          'Object Lock configuration does not exist for this bucket',
        )
      c.out.push(
        json({
          ObjectLockConfiguration: {
            ObjectLockEnabled: 'Enabled',
            Rule: { DefaultRetention: { Mode: 'COMPLIANCE', Days: b.lockDays } },
          },
        }),
      )
      return
    }
    default:
      usage(
        c,
        sub
          ? `argument operation: Invalid choice. 이 연습용 aws 가 아는 것: list-buckets · list-objects-v2 · head-object · get/put/delete-bucket-policy · get-bucket-policy-status · get/put/delete-public-access-block · get/put/delete-bucket-tagging · get/put/delete-bucket-lifecycle(-configuration) · get-object-lock-configuration`
          : 'the following arguments are required: operation',
      )
  }
}

// ── aws iam ──────────────────────────────────────────────────────────────────────────

const userArn = (n: string) => `arn:aws:iam::${ACCOUNT}:user/${n}`

async function iam(c: Ctx, args: string[]) {
  const [sub, ...rest] = args
  const { opt, multi } = parse(rest)
  const userName = opt['--user-name']
  const op = (sub ?? '')
    .split('-')
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join('')
  const user = () => {
    if (!userName) {
      usage(c, 'the following arguments are required: --user-name')
      return null
    }
    const u = c.s.users[userName]
    if (!u) fail(c, 'NoSuchEntity', op, `The user with name ${userName} cannot be found.`)
    return u ?? null
  }
  switch (sub) {
    case 'list-users':
      c.out.push(
        json({
          Users: Object.entries(c.s.users).map(([n, u]) => ({
            Path: '/',
            UserName: n,
            UserId: `AIDA${n
              .toUpperCase()
              .replace(/[^A-Z]/g, '')
              .padEnd(8, 'X')
              .slice(0, 8)}EXAMPLE`,
            Arn: userArn(n),
            CreateDate: iso(u.created),
          })),
        }),
      )
      return
    case 'get-user': {
      const u = user()
      if (!u) return
      c.out.push(json({ User: { Path: '/', UserName: userName, Arn: userArn(userName!), CreateDate: iso(u.created) } }))
      return
    }
    case 'list-user-policies': {
      const u = user()
      if (u) c.out.push(json({ PolicyNames: Object.keys(u.policies) }))
      return
    }
    case 'list-attached-user-policies': {
      const u = user()
      if (u)
        c.out.push(
          json({
            AttachedPolicies: u.managed.map((p) => ({ PolicyName: p, PolicyArn: `arn:aws:iam::aws:policy/${p}` })),
          }),
        )
      return
    }
    case 'get-user-policy': {
      const u = user()
      if (!u) return
      const p = opt['--policy-name']
      if (!p || !u.policies[p])
        return fail(c, 'NoSuchEntity', op, `The user policy with name ${p ?? ''} cannot be found.`)
      c.out.push(json({ UserName: userName, PolicyName: p, PolicyDocument: JSON.parse(u.policies[p]) }))
      return
    }
    case 'put-user-policy': {
      const u = user()
      if (!u) return
      const p = opt['--policy-name']
      const docArg = opt['--policy-document']
      if (!p || docArg === undefined)
        return usage(c, 'the following arguments are required: --policy-name, --policy-document')
      const text = await readArg(c, docArg)
      if (text === null) return
      const j = parseJson(c, text, '--policy-document') as { Statement?: unknown } | undefined
      if (!j) return
      if (!j.Statement) return fail(c, 'MalformedPolicyDocument', op, 'Syntax errors in policy.')
      u.policies[p] = JSON.stringify(j)
      c.dirty = true
      return
    }
    case 'delete-user-policy': {
      const u = user()
      if (!u) return
      const p = opt['--policy-name']
      if (!p || !u.policies[p])
        return fail(c, 'NoSuchEntity', op, `The user policy with name ${p ?? ''} cannot be found.`)
      delete u.policies[p]
      c.dirty = true
      return
    }
    case 'simulate-principal-policy': {
      const arn = opt['--policy-source-arn']
      const actions = multi['--action-names'] ?? []
      if (!arn || !actions.length)
        return usage(c, 'the following arguments are required: --policy-source-arn, --action-names')
      const m = /^arn:aws:iam::\d+:user\/(.+)$/.exec(arn)
      const who = m?.[1]
      if (!who || !c.s.users[who])
        return fail(c, 'NoSuchEntity', 'SimulatePrincipalPolicy', `Entity ${arn} does not exist.`)
      const resources = multi['--resource-arns']?.length ? multi['--resource-arns'] : ['*']
      const results = actions.flatMap((a) =>
        resources.map((r) => {
          const d = userDecision(c.s, who, a, r)
          return {
            EvalActionName: a,
            EvalResourceName: r,
            EvalDecision: d.decision,
            MatchedStatements: d.matched.map((id) => ({ SourcePolicyId: id, SourcePolicyType: 'IAM Policy' })),
            MissingContextValues: [],
          }
        }),
      )
      c.out.push(json({ EvaluationResults: results }))
      return
    }
    default:
      usage(
        c,
        sub
          ? 'argument operation: Invalid choice. 이 연습용 aws 가 아는 것: list-users · get-user · list-user-policies · list-attached-user-policies · get/put/delete-user-policy · simulate-principal-policy'
          : 'the following arguments are required: operation',
      )
  }
}

// ── aws ce (Cost Explorer) ───────────────────────────────────────────────────────────

function period(now: number, next: boolean) {
  const d = new Date(now)
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + (next ? 1 : -1), 1))
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1))
  return { Start: day(start.getTime()), End: day(end.getTime()) }
}

function groupKey(c: Ctx, by: string | undefined): ((bucket: string, usage: string) => string) | null | undefined {
  if (!by) return undefined
  const kv = Object.fromEntries(by.split(',').map((p) => p.split('=') as [string, string]))
  if (kv.Type === 'TAG' && kv.Key) return (b) => `${kv.Key}$${c.s.buckets[b]?.tags[kv.Key!] ?? ''}`
  if (kv.Type === 'DIMENSION' && kv.Key === 'USAGE_TYPE') return (_b, u) => u
  if (kv.Type === 'DIMENSION' && kv.Key === 'SERVICE') return () => 'Amazon Simple Storage Service'
  fail(
    c,
    'ValidationException',
    'GetCostAndUsage',
    'Group Definition is invalid. 연습용 ce 는 Type=TAG,Key=태그이름 · Type=DIMENSION,Key=USAGE_TYPE · Type=DIMENSION,Key=SERVICE 를 알아요.',
  )
  return null
}

function ce(c: Ctx, args: string[]) {
  const [sub, ...rest] = args
  const { opt } = parse(rest)
  if (sub === 'get-cost-and-usage') {
    const billed = c.s.billed ?? Object.fromEntries(Object.entries(c.s.buckets).map(([n, b]) => [n, bucketCost(b)]))
    const key = groupKey(c, opt['--group-by'])
    if (key === null) return
    const groups = new Map<string, number>()
    for (const [b, byType] of Object.entries(billed))
      for (const [u, v] of Object.entries(byType)) {
        const k = key ? key(b, u) : ''
        groups.set(k, (groups.get(k) ?? 0) + v)
      }
    const total = [...groups.values()].reduce((a, b) => a + b, 0)
    const metric = (n: number) => ({ UnblendedCost: { Amount: money(n), Unit: 'USD' } })
    c.out.push(
      json({
        GroupDefinitions: key ? [Object.fromEntries(opt['--group-by']!.split(',').map((p) => p.split('=')))] : [],
        ResultsByTime: [
          {
            TimePeriod: period(c.now, false),
            Total: key ? {} : metric(total),
            Groups: key
              ? [...groups.entries()].sort((a, b) => b[1] - a[1]).map(([k, v]) => ({ Keys: [k], Metrics: metric(v) }))
              : [],
            Estimated: false,
          },
        ],
        DimensionValueAttributes: [],
      }),
    )
    return
  }
  if (sub === 'get-cost-forecast') {
    const f = forecastTotal(c.s)
    const p = period(c.now, true)
    c.out.push(
      json({
        Total: { Amount: money(f), Unit: 'USD' },
        ForecastResultsByTime: [{ TimePeriod: p, MeanValue: money(f) }],
      }),
    )
    return
  }
  usage(
    c,
    sub
      ? 'argument operation: Invalid choice. 이 연습용 aws 가 아는 것: get-cost-and-usage · get-cost-forecast'
      : 'the following arguments are required: operation',
  )
}

// ── entry ────────────────────────────────────────────────────────────────────────────

export const USAGE = `usage: aws [options] <command> <subcommand> [<subcommand> ...] [parameters]

연습용 aws (서울 리전 ${REGION}, 계정 ${ACCOUNT}, 나는 IAM 사용자 ${ME}):
  aws s3 ls [s3://버킷[/접두사]] [--recursive] [--human-readable] [--summarize]
  aws s3 mb s3://버킷 · aws s3 rb s3://버킷 [--force]
  aws s3 cp 원본 대상 [--recursive] [--storage-class STANDARD|STANDARD_IA|GLACIER_IR|GLACIER|DEEP_ARCHIVE]
  aws s3 mv · aws s3 rm s3://… [--recursive] [--dryrun] · aws s3 presign s3://버킷/키 [--expires-in 초]
  aws s3api list-objects-v2 · head-object · get/put/delete-bucket-policy · get-bucket-policy-status
            get/put-public-access-block · get/put-bucket-tagging · get/put-bucket-lifecycle-configuration
            get-object-lock-configuration
  aws iam list-users · list-user-policies · get-user-policy · put-user-policy · simulate-principal-policy
  aws ce get-cost-and-usage [--group-by Type=TAG,Key=team | Type=DIMENSION,Key=USAGE_TYPE] · get-cost-forecast
  aws sts get-caller-identity`

export async function aws(
  disk: Disk,
  args: string[],
  cwd: string,
  now = Date.now(),
  stdin: string | null = null,
): Promise<AwsOut> {
  const s = await readState(disk)
  const c: Ctx = { disk, s, cwd, now, stdin, out: [], err: [], code: 0, dirty: false }
  for (const b of Object.values(s.buckets)) if (applyLifecycle(b, now)) c.dirty = true
  // Global options the real CLI takes anywhere.
  const a: string[] = []
  for (let i = 0; i < args.length; i++) {
    if (['--region', '--profile', '--output'].includes(args[i]!)) i++
    else if (args[i] !== '--no-cli-pager') a.push(args[i]!)
  }
  const [cmd, ...rest] = a
  switch (cmd) {
    case 's3':
      await s3(c, rest)
      break
    case 's3api':
      await s3api(c, rest)
      break
    case 'iam':
      await iam(c, rest)
      break
    case 'ce':
      ce(c, rest)
      break
    case 'sts':
      if (rest[0] === 'get-caller-identity')
        c.out.push(json({ UserId: 'AIDADEVXXXXEXAMPLE', Account: ACCOUNT, Arn: userArn(ME) }))
      else usage(c, 'argument operation: Invalid choice. 연습용 sts 는 get-caller-identity 만 알아요.')
      break
    case '--version':
    case 'version':
      c.out.push(`aws-cli/${AWS_CLI_VERSION} Python/3.12.6 Linux/6.1 exe/x86_64 (게임 안 연습용)`)
      break
    case 'help':
    case undefined:
      c.out.push(USAGE)
      break
    default:
      usage(c, `argument command: Invalid choice, valid choices are:\n\ns3 | s3api | iam | ce | sts`)
  }
  // A rule just put runs at once (S3 runs them once a day).
  for (const b of Object.values(s.buckets)) if (applyLifecycle(b, now)) c.dirty = true
  if (c.dirty) await saveState(disk, s)
  return { out: c.out.join('\n'), err: c.err.join('\n'), code: c.code }
}

/** For missions: put an object straight into the state. */
export function seedObject(
  b: Bucket,
  key: string,
  text: string,
  size: number,
  mtime: number,
  cls: StorageClass = 'STANDARD',
) {
  b.objects[key] = { text, size, cls, mtime }
}
