import type { Disk } from '../terminal/fs'

/**
 * The company's Kafka cluster (3 brokers, KRaft), simulated.
 *
 * What matches real Kafka and is pinned by tests: the default partitioner (murmur2 of the key),
 * the range / round-robin / cooperative-sticky assignors of classic consumer groups, how a
 * group's committed offsets, lag and state work, that offsets can only be reset while a group
 * is Empty, that --from-beginning only applies when the group has no committed offset, and
 * that retention deletes old records and sends a consumer that fell behind to
 * auto.offset.reset.
 *
 * What is simulated: the company's apps keep producing and consuming while the game runs
 * (a few messages a second), and each partition keeps at most CAP records in this browser.
 */

export const KAFKA_DIR = '/var/lib/kafka'
export const KAFKA_STATE = `${KAFKA_DIR}/cluster.json`
export const KAFKA_VERSION = '4.1.0'
export const BROKERS = [1, 2, 3]
export const brokerHost = (id: number) => `kafka-${id}:9092`
/** Records kept per partition in the simulation (older ones roll off, like a full retention.bytes). */
export const CAP = 1000
/** Longest stretch of time one catch-up simulates (a game left closed for a day does not flood the log). */
const MAX_GAP = 10 * 60_000
export const HOT_USER = 7

export type Strategy = 'range' | 'roundrobin' | 'cooperative-sticky'
export const STRATEGIES: Strategy[] = ['range', 'roundrobin', 'cooperative-sticky']
export type GroupState = 'Stable' | 'Empty' | 'PreparingRebalance'
export type ResetPolicy = 'earliest' | 'latest'

export interface KRecord {
  k: string | null
  v: string
  /** CreateTime, ms. */
  t: number
}

export interface KPartition {
  leader: number
  replicas: number[]
  isr: number[]
  /** Log start offset: the first offset still kept. */
  start: number
  recs: KRecord[]
}

export interface KTopic {
  id: string
  parts: KPartition[]
  /** Topic-level configs that differ from the broker defaults. */
  configs: Record<string, string>
  /** For the simulated producers: messages a minute, and what the messages look like. */
  feed?: { kind: 'order' | 'click'; perMin: number; carry: number }
}

export interface KMember {
  id: string
  client: string
  host: string
  topics: string[]
  /** One of the company's running app instances (the console consumer is not). */
  app: boolean
}

export interface Rebalance {
  gen: number
  at: number
  reason: string
  strategy: Strategy
  /** Partitions that changed owner. */
  moved: number
  /** Partitions that stopped being read during the rebalance (all of them for eager strategies). */
  paused: number
}

export interface KGroup {
  strategy: Strategy
  reset: ResetPolicy
  gen: number
  members: KMember[]
  /** "topic:partition" → member id. */
  owners: Record<string, string>
  /** "topic:partition" → committed offset. */
  offsets: Record<string, number>
  history: Rebalance[]
  /** The app behind the group: messages a minute each instance handles. */
  app?: { topic: string; perMin: number; carry: Record<string, number>; poll?: PollConfig }
  /** Times the group fell off the log start and jumped by auto.offset.reset. */
  jumps: { at: number; tp: string; from: number; to: number }[]
}

/**
 * How an app's consumers poll: they take up to `records` messages, spend `msPerRecord` on each,
 * and must call poll() again within `intervalMs` (max.poll.interval.ms) or the coordinator drops
 * them from the group. A batch that takes longer than the interval makes every member drop out
 * and rejoin over and over (a rebalance storm) and nothing gets committed.
 */
export interface PollConfig {
  records: number
  intervalMs: number
  msPerRecord: number
  /** Game time of the last round of members dropping out. */
  kickedAt?: number
}

/** A storm round happens at most this often (game time stands in for the real five minutes). */
export const STORM_EVERY = 20_000

export const batchMs = (p: PollConfig) => p.records * p.msPerRecord
export const storming = (g: KGroup) =>
  !!g.app?.poll && g.members.length > 0 && batchMs(g.app.poll) > g.app.poll.intervalMs

export interface ClusterDump {
  v: 1
  clusterId: string
  at: number
  seq: number
  topics: Record<string, KTopic>
  groups: Record<string, KGroup>
}

export class KafkaError extends Error {}

// ─── murmur2, exactly as org.apache.kafka.common.utils.Utils.murmur2 ───────────────────────

