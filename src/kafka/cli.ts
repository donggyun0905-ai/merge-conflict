import type { Disk } from '../terminal/fs'
import { BROKERS, KAFKA_VERSION, Kafka, KafkaError, TOPIC_DEFAULTS, brokerHost, splitTp, withKafka } from './engine'
import type { ConsumedRecord } from './engine'
import { AvroTypeError, decode, encode, fromJson, parseSchema, readWire, toJson, wireValue } from '../registry/avro'
import type { Schema } from '../registry/avro'
import {
  REGISTRY_HOSTS,
  REGISTRY_PORT,
  isError,
  lookup,
  readRegistry,
  register,
  saveRegistry,
  schemaText,
  versionOf,
} from '../registry/engine'
import type { RegistryState } from '../registry/engine'

/**
 * The command-line tools that ship with Kafka (bin/kafka-*.sh), with the same options and
 * output: kafka-topics, kafka-console-producer, kafka-console-consumer, kafka-consumer-groups,
 * kafka-configs.
 */

export const KAFKA_TOOLS = [
  'kafka-topics',
  'kafka-console-producer',
  'kafka-console-consumer',
  'kafka-consumer-groups',
  'kafka-configs',
  // Confluent's Avro tools (no .sh): values in the wire format, schemas in the Schema Registry (registry/).
  'kafka-avro-console-producer',
  'kafka-avro-console-consumer',
] as const
export type KafkaTool = (typeof KAFKA_TOOLS)[number]

/** "bin/kafka-topics.sh" → "kafka-topics" (Confluent's packages drop the .sh). */
export function toolName(cmd: string): KafkaTool | null {
  const base = cmd.replace(/^.*\//, '').replace(/\.sh$/, '')
  return (KAFKA_TOOLS as readonly string[]).includes(base) ? (base as KafkaTool) : null
}

export interface ToolResult {
  lines: string[]
  /** What the real tool writes to stderr (the consumer's "Processed a total of N messages"): the screen, not a file. */
  err?: string[]
  /** kafka-console-producer with nothing piped in: the caller reads lines at a `>` prompt. */
  producer?: ProducerSpec
}

export interface ProducerSpec {
  topic: string
  parseKey: boolean
  separator: string
}

const BOOTSTRAP = new Set(['localhost:9092', '127.0.0.1:9092', ...BROKERS.map(brokerHost)])

class Usage extends Error {}

/** joptsimple-style options: --name value, --name=value, repeatable. */
function parse(argv: string[], valued: string[], flags: string[]) {
  const opts = new Map<string, string[]>()
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!
    if (!a.startsWith('--')) throw new Usage(`Found non-option argument '${a}'`)
    let name = a.slice(2)
    let value: string | undefined
    const eq = name.indexOf('=')
    if (eq >= 0) {
      value = name.slice(eq + 1)
      name = name.slice(0, eq)
    }
    if (valued.includes(name)) {
      value ??= argv[++i]
      if (value === undefined) throw new Usage(`Option ${name} requires an argument`)
      opts.set(name, [...(opts.get(name) ?? []), value])
    } else if (flags.includes(name)) opts.set(name, [''])
    else throw new Usage(`joptsimple.UnrecognizedOptionException: ${name} is not a recognized option`)
  }
  return {
    has: (n: string) => opts.has(n),
    get: (n: string) => opts.get(n)?.at(-1),
    all: (n: string) => opts.get(n) ?? [],
  }
}

/** Java's printf "%-Ns" columns joined by spaces, widths from the widest cell. */
function columns(rows: string[][]): string[] {
  const w = rows[0]!.map((_, i) => Math.max(...rows.map((r) => r[i]!.length)))
  return rows.map((r) =>
    r
      .map((c, i) => (i === r.length - 1 ? c : c.padEnd(w[i]!)))
      .join(' ')
      .trimEnd(),
  )
}

function checkBootstrap(o: ReturnType<typeof parse>, alt?: string) {
  const v = o.get('bootstrap-server') ?? (alt ? o.get(alt) : undefined)
  if (v === undefined) throw new Usage('Missing required argument "[bootstrap-server]"')
  const bad = v.split(',').find((h) => !BOOTSTRAP.has(h.trim()))
  if (bad)
    throw new KafkaError(
      `[AdminClient clientId=adminclient-1] Connection to node -1 (${bad.trim()}) could not be established. Node may not be available.\n` +
        `Bootstrap broker ${bad.trim()} (id: -1 rack: null) disconnected`,
    )
}

const intOpt = (v: string | undefined, name: string) => {
  if (v === undefined) return undefined
  if (!/^-?\d+$/.test(v)) throw new Usage(`Cannot parse argument '${v}' of option ${name}`)
  return Number(v)
}

function keyValues(list: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const item of list.flatMap((s) => s.split(','))) {
    const eq = item.indexOf('=')
    if (eq < 1) throw new Usage(`Invalid config: ${item}. All configs to be added must be in the format "key=val".`)
    out[item.slice(0, eq).trim()] = item.slice(eq + 1).trim()
  }
  return out
}

const dynamicConfigs = (configs: Record<string, string>) =>
  Object.entries(configs)
    .map(([k, v]) => `${k}=${v}`)
    .join(',')

