import type { Disk } from '../terminal/fs'
import { batchMs, storming, withKafka } from './engine'
import type { Kafka, Strategy } from './engine'

/**
 * Company apps that read Kafka and run as services on the server (systemctl). Their consumer
 * settings live in a properties file; a restart reads the file again and the instances rejoin
 * their group with the new settings.
 */
export const POINT_APP = 'point-settler'
export const POINT_DIR = `/srv/${POINT_APP}`
export const POINT_CONF = `${POINT_DIR}/consumer.properties`
export const POINT_LOG = `/var/log/${POINT_APP}/app.log`
export const POINT_INSTANCES = 3
/** Each order calls the points API, about one second. */
export const MS_PER_RECORD = 1000

const ASSIGNORS: Record<string, Strategy> = {
  RangeAssignor: 'range',
  RoundRobinAssignor: 'roundrobin',
  CooperativeStickyAssignor: 'cooperative-sticky',
}

export interface ConsumerProps {
  records: number
  intervalMs: number
  strategy: Strategy
}

/** The settings that matter, from a consumer.properties text (Kafka's defaults where missing). */
export function parseProps(text: string): ConsumerProps | string {
  const kv: Record<string, string> = {}
  for (const raw of text.split('\n')) {
    const line = raw.trim()
    if (!line || line.startsWith('#')) continue
    const eq = line.indexOf('=')
    if (eq < 0) return `설정 줄에 = 이 없어요: ${line}`
    kv[line.slice(0, eq).trim()] = line.slice(eq + 1).trim()
  }
  const records = Number(kv['max.poll.records'] ?? 500)
  const intervalMs = Number(kv['max.poll.interval.ms'] ?? 300000)
  if (!Number.isInteger(records) || records < 1) return `max.poll.records 값이 잘못됐어요: ${kv['max.poll.records']}`
  if (!Number.isInteger(intervalMs) || intervalMs < 1000)
    return `max.poll.interval.ms 값이 잘못됐어요: ${kv['max.poll.interval.ms']}`
  const assignor = (kv['partition.assignment.strategy'] ?? 'RangeAssignor').split(',')[0]!.trim().split('.').pop()!
  const strategy = ASSIGNORS[assignor]
  if (!strategy) return `모르는 배정 방식이에요: ${kv['partition.assignment.strategy']}`
  return { records, intervalMs, strategy }
}

export const POINT_PROPS = `# point-settler: 주문(orders)을 읽어 포인트를 적립하는 컨슈머
# 주문 하나마다 포인트 API 를 불러요 (평균 1초)
bootstrap.servers=kafka-1:9092,kafka-2:9092,kafka-3:9092
group.id=point-settler
enable.auto.commit=false

# 한 번 poll() 에 가져오는 최대 메시지 수
max.poll.records=500
# 다음 poll() 까지 이 시간이 넘으면 그룹에서 빠진 것으로 봐요 (밀리초)
max.poll.interval.ms=300000
session.timeout.ms=45000
heartbeat.interval.ms=3000
partition.assignment.strategy=org.apache.kafka.clients.consumer.RangeAssignor
`

const stamp = (ms: number) => new Date(ms).toISOString().replace('T', ' ').slice(0, 19)

async function log(disk: Disk, lines: string[]) {
  const old = (await disk.readText(POINT_LOG).catch(() => '')) ?? ''
  await disk.writeText(POINT_LOG, (old + lines.join('\n') + '\n').split('\n').slice(-60).join('\n'))
}

/** Put the app's consumer settings into the group (the instances leave and join again). */
function apply(k: Kafka, p: ConsumerProps) {
  const g = k.group(POINT_APP)
  g.app!.poll = { records: p.records, intervalMs: p.intervalMs, msPerRecord: MS_PER_RECORD }
  k.scaleApp(POINT_APP, 0)
  g.strategy = p.strategy
  k.scaleApp(POINT_APP, POINT_INSTANCES)
}