export function murmur2(data: Uint8Array): number {
  const length = data.length
  const m = 0x5bd1e995
  let h = 0x9747b28c ^ length
  const length4 = length >> 2
  for (let i = 0; i < length4; i++) {
    const i4 = i * 4
    let k = data[i4]! | (data[i4 + 1]! << 8) | (data[i4 + 2]! << 16) | (data[i4 + 3]! << 24)
    k = Math.imul(k, m)
    k ^= k >>> 24
    k = Math.imul(k, m)
    h = Math.imul(h, m)
    h ^= k
  }
  const tail = length & ~3
  const rest = length % 4
  if (rest === 3) h ^= data[tail + 2]! << 16
  if (rest >= 2) h ^= data[tail + 1]! << 8
  if (rest >= 1) {
    h ^= data[tail]!
    h = Math.imul(h, m)
  }
  h ^= h >>> 13
  h = Math.imul(h, m)
  h ^= h >>> 15
  return h | 0
}

const encoder = new TextEncoder()
/** The default partitioner for a record with a key. */
export const partitionFor = (key: string, partitions: number) =>
  (murmur2(encoder.encode(key)) & 0x7fffffff) % partitions

// ─── helpers ───────────────────────────────────────────────────────────────────────────────

const tp = (topic: string, p: number) => `${topic}:${p}`
export function splitTp(s: string): [string, number] {
  const i = s.lastIndexOf(':')
  return [s.slice(0, i), Number(s.slice(i + 1))]
}

/** A small deterministic random source. */
function random(seed: number) {
  let s = seed % 2147483647 || 1
  return () => {
    s = (s * 48271) % 2147483647
    return s / 2147483647
  }
}

function hex(rnd: () => number, n: number) {
  let out = ''
  for (let i = 0; i < n; i++) out += Math.floor(rnd() * 16).toString(16)
  return out
}

/** A topic id the way Kafka prints them (22 characters of URL-safe base64). */
function topicId(rnd: () => number) {
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
  let out = ''
  for (let i = 0; i < 22; i++) out += abc[Math.floor(rnd() * 64)]
  return out
}

export const TOPIC_NAME = /^[a-zA-Z0-9._-]+$/

/** Topic configs this cluster knows, with the broker defaults. */
export const TOPIC_DEFAULTS: Record<string, string> = {
  'cleanup.policy': 'delete',
  'retention.ms': '604800000',
  'retention.bytes': '-1',
  'min.insync.replicas': '2',
  'max.message.bytes': '1048588',
  'segment.ms': '604800000',
}

export interface PartitionView {
  partition: number
  leader: number
  replicas: number[]
  isr: number[]
  start: number
  end: number
  bytes: number
}

export interface TopicView {
  name: string
  id: string
  internal: boolean
  partitions: PartitionView[]
  replication: number
  messages: number
  bytes: number
  configs: Record<string, string>
  /** Messages a minute the company's apps send. */
  perMin: number
}

export interface GroupPartitionView {
  topic: string
  partition: number
  current: number | null
  end: number
  lag: number | null
  member: KMember | null
}

export interface GroupView {
  id: string
  state: GroupState
  strategy: Strategy
  reset: ResetPolicy
  coordinator: number
  members: (KMember & { assigned: string[] })[]
  topics: string[]
  partitions: GroupPartitionView[]
  lag: number
  history: Rebalance[]
  jumps: KGroup['jumps']
  app: { topic: string; perMin: number; instances: number } | null
}

export interface ConsumedRecord {
  topic: string
  partition: number
  offset: number
  key: string | null
  value: string
  t: number
}

// ─── the cluster ───────────────────────────────────────────────────────────────────────────

export class Kafka {
  d: ClusterDump
  dirty = false
  private rnd: () => number
  private now: () => number

  constructor(dump: ClusterDump | null, now: () => number = Date.now) {
    this.now = now
    this.d = dump ?? seedCluster(now())
    this.rnd = random(this.d.seq + 17)
    if (!dump) this.dirty = true
  }

  private bump() {
    this.d.seq++
    this.dirty = true
  }

  // ── topics ──

  topicNames(includeInternal = true) {
    return Object.keys(this.d.topics)
      .filter((n) => includeInternal || !n.startsWith('__'))
      .sort()
  }

  topic(name: string): KTopic {
    const t = this.d.topics[name]
    if (!t) throw new KafkaError(`Topic '${name}' does not exist as expected`)
    return t
  }