// ─── kafka-topics ──────────────────────────────────────────────────────────────────────────

function topics(k: Kafka, argv: string[]): string[] {
  const o = parse(
    argv,
    ['bootstrap-server', 'topic', 'partitions', 'replication-factor', 'config', 'command-config'],
    [
      'list',
      'describe',
      'create',
      'alter',
      'delete',
      'exclude-internal',
      'if-not-exists',
      'if-exists',
      'help',
      'version',
    ],
  )
  if (o.has('version')) return [`${KAFKA_VERSION} (Commit:a2c3f1e1d7d0ad54)`]
  const actions = ['list', 'describe', 'create', 'alter', 'delete'].filter((a) => o.has(a))
  if (o.has('help') || actions.length !== 1)
    return [
      actions.length > 1
        ? 'Command must include exactly one action: --list, --describe, --create, --alter or --delete'
        : 'This tool helps to create, delete, describe, or change a topic.',
      'Option                                   Description',
      '------                                   -----------',
      '--alter                                  Alter the number of partitions.',
      '--bootstrap-server <String: server to    REQUIRED: The Kafka server to connect',
      '  connect to>                              to.',
      '--config <String: name=value>            A topic configuration override.',
      '--create                                 Create a new topic.',
      '--delete                                 Delete a topic',
      '--describe                               List details for the given topics.',
      '--list                                   List all available topics.',
      '--partitions <Integer: # of partitions>  The number of partitions for the topic.',
      '--replication-factor <Integer>           The replication factor for each partition.',
      '--topic <String: topic>                  The topic to create, alter, describe or delete.',
    ]
  checkBootstrap(o)
  const action = actions[0]!
  const name = o.get('topic')
  const pattern = name ? new RegExp(`^(${name})$`) : null
  const names = k.topicNames(!o.has('exclude-internal')).filter((n) => !pattern || pattern.test(n))
  const out: string[] = []
  try {
    if (action === 'list') return names
    if (action === 'describe') {
      if (name && !names.length) throw new KafkaError(`Topic '${name}' does not exist as expected`)
      for (const n of names) {
        const t = k.topicView(n)
        out.push(
          `Topic: ${n}\tTopicId: ${t.id}\tPartitionCount: ${t.partitions.length}\tReplicationFactor: ${t.replication}\tConfigs: ${dynamicConfigs(t.configs)}`,
        )
        for (const p of t.partitions)
          out.push(
            `\tTopic: ${n}\tPartition: ${p.partition}\tLeader: ${p.leader}\tReplicas: ${p.replicas.join(',')}\tIsr: ${p.isr.join(',')}\tElr: \tLastKnownElr: `,
          )
      }
      return out
    }
    if (!name) throw new Usage('Missing required argument "[topic]"')
    if (action === 'create') {
      if (o.has('if-not-exists') && k.d.topics[name]) return []
      if (/[._]/.test(name))
        out.push(
          "WARNING: Due to limitations in metric names, topics with a period ('.') or underscore ('_') could collide. To avoid issues it is best to use either, but not both.",
        )
      k.createTopic(
        name,
        intOpt(o.get('partitions'), 'partitions') ?? 1,
        intOpt(o.get('replication-factor'), 'replication-factor') ?? 1,
        keyValues(o.all('config')),
      )
      out.push(`Created topic ${name}.`)
      return out
    }
    if (!names.length) {
      if (o.has('if-exists')) return []
      throw new KafkaError(`Topic '${name}' does not exist as expected`)
    }
    if (action === 'alter') {
      if (o.has('config'))
        throw new Usage(
          'Option "[config]" can\'t be used with option "[alter]". Use kafka-configs.sh to change topic configs.',
        )
      const count = intOpt(o.get('partitions'), 'partitions')
      if (count === undefined) throw new Usage('Missing required argument "[partitions]"')
      for (const n of names) k.addPartitions(n, count)
      out.push(
        'WARNING: If partitions are increased for a topic that has a key, the partition logic or ordering of the messages will be affected',
        'Adding partitions succeeded!',
      )
      return out
    }
    for (const n of names) k.deleteTopic(n)
    return out
  } catch (e) {
    if (e instanceof KafkaError) return [...out, `Error while executing topic command : ${e.message}`]
    throw e
  }
}

// ─── kafka-configs ─────────────────────────────────────────────────────────────────────────

