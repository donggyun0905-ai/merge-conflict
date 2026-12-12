import { beforeEach, describe, expect, it } from 'vitest'
import { isAttempt } from '../game/help'
import { runKafkaTool, splitArgs, toolName } from '../kafka/cli'
import type { KafkaTool } from '../kafka/cli'
import { HOT_USER, KAFKA_STATE, Kafka, assignPartitions, murmur2, partitionFor, withKafka } from '../kafka/engine'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'
import type { Disk } from '../terminal/fs'

/**
 * The simulator against real Kafka: the partitioner and assignors match the Java client, and the
 * tools print what bin/kafka-*.sh print (Kafka 4.x).
 */

const T0 = 1_780_000_000_000
let now = T0
let disk: Disk
const clock = () => now

/** Run a tool line like `kafka-topics.sh --list` (bootstrap added when missing). */
async function kt(line: string, stdin: string | null = null): Promise<string[]> {
  const [cmd, ...args] = splitArgs(line)
  const tool = toolName(cmd!) as KafkaTool
  if (!args.some((a) => a.startsWith('--bootstrap-server')) && !args.includes('--version'))
    args.unshift('--bootstrap-server', 'localhost:9092')
  const r = await runKafkaTool(disk, tool, args, stdin, clock)
  return [...r.lines, ...(r.err ?? [])]
}

beforeEach(() => {
  now = T0
  disk = freshDisk()
})

describe('파티셔너와 배정 방식 (Java 클라이언트와 같은 값)', () => {
  it('murmur2 는 Kafka UtilsTest 의 값과 같다', () => {
    const enc = (s: string) => new TextEncoder().encode(s)
    expect(murmur2(enc('21'))).toBe(-973932308)
    expect(murmur2(enc('foobar'))).toBe(-790332482)
    expect(murmur2(enc('a-little-bit-long-string'))).toBe(-985981536)
    expect(murmur2(enc('a-little-bit-longer-string'))).toBe(-1486304829)
    expect(murmur2(enc('lkjh234lh9fiuh90y23oiuhsafujhadof229phr9h19h89h8'))).toBe(-58897971)
    expect(murmur2(enc('abc'))).toBe(479470107)
  })

  it('같은 키는 늘 같은 파티션, 파티션 수가 바뀌면 달라질 수 있다', () => {
    const p6 = partitionFor('7', 6)
    expect(partitionFor('7', 6)).toBe(p6)
    const moved = Array.from({ length: 50 }, (_, i) => String(i)).filter(
      (k) => partitionFor(k, 6) !== partitionFor(k, 8),
    )
    expect(moved.length).toBeGreaterThan(10)
  })

  it('range: 앞 컨슈머가 하나씩 더, 토픽마다 따로', () => {
    const members = [
      { id: 'b', topics: ['t1', 't2'] },
      { id: 'a', topics: ['t1', 't2'] },
    ]
    const out = assignPartitions('range', members, () => 3)
    expect(out).toEqual({ 't1:0': 'a', 't1:1': 'a', 't1:2': 'b', 't2:0': 'a', 't2:1': 'a', 't2:2': 'b' })
  })

  it('roundrobin: 모든 파티션을 차례로', () => {
    const members = [
      { id: 'a', topics: ['t1', 't2'] },
      { id: 'b', topics: ['t1', 't2'] },
    ]
    const out = assignPartitions('roundrobin', members, () => 3)
    expect(out).toEqual({ 't1:0': 'a', 't1:1': 'b', 't1:2': 'a', 't2:0': 'b', 't2:1': 'a', 't2:2': 'b' })
  })

  it('cooperative-sticky: 새 컨슈머가 와도 가진 건 최대한 그대로', () => {
    const two = [
      { id: 'a', topics: ['t'] },
      { id: 'b', topics: ['t'] },
    ]
    const first = assignPartitions('cooperative-sticky', two, () => 6)
    const three = [...two, { id: 'c', topics: ['t'] }]
    const second = assignPartitions('cooperative-sticky', three, () => 6, first)
    const moved = Object.keys(second).filter((k) => second[k] !== first[k])
    expect(moved).toHaveLength(2)
    expect(moved.every((k) => second[k] === 'c')).toBe(true)
    // range moves more for the same change
    const r1 = assignPartitions('range', two, () => 6)
    const r2 = assignPartitions('range', three, () => 6)
    expect(Object.keys(r2).filter((k) => r2[k] !== r1[k]).length).toBeGreaterThan(2)
  })
})