  createTopic(name: string, partitions: number, replication: number, configs: Record<string, string> = {}) {
    if (!TOPIC_NAME.test(name))
      throw new KafkaError(
        `Topic name "${name}" is illegal, it contains a character other than ASCII alphanumerics, '.', '_' and '-'`,
      )
    if (name.length > 249) throw new KafkaError(`Topic name is illegal, it can't be longer than 249 characters`)
    if (this.d.topics[name]) throw new KafkaError(`Topic '${name}' already exists.`)
    if (!Number.isInteger(partitions) || partitions < 1)
      throw new KafkaError('Number of partitions must be larger than 0.')
    if (!Number.isInteger(replication) || replication < 1)
      throw new KafkaError('Replication factor must be larger than 0.')
    if (replication > BROKERS.length)
      throw new KafkaError(
        `Unable to replicate the partition ${replication} time(s): The target replication factor of ${replication} cannot be reached because only ${BROKERS.length} broker(s) are registered.`,
      )
    for (const [k, v] of Object.entries(configs)) this.checkConfig(k, v)
    this.d.topics[name] = {
      id: topicId(this.rnd),
      parts: makeParts(partitions, replication, Object.keys(this.d.topics).length),
      configs: { ...configs },
    }
    this.bump()
  }

  deleteTopic(name: string) {
    this.topic(name)
    if (name.startsWith('__'))
      throw new KafkaError(`Topic ${name} is a kafka internal topic and is not allowed to be marked for deletion.`)
    delete this.d.topics[name]
    for (const [id, g] of Object.entries(this.d.groups)) {
      for (const key of Object.keys(g.offsets)) if (splitTp(key)[0] === name) delete g.offsets[key]
      if (g.members.some((m) => m.topics.includes(name))) this.rebalance(id, `토픽 ${name} 삭제`)
    }
    this.bump()
  }

  addPartitions(name: string, count: number) {
    const t = this.topic(name)
    if (!Number.isInteger(count) || count < 1) throw new KafkaError('Number of partitions must be larger than 0.')
    if (count < t.parts.length)
      throw new KafkaError(
        `Topic currently has ${t.parts.length} partitions, which is higher than the requested ${count}.`,
      )
    if (count === t.parts.length) throw new KafkaError(`Topic already has ${count} partitions.`)
    const rf = t.parts[0]?.replicas.length ?? 1
    const extra = makeParts(count, rf, Object.keys(this.d.topics).indexOf(name)).slice(t.parts.length)
    t.parts.push(...extra)
    for (const [id, g] of Object.entries(this.d.groups))
      if (g.members.some((m) => m.topics.includes(name))) this.rebalance(id, `${name} 파티션 ${count}개로 증가`)
    this.bump()
  }

  checkConfig(key: string, value: string) {
    if (!(key in TOPIC_DEFAULTS)) throw new KafkaError(`Unknown topic config name: ${key}`)
    if (key === 'cleanup.policy') {
      if (!['delete', 'compact', 'compact,delete', 'delete,compact'].includes(value))
        throw new KafkaError(
          `Invalid value ${value} for configuration cleanup.policy: String must be one of: compact, delete`,
        )
    } else if (!/^-?\d+$/.test(value))
      throw new KafkaError(
        `Invalid value ${value} for configuration ${key}: Not a number of type ${key.endsWith('replicas') ? 'INT' : 'LONG'}`,
      )
    if (key === 'min.insync.replicas' && (Number(value) < 1 || Number(value) > BROKERS.length))
      throw new KafkaError(`Invalid value ${value} for configuration min.insync.replicas: Value must be at least 1`)
  }

  setConfigs(name: string, set: Record<string, string>, remove: string[] = []) {
    const t = this.topic(name)
    for (const [k, v] of Object.entries(set)) this.checkConfig(k, v)
    for (const k of remove) if (!(k in TOPIC_DEFAULTS)) throw new KafkaError(`Unknown topic config name: ${k}`)
    Object.assign(t.configs, set)
    for (const k of remove) delete t.configs[k]
    this.enforceRetention()
    this.bump()
  }

  config(name: string, key: string): string {
    return this.topic(name).configs[key] ?? TOPIC_DEFAULTS[key]!
  }

  // ── records ──

  end(topic: string, p: number) {
    const part = this.topic(topic).parts[p]!
    return part.start + part.recs.length
  }

  private append(topic: string, p: number, rec: KRecord) {
    const part = this.topic(topic).parts[p]!
    part.recs.push(rec)
    if (part.recs.length > CAP) {
      const drop = part.recs.length - CAP
      part.recs.splice(0, drop)
      part.start += drop
    }
  }

  /**
   * Send records the way a producer with the default partitioner does: a key always goes to
   * the same partition (murmur2), records without a key stick to one partition for the batch.
   * Returns the partition and offset of each.
   */
  produce(topic: string, records: { key: string | null; value: string; partition?: number }[]) {
    const t = this.topic(topic)
    const sticky = Math.floor(this.rnd() * t.parts.length)
    const out: { partition: number; offset: number }[] = []
    for (const r of records) {
      const p = r.partition ?? (r.key === null ? sticky : partitionFor(r.key, t.parts.length))
      if (!Number.isInteger(p) || p < 0 || p >= t.parts.length)
        throw new KafkaError(
          `Partition ${p} of topic ${topic} with partition count ${t.parts.length} is not present in metadata after 60000 ms.`,
        )
      const offset = this.end(topic, p)
      this.append(topic, p, { k: r.key, v: r.value, t: this.now() })
      out.push({ partition: p, offset })
    }
    if (records.length) this.bump()
    return out
  }