function configs(k: Kafka, argv: string[]): string[] {
  const o = parse(
    argv,
    ['bootstrap-server', 'entity-type', 'entity-name', 'topic', 'add-config', 'delete-config', 'command-config'],
    ['describe', 'alter', 'all', 'help', 'version'],
  )
  if (o.has('version')) return [`${KAFKA_VERSION} (Commit:a2c3f1e1d7d0ad54)`]
  if (o.has('help') || o.has('describe') === o.has('alter'))
    return [
      'Command must include exactly one action: --describe, --alter',
      '예) kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics --entity-name orders --describe',
      '    kafka-configs.sh --bootstrap-server localhost:9092 --entity-type topics --entity-name orders --alter --add-config retention.ms=86400000',
    ]
  checkBootstrap(o)
  const type = o.get('entity-type') ?? (o.has('topic') ? 'topics' : undefined)
  const name = o.get('entity-name') ?? o.get('topic')
  if (type !== 'topics')
    return [
      type
        ? `이 클러스터에서는 --entity-type topics 만 바꿀 수 있어요 (${type} 은 지원하지 않아요).`
        : 'Exactly one entity type (with an optional entity name) is required: --entity-type, or --topic.',
    ]
  try {
    if (o.has('describe')) {
      const list = name ? [name] : k.topicNames()
      const out: string[] = []
      for (const n of list) {
        const t = k.topicView(n)
        out.push(`${o.has('all') ? 'All' : 'Dynamic'} configs for topic ${n} are:`)
        const shown = o.has('all') ? { ...TOPIC_DEFAULTS, ...t.configs } : t.configs
        for (const [key, v] of Object.entries(shown).sort())
          out.push(
            `  ${key}=${v} sensitive=false synonyms={${key in t.configs ? `DYNAMIC_TOPIC_CONFIG:${key}=${v}, ` : ''}DEFAULT_CONFIG:${brokerKey(key)}=${brokerDefault(key)}}`,
          )
      }
      return out
    }
    if (!name) return ['An entity name must be specified with --alter of topics']
    const add = keyValues(o.all('add-config'))
    const del = o.all('delete-config').flatMap((s) => s.split(','))
    if (!Object.keys(add).length && !del.length)
      return ['At least one of --add-config or --delete-config must be specified with --alter']
    k.setConfigs(name, add, del)
    return [`Completed updating config for topic ${name}.`]
  } catch (e) {
    if (e instanceof KafkaError)
      return [
        `Error while executing config command with args '${argv.join(' ')}'`,
        `org.apache.kafka.common.errors.InvalidConfigurationException: ${e.message}`,
      ]
    throw e
  }
}

/** The broker default as the broker setting states it (hours for the time ones, as Kafka prints). */
function brokerDefault(key: string) {
  const v = TOPIC_DEFAULTS[key] ?? ''
  return key === 'retention.ms' || key === 'segment.ms' ? String(Number(v) / 3_600_000) : v
}

/** The broker setting a topic config falls back to. */
function brokerKey(key: string) {
  return (
    {
      'retention.ms': 'log.retention.hours',
      'retention.bytes': 'log.retention.bytes',
      'cleanup.policy': 'log.cleanup.policy',
      'segment.ms': 'log.roll.hours',
      'max.message.bytes': 'message.max.bytes',
    }[key] ?? key
  )
}

// ─── kafka-console-producer ────────────────────────────────────────────────────────────────

function producerSpec(argv: string[]): ProducerSpec | string[] {
  const o = parse(
    argv,
    [
      'bootstrap-server',
      'broker-list',
      'topic',
      'property',
      'reader-property',
      'producer-property',
      'compression-codec',
    ],
    ['sync', 'help', 'version'],
  )
  if (o.has('version')) return [`${KAFKA_VERSION} (Commit:a2c3f1e1d7d0ad54)`]
  if (o.has('help'))
    return [
      'This tool helps to read data from standard input and publish it to Kafka.',
      '--bootstrap-server <host:port>           REQUIRED: 서버 (localhost:9092)',
      '--topic <String: topic>                  REQUIRED: 메시지를 넣을 토픽',
      '--property parse.key=true                한 줄을 키와 값으로 나누기',
      '--property key.separator=|               키와 값 사이의 글자 (안 적으면 탭)',
    ]
  checkBootstrap(o, 'broker-list')
  const topic = o.get('topic')
  if (!topic) throw new Usage('Missing required argument "[topic]"')
  const props = keyValues([...o.all('property'), ...o.all('reader-property')])
  return {
    topic,
    parseKey: props['parse.key'] === 'true',
    separator: (props['key.separator'] ?? '\t').replace(/\\t/g, '\t'),
  }
}

/** Send lines as records. */
export function produceLines(k: Kafka, spec: ProducerSpec, lines: string[], firstLine = 1): string[] {
  if (!k.d.topics[spec.topic])
    return [
      `[Producer clientId=console-producer] The metadata response from the cluster reported a recoverable issue with correlation id 4 : {${spec.topic}=UNKNOWN_TOPIC_OR_PARTITION}`,
      `org.apache.kafka.common.errors.TimeoutException: Topic ${spec.topic} not present in metadata after 60000 ms.`,
    ]
  const recs: { key: string | null; value: string }[] = []
  for (const [i, line] of lines.entries()) {
    if (!spec.parseKey) {
      recs.push({ key: null, value: line })
      continue
    }
    const at = line.indexOf(spec.separator)
    if (at < 0)
      return [
        `org.apache.kafka.common.KafkaException: No key separator found on line number ${firstLine + i}: '${line}'`,
      ]
    recs.push({ key: line.slice(0, at), value: line.slice(at + spec.separator.length) })
  }
  k.produce(spec.topic, recs)
  return []
}

// ─── kafka-console-consumer ────────────────────────────────────────────────────────────────

