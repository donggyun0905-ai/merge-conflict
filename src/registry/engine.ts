import type { Disk } from '../terminal/fs'
import { LEVELS, SchemaError, compatIssues, issueText, parseSchema } from './avro'
import type { Level, Schema } from './avro'

/**
 * Confluent Schema Registry (7.7) for the company Kafka (docs/GAPS_PLAN.md G-11d). One JSON state
 * file keeps the schemas (a global id each, the text as registered) and the subjects (a list of
 * versions, each pointing at a schema id) with their compatibility levels. The REST API answers
 * curl at http://schema-registry:8081 (`registryApi`, wired into http/server.ts), and
 * kafka-avro-console-producer / -consumer (kafka/cli.ts) register and look schemas up here.
 */

export const REGISTRY_STATE = '/var/lib/mc/registry/state.json'
export const REGISTRY_HOSTS = ['schema-registry', 'schema-registry.dativus.internal']
export const REGISTRY_PORT = 8081
export const REGISTRY_URL = `http://schema-registry:${REGISTRY_PORT}`
const TYPE = 'application/vnd.schemaregistry.v1+json'

export interface RegistryState {
  /** The global compatibility level. */
  level: Level
  schemas: { id: number; schema: string }[]
  subjects: Record<string, { versions: { version: number; id: number }[]; level?: Level }>
}

/** What the platform team has registered before the player arrives. */
export function freshRegistry(): RegistryState {
  const s: RegistryState = { level: 'BACKWARD', schemas: [], subjects: {} }
  register(
    s,
    'orders-value',
    JSON.stringify({
      type: 'record',
      name: 'Order',
      namespace: 'com.dativus.orders',
      fields: [
        { name: 'order_id', type: 'long' },
        { name: 'user_id', type: 'long' },
        { name: 'amount', type: 'int' },
        { name: 'created_at', type: 'string' },
      ],
    }),
  )
  return s
}

export async function readRegistry(disk: Disk): Promise<RegistryState> {
  try {
    return JSON.parse(await disk.readText(REGISTRY_STATE)) as RegistryState
  } catch {
    return freshRegistry()
  }
}

export async function saveRegistry(disk: Disk, s: RegistryState) {
  await disk.mkdirp(REGISTRY_STATE.slice(0, REGISTRY_STATE.lastIndexOf('/')))
  await disk.writeText(REGISTRY_STATE, JSON.stringify(s))
}

/** A failure the way the registry's REST API reports it. */
export interface RegistryError {
  status: number
  error_code: number
  message: string
}
export const isError = (v: unknown): v is RegistryError => !!v && typeof v === 'object' && 'error_code' in v

const fail = (status: number, error_code: number, message: string): RegistryError => ({ status, error_code, message })
const subjectMissing = (subject: string) => fail(404, 40401, `Subject '${subject}' not found.`)

export const schemaText = (s: RegistryState, id: number) => s.schemas.find((x) => x.id === id)?.schema
export const levelOf = (s: RegistryState, subject: string) => s.subjects[subject]?.level ?? s.level

/** Compact JSON, so the same schema written with other spaces is the same schema. */
function canonical(text: string): string {
  return JSON.stringify(JSON.parse(text))
}

/** A subject's version (a number or "latest"). */
export function versionOf(s: RegistryState, subject: string, v: string) {
  const sub = s.subjects[subject]
  if (!sub || !sub.versions.length) return subjectMissing(subject)
  const found = v === 'latest' || v === '-1' ? sub.versions.at(-1) : sub.versions.find((x) => String(x.version) === v)
  if (!found)
    return /^-?\d+$/.test(v)
      ? fail(404, 40402, `Version ${v} not found.`)
      : fail(
          422,
          42202,
          `The specified version '${v}' is not a valid version id. Allowed values are between [1, 2^31-1] and the string "latest"`,
        )
  return { subject, version: found.version, id: found.id, schema: schemaText(s, found.id)! }
}

/** Parse a schema text, or the registry's 42201. */
function parsed(text: string): Schema | RegistryError {
  try {
    return parseSchema(text)
  } catch (e) {
    if (e instanceof SchemaError)
      return fail(422, 42201, `Either the input schema or one of its references is invalid (${e.message})`)
    throw e
  }
}