  read(topic: string, p: number, from: number, max: number): ConsumedRecord[] {
    const part = this.topic(topic).parts[p]!
    const out: ConsumedRecord[] = []
    for (let o = Math.max(from, part.start); o < part.start + part.recs.length && out.length < max; o++) {
      const r = part.recs[o - part.start]!
      out.push({ topic, partition: p, offset: o, key: r.k, value: r.v, t: r.t })
    }
    return out
  }

  /** Delete records past retention.ms (a broker's log cleaner, run whenever time moves). */
  enforceRetention() {
    const now = this.now()
    for (const [name, t] of Object.entries(this.d.topics)) {
      const ms = Number(this.config(name, 'retention.ms'))
      if (ms < 0 || !this.config(name, 'cleanup.policy').includes('delete')) continue
      for (const part of t.parts) {
        let drop = 0
        while (drop < part.recs.length && part.recs[drop]!.t < now - ms) drop++
        if (drop) {
          part.recs.splice(0, drop)
          part.start += drop
          this.dirty = true
        }
      }
    }
  }

  // ── groups ──

  groupIds() {
    return Object.keys(this.d.groups).sort()
  }

  group(id: string): KGroup {
    const g = this.d.groups[id]
    if (!g) throw new KafkaError(`Consumer group '${id}' does not exist.`)
    return g
  }

  state(id: string): GroupState {
    const g = this.group(id)
    if (!g.members.length) return 'Empty'
    return storming(g) ? 'PreparingRebalance' : 'Stable'
  }

  /** The coordinator broker: the leader of the group's __consumer_offsets partition. */
  coordinator(id: string) {
    const p = (javaHash(id) & 0x7fffffff) % 50
    return BROKERS[p % BROKERS.length]!
  }

  ensureGroup(id: string): KGroup {
    return (this.d.groups[id] ??= {
      strategy: 'range',
      reset: 'latest',
      gen: 0,
      members: [],
      owners: {},
      offsets: {},
      history: [],
      jumps: [],
    })
  }

  /** Hand the subscribed partitions out again (a member came, went, or the topics changed). */
  rebalance(id: string, reason: string) {
    const g = this.group(id)
    const before = { ...g.owners }
    g.owners = assignPartitions(g.strategy, g.members, (t) => this.d.topics[t]?.parts.length ?? 0, before)
    const keys = new Set([...Object.keys(before), ...Object.keys(g.owners)])
    let moved = 0
    for (const k of keys) if (before[k] !== g.owners[k]) moved++
    g.gen = g.members.length ? g.gen + 1 : g.gen
    const total = Object.keys(g.owners).length
    g.history.unshift({
      gen: g.gen,
      at: this.now(),
      reason,
      strategy: g.strategy,
      moved,
      // Eager protocols revoke everything before reassigning; cooperative only what moves.
      paused: g.strategy === 'cooperative-sticky' ? moved : Math.max(total, Object.keys(before).length),
    })
    g.history.splice(12)
    this.bump()
  }

  join(id: string, topics: string[], app: boolean, reason?: string): KMember {
    for (const t of topics) this.topic(t)
    const g = this.ensureGroup(id)
    const n = this.d.seq + 1
    const client = app ? `${id}-${g.members.filter((m) => m.app).length + 1}` : `console-consumer`
    const member: KMember = {
      id: this.memberId(client),
      client,
      host: app ? `/10.0.${2 + (n % 3)}.${20 + (n % 200)}` : '/10.0.9.14',
      topics,
      app,
    }
    g.members.push(member)
    this.rebalance(id, reason ?? `${client} 참가`)
    return member
  }

  /** A fresh member id: the client id and a random UUID, the way the broker makes them. */
  memberId(client: string) {
    const rnd = random(this.d.seq * 31 + 7)
    return `${client}-${hex(rnd, 8)}-${hex(rnd, 4)}-${hex(rnd, 4)}-${hex(rnd, 4)}-${hex(rnd, 12)}`
  }

  /** Every app member misses its poll deadline: it leaves the group and joins again with a new id. */
  stormRound(id: string) {
    const g = this.group(id)
    const poll = g.app!.poll!
    poll.kickedAt = this.now()
    for (const m of g.members.filter((x) => x.app)) {
      g.members = g.members.filter((x) => x !== m)
      this.rebalance(
        id,
        `${m.client} poll() 간격 초과로 빠짐 (${poll.records}건 × ${poll.msPerRecord / 1000}초 > max.poll.interval.ms ${poll.intervalMs / 1000}초)`,
      )
      g.members.push({ ...m, id: this.memberId(m.client) })
      this.rebalance(id, `${m.client} 다시 참가`)
    }
  }