function consumer(k: Kafka, argv: string[], decodeValue?: (value: string) => string): string[] {
  const o = parse(
    argv,
    [
      'bootstrap-server',
      'topic',
      'group',
      'partition',
      'offset',
      'max-messages',
      'property',
      'formatter-property',
      'consumer-property',
      'timeout-ms',
      'isolation-level',
    ],
    ['from-beginning', 'skip-message-on-error', 'help', 'version'],
  )
  if (o.has('version')) return [`${KAFKA_VERSION} (Commit:a2c3f1e1d7d0ad54)`]
  if (o.has('help'))
    return [
      'This tool helps to read data from Kafka topics and outputs it to standard output.',
      '--bootstrap-server <host:port>           REQUIRED: 서버 (localhost:9092)',
      '--topic <String: topic>                  읽을 토픽',
      '--from-beginning                         처음부터 (안 적으면 지금부터 오는 것만)',
      '--group <String: group id>               이 컨슈머 그룹으로 읽기 (읽은 자리를 기억)',
      '--max-messages <Integer>                 이만큼 읽고 끝내기',
      '--timeout-ms <Integer>                   이만큼 새 메시지가 없으면 끝내기 (1000 = 1초)',
      '--partition <Integer> · --offset <n>     한 파티션의 그 자리부터',
      '--property print.key=true                키도 보기 (print.partition · print.offset · print.timestamp)',
    ]
  checkBootstrap(o)
  const topic = o.get('topic')
  if (!topic) throw new Usage('Exactly one of include/topic is required.')
  const group = o.get('group') ?? keyValues(o.all('consumer-property'))['group.id']
  const partition = intOpt(o.get('partition'), 'partition')
  if (group && partition !== undefined) throw new Usage('Options group and partition cannot be specified together.')
  if (o.has('offset') && partition === undefined) throw new Usage('The partition is required when offset is specified.')
  if (o.has('offset') && o.has('from-beginning'))
    throw new Usage('Options from-beginning and offset cannot be specified together.')
  const max = intOpt(o.get('max-messages'), 'max-messages')
  const props = keyValues([...o.all('property'), ...o.all('formatter-property')])
  const flag = (n: string) => props[n] === 'true'
  if (!k.d.topics[topic])
    return [
      `WARN [Consumer clientId=console-consumer, groupId=${group ?? 'console-consumer-48211'}] Error while fetching metadata with correlation id 2 : {${topic}=UNKNOWN_TOPIC_OR_PARTITION}`,
      `Processed a total of 0 messages`,
    ]
  const limit = max ?? 500
  const reset = o.has('from-beginning') ? 'earliest' : 'latest'
  let got: ConsumedRecord[] = []
  const notes: string[] = []
  if (group) {
    // Joining the group: the running members give up partitions, and take them back when we leave.
    const before = k.d.groups[group]?.members.length ?? 0
    const me = k.join(group, [topic], false, 'console-consumer 참가')
    const g = k.group(group)
    const mine = Object.keys(g.owners)
      .filter((key) => g.owners[key] === me.id)
      .sort((a, b) => splitTp(a)[1] - splitTp(b)[1])
    if (!mine.length) notes.push(`(파티션을 하나도 못 받았어요: 그룹 ${group} 의 컨슈머가 이미 파티션 수만큼 있어요)`)
    const pos = new Map(mine.map((key) => [key, k.position(group, key, reset)]))
    // Poll round-robin over the assigned partitions, like the fetcher does.
    let progress = true
    while (got.length < limit && progress) {
      progress = false
      for (const key of mine) {
        if (got.length >= limit) break
        const [t, p] = splitTp(key)
        const recs = k.read(t, p, pos.get(key)!, Math.min(50, limit - got.length))
        if (!recs.length) continue
        progress = true
        got.push(...recs)
        pos.set(key, recs.at(-1)!.offset + 1)
      }
    }
    for (const [key, off] of pos) k.commit(group, key, off)
    k.leave(group, me.id, 'console-consumer 종료')
    if (before) notes.push(`(그룹 ${group} 에 들어갔다 나오면서 리밸런스가 두 번 일어났어요)`)
  } else {
    const parts = partition !== undefined ? [partition] : k.topicView(topic).partitions.map((p) => p.partition)
    for (const p of parts) {
      if (p < 0 || p >= k.d.topics[topic]!.parts.length)
        return [`Error: partition ${p} does not exist in topic ${topic}`]
      const v = k.topicView(topic).partitions[p]!
      let from = reset === 'earliest' ? v.start : v.end
      const off = o.get('offset')
      if (off === 'earliest') from = v.start
      else if (off === 'latest') from = v.end
      else if (off !== undefined) {
        const n = intOpt(off, 'offset')!
        from = n < 0 ? Math.max(v.start, v.end + n) : n
      }
      got.push(...k.read(topic, p, from, limit))
    }
    got = got.slice(0, limit)
  }
  const out: string[] = []
  for (const [i, r] of got.entries()) {
    const parts: string[] = []
    if (flag('print.timestamp')) parts.push(`CreateTime:${r.t}`)
    if (flag('print.partition')) parts.push(`Partition:${r.partition}`)
    if (flag('print.offset')) parts.push(`Offset:${r.offset}`)
    if (flag('print.key')) parts.push(r.key ?? 'null')
    try {
      parts.push(decodeValue ? decodeValue(r.value) : r.value)
    } catch (e) {
      // The Avro consumer stops at the first value it cannot read, like the real one.
      if (!(e instanceof AvroStop)) throw e
      return [...out, ...e.lines, `Processed a total of ${i} messages`]
    }
    out.push(parts.join(props['key.separator']?.replace(/\\t/g, '\t') ?? '\t'))
  }
  if (max === undefined)
    notes.push('(실제 컨슈머는 Ctrl+C 를 누를 때까지 새 메시지를 기다려요. 여기서는 지금까지 쌓인 것만 읽고 멈춰요)')
  return [...out, ...notes, `Processed a total of ${got.length} messages`]
}

