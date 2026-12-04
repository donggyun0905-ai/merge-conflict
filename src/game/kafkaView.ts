import { reactive } from 'vue'
import type { Disk } from '../terminal/fs'
import {
  CHANNELS,
  CONFIG,
  DLQ,
  INCOMING,
  PARTITIONS,
  PER_CONSUMER,
  POISON,
  STATE,
  TEXTS,
} from '../missions/consumerLag'
import { DB_JSON, EVENTS_LOG, KAFKA_STATUS } from '../missions/engramOutbox'

/**
 * What the event console (Kafka viewer) shows: read from the simulation files in the player's home folder.
 * The Python simulations stay the source of truth; this only looks at them.
 */

export interface PartitionView {
  partition: number
  end: number
  committed: number
  lag: number
  /** Which consumer (0-based) reads this partition, if any. */
  consumer: number | null
}

export interface GroupView {
  group: string
  topic: string
  consumers: number
  partitions: PartitionView[]
  totalLag: number
  /** Partitions per consumer, in the order consume.py hands them out. */
  assignments: number[][]
  idle: number
  /** Messages coming in / handled every 10 minutes. */
  incoming: number
  capacity: number
  dlq: { id: string; reason: string }[]
}

export interface TopicLogView {
  topic: string
  events: Record<string, unknown>[]
  /** Outbox rows that the relay has not sent yet (null: no outbox table). */
  unsent: number | null
  outbox: number | null
}

export interface ClusterView {
  broker: 'up' | 'down' | null
  groups: GroupView[]
  logs: TopicLogView[]
}

export interface MessageView {
  offset: number
  id: string
  channel: string
  text: string | null
}

/** The message at an offset, exactly as kafka.py makes it. */
export function messageAt(partition: number, offset: number): MessageView {
  const id = `p${partition}-${String(offset).padStart(5, '0')}`
  if (partition === POISON.partition && offset === POISON.offset) return { offset, id, channel: 'app', text: null }
  return {
    offset,
    id,
    channel: CHANNELS[(partition + offset) % CHANNELS.length]!,
    text: TEXTS[(offset * 7 + partition) % TEXTS.length]!,
  }
}

/** consume.py's assignment: partition p goes to consumer p % n. */
export function assign(consumers: number, partitions = PARTITIONS): number[][] {
  if (!Number.isInteger(consumers) || consumers < 1) return []
  return Array.from({ length: consumers }, (_, i) =>
    Array.from({ length: partitions }, (_, p) => p).filter((p) => p % consumers === i),
  )
}

async function json<T>(disk: Disk, path: string): Promise<T | null> {
  try {
    return JSON.parse(await disk.readText(path)) as T
  } catch {
    return null
  }
}

async function jsonLines<T>(disk: Disk, path: string): Promise<T[] | null> {
  let text: string
  try {
    text = await disk.readText(path)
  } catch {
    return null
  }
  const out: T[] = []
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    try {
      out.push(JSON.parse(line) as T)
    } catch {
      // a half-written line
    }
  }
  return out
}

async function readGroup(disk: Disk): Promise<GroupView | null> {
  const state = await json<{ end: number[]; committed: number[] }>(disk, STATE)
  if (!state || !Array.isArray(state.end) || !Array.isArray(state.committed)) return null
  const config = await json<{ consumers?: unknown }>(disk, CONFIG)
  const consumers = typeof config?.consumers === 'number' ? config.consumers : 0
  const assignments = assign(consumers)
  const owner = (p: number) => {
    const i = assignments.findIndex((parts) => parts.includes(p))
    return i < 0 ? null : i
  }
  const partitions = state.end.map((end, p) => {
    const committed = state.committed[p] ?? 0
    return { partition: p, end, committed, lag: end - committed, consumer: owner(p) }
  })
  return {
    group: 'engram-classifier',
    topic: 'conversation.created',
    consumers,
    partitions,
    totalLag: partitions.reduce((sum, p) => sum + p.lag, 0),
    assignments,
    idle: assignments.filter((parts) => parts.length === 0).length,
    incoming: INCOMING * partitions.length,
    capacity: assignments.filter((parts) => parts.length > 0).length * PER_CONSUMER,
    dlq: ((await jsonLines<{ id: string; reason: string }>(disk, DLQ)) ?? []).filter((m) => m && m.id),
  }
}

async function readLog(disk: Disk): Promise<TopicLogView | null> {
  const events = await jsonLines<Record<string, unknown>>(disk, EVENTS_LOG)
  const db = await json<{ outbox?: { sent?: boolean }[] }>(disk, DB_JSON)
  if (!events && !db) return null
  const outbox = Array.isArray(db?.outbox) ? db.outbox : null
  return {
    topic: 'conversation.created',
    events: events ?? [],
    unsent: outbox ? outbox.filter((r) => !r.sent).length : null,
    outbox: outbox ? outbox.length : null,
  }
}

async function readBroker(disk: Disk): Promise<'up' | 'down' | null> {
  try {
    return (await disk.readText(KAFKA_STATUS)).trim() === 'up' ? 'up' : 'down'
  } catch {
    return null
  }
}

export async function readCluster(disk: Disk): Promise<ClusterView> {
  const [broker, group, log] = await Promise.all([readBroker(disk), readGroup(disk), readLog(disk)])
  return { broker, groups: group ? [group] : [], logs: log ? [log] : [] }
}

/** Total lag over time, as the console saw it (kept while the game is open). */
export const lagHistory = reactive<number[]>([])
const HISTORY = 24

export function recordLag(total: number) {
  if (lagHistory.at(-1) === total) return
  lagHistory.push(total)
  if (lagHistory.length > HISTORY) lagHistory.splice(0, lagHistory.length - HISTORY)
}