/** Is `text` compatible with the subject at its level? The issues, worded like Confluent's checker. */
export function checkCompat(s: RegistryState, subject: string, text: string, against?: number) {
  const schema = parsed(text)
  if (isError(schema)) return schema
  const sub = s.subjects[subject]
  const versions = (sub?.versions ?? []).filter((v) => against === undefined || v.version === against)
  const level = levelOf(s, subject)
  const bad = compatIssues(
    schema,
    versions.map((v) => parseSchema(schemaText(s, v.id)!)),
    against === undefined ? level : (level.replace('_TRANSITIVE', '') as Level),
  )
  if (!bad) return { compatible: true as const, messages: [] as string[] }
  const old = versions[bad.version - 1]!
  return {
    compatible: false as const,
    messages: [
      ...bad.issues.map(issueText),
      `{oldSchemaVersion: ${old.version}}`,
      `{oldSchema: '${schemaText(s, old.id)}'}`,
      `{validateFields: 'false', compatibility: '${level}'}`,
    ],
  }
}

/** POST /subjects/{subject}/versions: the schema's id (an existing one when it is already there). */
export function register(s: RegistryState, subject: string, text: string): { id: number } | RegistryError {
  const schema = parsed(text)
  if (isError(schema)) return schema
  const body = canonical(text)
  const sub = (s.subjects[subject] ??= { versions: [] })
  const same = sub.versions.find((v) => schemaText(s, v.id) === body)
  if (same) return { id: same.id }
  const check = checkCompat(s, subject, body)
  if (isError(check)) return check
  if (!check.compatible)
    return fail(
      409,
      409,
      `Schema being registered is incompatible with an earlier schema for subject "${subject}", details: [${check.messages.join(', ')}]`,
    )
  let id = s.schemas.find((x) => x.schema === body)?.id
  if (id === undefined) {
    id = Math.max(0, ...s.schemas.map((x) => x.id)) + 1
    s.schemas.push({ id, schema: body })
  }
  sub.versions.push({ version: (sub.versions.at(-1)?.version ?? 0) + 1, id })
  return { id }
}

/** POST /subjects/{subject}: is this schema already registered under the subject? */
export function lookup(s: RegistryState, subject: string, text: string) {
  const schema = parsed(text)
  if (isError(schema)) return schema
  const sub = s.subjects[subject]
  if (!sub) return subjectMissing(subject)
  const body = canonical(text)
  const v = sub.versions.find((x) => schemaText(s, x.id) === body)
  if (!v) return fail(404, 40403, 'Schema not found')
  return { subject, version: v.version, id: v.id, schema: body }
}

const levelText = (v: unknown) => (typeof v === 'string' ? (v.toUpperCase() as Level) : null)
const BAD_LEVEL = fail(
  422,
  42203,
  'Invalid compatibility level. Valid values are none, backward, forward, full, backward_transitive, forward_transitive, and full_transitive',
)

export interface RegistryReply {
  status: number
  headers: [string, string][]
  body: string
  ms: number
}