// ─── kafka-consumer-groups ─────────────────────────────────────────────────────────────────

function groups(k: Kafka, argv: string[]): string[] {
  const o = parse(
    argv,
    [
      'bootstrap-server',
      'group',
      'topic',
      'to-offset',
      'shift-by',
      'to-datetime',
      'by-duration',
      'command-config',
      'timeout',
    ],
    [
      'list',
      'describe',
      'reset-offsets',
      'delete',
      'delete-offsets',
      'all-groups',
      'all-topics',
      'members',
      'offsets',
      'state',
      'verbose',
      'to-earliest',
      'to-latest',
      'to-current',
      'dry-run',
      'execute',
      'export',
      'help',
      'version',
    ],
  )
  if (o.has('version')) return [`${KAFKA_VERSION} (Commit:a2c3f1e1d7d0ad54)`]
  const actions = ['list', 'describe', 'reset-offsets', 'delete', 'delete-offsets'].filter((a) => o.has(a))
  if (o.has('help') || actions.length !== 1)
    return [
      'Command must include exactly one action: --list, --describe, --delete, --reset-offsets, --delete-offsets',
      '예) kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group order-service',
      '    kafka-consumer-groups.sh --bootstrap-server localhost:9092 --group settlement-batch --reset-offsets --topic orders --to-earliest --dry-run',
    ]
  checkBootstrap(o)
  const action = actions[0]!
  if (action === 'list') {
    const ids = k.groupIds()
    if (!o.has('state')) return ids
    return columns([['GROUP', 'STATE'], ...ids.map((id) => [id, k.state(id)])])
  }
  const ids = o.has('all-groups') ? k.groupIds() : o.all('group')
  if (!ids.length) throw new Usage('Option [group] is required (or --all-groups).')
  const out: string[] = []
  try {
    if (action === 'describe') {
      for (const id of ids) {
        if (!k.d.groups[id]) {
          out.push(`Error: Consumer group '${id}' does not exist.`)
          continue
        }
        const g = k.groupView(id)
        out.push('')
        if (o.has('state')) {
          out.push(
            ...columns([
              ['GROUP', 'COORDINATOR (ID)', 'ASSIGNMENT-STRATEGY', 'STATE', '#MEMBERS'],
              [
                id,
                `${brokerHost(g.coordinator)} (${g.coordinator})`,
                g.members.length ? g.strategy : '',
                g.state,
                String(g.members.length),
              ],
            ]),
          )
          continue
        }
        if (!g.members.length) out.push(`Consumer group '${id}' has no active members.`, '')
        if (o.has('members')) {
          const head = [
            'GROUP',
            'CONSUMER-ID',
            'HOST',
            'CLIENT-ID',
            '#PARTITIONS',
            ...(o.has('verbose') ? ['ASSIGNMENT'] : []),
          ]
          const rows = g.members.map((m) => [
            id,
            m.id,
            m.host,
            m.client,
            String(m.assigned.length),
            ...(o.has('verbose') ? [assignmentText(m.assigned)] : []),
          ])
          out.push(...columns([head, ...rows]))
          continue
        }
        out.push(
          ...columns([
            [
              'GROUP',
              'TOPIC',
              'PARTITION',
              'CURRENT-OFFSET',
              'LOG-END-OFFSET',
              'LAG',
              'CONSUMER-ID',
              'HOST',
              'CLIENT-ID',
            ],
            ...g.partitions.map((p) => [
              id,
              p.topic,
              String(p.partition),
              p.current === null ? '-' : String(p.current),
              String(p.end),
              p.lag === null ? '-' : String(p.lag),
              p.member?.id ?? '-',
              p.member?.host ?? '-',
              p.member?.client ?? '-',
            ]),
          ]),
        )
      }
      return out
    }
    if (action === 'delete') {
      for (const id of ids) {
        if (!k.d.groups[id]) {
          out.push(
            `Error: Deletion of some consumer groups failed:`,
            `* Group '${id}' could not be deleted due to: org.apache.kafka.common.errors.GroupIdNotFoundException: The group id does not exist.`,
          )
          continue
        }
        k.deleteGroup(id)
        out.push(`Deletion of requested consumer groups ('${id}') was successful.`)
      }
      return out
    }
    if (action === 'delete-offsets') {
      const id = ids[0]!
      const g = k.group(id)
      const t = o.get('topic')
      if (!t) throw new Usage('Option [delete-offsets] takes the following options: [topic]')
      if (g.members.some((m) => m.topics.includes(t)))
        return [
          `Error: Encounter some partition level error, see the follow-up details:`,
          `${t}: Error: org.apache.kafka.common.errors.GroupSubscribedToTopicException: The consumer group is actively subscribed to the topic.`,
        ]
      const removed = Object.keys(g.offsets).filter((key) => splitTp(key)[0] === t)
      for (const key of removed) delete g.offsets[key]
      k.dirty = true
      return [
        'Request succeed for deleting offsets from group ' + id + '.',
        ...columns([
          ['TOPIC', 'PARTITION', 'STATUS'],
          ...removed.map((key) => [t, String(splitTp(key)[1]), 'Successful']),
        ]),
      ]
    }
    // --reset-offsets
    const scenario = [
      'to-earliest',
      'to-latest',
      'to-current',
      'to-offset',
      'shift-by',
      'to-datetime',
      'by-duration',
    ].filter((s) => o.has(s))
    if (scenario.length !== 1)
      throw new Usage(
        "Option '[reset-offsets]' takes one of these options: [to-datetime], [by-duration], [to-earliest], [to-latest], [shift-by], [from-file], [to-current], [to-offset]",
      )
    if (!o.has('topic') && !o.has('all-topics'))
      throw new Usage("Option '[reset-offsets]' takes one of these options: [all-topics], [topic]")
    const targets = o.has('all-topics')
      ? ('all' as const)
      : o.all('topic').map((s) => {
          const [t, ps] = s.split(':')
          return { topic: t!, partitions: ps ? ps.split(',').map((x) => Number(x)) : undefined }
        })
    const s = scenario[0]!
    const spec =
      s === 'to-earliest'
        ? { to: 'earliest' as const }
        : s === 'to-latest'
          ? { to: 'latest' as const }
          : s === 'to-current'
            ? { to: 'current' as const }
            : s === 'to-offset'
              ? { to: 'offset' as const, offset: intOpt(o.get('to-offset'), 'to-offset')! }
              : s === 'shift-by'
                ? { to: 'shift' as const, by: intOpt(o.get('shift-by'), 'shift-by')! }
                : s === 'to-datetime'
                  ? { to: 'datetime' as const, t: parseDatetime(o.get('to-datetime')!) }
                  : { to: 'datetime' as const, t: k.d.at - parseDuration(o.get('by-duration')!) }
    if (!o.has('dry-run') && !o.has('execute'))
      out.push(
        'WARN: No action will be performed as the --execute option is missing. In a future major release, the default behavior of this command will be to prompt the user before executing the reset rather than doing a dry run. You should add the --dry-run option explicitly if you are scripting this command and want to keep the current default behavior without prompting.',
      )
    for (const id of ids) {
      if (k.d.groups[id]?.members.length)
        throw new KafkaError(
          `Assignments can only be reset if the group '${id}' is inactive, but the current state is ${k.state(id)}.`,
        )
      const plan = k.planReset(id, targets, spec)
      if (o.has('execute')) k.applyReset(id, plan)
      out.push(
        '',
        ...columns([
          ['GROUP', 'TOPIC', 'PARTITION', 'NEW-OFFSET'],
          ...plan.map((r) => [id, r.topic, String(r.partition), String(r.offset)]),
        ]),
      )
    }
    return out
  } catch (e) {
    if (e instanceof KafkaError) return [...out, `Error: ${e.message}`]
    throw e
  }
}