  leave(id: string, memberId: string, reason?: string) {
    const g = this.group(id)
    const m = g.members.find((x) => x.id === memberId)
    if (!m) return
    g.members = g.members.filter((x) => x.id !== memberId)
    this.rebalance(id, reason ?? `${m.client} 나감`)
  }

  /** Run more or fewer instances of the app behind a group (each one is a group member). */
  scaleApp(id: string, instances: number) {
    const g = this.group(id)
    if (!g.app) throw new KafkaError(`${id} 는 회사 앱이 아니에요`)
    const n = Math.max(0, Math.min(12, Math.floor(instances)))
    while (g.members.filter((m) => m.app).length < n) this.join(id, [g.app.topic], true)
    while (g.members.filter((m) => m.app).length > n) {
      const last = [...g.members].reverse().find((m) => m.app)!
      this.leave(id, last.id)
    }
  }

  setStrategy(id: string, s: Strategy) {
    const g = this.group(id)
    if (g.strategy === s) return
    g.strategy = s
    if (g.members.length) this.rebalance(id, `배정 방식 ${s} 로 재시작`)
    this.bump()
  }

  /** Where a member starts reading a partition: the committed offset, or auto.offset.reset. */
  position(id: string, key: string, reset: ResetPolicy): number {
    const g = this.group(id)
    const [topic, p] = splitTp(key)
    const part = this.topic(topic).parts[p]!
    const end = part.start + part.recs.length
    const committed = g.offsets[key]
    if (committed === undefined) return reset === 'earliest' ? part.start : end
    if (committed < part.start || committed > end) {
      // OFFSET_OUT_OF_RANGE: the records were deleted (retention) before the group read them.
      const to = reset === 'earliest' ? part.start : end
      g.jumps.unshift({ at: this.now(), tp: key, from: committed, to })
      g.jumps.splice(8)
      g.offsets[key] = to
      this.bump()
      return to
    }
    return committed
  }

  commit(id: string, key: string, offset: number) {
    this.group(id).offsets[key] = offset
    this.bump()
  }

  /** --reset-offsets: only while nobody in the group is reading (state Empty). */
  planReset(
    id: string,
    targets: { topic: string; partitions?: number[] }[] | 'all',
    spec:
      | { to: 'earliest' }
      | { to: 'latest' }
      | { to: 'current' }
      | { to: 'offset'; offset: number }
      | { to: 'shift'; by: number }
      | { to: 'datetime'; t: number },
  ): { topic: string; partition: number; offset: number }[] {
    const g = this.d.groups[id]
    const list: [string, number][] = []
    if (targets === 'all') {
      for (const key of Object.keys(g?.offsets ?? {}).sort()) list.push(splitTp(key))
    } else
      for (const t of targets) {
        const topic = this.topic(t.topic)
        for (const p of t.partitions ?? topic.parts.map((_, i) => i)) {
          if (p < 0 || p >= topic.parts.length) throw new KafkaError(`Partition ${t.topic}-${p} does not exist`)
          list.push([t.topic, p])
        }
      }
    return list
      .filter(([t]) => this.d.topics[t])
      .map(([topic, p]) => {
        const part = this.topic(topic).parts[p]!
        const start = part.start
        const end = start + part.recs.length
        const cur = g?.offsets[tp(topic, p)]
        let offset: number
        if (spec.to === 'earliest') offset = start
        else if (spec.to === 'latest') offset = end
        else if (spec.to === 'current') offset = cur ?? end
        else if (spec.to === 'offset') offset = spec.offset
        else if (spec.to === 'shift') offset = (cur ?? end) + spec.by
        else {
          const i = part.recs.findIndex((r) => r.t >= spec.t)
          offset = i < 0 ? end : start + i
        }
        return { topic, partition: p, offset: Math.min(end, Math.max(start, offset)) }
      })
  }

  applyReset(id: string, plan: { topic: string; partition: number; offset: number }[]) {
    const g = this.ensureGroup(id)
    if (g.members.length)
      throw new KafkaError(
        `Assignments can only be reset if the group '${id}' is inactive, but the current state is ${this.state(id)}.`,
      )
    for (const r of plan) g.offsets[tp(r.topic, r.partition)] = r.offset
    this.bump()
  }