/** The REST API. Changes are saved; the caller has already checked the host and port. */
export async function registryApi(
  disk: Disk,
  req: { method: string; path: string; query: URLSearchParams; headers: Record<string, string>; body: string },
): Promise<RegistryReply> {
  const s = await readRegistry(disk)
  const out = (status: number, body: unknown): RegistryReply => ({
    status,
    headers: [['Content-Type', TYPE]],
    body: JSON.stringify(body),
    ms: 6,
  })
  const answer = (v: unknown) =>
    isError(v) ? out(v.status, { error_code: v.error_code, message: v.message }) : out(200, v)
  const { method } = req
  const parts = req.path.replace(/\/+$/, '').split('/').filter(Boolean).map(decodeURIComponent)
  const writes = method === 'POST' || method === 'PUT'
  let payload: Record<string, unknown> = {}
  if (writes) {
    const type = req.headers['content-type'] ?? ''
    if (!/^application\/(vnd\.schemaregistry(\.v1)?\+json|json|octet-stream)\b/i.test(type))
      return out(415, { error_code: 415, message: 'HTTP 415 Unsupported Media Type' })
    try {
      payload = req.body ? (JSON.parse(req.body) as Record<string, unknown>) : {}
    } catch (e) {
      return out(400, { error_code: 400, message: `Unexpected character: ${(e as Error).message}` })
    }
  }
  const schemaArg = (): string | RegistryError => {
    if (payload.schemaType !== undefined && payload.schemaType !== 'AVRO')
      return fail(422, 42201, `Invalid schema type ${String(payload.schemaType)} (이 레지스트리는 AVRO 만 받아요)`)
    return typeof payload.schema === 'string' ? payload.schema : fail(422, 42201, 'Empty schema')
  }
  const notFound = out(404, { error_code: 404, message: 'HTTP 404 Not Found' })
  const notAllowed = out(405, { error_code: 405, message: 'HTTP 405 Method Not Allowed' })
  const [top, a, b, c, d] = parts

  if (!top) return method === 'GET' ? out(200, {}) : notAllowed
  if (top === 'subjects') {
    if (!a)
      return method === 'GET'
        ? out(
            200,
            Object.keys(s.subjects)
              .filter((k) => s.subjects[k]!.versions.length)
              .sort(),
          )
        : notAllowed
    if (!b) {
      if (method === 'POST') {
        const text = schemaArg()
        return answer(isError(text) ? text : lookup(s, a, text))
      }
      if (method === 'DELETE') {
        const sub = s.subjects[a]
        if (!sub?.versions.length) return answer(subjectMissing(a))
        const gone = sub.versions.map((v) => v.version)
        delete s.subjects[a]
        await saveRegistry(disk, s)
        return out(200, gone)
      }
      return notAllowed
    }
    if (b !== 'versions') return notFound
    if (!c) {
      if (method === 'GET') {
        const sub = s.subjects[a]
        return sub?.versions.length
          ? out(
              200,
              sub.versions.map((v) => v.version),
            )
          : answer(subjectMissing(a))
      }
      if (method !== 'POST') return notAllowed
      const text = schemaArg()
      const r = isError(text) ? text : register(s, a, text)
      if (!isError(r)) await saveRegistry(disk, s)
      return answer(r)
    }
    const v = versionOf(s, a, c)
    if (method === 'DELETE') {
      if (isError(v)) return answer(v)
      const sub = s.subjects[a]!
      sub.versions = sub.versions.filter((x) => x.version !== v.version)
      await saveRegistry(disk, s)
      return out(200, v.version)
    }
    if (method !== 'GET') return notAllowed
    if (d === 'schema') return isError(v) ? answer(v) : out(200, JSON.parse(v.schema))
    if (d) return notFound
    return answer(v)
  }
  if (top === 'schemas') {
    if (a !== 'ids' || !b) return notFound
    if (method !== 'GET') return notAllowed
    const text = schemaText(s, Number(b))
    if (!text) return answer(fail(404, 40403, `Schema ${b} not found`))
    if (c === 'schema') return out(200, JSON.parse(text))
    return out(200, { schema: text })
  }
  if (top === 'compatibility') {
    if (a !== 'subjects' || !b || c !== 'versions') return notFound
    if (method !== 'POST') return notAllowed
    const text = schemaArg()
    if (isError(text)) return answer(text)
    if (!s.subjects[b]?.versions.length) return answer(subjectMissing(b))
    let against: number | undefined
    if (d) {
      const v = versionOf(s, b, d)
      if (isError(v)) return answer(v)
      against = v.version
    }
    const r = checkCompat(s, b, text, against)
    if (isError(r)) return answer(r)
    const verbose = req.query.get('verbose') === 'true'
    return out(200, verbose ? { is_compatible: r.compatible, messages: r.messages } : { is_compatible: r.compatible })
  }
  if (top === 'config') {
    if (b) return notFound
    if (method === 'GET') {
      if (!a) return out(200, { compatibilityLevel: s.level })
      const own = s.subjects[a]?.level
      if (own) return out(200, { compatibilityLevel: own })
      if (req.query.get('defaultToGlobal') === 'true') return out(200, { compatibilityLevel: s.level })
      return answer(fail(404, 40408, `Subject '${a}' does not have subject-level compatibility configured`))
    }
    if (method === 'PUT') {
      const level = levelText(payload.compatibility)
      if (!level || !LEVELS.includes(level)) return answer(BAD_LEVEL)
      if (a) (s.subjects[a] ??= { versions: [] }).level = level
      else s.level = level
      await saveRegistry(disk, s)
      return out(200, { compatibility: level })
    }
    if (method === 'DELETE' && a) {
      const sub = s.subjects[a]
      if (!sub?.level)
        return answer(fail(404, 40408, `Subject '${a}' does not have subject-level compatibility configured`))
      const was = sub.level
      delete sub.level
      await saveRegistry(disk, s)
      return out(200, { compatibilityLevel: was })
    }
    return notAllowed
  }
  return notFound
}