function assignmentText(keys: string[]) {
  if (!keys.length) return '-'
  const by = new Map<string, number[]>()
  for (const key of keys) {
    const [t, p] = splitTp(key)
    by.set(t, [...(by.get(t) ?? []), p])
  }
  return [...by].map(([t, ps]) => `${t}(${ps.sort((a, b) => a - b).join(',')})`).join(', ')
}

/** --to-datetime takes 'YYYY-MM-DDTHH:mm:SS.sss' (local time, or with a zone like Z or +09:00). */
function parseDatetime(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}(Z|[+-]\d{2}:?\d{2})?$/.test(s))
    throw new Usage(
      `Error parsing timestamp. It does not contain a 'T' according to ISO8601 format: yyyy-MM-dd'T'HH:mm:ss.SSS (입력: ${s})`,
    )
  return new Date(s).getTime()
}

/** --by-duration takes an ISO-8601 duration like PT10M or P1DT2H. */
function parseDuration(s: string) {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(s)
  if (!m || s === 'P' || s.endsWith('T')) throw new Usage(`Text cannot be parsed to a Duration: ${s}`)
  return ((Number(m[1] ?? 0) * 24 + Number(m[2] ?? 0)) * 60 + Number(m[3] ?? 0)) * 60_000 + Number(m[4] ?? 0) * 1000
}

// ─── kafka-avro-console-producer / -consumer (Confluent) ──────────────────────────────────

/** An Avro tool gave up: what it printed. */
class AvroStop extends Error {
  lines: string[]
  constructor(lines: string[]) {
    super(lines[0])
    this.lines = lines
  }
}

const SERIALIZE = 'org.apache.kafka.common.errors.SerializationException'

/** schema.registry.url must point at the registry (http://schema-registry:8081). */
function registryUrl(props: Record<string, string>) {
  const url = props['schema.registry.url']
  if (!url)
    throw new AvroStop([
      'org.apache.kafka.common.config.ConfigException: Missing required configuration "schema.registry.url" which has no default value.',
    ])
  const m = /^http:\/\/([^/:]+):(\d+)\/?$/.exec(url)
  if (!m || !REGISTRY_HOSTS.includes(m[1]!) || Number(m[2]) !== REGISTRY_PORT)
    throw new AvroStop([
      `${SERIALIZE}: Error retrieving Avro schema`,
      `Caused by: java.net.ConnectException: Connection refused (${url}, 레지스트리는 http://schema-registry:${REGISTRY_PORT} 이에요)`,
    ])
}

