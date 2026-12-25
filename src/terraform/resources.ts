import { ACCOUNT, CLASSES, applyLifecycle, newBucket, publicStatement, statements } from '../objstore/engine'
import type { CloudState, LifecycleRule, StorageClass } from '../objstore/engine'

/**
 * The resource types the practice Terraform knows (the AWS provider's names), over the game's cloud
 * account (objstore/engine.ts): what a block may hold, how a real one is read back, and how it is made,
 * changed and removed. The terminal `aws`, the cloud console and Terraform all touch the same buckets.
 */

/** A value that is only known once the resource it comes from exists. */
export const UNKNOWN = Symbol('(known after apply)')
export type Value = string | number | boolean | null | symbol | Value[] | { [k: string]: Value }
export type Attrs = Record<string, Value>

export interface AttrSpec {
  type: 'string' | 'bool' | 'number' | 'map'
  need?: boolean
  /** Changing it means a new resource. */
  force?: boolean
  fallback?: Value
  /** Given by AWS, not by the configuration. */
  computed?: boolean
}
export interface BlockSpec {
  attrs: Record<string, AttrSpec>
  blocks?: Record<string, BlockSpec>
  need?: boolean
  /** May stand more than once. */
  many?: boolean
}
export interface ResourceType extends BlockSpec {
  /** What `terraform import` takes. */
  importAs: string
  /** The real resource with this id, or null when there is none. */
  read(s: CloudState, id: string): Attrs | null
  /** Null when it worked, else what AWS says. */
  create(s: CloudState, a: Attrs, now: number): string | null
  update(s: CloudState, a: Attrs, now: number): string | null
  remove(s: CloudState, a: Attrs): string | null
}

const str: AttrSpec = { type: 'string' }
const id: AttrSpec = { type: 'string', computed: true }
const flag: AttrSpec = { type: 'bool', fallback: false }
const text = (v: Value | undefined) => String(v ?? '')
const noBucket = (op: string, name: string) =>
  `${op} (${name}): operation error S3: https response error StatusCode: 404, NoSuchBucket: The specified bucket does not exist`

/** JSON text compared by meaning, not by spaces or the order of keys: AWS gives it back in its own shape. */
export function canonical(json: string): string {
  const sort = (v: unknown): unknown =>
    Array.isArray(v)
      ? v.map(sort)
      : v && typeof v === 'object'
        ? Object.fromEntries(
            Object.entries(v)
              .sort(([a], [b]) => (a < b ? -1 : 1))
              .map(([k, x]) => [k, sort(x)]),
          )
        : v
  try {
    return JSON.stringify(sort(JSON.parse(json)))
  } catch {
    return json
  }
}

type RuleValue = {
  id: string
  status: string
  filter?: { prefix?: string }[]
  transition?: { days: number; storage_class: string }[]
  expiration?: { days: number }[]
}

function putRules(s: CloudState, a: Attrs, now: number): string | null {
  const b = s.buckets[text(a.bucket)]
  if (!b) return noBucket('creating S3 Bucket Lifecycle Configuration', text(a.bucket))
  const rules = a.rule as unknown as RuleValue[]
  for (const r of rules)
    for (const t of r.transition ?? []) {
      if (!CLASSES.includes(t.storage_class as StorageClass))
        return `creating S3 Bucket Lifecycle Configuration (${text(a.bucket)}): MalformedXML: storage_class ${t.storage_class} (${CLASSES.join(' · ')})`
      if (t.storage_class === 'STANDARD_IA' && t.days < 30)
        return `creating S3 Bucket Lifecycle Configuration (${text(a.bucket)}): InvalidArgument: 'Days' in Transition action must be greater than or equal to 30 for storageClass 'STANDARD_IA'`
    }
  b.lifecycle = rules.map((r): LifecycleRule => {
    const out: LifecycleRule = {
      ID: r.id,
      Status: r.status === 'Disabled' ? 'Disabled' : 'Enabled',
      Filter: { Prefix: r.filter?.[0]?.prefix ?? '' },
    }
    if (r.transition?.length)
      out.Transitions = r.transition.map((t) => ({ Days: t.days, StorageClass: t.storage_class as StorageClass }))
    if (r.expiration?.length) out.Expiration = { Days: r.expiration[0]!.days }
    return out
  })
  applyLifecycle(b, now)
  return null
}

