import type { Disk } from '../terminal/fs'
import { withKafka } from './engine'

/**
 * The practice consumer (it counts orders) of the Kafka offsets training (`edu-kafka-offsets`): a small service that reads
 * the topic `edu-orders` in the group `edu-counter`. It is a systemd template unit, one instance per
 * `edu-counter@N` (N = 1…4), the way a consumer is scaled out on one machine. Each running instance
 * is one member of the group; stopping them all leaves the group empty (inactive), which is what
 * `--reset-offsets` needs. Nothing here touches the company's topics or groups.
 */
export const EDU_COUNTER = 'edu-counter'
export const EDU_ORDERS = 'edu-orders'
export const EDU_COUNTER_DIR = `/srv/${EDU_COUNTER}`
const RUNNING = `${EDU_COUNTER_DIR}/running`
export const EDU_PARTITIONS = 4
export const EDU_MESSAGES = 12
export const MAX_INSTANCES = 4
/** Messages a minute each instance handles: it is always caught up within a second or two. */
const PER_MIN = 600

/** `edu-counter@2` → 2; `edu-counter@*` → '*'; anything else → null. */
export function counterUnit(unit: string): number | '*' | null {
  const m = /^edu-counter@(\d+|\*)(?:\.service)?$/.exec(unit)
  if (!m) return null
  if (m[1] === '*') return '*'
  const n = Number(m[1])
  return n >= 1 && n <= MAX_INSTANCES ? n : null
}

export async function eduCounterInstalled(disk: Disk) {
  return disk.exists(RUNNING)
}

/** The instances that are running, from the unit file state. */
export async function runningCounters(disk: Disk): Promise<number[]> {
  const text = await disk.readText(RUNNING).catch(() => '')
  return [
    ...new Set(
      (text ?? '')
        .split(/[\s,]+/)
        .map(Number)
        .filter((n) => n >= 1 && n <= MAX_INSTANCES),
    ),
  ].sort((a, b) => a - b)
}

async function setRunning(disk: Disk, running: number[]) {
  await disk.writeText(RUNNING, running.join(',') + '\n')
  await withKafka(disk, (k) => k.scaleApp(EDU_COUNTER, running.length))
}

/**
 * A fresh practice setup: the topic with 12 keyed orders over 4 partitions, the group already
 * caught up, and one instance (`edu-counter@1`) running. Run again, it starts over.
 */
export async function installEduCounter(disk: Disk) {
  await disk.mkdirp(EDU_COUNTER_DIR)
  await withKafka(disk, (k) => {
    if (k.d.groups[EDU_COUNTER]) {
      if (k.d.groups[EDU_COUNTER]!.app) k.scaleApp(EDU_COUNTER, 0)
      for (const m of [...k.group(EDU_COUNTER).members]) k.leave(EDU_COUNTER, m.id)
      k.deleteGroup(EDU_COUNTER)
    }
    if (k.d.topics[EDU_ORDERS]) k.deleteTopic(EDU_ORDERS)
    k.createTopic(EDU_ORDERS, EDU_PARTITIONS, 1)
    for (let i = 0; i < EDU_MESSAGES; i++) {
      k.produce(EDU_ORDERS, [{ key: null, value: `주문 ${i + 1}`, partition: i % EDU_PARTITIONS }])
    }
    const g = k.ensureGroup(EDU_COUNTER)
    g.app = { topic: EDU_ORDERS, perMin: PER_MIN, carry: {} }
    g.reset = 'earliest'
    for (let p = 0; p < EDU_PARTITIONS; p++) g.offsets[`${EDU_ORDERS}:${p}`] = k.end(EDU_ORDERS, p)
  })
  await setRunning(disk, [1])
}

/** Remove the practice service (its topic and group stay until the training is taken again). */
export async function stopAllCounters(disk: Disk) {
  if (await eduCounterInstalled(disk)) await setRunning(disk, [])
}

/**
 * `systemctl start|restart|stop|status edu-counter@N …`. Returns the lines to print. Stopping
 * with `edu-counter@*` stops every instance, as systemd's glob over loaded units does.
 */
export async function eduCounterCtl(disk: Disk, action: string, units: (number | '*')[]): Promise<string[]> {
  let running = await runningCounters(disk)
  const all = units.includes('*')
  const ids = units.filter((u): u is number => u !== '*')
  if (action === 'start' || action === 'restart') {
    if (all)
      return [
        'Glob pattern passed to systemctl start, but globs only match loaded units. 번호로 시작해요: edu-counter@2',
      ]
    running = [...new Set([...running, ...ids])]
    await setRunning(disk, running)
    return []
  }
  if (action === 'stop') {
    running = all ? [] : running.filter((n) => !ids.includes(n))
    await setRunning(disk, running)
    return []
  }
  if (action !== 'status') return [`Unknown command verb ${action}.`]
  const shown = all ? running : ids
  const out: string[] = []
  const view = await withKafka(disk, (k) => k.groupView(EDU_COUNTER))
  for (const n of shown.length ? shown : ids) {
    const on = running.includes(n)
    const member = view.members.filter((m) => m.app)[running.indexOf(n)]
    out.push(`${on ? '●' : '○'} ${EDU_COUNTER}@${n}.service - 교육용 컨슈머 ${n}번 (${EDU_ORDERS} 읽기)`)
    out.push(`     Active: ${on ? 'active (running)' : 'inactive (dead)'}`)
    if (on && member) out.push(`  Partitions: ${member.assigned.join(', ') || '(없음)'}`)
    out.push('')
  }
  out.push(`그룹 ${EDU_COUNTER}: 컨슈머 ${running.length}대, LAG ${view.lag}`)
  return out
}