interface AvroProducer {
  topic: string
  parseKey: boolean
  separator: string
  props: Record<string, string>
}

function avroProducerSpec(argv: string[]): AvroProducer {
  const o = parse(argv, ['bootstrap-server', 'broker-list', 'topic', 'property', 'producer-property'], ['sync', 'help'])
  checkBootstrap(o, 'broker-list')
  const topic = o.get('topic')
  if (!topic) throw new Usage('Missing required argument "[topic]"')
  // value.schema is JSON with commas in it: one --property is one setting here.
  const props: Record<string, string> = {}
  for (const item of o.all('property')) {
    const eq = item.indexOf('=')
    if (eq < 1) throw new Usage(`Invalid config: ${item}. All configs to be added must be in the format "key=val".`)
    props[item.slice(0, eq).trim()] = item.slice(eq + 1).trim()
  }
  return {
    topic,
    props,
    parseKey: props['parse.key'] === 'true',
    separator: (props['key.separator'] ?? '\t').replace(/\\t/g, '\t'),
  }
}

/** The schema the producer writes with: registered (or looked up) under `<topic>-value`. */
function producerSchema(
  reg: RegistryState,
  spec: AvroProducer,
  fileText: string | null,
): { id: number; schema: Schema; text: string } {
  const p = spec.props
  registryUrl(p)
  const subject = `${spec.topic}-value`
  if (p['value.schema.id'] !== undefined) {
    const id = Number(p['value.schema.id'])
    const text = schemaText(reg, id)
    if (!text)
      throw new AvroStop([
        `${SERIALIZE}: Error retrieving Avro value schema for id ${p['value.schema.id']}`,
        `Caused by: io.confluent.kafka.schemaregistry.client.rest.exceptions.RestClientException: Schema ${p['value.schema.id']} not found; error code: 40403`,
      ])
    return { id, schema: parseSchema(text), text }
  }
  const autoRegister = p['auto.register.schemas'] !== 'false'
  if (p['use.latest.version'] === 'true' && !autoRegister) {
    const v = versionOf(reg, subject, 'latest')
    if (isError(v))
      throw new AvroStop([
        `${SERIALIZE}: Error retrieving latest version of Avro schema`,
        `Caused by: io.confluent.kafka.schemaregistry.client.rest.exceptions.RestClientException: ${v.message}; error code: ${v.error_code}`,
      ])
    return { id: v.id, schema: parseSchema(v.schema), text: v.schema }
  }
  const text = fileText ?? p['value.schema']
  if (text === undefined)
    throw new AvroStop([
      'org.apache.kafka.common.config.ConfigException: value.schema, value.schema.file 나 value.schema.id 중 하나가 있어야 해요',
    ])
  let schema: Schema
  try {
    schema = parseSchema(text)
  } catch (e) {
    throw new AvroStop([(e as Error).message])
  }
  const r = autoRegister ? register(reg, subject, text) : lookup(reg, subject, text)
  if (isError(r))
    throw new AvroStop([
      `${SERIALIZE}: Error ${autoRegister ? 'registering' : 'retrieving'} Avro schema${text}`,
      `Caused by: io.confluent.kafka.schemaregistry.client.rest.exceptions.RestClientException: ${r.message}; error code: ${r.error_code}`,
    ])
  return { id: r.id, schema, text: JSON.stringify(JSON.parse(text)) }
}

/** Each line is a value in Avro's JSON encoding; it goes out as 0 + schema id + Avro binary. */
function avroProduce(
  k: Kafka,
  reg: RegistryState,
  spec: AvroProducer,
  lines: string[],
  fileText: string | null,
): string[] {
  if (!k.d.topics[spec.topic]) return produceLines(k, { topic: spec.topic, parseKey: false, separator: '\t' }, [])
  let w: ReturnType<typeof producerSchema>
  try {
    w = producerSchema(reg, spec, fileText)
  } catch (e) {
    if (e instanceof AvroStop) return e.lines
    throw e
  }
  for (const [i, line] of lines.entries()) {
    let key: string | null = null
    let json = line
    if (spec.parseKey) {
      const at = line.indexOf(spec.separator)
      if (at < 0)
        return [`org.apache.kafka.common.KafkaException: No key separator found on line number ${i + 1}: '${line}'`]
      key = line.slice(0, at)
      json = line.slice(at + spec.separator.length)
    }
    let value: string
    try {
      value = wireValue(w.id, encode(w.schema, fromJson(w.schema, JSON.parse(json))))
    } catch (e) {
      const cause =
        e instanceof AvroTypeError
          ? `org.apache.avro.AvroTypeException: ${e.message}`
          : `com.fasterxml.jackson.core.JsonParseException: ${(e as Error).message}`
      return [`${SERIALIZE}: Error deserializing json ${json} to Avro of schema ${w.text}`, `Caused by: ${cause}`]
    }
    k.produce(spec.topic, [{ key, value }])
  }
  return []
}