describe('kafka-topics', () => {
  it('목록 · 만들기 · 설명 · 파티션 늘리기 · 지우기', async () => {
    expect(await kt('kafka-topics.sh --list')).toEqual(['__consumer_offsets', 'clicks', 'orders', 'orders.dlq'])
    expect(await kt('kafka-topics.sh --list --exclude-internal')).toEqual(['clicks', 'orders', 'orders.dlq'])
    expect(await kt('kafka-topics.sh --create --topic payments --partitions 3 --replication-factor 3')).toEqual([
      'Created topic payments.',
    ])
    expect((await kt('kafka-topics.sh --create --topic user_events.v1'))[0]).toMatch(
      /^WARNING: Due to limitations in metric names/,
    )
    const desc = await kt('kafka-topics.sh --describe --topic payments')
    expect(desc[0]).toMatch(/^Topic: payments\tTopicId: [\w-]{22}\tPartitionCount: 3\tReplicationFactor: 3\tConfigs: $/)
    expect(desc[1]).toMatch(
      /^\tTopic: payments\tPartition: 0\tLeader: \d\tReplicas: \d,\d,\d\tIsr: \d,\d,\d\tElr: \tLastKnownElr: $/,
    )
    expect(await kt('kafka-topics.sh --alter --topic payments --partitions 6')).toEqual([
      'WARNING: If partitions are increased for a topic that has a key, the partition logic or ordering of the messages will be affected',
      'Adding partitions succeeded!',
    ])
    expect((await kt('kafka-topics.sh --describe --topic payments'))[0]).toContain('PartitionCount: 6')
    expect(await kt('kafka-topics.sh --delete --topic payments')).toEqual([])
    expect(await kt('kafka-topics.sh --list --exclude-internal')).not.toContain('payments')
  })

  it('실제와 같은 오류', async () => {
    expect(await kt('kafka-topics.sh --create --topic orders --partitions 3')).toEqual([
      "Error while executing topic command : Topic 'orders' already exists.",
    ])
    expect((await kt('kafka-topics.sh --create --topic big --replication-factor 4'))[0]).toContain(
      'The target replication factor of 4 cannot be reached because only 3 broker(s) are registered.',
    )
    expect(await kt('kafka-topics.sh --alter --topic orders --partitions 2')).toEqual([
      'Error while executing topic command : Topic currently has 3 partitions, which is higher than the requested 2.',
    ])
    expect((await kt('kafka-topics.sh --create --topic "a b"'))[0]).toContain('is illegal')
    expect(await kt('kafka-topics.sh --describe --topic nope')).toEqual([
      "Error while executing topic command : Topic 'nope' does not exist as expected",
    ])
    const [cmd, ...args] = ['kafka-topics', '--list']
    expect((await runKafkaTool(disk, cmd as KafkaTool, args, null, clock)).lines[0]).toBe(
      'Missing required argument "[bootstrap-server]"',
    )
    expect((await kt('kafka-topics.sh --bootstrap-server prod-kafka:9092 --list'))[0]).toContain(
      'Connection to node -1 (prod-kafka:9092) could not be established',
    )
    expect((await kt('kafka-topics.sh --lst'))[0]).toBe(
      'joptsimple.UnrecognizedOptionException: lst is not a recognized option',
    )
  })
})