  deleteGroup(id: string) {
    const g = this.group(id)
    if (g.members.length)
      throw new KafkaError(
        `Deletion of some consumer groups failed:\n* Group '${id}' could not be deleted due to: org.apache.kafka.common.errors.GroupNotEmptyException: The group is not empty.`,
      )
    delete this.d.groups[id]
    this.bump()
  }

  // ── time passing ──

  /** The company's apps produce and consume for the time since the last look. */
  tick() {
    const now = this.now()
    const gap = Math.min(MAX_GAP, Math.max(0, now - this.d.at))
    this.d.at = now
    if (gap > 0) {
      for (const [name, t] of Object.entries(this.d.topics)) {
        if (!t.feed) continue
        const want = (t.feed.perMin * gap) / 60_000 + t.feed.carry
        const n = Math.floor(want)
        t.feed.carry = want - n
        if (!n) continue
        const rnd = random(this.d.seq * 13 + name.length)
        for (let i = 0; i < n; i++) {
          const msg = makeMessage(t.feed.kind, rnd, this.d.seq + i)
          const p = partitionFor(msg.key, t.parts.length)
          this.append(name, p, { k: msg.key, v: msg.value, t: now - Math.floor(((n - i) * gap) / n) })
        }
        this.bump()
      }
      this.enforceRetention()
      for (const [id, g] of Object.entries(this.d.groups)) {
        if (!g.app) continue
        if (storming(g)) {
          // Nobody finishes a batch, so nothing is committed; members keep dropping out.
          if (now - (g.app.poll!.kickedAt ?? 0) >= STORM_EVERY) this.stormRound(id)
          continue
        }
        for (const m of g.members.filter((x) => x.app)) {
          const owned = Object.keys(g.owners).filter((k) => g.owners[k] === m.id)
          if (!owned.length) continue
          // Every fetch starts from the position: a committed offset that retention deleted jumps here.
          for (const key of owned) this.position(id, key, g.reset)
          const want = (g.app.perMin * gap) / 60_000 + (g.app.carry[m.id] ?? 0)
          let budget = Math.floor(want)
          g.app.carry[m.id] = want - budget
          // A consumer splits its polls over its partitions; leftover goes to the ones still behind.
          for (let round = 0; round < 3 && budget > 0; round++) {
            const share = Math.max(1, Math.floor(budget / owned.length))
            for (const key of owned) {
              if (budget <= 0) break
              const [topic, p] = splitTp(key)
              const from = this.position(id, key, g.reset)
              const take = Math.min(share, budget, this.end(topic, p) - from)
              if (take > 0) {
                this.commit(id, key, from + take)
                budget -= take
              }
            }
          }
        }
      }
    }
    for (const g of Object.values(this.d.groups))
      for (const k of Object.keys(g.app?.carry ?? {})) if (!g.members.some((m) => m.id === k)) delete g.app!.carry[k]
  }

  // ── views ──

  topicView(name: string): TopicView {
    const t = this.topic(name)
    const partitions = t.parts.map((p, i) => ({
      partition: i,
      leader: p.leader,
      replicas: p.replicas,
      isr: p.isr,
      start: p.start,
      end: p.start + p.recs.length,
      bytes: p.recs.reduce((a, r) => a + 70 + r.v.length + (r.k?.length ?? 0), 0),
    }))
    return {
      name,
      id: t.id,
      internal: name.startsWith('__'),
      partitions,
      replication: t.parts[0]?.replicas.length ?? 0,
      messages: partitions.reduce((a, p) => a + p.end - p.start, 0),
      bytes: partitions.reduce((a, p) => a + p.bytes, 0),
      configs: { ...t.configs },
      perMin: t.feed?.perMin ?? 0,
    }
  }

  groupView(id: string): GroupView {
    const g = this.group(id)
    const topics = [
      ...new Set([...g.members.flatMap((m) => m.topics), ...Object.keys(g.offsets).map((k) => splitTp(k)[0])]),
    ]
      .filter((t) => this.d.topics[t])
      .sort()
    const partitions: GroupPartitionView[] = []
    for (const topic of topics) {
      this.topic(topic).parts.forEach((_, p) => {
        const key = tp(topic, p)
        const owner = g.owners[key]
        const current = g.offsets[key] ?? null
        if (current === null && !owner) return
        const end = this.end(topic, p)
        partitions.push({
          topic,
          partition: p,
          current,
          end,
          lag: current === null ? null : end - current,
          member: g.members.find((m) => m.id === owner) ?? null,
        })
      })
    }
    return {
      id,
      state: this.state(id),
      strategy: g.strategy,
      reset: g.reset,
      coordinator: this.coordinator(id),
      members: g.members.map((m) => ({ ...m, assigned: Object.keys(g.owners).filter((k) => g.owners[k] === m.id) })),
      topics,
      partitions,
      lag: partitions.reduce((a, p) => a + (p.lag ?? 0), 0),
      history: g.history,
      jumps: g.jumps,
      app: g.app
        ? { topic: g.app.topic, perMin: g.app.perMin, instances: g.members.filter((m) => m.app).length }
        : null,
    }
  }
}