/** Install the app in its storming state: the shipped settings make each batch take 500 s. */
export async function installPointApp(disk: Disk) {
  await disk.mkdirp(POINT_DIR)
  await disk.mkdirp(`/var/log/${POINT_APP}`)
  await disk.writeText(POINT_CONF, POINT_PROPS)
  const now = Date.now()
  await withKafka(disk, (k) => {
    const g = k.ensureGroup(POINT_APP)
    g.app = { topic: 'orders', perMin: 50, carry: {} }
    g.reset = 'earliest'
    apply(k, parseProps(POINT_PROPS) as ConsumerProps)
    for (let p = 0; p < 3; p++) g.offsets[`orders:${p}`] = Math.max(0, k.end('orders', p) - 140)
    k.stormRound(POINT_APP)
  })
  const lines: string[] = []
  for (let i = 3; i >= 1; i--) {
    const t = now - i * 300_000
    for (let m = 1; m <= POINT_INSTANCES; m++)
      lines.push(
        `${stamp(t + m * 900)} WARN  [Consumer clientId=${POINT_APP}-${m}, groupId=${POINT_APP}] consumer poll timeout has expired. This means the time between subsequent calls to poll() was longer than the configured max.poll.interval.ms, which typically implies that the poll loop is spending too much time processing messages. You can address this either by increasing max.poll.interval.ms or by reducing the maximum size of batches returned in poll() with max.poll.records.`,
        `${stamp(t + m * 900 + 40)} INFO  [Consumer clientId=${POINT_APP}-${m}, groupId=${POINT_APP}] Member ${POINT_APP}-${m} sending LeaveGroup request to coordinator kafka-2:9092 (id: 2) due to consumer poll timeout has expired.`,
        `${stamp(t + m * 900 + 400)} INFO  [Consumer clientId=${POINT_APP}-${m}, groupId=${POINT_APP}] (Re-)joining group`,
      )
    lines.push(`${stamp(t + 4000)} INFO  processed 0 orders, committed 0 (batch of 500 took 500.2s)`)
  }
  await log(disk, lines)
}

export async function pointAppInstalled(disk: Disk) {
  return disk.exists(POINT_CONF)
}

/** `systemctl restart point-settler`: read the properties again and rejoin. Null when fine. */
export async function restartPointApp(disk: Disk): Promise<string | null> {
  const text = await disk.readText(POINT_CONF).catch(() => null)
  if (text === null) return `${POINT_CONF} 가 없어요`
  const props = parseProps(text)
  if (typeof props === 'string') {
    await log(disk, [`${stamp(Date.now())} ERROR ${props}`])
    return props
  }
  await withKafka(disk, (k) => apply(k, props))
  await log(disk, [
    `${stamp(Date.now())} INFO  Started ${POINT_APP} (${POINT_INSTANCES} instances): max.poll.records=${props.records}, max.poll.interval.ms=${props.intervalMs}, assignor=${props.strategy}`,
  ])
  return null
}

export async function stopPointApp(disk: Disk) {
  await withKafka(disk, (k) => k.scaleApp(POINT_APP, 0))
}

/** What `systemctl status point-settler` shows. */
export async function pointAppStatus(disk: Disk) {
  const tail = ((await disk.readText(POINT_LOG).catch(() => '')) ?? '').trim().split('\n').slice(-3)
  return withKafka(disk, (k) => {
    const g = k.group(POINT_APP)
    const poll = g.app?.poll
    const since = Date.now() - 600_000
    return {
      running: g.members.some((m) => m.app),
      instances: g.members.filter((m) => m.app).length,
      state: k.state(POINT_APP),
      storming: storming(g),
      batchSeconds: poll ? batchMs(poll) / 1000 : 0,
      intervalSeconds: poll ? poll.intervalMs / 1000 : 0,
      rebalances: g.history.filter((h) => h.at >= since).length,
      strategy: g.strategy,
      lag: Object.entries(g.offsets).reduce((a, [tp, off]) => {
        const [t, p] = tp.split(':')
        return a + Math.max(0, k.end(t!, Number(p)) - off)
      }, 0),
      tail,
    }
  })
}