describe('프로듀서와 컨슈머', () => {
  it('키가 있으면 murmur2 파티션으로, print.* 속성으로 위치를 본다', async () => {
    await kt('kafka-topics.sh --create --topic greet --partitions 3 --replication-factor 1')
    expect(
      await kt(
        'kafka-console-producer.sh --topic greet --property parse.key=true --property key.separator=:',
        'u1:hello\nu1:again\nu2:hi\n',
      ),
    ).toEqual([])
    const out = await kt(
      'kafka-console-consumer.sh --topic greet --from-beginning --property print.key=true --property print.partition=true --property print.offset=true --max-messages 3',
    )
    const p1 = partitionFor('u1', 3)
    expect(out).toContain(`Partition:${p1}\tOffset:0\tu1\thello`)
    expect(out).toContain(`Partition:${p1}\tOffset:1\tu1\tagain`)
    expect(out).toContain(`Partition:${partitionFor('u2', 3)}\tOffset:${partitionFor('u2', 3) === p1 ? 2 : 0}\tu2\thi`)
    expect(out.at(-1)).toBe('Processed a total of 3 messages')
  })

  it('구분자가 없는 줄은 실제와 같은 오류, 키 없이 보내면 한 파티션에 몰아서', async () => {
    await kt('kafka-topics.sh --create --topic t --partitions 4')
    expect(await kt('kafka-console-producer.sh --topic t --property parse.key=true', 'a\tb\nnokey\n')).toEqual([
      "org.apache.kafka.common.KafkaException: No key separator found on line number 2: 'nokey'",
    ])
    await kt('kafka-console-producer.sh --topic t', 'x\ny\nz\n')
    const parts = await withKafka(disk, (k) => k.topicView('t').partitions.filter((p) => p.end > 0), clock)
    expect(parts).toHaveLength(1)
    expect(parts[0]!.end).toBe(3)
  })

  it('파이프 없이 프로듀서를 열면 프롬프트를 쓰라고 알려 준다', async () => {
    const r = await runKafkaTool(
      disk,
      'kafka-console-producer',
      ['--bootstrap-server', 'localhost:9092', '--topic', 'orders'],
      null,
      clock,
    )
    expect(r.producer).toEqual({ topic: 'orders', parseKey: false, separator: '\t' })
  })

  it('--from-beginning 은 커밋된 오프셋이 없을 때만', async () => {
    await kt('kafka-topics.sh --create --topic t --partitions 1')
    await kt('kafka-console-producer.sh --topic t', 'a\nb\nc\n')
    expect(await kt('kafka-console-consumer.sh --topic t --group g --from-beginning --max-messages 2')).toEqual([
      'a',
      'b',
      'Processed a total of 2 messages',
    ])
    // The group now has a committed offset: --from-beginning does not start over.
    expect(await kt('kafka-console-consumer.sh --topic t --group g --from-beginning --max-messages 5')).toEqual([
      'c',
      'Processed a total of 1 messages',
    ])
    // Without a group and without --from-beginning: only new messages.
    expect((await kt('kafka-console-consumer.sh --topic t --max-messages 5')).at(-1)).toBe(
      'Processed a total of 0 messages',
    )
    expect(await kt('kafka-console-consumer.sh --topic t --partition 0 --offset 1 --max-messages 1')).toEqual([
      'b',
      'Processed a total of 1 messages',
    ])
  })
})