/** Java's String.hashCode, which Kafka uses to pick a group's coordinator. */
function javaHash(s: string) {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0
  return h
}

/** Leaders and replicas spread over the brokers the way the default placement does. */
function makeParts(count: number, rf: number, offset: number): KPartition[] {
  return Array.from({ length: count }, (_, p) => {
    const replicas = Array.from({ length: rf }, (_, r) => BROKERS[(p + offset + r) % BROKERS.length]!)
    return { leader: replicas[0]!, replicas, isr: [...replicas], start: 0, recs: [] }
  })
}

// ─── assignors ─────────────────────────────────────────────────────────────────────────────

/**
 * Who reads which partition, like the classic client assignors.
 * range: per topic, members in id order get consecutive blocks (the first ones one extra).
 * roundrobin: every partition of every topic dealt out in turn.
 * cooperative-sticky: keep what each member had, then even the counts out moving as little as possible.
 */
export function assignPartitions(
  strategy: Strategy,
  members: { id: string; topics: string[] }[],
  partitionsOf: (topic: string) => number,
  previous: Record<string, string> = {},
): Record<string, string> {
  const out: Record<string, string> = {}
  if (!members.length) return out
  const sorted = [...members].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
  const topics = [...new Set(sorted.flatMap((m) => m.topics))].sort()
  if (strategy === 'range') {
    for (const t of topics) {
      const subs = sorted.filter((m) => m.topics.includes(t))
      const n = partitionsOf(t)
      const per = Math.floor(n / subs.length)
      const extra = n % subs.length
      subs.forEach((m, i) => {
        const start = per * i + Math.min(i, extra)
        const len = per + (i < extra ? 1 : 0)
        for (let p = start; p < start + len; p++) out[tp(t, p)] = m.id
      })
    }
    return out
  }
  const all = topics.flatMap((t) => Array.from({ length: partitionsOf(t) }, (_, p) => tp(t, p)))
  if (strategy === 'roundrobin') {
    let i = 0
    for (const key of all) {
      const t = splitTp(key)[0]
      for (let tries = 0; tries < sorted.length; tries++) {
        const m = sorted[i++ % sorted.length]!
        if (m.topics.includes(t)) {
          out[key] = m.id
          break
        }
      }
    }
    return out
  }
  // cooperative-sticky (every member here subscribes to the same topics, as the company's apps do)
  const ids = new Set(sorted.map((m) => m.id))
  const owned = new Map(sorted.map((m) => [m.id, [] as string[]]))
  const free: string[] = []
  for (const key of all) {
    const prev = previous[key]
    const t = splitTp(key)[0]
    if (prev && ids.has(prev) && sorted.find((m) => m.id === prev)!.topics.includes(t)) owned.get(prev)!.push(key)
    else free.push(key)
  }
  const max = Math.ceil(all.length / sorted.length)
  const min = Math.floor(all.length / sorted.length)
  // Take from members over the fair share first.
  for (const m of sorted) {
    const list = owned.get(m.id)!
    while (list.length > max) free.push(list.pop()!)
  }
  free.sort()
  const fewest = () => sorted.reduce((a, b) => (owned.get(b.id)!.length < owned.get(a.id)!.length ? b : a))
  for (const key of free) owned.get(fewest().id)!.push(key)
  // Even out: nobody below min while somebody sits above it.
  for (;;) {
    const lo = fewest()
    const hi = sorted.reduce((a, b) => (owned.get(b.id)!.length > owned.get(a.id)!.length ? b : a))
    if (owned.get(lo.id)!.length >= min && owned.get(hi.id)!.length - owned.get(lo.id)!.length <= 1) break
    owned.get(lo.id)!.push(owned.get(hi.id)!.pop()!)
  }
  for (const [id, list] of owned) for (const key of list) out[key] = id
  return out
}

// ─── the company's data ────────────────────────────────────────────────────────────────────

const CATEGORIES = ['book', 'food', 'beauty', 'digital', 'home']
const EVENTS = ['view', 'view', 'view', 'click', 'click', 'purchase']