function putPab(s: CloudState, a: Attrs): string | null {
  const b = s.buckets[text(a.bucket)]
  if (!b) return noBucket('creating S3 Bucket Public Access Block', text(a.bucket))
  b.pab = {
    BlockPublicAcls: a.block_public_acls === true,
    IgnorePublicAcls: a.ignore_public_acls === true,
    BlockPublicPolicy: a.block_public_policy === true,
    RestrictPublicBuckets: a.restrict_public_buckets === true,
  }
  return null
}

function putPolicy(s: CloudState, a: Attrs): string | null {
  const b = s.buckets[text(a.bucket)]
  if (!b) return noBucket('putting S3 Bucket Policy', text(a.bucket))
  const doc = text(a.policy)
  try {
    JSON.parse(doc)
  } catch {
    return `putting S3 Bucket Policy (${text(a.bucket)}): MalformedPolicy: policy 가 JSON 이 아니에요 (jsonencode({ … }) 로 써요)`
  }
  if (b.pab?.BlockPublicPolicy && statements(doc).some(publicStatement))
    return `putting S3 Bucket Policy (${text(a.bucket)}): AccessDenied: public policies are blocked by the BlockPublicPolicy block public access setting`
  b.policy = doc
  return null
}

function putUserPolicy(s: CloudState, a: Attrs): string | null {
  const u = s.users[text(a.user)]
  if (!u)
    return `putting IAM User (${text(a.user)}) Policy: NoSuchEntity: The user with name ${text(a.user)} cannot be found.`
  try {
    JSON.parse(text(a.policy))
  } catch {
    return `putting IAM User (${text(a.user)}) Policy (${text(a.name)}): MalformedPolicyDocument: policy 가 JSON 이 아니에요 (jsonencode({ … }) 로 써요)`
  }
  u.policies[text(a.name)] = text(a.policy)
  return null
}

const bucketRef: AttrSpec = { type: 'string', need: true, force: true }