/** The Avro consumer's value printer: look the writer's schema up by the id in the value, print its JSON. */
function avroDecoder(reg: RegistryState, argv: string[]) {
  const props: Record<string, string> = {}
  for (let i = 0; i < argv.length; i++)
    if (argv[i] === '--property' && argv[i + 1]) {
      const item = argv[++i]!
      const eq = item.indexOf('=')
      if (eq > 0) props[item.slice(0, eq).trim()] = item.slice(eq + 1).trim()
    }
  return (value: string) => {
    registryUrl(props)
    const wire = readWire(value)
    if (!wire)
      throw new AvroStop([
        'ERROR Error processing message, terminating consumer process:',
        `${SERIALIZE}: Error deserializing Avro message`,
        `Caused by: ${SERIALIZE}: Unknown magic byte!`,
      ])
    const text = schemaText(reg, wire.id)
    if (!text)
      throw new AvroStop([
        'ERROR Error processing message, terminating consumer process:',
        `${SERIALIZE}: Error retrieving Avro value schema for id ${wire.id}`,
        `Caused by: io.confluent.kafka.schemaregistry.client.rest.exceptions.RestClientException: Schema ${wire.id} not found; error code: 40403`,
      ])
    const schema = parseSchema(text)
    const json = JSON.stringify(toJson(schema, decode(schema, wire.body)))
    return props['print.schema.ids'] === 'true' ? `${json}\t${wire.id}` : json
  }
}

// ─── entry ─────────────────────────────────────────────────────────────────────────────────

/** Run one tool. stdin is what was piped in (null: nothing, so the producer wants a prompt). */
export async function runKafkaTool(
  disk: Disk,
  tool: KafkaTool,
  argv: string[],
  stdin: string | null,
  now?: () => number,
): Promise<ToolResult> {
  try {
    if (tool === 'kafka-avro-console-producer') {
      const spec = avroProducerSpec(argv)
      if (stdin === null)
        return {
          lines: [
            '대화형 입력(>)은 지원하지 않아요. `echo \'{"필드": 값}\' | kafka-avro-console-producer ...` 처럼 한 줄에 JSON 하나를 파이프로 넘겨요.',
          ],
        }
      const file = spec.props['value.schema.file']
      let fileText: string | null = null
      if (file) {
        try {
          fileText = await disk.readText(file)
        } catch {
          return {
            lines: [
              `org.apache.kafka.common.config.ConfigException: value.schema.file ${file} 을 읽을 수 없어요 (java.nio.file.NoSuchFileException)`,
            ],
          }
        }
      }
      const reg = await readRegistry(disk)
      const lines = stdin.split('\n').filter((l) => l.trim() !== '')
      const out = await withKafka(disk, (k) => avroProduce(k, reg, spec, lines, fileText), now)
      await saveRegistry(disk, reg)
      return { lines: out }
    }
    if (tool === 'kafka-avro-console-consumer') {
      const reg = await readRegistry(disk)
      const lines = await withKafka(disk, (k) => consumer(k, argv, avroDecoder(reg, argv)), now)
      return { lines: lines.filter((l) => !status(l)), err: lines.filter(status) }
    }
    if (tool === 'kafka-console-producer') {
      const spec = producerSpec(argv)
      if (Array.isArray(spec)) return { lines: spec }
      if (stdin === null) {
        const known = await withKafka(disk, (k) => !!k.d.topics[spec.topic], now)
        return known
          ? { lines: [], producer: spec }
          : { lines: await withKafka(disk, (k) => produceLines(k, spec, []), now) }
      }
      const lines = stdin.split('\n').filter((l, i, all) => l !== '' || i < all.length - 1)
      return { lines: await withKafka(disk, (k) => produceLines(k, spec, lines), now) }
    }
    const fn = {
      'kafka-topics': topics,
      'kafka-configs': configs,
      'kafka-console-consumer': consumer,
      'kafka-consumer-groups': groups,
    }[tool]
    const lines = await withKafka(disk, (k) => fn(k, argv), now)
    if (tool !== 'kafka-console-consumer') return { lines }
    return { lines: lines.filter((l) => !status(l)), err: lines.filter(status) }
  } catch (e) {
    if (e instanceof Usage) return { lines: [e.message, `(${tool}.sh --help 로 옵션을 볼 수 있어요)`] }
    if (e instanceof KafkaError) return { lines: [`Error: ${e.message}`] }
    throw e
  }
}

/** What the consumer says on the side (stderr), not a message. */
const status = (l: string) => /^(Processed a total of |\(실제 컨슈머는|WARN \[Consumer )/.test(l)

/** Split a command line the way a shell would (quotes, no expansion). */
export function splitArgs(line: string): string[] {
  const out: string[] = []
  let cur = ''
  let quote: string | null = null
  let any = false
  for (const ch of line) {
    if (quote) {
      if (ch === quote) quote = null
      else cur += ch
    } else if (ch === '"' || ch === "'") {
      quote = ch
      any = true
    } else if (/\s/.test(ch)) {
      if (cur || any) out.push(cur)
      cur = ''
      any = false
    } else cur += ch
  }
  if (cur || any) out.push(cur)
  return out
}