function makeMessage(kind: 'order' | 'click', rnd: () => number, n: number): { key: string; value: string } {
  if (kind === 'order') {
    const user = 1 + Math.floor(rnd() * 300)
    return {
      key: String(user),
      value: JSON.stringify({
        order_id: 50000 + n,
        user_id: user,
        category: CATEGORIES[Math.floor(rnd() * CATEGORIES.length)],
        amount: (1 + Math.floor(rnd() * 120)) * 500,
      }),
    }
  }
  // One user makes about a third of the clicks: their partition is the hot one.
  const user = rnd() < 0.32 ? HOT_USER : 1 + Math.floor(rnd() * 300)
  return {
    key: String(user),
    value: JSON.stringify({
      user_id: user,
      event: EVENTS[Math.floor(rnd() * EVENTS.length)],
      ms: 20 + Math.floor(rnd() * 900),
    }),
  }
}

/** The cluster as the company runs it on the player's first day with it. */
export function seedCluster(now: number): ClusterDump {
  const rnd = random(4242)
  const k = new Kafka({ v: 1, clusterId: 'MkU3OEVBNTcwNTJENDM2Qk', at: now, seq: 1, topics: {}, groups: {} }, () => now)
  k.createTopic('__consumer_offsets', 50, 3, { 'cleanup.policy': 'compact' })
  k.createTopic('orders', 3, 3)
  k.createTopic('clicks', 6, 3, { 'retention.ms': '86400000' })
  k.createTopic('orders.dlq', 1, 3, { 'retention.ms': '1209600000' })
  k.d.topics.orders!.feed = { kind: 'order', perMin: 30, carry: 0 }
  k.d.topics.clicks!.feed = { kind: 'click', perMin: 120, carry: 0 }
  // An hour of history.
  for (const [name, count, kind] of [
    ['orders', 600, 'order'],
    ['clicks', 1800, 'click'],
  ] as const) {
    for (let i = 0; i < count; i++) {
      const msg = makeMessage(kind, rnd, i)
      const p = partitionFor(msg.key, k.d.topics[name]!.parts.length)
      const part = k.d.topics[name]!.parts[p]!
      part.recs.push({ k: msg.key, v: msg.value, t: now - 3_600_000 + Math.floor((i * 3_600_000) / count) })
    }
  }
  for (const [i, reason] of ['결제 금액이 음수', '스키마 버전 불일치', 'user_id 없음'].entries())
    k.d.topics['orders.dlq']!.parts[0]!.recs.push({
      k: String(51000 + i),
      v: JSON.stringify({ order_id: 51000 + i, error: reason }),
      t: now - 1_800_000 + i * 60_000,
    })

  // order-service: three instances, keeping up.
  const os = k.ensureGroup('order-service')
  os.app = { topic: 'orders', perMin: 25, carry: {} }
  k.scaleApp('order-service', 3)
  for (let p = 0; p < 3; p++) os.offsets[tp('orders', p)] = k.end('orders', p) - (p + 1)
  // click-aggregator: two instances that cannot keep up with the hot user's partition.
  const ca = k.ensureGroup('click-aggregator')
  ca.app = { topic: 'clicks', perMin: 55, carry: {} }
  ca.strategy = 'range'
  k.scaleApp('click-aggregator', 2)
  for (let p = 0; p < 6; p++) {
    const end = k.end('clicks', p)
    ca.offsets[tp('clicks', p)] = Math.max(0, end - (p === partitionFor(String(HOT_USER), 6) ? 420 : 15 + p * 3))
  }
  // settlement-batch: a nightly job that is not running now (Empty), with offsets from last night.
  const sb = k.ensureGroup('settlement-batch')
  sb.reset = 'earliest'
  for (let p = 0; p < 3; p++) sb.offsets[tp('orders', p)] = Math.floor(k.end('orders', p) * 0.4)
  for (const g of Object.values(k.d.groups)) g.history = g.history.slice(0, 1)
  return k.d
}

// ─── on the game disk ──────────────────────────────────────────────────────────────────────

const queues = new Map<string, Promise<unknown>>()

/** Load the cluster from the disk, let time pass, run fn, save if anything changed (one at a time). */
export function withKafka<T>(disk: Disk, fn: (k: Kafka) => T | Promise<T>, now: () => number = Date.now): Promise<T> {
  const before = queues.get(disk.name) ?? Promise.resolve()
  const run = before.then(async () => {
    let dump: ClusterDump | null = null
    if (await disk.exists(KAFKA_STATE)) {
      try {
        dump = JSON.parse(await disk.readText(KAFKA_STATE)) as ClusterDump
      } catch {
        dump = null
      }
    }
    const k = new Kafka(dump, now)
    k.tick()
    const out = await fn(k)
    if (k.dirty) {
      await disk.mkdirp(KAFKA_DIR)
      await disk.writeText(KAFKA_STATE, JSON.stringify(k.d))
    }
    return out
  })
  queues.set(
    disk.name,
    run.catch(() => undefined),
  )
  return run
}