export const TYPES: Record<string, ResourceType> = {
  aws_s3_bucket: {
    importAs: '버킷 이름',
    attrs: {
      arn: id,
      bucket: { type: 'string', need: true, force: true },
      force_destroy: flag,
      id,
      tags: { type: 'map' },
    },
    read: (s, name) => {
      const b = s.buckets[name]
      return b
        ? {
            arn: `arn:aws:s3:::${name}`,
            bucket: name,
            force_destroy: false,
            id: name,
            tags: Object.keys(b.tags).length ? { ...b.tags } : null,
          }
        : null
    },
    create(s, a, now) {
      const name = text(a.bucket)
      if (!/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(name))
        return `creating S3 Bucket (${name}): InvalidBucketName: 소문자 · 숫자 · 하이픈으로 3~63글자예요`
      if (s.buckets[name])
        return `creating S3 Bucket (${name}): operation error S3: CreateBucket, https response error StatusCode: 409, BucketAlreadyOwnedByYou: Your previous request to create the named bucket succeeded and you already own it.`
      s.buckets[name] = newBucket(now, (a.tags as Record<string, string> | null) ?? {})
      return null
    },
    update(s, a) {
      const b = s.buckets[text(a.bucket)]
      if (!b) return noBucket('updating S3 Bucket', text(a.bucket))
      b.tags = { ...((a.tags as Record<string, string> | null) ?? {}) }
      return null
    },
    remove(s, a) {
      const name = text(a.bucket)
      const b = s.buckets[name]
      if (!b) return null
      if (Object.keys(b.objects).length && a.force_destroy !== true)
        return `deleting S3 Bucket (${name}): operation error S3: DeleteBucket, https response error StatusCode: 409, BucketNotEmpty: The bucket you tried to delete is not empty`
      delete s.buckets[name]
      return null
    },
  },
  aws_s3_bucket_public_access_block: {
    importAs: '버킷 이름',
    attrs: {
      block_public_acls: flag,
      block_public_policy: flag,
      bucket: bucketRef,
      id,
      ignore_public_acls: flag,
      restrict_public_buckets: flag,
    },
    read: (s, name) => {
      const p = s.buckets[name]?.pab
      return p
        ? {
            block_public_acls: p.BlockPublicAcls,
            block_public_policy: p.BlockPublicPolicy,
            bucket: name,
            id: name,
            ignore_public_acls: p.IgnorePublicAcls,
            restrict_public_buckets: p.RestrictPublicBuckets,
          }
        : null
    },
    create: putPab,
    update: putPab,
    remove(s, a) {
      const b = s.buckets[text(a.bucket)]
      if (b) b.pab = null
      return null
    },
  },
  aws_s3_bucket_lifecycle_configuration: {
    importAs: '버킷 이름',
    attrs: { bucket: bucketRef, id },
    blocks: {
      rule: {
        need: true,
        many: true,
        attrs: { id: { type: 'string', need: true }, status: { type: 'string', need: true } },
        blocks: {
          expiration: { attrs: { days: { type: 'number', need: true } } },
          filter: { attrs: { prefix: str } },
          transition: {
            many: true,
            attrs: { days: { type: 'number', need: true }, storage_class: { type: 'string', need: true } },
          },
        },
      },
    },
    read: (s, name) => {
      const rules = s.buckets[name]?.lifecycle
      if (!rules?.length) return null
      return {
        bucket: name,
        id: name,
        rule: rules.map((r) => {
          const one: Attrs = { id: r.ID ?? '', status: r.Status }
          if (r.Expiration) one.expiration = [{ days: r.Expiration.Days }]
          one.filter = [{ prefix: r.Filter?.Prefix ?? r.Prefix ?? '' }]
          if (r.Transitions?.length)
            one.transition = r.Transitions.map((t) => ({ days: t.Days, storage_class: t.StorageClass }))
          return one
        }),
      }
    },
    create: putRules,
    update: putRules,
    remove(s, a) {
      const b = s.buckets[text(a.bucket)]
      if (b) b.lifecycle = null
      return null
    },
  },
  aws_s3_bucket_policy: {
    importAs: '버킷 이름',
    attrs: { bucket: bucketRef, id, policy: { type: 'string', need: true } },
    read: (s, name) => {
      const b = s.buckets[name]
      return b?.policy ? { bucket: name, id: name, policy: b.policy } : null
    },
    create: putPolicy,
    update: putPolicy,
    remove(s, a) {
      const b = s.buckets[text(a.bucket)]
      if (b) b.policy = null
      return null
    },
  },
  aws_iam_user: {
    importAs: '사용자 이름',
    attrs: { arn: id, id, name: { type: 'string', need: true, force: true } },
    read: (s, name) => (s.users[name] ? { arn: `arn:aws:iam::${ACCOUNT}:user/${name}`, id: name, name } : null),
    create(s, a, now) {
      const name = text(a.name)
      if (s.users[name])
        return `creating IAM User (${name}): operation error IAM: CreateUser, https response error StatusCode: 409, EntityAlreadyExists: User with name ${name} already exists.`
      s.users[name] = { created: now, policies: {}, managed: [] }
      return null
    },
    update: () => null,
    remove(s, a) {
      const u = s.users[text(a.name)]
      if (u && (Object.keys(u.policies).length || u.managed.length))
        return `deleting IAM User (${text(a.name)}): DeleteConflict: Cannot delete entity, must delete policies first.`
      delete s.users[text(a.name)]
      return null
    },
  },
  aws_iam_user_policy: {
    importAs: '사용자:정책 이름',
    attrs: {
      id,
      name: { type: 'string', need: true, force: true },
      policy: { type: 'string', need: true },
      user: { type: 'string', need: true, force: true },
    },
    read: (s, key) => {
      const [user, name] = key.split(':') as [string, string | undefined]
      const doc = name === undefined ? undefined : s.users[user]?.policies[name]
      return doc === undefined ? null : { id: key, name: name!, policy: doc, user }
    },
    create: putUserPolicy,
    update: putUserPolicy,
    remove(s, a) {
      delete s.users[text(a.user)]?.policies[text(a.name)]
      return null
    },
  },
}

/** The id AWS gives a resource made from these attributes. */
export const idOf = (type: string, a: Attrs) =>
  type === 'aws_iam_user_policy'
    ? `${text(a.user)}:${text(a.name)}`
    : type === 'aws_iam_user'
      ? text(a.name)
      : text(a.bucket)