describe('kafka-consumer-groups', () => {
  it('목록과 상태, 회사 그룹 세 개', async () => {
    expect(await kt('kafka-consumer-groups.sh --list')).toEqual([
      'click-aggregator',
      'order-service',
      'settlement-batch',
    ])
    const state = await kt('kafka-consumer-groups.sh --list --state')
    expect(state[0]).toMatch(/^GROUP +STATE$/)
    expect(state).toContainEqual(expect.stringMatching(/^settlement-batch +Empty$/))
    expect(state).toContainEqual(expect.stringMatching(/^order-service +Stable$/))
  })

  it('--describe: 실제 열 이름, 쏠린 파티션의 Lag 이 가장 크다', async () => {
    const out = await kt('kafka-consumer-groups.sh --describe --group click-aggregator')
    expect(out[0]).toBe('')
    expect(out[1]).toMatch(
      /^GROUP +TOPIC +PARTITION +CURRENT-OFFSET +LOG-END-OFFSET +LAG +CONSUMER-ID +HOST +CLIENT-ID$/,
    )
    const rows = out.slice(2).map((l) => l.split(/ +/))
    expect(rows).toHaveLength(6)
    const lag = (r: string[]) => Number(r[5])
    const hot = partitionFor(String(HOT_USER), 6)
    expect(rows.reduce((a, b) => (lag(b) > lag(a) ? b : a))[2]).toBe(String(hot))
    expect(rows.every((r) => r[6]!.startsWith('click-aggregator-'))).toBe(true)
  })

  it('멤버 없는 그룹, --members --verbose, --state, 없는 그룹', async () => {
    const empty = await kt('kafka-consumer-groups.sh --describe --group settlement-batch')
    expect(empty.slice(0, 3)).toEqual(['', "Consumer group 'settlement-batch' has no active members.", ''])
    expect(empty.at(-1)).toMatch(/^settlement-batch +orders +2 +\d+ +\d+ +\d+ +- +- +-$/)
    const members = await kt('kafka-consumer-groups.sh --describe --group order-service --members --verbose')
    expect(members[1]).toMatch(/^GROUP +CONSUMER-ID +HOST +CLIENT-ID +#PARTITIONS +ASSIGNMENT$/)
    expect(
      members
        .slice(2)
        .map((l) => l.split(/ +/).at(-1))
        .sort(),
    ).toEqual(['orders(0)', 'orders(1)', 'orders(2)'])
    const st = await kt('kafka-consumer-groups.sh --describe --group order-service --state')
    expect(st[2]).toMatch(/^order-service +kafka-\d:9092 \(\d\) +range +Stable +3$/)
    expect(await kt('kafka-consumer-groups.sh --describe --group ghost')).toEqual([
      "Error: Consumer group 'ghost' does not exist.",
    ])
  })

  it('오프셋 리셋: 기본은 dry run, 돌고 있는 그룹은 거절, Empty 그룹은 --execute 로 바뀐다', async () => {
    const dry = await kt(
      'kafka-consumer-groups.sh --group settlement-batch --reset-offsets --topic orders --to-earliest',
    )
    expect(dry[0]).toMatch(/^WARN: No action will be performed as the --execute option is missing/)
    expect(dry[2]).toMatch(/^GROUP +TOPIC +PARTITION +NEW-OFFSET$/)
    expect(dry.slice(3).map((l) => l.split(/ +/)[3])).toEqual(['0', '0', '0'])
    const before = await withKafka(disk, (k) => k.groupView('settlement-batch').partitions.map((p) => p.current), clock)
    expect(before.every((c) => c! > 0)).toBe(true)

    expect(
      await kt('kafka-consumer-groups.sh --group order-service --reset-offsets --topic orders --to-earliest --execute'),
    ).toEqual([
      "Error: Assignments can only be reset if the group 'order-service' is inactive, but the current state is Stable.",
    ])

    await kt(
      'kafka-consumer-groups.sh --group settlement-batch --reset-offsets --topic orders:1 --shift-by -5 --execute',
    )
    await kt(
      'kafka-consumer-groups.sh --group settlement-batch --reset-offsets --topic orders:0 --to-earliest --execute',
    )
    const after = await withKafka(disk, (k) => k.groupView('settlement-batch').partitions.map((p) => p.current), clock)
    expect(after[0]).toBe(0)
    expect(after[1]).toBe(before[1]! - 5)
    expect(after[2]).toBe(before[2])

    expect((await kt('kafka-consumer-groups.sh --group settlement-batch --reset-offsets --topic orders'))[0]).toContain(
      "Option '[reset-offsets]' takes one of these options",
    )
    // to-datetime finds the first record at or after the time
    const plan = await kt(
      `kafka-consumer-groups.sh --group settlement-batch --reset-offsets --all-topics --to-datetime ${new Date(T0 + 3_600_000).toISOString().replace('Z', 'Z')} --dry-run`,
    )
    expect(plan.slice(2).every((l) => Number(l.split(/ +/)[3]) > 0)).toBe(true)
  })

  it('콘솔 컨슈머가 돌고 있는 그룹에 들어가면 리밸런스가 두 번', async () => {
    const gen = () => withKafka(disk, (k) => k.group('order-service').gen, clock)
    const g0 = await gen()
    const out = await kt('kafka-console-consumer.sh --topic orders --group order-service --max-messages 1')
    expect(out).toContain('(그룹 order-service 에 들어갔다 나오면서 리밸런스가 두 번 일어났어요)')
    expect(await gen()).toBe(g0 + 2)
  })

  it('그룹 지우기는 Empty 일 때만', async () => {
    expect((await kt('kafka-consumer-groups.sh --delete --group order-service'))[0]).toContain('GroupNotEmptyException')
    expect(await kt('kafka-consumer-groups.sh --delete --group settlement-batch')).toEqual([
      "Deletion of requested consumer groups ('settlement-batch') was successful.",
    ])
  })
})

describe('시간이 흐르면', () => {
  it('회사 앱이 계속 보내고 읽는다', async () => {
    const ends = () => withKafka(disk, (k) => k.topicView('orders').messages, clock)
    const before = await ends()
    now += 60_000
    expect((await ends()) - before).toBe(30)
  })

  it('보존 기간이 지나면 지워지고, 못 따라간 그룹은 auto.offset.reset 으로 건너뛴다', async () => {
    await withKafka(disk, (k) => k.scaleApp('click-aggregator', 0), clock)
    expect(
      await kt('kafka-configs.sh --entity-type topics --entity-name clicks --alter --add-config retention.ms=60000'),
    ).toEqual(['Completed updating config for topic clicks.'])
    const desc = await kt('kafka-configs.sh --entity-type topics --entity-name clicks --describe')
    expect(desc[0]).toBe('Dynamic configs for topic clicks are:')
    expect(desc[1]).toBe(
      '  retention.ms=60000 sensitive=false synonyms={DYNAMIC_TOPIC_CONFIG:retention.ms=60000, DEFAULT_CONFIG:log.retention.hours=168}',
    )
    const view = await withKafka(disk, (k) => k.topicView('clicks'), clock)
    expect(view.partitions.every((p) => p.start > 0)).toBe(true)
    // The app starts again: its committed offsets point at deleted records.
    await withKafka(disk, (k) => k.scaleApp('click-aggregator', 2), clock)
    now += 1000
    const jumps = await withKafka(disk, (k) => k.groupView('click-aggregator').jumps, clock)
    expect(jumps.length).toBeGreaterThan(0)
    expect(jumps.every((j) => j.to > j.from)).toBe(true)
    expect(
      (
        await kt('kafka-configs.sh --entity-type topics --entity-name clicks --alter --add-config retention.minutes=1')
      )[1],
    ).toBe('org.apache.kafka.common.errors.InvalidConfigurationException: Unknown topic config name: retention.minutes')
  })

  it('하루 동안 꺼 두어도 10분어치만 따라잡는다 (디스크 보호)', async () => {
    const size = () => withKafka(disk, (k) => k.topicView('clicks').messages, clock)
    const a = await size()
    now += 24 * 3_600_000
    expect((await size()) - a).toBeLessThanOrEqual(1200)
  })
})

describe('터미널과 게임', () => {
  let t = testWorkspace(freshDisk())
  async function sh(line: string): Promise<string> {
    const from = t.output.length
    await t.shell.run(line)
    return plainText(t.output.slice(from).join('')).trimEnd()
  }
  beforeEach(() => {
    t = testWorkspace(freshDisk())
  })

  it('kafka-topics.sh 와 kafka-topics 둘 다, 파이프로 프로듀서', async () => {
    expect(await sh('kafka-topics.sh --bootstrap-server localhost:9092 --list --exclude-internal')).toBe(
      'clicks\norders\norders.dlq',
    )
    expect(await sh('kafka-topics --version')).toMatch(/^4\.1\.0/)
    expect(await t.ws.disk.exists(KAFKA_STATE)).toBe(true)
    await sh('kafka-topics.sh --bootstrap-server localhost:9092 --create --topic hello')
    expect(
      await sh('echo "hi there" | kafka-console-producer.sh --bootstrap-server localhost:9092 --topic hello'),
    ).toBe('')
    expect(
      await sh(
        'kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic hello --from-beginning --max-messages 1',
      ),
    ).toBe('hi there\nProcessed a total of 1 messages')
    expect(await sh('kafka-console-producer.sh --bootstrap-server localhost:9092 --topic hello')).toContain(
      '파이프로 넘기거나',
    )
  })

  it('클러스터를 바꾸는 Kafka 명령만 시도로 센다', () => {
    expect(isAttempt('kafka-topics.sh --delete --topic orders', 'kafka')).toBe(true)
    expect(isAttempt('kafka-topics.sh --bootstrap-server localhost:9092 --list', 'kafka')).toBe(false)
    expect(isAttempt('kafka-consumer-groups.sh --group g --reset-offsets --to-earliest --dry-run', 'kafka')).toBe(false)
    expect(isAttempt('kafka-consumer-groups.sh --group g --reset-offsets --to-earliest --execute', 'kafka')).toBe(true)
    expect(isAttempt('kafka-configs.sh --entity-name clicks --alter --add-config retention.ms=1', 'shell')).toBe(true)
    expect(isAttempt('bin/kafka-configs.sh --entity-name clicks --describe', 'shell')).toBe(false)
  })

  it('저장된 클러스터를 다시 읽어도 같다', async () => {
    const a = await withKafka(t.ws.disk, (k) => k.groupView('order-service').partitions.map((p) => p.current))
    const k2 = new Kafka(JSON.parse(await t.ws.disk.readText(KAFKA_STATE)))
    expect(k2.groupView('order-service').partitions.map((p) => p.current)).toEqual(a)
  })
})
