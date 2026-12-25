<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from 'vue'
import {
  BROKERS,
  KAFKA_VERSION,
  KafkaError,
  STRATEGIES,
  TOPIC_DEFAULTS,
  brokerHost,
  withKafka,
} from '../../kafka/engine'
import type { ConsumedRecord, GroupView, Kafka, Strategy, TopicView } from '../../kafka/engine'
import { runKafkaTool, splitArgs } from '../../kafka/cli'
import { humanBytes } from '../../redis/engine'
import { logCommand } from '../../terminal/workspace'
import SchemaRegistryPage from './SchemaRegistryPage.vue'
import KafkaConnectPage from './KafkaConnectPage.vue'
import { pumpCdc } from '../../cdc/engine'
import type { Workspace } from '../../terminal/workspace'

/**
 * The cluster in a web UI laid out like Kafbat UI (UI for Apache Kafka), the open-source console
 * many teams run next to their clusters: brokers, topics (overview, messages, consumers,
 * settings), consumer groups with lag and offset reset. Every change shows the kafka-*.sh
 * command that does the same, so the GUI teaches the CLI too.
 */

const props = defineProps<{ ws: Workspace; active: boolean }>()

type Page =
  | { at: 'dashboard' }
  | { at: 'brokers' }
  | { at: 'topics' }
  | { at: 'topic'; name: string; tab: 'overview' | 'messages' | 'consumers' | 'settings' }
  | { at: 'groups' }
  | { at: 'group'; id: string }
  | { at: 'schemas' }
  | { at: 'connect' }
const page = ref<Page>({ at: 'topics' })

const topics = ref<TopicView[]>([])
const groups = ref<GroupView[]>([])
const loaded = ref(false)
const showInternal = ref(false)
const search = ref('')
/** What the last change ran, as a command line (the CLI way to do the same). */
const lastCmd = ref<{ cmd: string; out: string; bad: boolean } | null>(null)
const B = '--bootstrap-server localhost:9092'

async function refresh() {
  // Changes in the company DB since the last look, sent by a running Debezium connector.
  await pumpCdc(props.ws).catch((e) => console.error(e))
  const snap = await withKafka(props.ws.disk, (k) => ({
    topics: k.topicNames().map((n) => k.topicView(n)),
    groups: k.groupIds().map((id) => k.groupView(id)),
  }))
  topics.value = snap.topics
  groups.value = snap.groups
  loaded.value = true
  if (page.value.at === 'topic' && page.value.tab === 'messages') await loadMessages()
}

/** Change the cluster; show the equivalent command and what happened. */
async function change(cmd: string, fn: (k: Kafka) => string | void): Promise<boolean> {
  try {
    const out = await withKafka(props.ws.disk, fn)
    lastCmd.value = { cmd, out: out ?? '완료', bad: false }
    await refresh()
    // The same command typed in the 명령어 tab: counted, and the work is checked again.
    props.ws.onCommand?.(cmd, 'kafka')
    await props.ws.afterChange()
    return true
  } catch (e) {
    if (!(e instanceof KafkaError)) throw e
    lastCmd.value = { cmd, out: e.message, bad: true }
    return false
  }
}

let timer: ReturnType<typeof setInterval> | undefined
watch(
  () => props.active,
  (on) => {
    clearInterval(timer)
    if (!on) return
    void refresh().then(() => viewed(page.value))
    timer = setInterval(() => void refresh(), 2500)
  },
  { immediate: true },
)
onBeforeUnmount(() => clearInterval(timer))

const visibleTopics = computed(() =>
  topics.value.filter((t) => (showInternal.value || !t.internal) && t.name.includes(search.value.trim())),
)
const visibleGroups = computed(() => groups.value.filter((g) => g.id.includes(search.value.trim())))
const topic = computed(() =>
  page.value.at === 'topic'
    ? (topics.value.find((t) => t.name === (page.value as { name: string }).name) ?? null)
    : null,
)
const group = computed(() =>
  page.value.at === 'group' ? (groups.value.find((g) => g.id === (page.value as { id: string }).id) ?? null) : null,
)
const groupsOf = (name: string) => groups.value.filter((g) => g.topics.includes(name))
const lagOf = (g: GroupView, name?: string) =>
  g.partitions.filter((p) => !name || p.topic === name).reduce((a, p) => a + (p.lag ?? 0), 0)
const partitionsTotal = computed(() => topics.value.reduce((a, t) => a + t.partitions.length, 0))
const leaderCount = (b: number) =>
  topics.value.reduce((a, t) => a + t.partitions.filter((p) => p.leader === b).length, 0)
const replicaCount = (b: number) =>
  topics.value.reduce((a, t) => a + t.partitions.filter((p) => p.replicas.includes(b)).length, 0)
const brokerBytes = (b: number) =>
  topics.value.reduce(
    (a, t) => a + t.partitions.filter((p) => p.replicas.includes(b)).reduce((x, p) => x + p.bytes, 0),
    0,
  )

/**
 * What the UI reads to draw a page, as the CLI line that reads the same: kept in the command log
 * (not counted as typed), so a check that looks for `--list` or `--describe` passes from here too.
 */
function readsFor(p: Page): string {
  if (p.at === 'dashboard' || p.at === 'brokers') return 'kafka-topics.sh --version' // the version it shows
  if (p.at === 'topics') return `kafka-topics.sh ${B} --list`
  if (p.at === 'topic' && p.tab === 'messages')
    return `kafka-console-consumer.sh ${B} --topic ${p.name} --from-beginning --max-messages 50`
  if (p.at === 'topic') return `kafka-topics.sh ${B} --describe --topic ${p.name}`
  if (p.at === 'groups') return `kafka-consumer-groups.sh ${B} --list`
  if (p.at === 'schemas') return 'curl -s http://schema-registry:8081/subjects'
  if (p.at === 'connect') return 'curl -s http://connect:8083/connectors'
  return `kafka-consumer-groups.sh ${B} --describe --group ${p.id}`
}
async function viewed(p: Page) {
  logCommand(props.ws, readsFor(p), 'kafka')
  await props.ws.afterChange()
}

function go(p: Page) {
  page.value = p
  search.value = ''
  if (p.at === 'topic' && p.tab === 'messages') void loadMessages()
  void viewed(p)
}
const openTopic = (name: string, tab: 'overview' | 'messages' | 'consumers' | 'settings' = 'overview') =>
  go({ at: 'topic', name, tab })

// ── new topic ──

const RETENTION = [
  { ms: '43200000', label: '12시간' },
  { ms: '86400000', label: '1일' },
  { ms: '604800000', label: '7일 (기본)' },
  { ms: '2419200000', label: '4주' },
]
const form = reactive({
  open: false,
  name: '',
  partitions: 3,
  rf: 3,
  retention: '604800000',
  policy: 'delete',
  minIsr: 2,
})
async function createTopic() {
  const configs: Record<string, string> = {}
  if (form.retention !== TOPIC_DEFAULTS['retention.ms']) configs['retention.ms'] = form.retention
  if (form.policy !== 'delete') configs['cleanup.policy'] = form.policy
  if (String(form.minIsr) !== TOPIC_DEFAULTS['min.insync.replicas'])
    configs['min.insync.replicas'] = String(form.minIsr)
  const cfg = Object.entries(configs)
    .map(([k, v]) => ` --config ${k}=${v}`)
    .join('')
  const name = form.name.trim()
  const ok = await change(
    `kafka-topics.sh ${B} --create --topic ${name} --partitions ${form.partitions} --replication-factor ${form.rf}${cfg}`,
    (k) => {
      k.createTopic(name, form.partitions, form.rf, configs)
      return `Created topic ${name}.`
    },
  )
  if (ok) {
    form.open = false
    form.name = ''
    openTopic(name)
  }
}

// ── messages ──

const seek = reactive({ partition: -1, from: 'newest' as 'newest' | 'oldest' | 'offset', offset: 0, filter: '' })
const messages = ref<ConsumedRecord[]>([])
const openMsg = ref<string | null>(null)
async function loadMessages() {
  const t = topic.value
  if (!t || page.value.at !== 'topic') return
  const parts = seek.partition < 0 ? t.partitions : t.partitions.filter((p) => p.partition === seek.partition)
  const recs = await withKafka(props.ws.disk, (k) =>
    parts.flatMap((p) => {
      const from =
        seek.from === 'oldest' ? p.start : seek.from === 'offset' ? seek.offset : Math.max(p.start, p.end - 50)
      return k.read(t.name, p.partition, from, 50)
    }),
  )
  const f = seek.filter.trim()
  const list = recs.filter((r) => !f || r.value.includes(f) || (r.key ?? '').includes(f))
  list.sort((a, b) => (seek.from === 'newest' ? b.t - a.t || b.offset - a.offset : a.t - b.t || a.offset - b.offset))
  messages.value = list.slice(0, 100)
}
watch(seek, () => void loadMessages())
const msgKey = (m: ConsumedRecord) => `${m.partition}:${m.offset}`
function pretty(v: string) {
  try {
    return JSON.stringify(JSON.parse(v), null, 2)
  } catch {
    return v
  }
}
const time = (t: number) => new Date(t).toLocaleString('sv-SE')

const produce = reactive({ open: false, key: '', value: '', partition: -1 })
async function sendMessage() {
  const t = topic.value
  if (!t) return
  const key = produce.key === '' ? null : produce.key
  const cmd =
    key === null
      ? `echo '${produce.value}' | kafka-console-producer.sh ${B} --topic ${t.name}`
      : `echo '${key}:${produce.value}' | kafka-console-producer.sh ${B} --topic ${t.name} --property parse.key=true --property key.separator=:`
  const ok = await change(cmd, (k) => {
    const [r] = k.produce(t.name, [
      { key, value: produce.value, partition: produce.partition < 0 ? undefined : produce.partition },
    ])
    return `파티션 ${r!.partition}, 오프셋 ${r!.offset} 에 저장됐어요`
  })
  if (ok) {
    produce.value = ''
    seek.from = 'newest'
    await loadMessages()
  }
}

// ── read as a consumer group ──

/**
 * The console consumer, run from here: read the topic as a member of a group, so the group's
 * offsets are committed (what Kafka UI itself never does: it only peeks). It runs the same
 * kafka-console-consumer.sh line the 명령어 tab would, and shows it.
 */
const consume = reactive({ open: false, group: '', fromBeginning: true, out: '' })
async function consumeAsGroup() {
  const t = topic.value
  const group = consume.group.trim()
  if (!t || !group) return
  const cmd =
    `kafka-console-consumer.sh ${B} --topic ${t.name} --group ${group}` +
    (consume.fromBeginning ? ' --from-beginning' : '') +
    ' --property print.key=true --property print.partition=true'
  const [, ...args] = splitArgs(cmd)
  const result = await runKafkaTool(props.ws.disk, 'kafka-console-consumer', args, null)
  const lines = [...result.lines, ...(result.err ?? [])]
  consume.out = lines.join('\n')
  const bad = lines.some((l) => /^(Error|WARN)\b/.test(l))
  const total = lines.at(-1) ?? ''
  lastCmd.value = { cmd, out: bad ? lines[0]! : total, bad }
  await refresh()
  props.ws.onCommand?.(cmd, 'kafka')
  await props.ws.afterChange()
}

// ── settings ──

const editing = reactive<Record<string, string>>({})
const partitionsTo = ref(0)
watch(topic, (t) => {
  if (t && partitionsTo.value < t.partitions.length) partitionsTo.value = t.partitions.length
})
const settingRows = computed(() => {
  const t = topic.value
  if (!t) return []
  return Object.keys(TOPIC_DEFAULTS).map((key) => ({
    key,
    value: t.configs[key] ?? TOPIC_DEFAULTS[key]!,
    custom: key in t.configs,
  }))
})
async function saveSetting(key: string) {
  const t = topic.value
  const v = editing[key]?.trim()
  if (!t || v === undefined) return
  const ok = await change(
    `kafka-configs.sh ${B} --entity-type topics --entity-name ${t.name} --alter --add-config ${key}=${v}`,
    (k) => {
      k.setConfigs(t.name, { [key]: v })
      return `Completed updating config for topic ${t.name}.`
    },
  )
  if (ok) delete editing[key]
}
async function resetSetting(key: string) {
  const t = topic.value
  if (!t) return
  await change(
    `kafka-configs.sh ${B} --entity-type topics --entity-name ${t.name} --alter --delete-config ${key}`,
    (k) => {
      k.setConfigs(t.name, {}, [key])
      return `Completed updating config for topic ${t.name}.`
    },
  )
}
async function addPartitions() {
  const t = topic.value
  if (!t) return
  await change(`kafka-topics.sh ${B} --alter --topic ${t.name} --partitions ${partitionsTo.value}`, (k) => {
    k.addPartitions(t.name, partitionsTo.value)
    return 'Adding partitions succeeded! (키가 있는 메시지는 이제 다른 파티션으로 갈 수 있어요)'
  })
}
const confirmDelete = ref(false)
async function deleteTopic() {
  const t = topic.value
  if (!t) return
  confirmDelete.value = false
  if (await change(`kafka-topics.sh ${B} --delete --topic ${t.name}`, (k) => k.deleteTopic(t.name)))
    go({ at: 'topics' })
}

// ── consumer group ──

const reset = reactive({
  open: false,
  topic: '',
  how: 'earliest' as 'earliest' | 'latest' | 'offset' | 'datetime',
  offset: 0,
  at: '',
  parts: [] as number[],
})
function openReset() {
  const g = group.value
  if (!g) return
  reset.open = true
  reset.topic = g.topics[0] ?? ''
  reset.parts = []
  reset.at = new Date(Date.now() - 3_600_000).toISOString().slice(0, 16)
}
const resetTopic = computed(() => topics.value.find((t) => t.name === reset.topic) ?? null)
async function applyReset() {
  const g = group.value
  if (!g || !reset.topic) return
  const parts = reset.parts.length ? reset.parts : undefined
  const target = parts ? `${reset.topic}:${parts.join(',')}` : reset.topic
  const when = new Date(reset.at).getTime()
  const flag =
    reset.how === 'earliest'
      ? '--to-earliest'
      : reset.how === 'latest'
        ? '--to-latest'
        : reset.how === 'offset'
          ? `--to-offset ${reset.offset}`
          : `--to-datetime ${new Date(when).toISOString().slice(0, 23)}`
  const spec =
    reset.how === 'earliest'
      ? { to: 'earliest' as const }
      : reset.how === 'latest'
        ? { to: 'latest' as const }
        : reset.how === 'offset'
          ? { to: 'offset' as const, offset: reset.offset }
          : { to: 'datetime' as const, t: when }
  const ok = await change(
    `kafka-consumer-groups.sh ${B} --group ${g.id} --reset-offsets --topic ${target} ${flag} --execute`,
    (k) => {
      const plan = k.planReset(g.id, [{ topic: reset.topic, partitions: parts }], spec)
      k.applyReset(g.id, plan)
      return plan.map((r) => `p${r.partition} → ${r.offset}`).join(', ')
    },
  )
  if (ok) reset.open = false
}
async function scale(n: number) {
  const g = group.value
  if (!g?.app) return
  await change(`# ${g.id} 앱 인스턴스를 ${n}개로 (배포 설정의 replicas)`, (k) => {
    k.scaleApp(g.id, n)
    return `인스턴스 ${n}개, 리밸런스 후 세대 ${k.group(g.id).gen}`
  })
}
async function setStrategy(s: Strategy) {
  const g = group.value
  if (!g) return
  await change(`# ${g.id} 앱 설정 partition.assignment.strategy=${s} 로 바꾸고 재시작`, (k) => {
    k.setStrategy(g.id, s)
    return `배정 방식 ${s}`
  })
}
async function deleteGroup() {
  const g = group.value
  if (!g) return
  if (
    await change(`kafka-consumer-groups.sh ${B} --delete --group ${g.id}`, (k) => {
      k.deleteGroup(g.id)
      return `Deletion of requested consumer groups ('${g.id}') was successful.`
    })
  )
    go({ at: 'groups' })
}
const STRATEGY_NAME: Record<Strategy, string> = {
  range: 'range (기본, 멈추고 다시 나눔)',
  roundrobin: 'roundrobin (멈추고 다시 나눔)',
  'cooperative-sticky': 'cooperative-sticky (옮길 것만)',
}
const shortId = (id: string) => (id.length > 22 ? `${id.slice(0, 22)}…` : id)
const ago = (t: number) => {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000))
  return s < 60 ? `${s}초 전` : s < 3600 ? `${Math.round(s / 60)}분 전` : `${Math.round(s / 3600)}시간 전`
}
const retentionText = (ms: string) => {
  const n = Number(ms)
  if (n < 0) return '무제한'
  if (n % 86_400_000 === 0) return `${n / 86_400_000}일`
  if (n % 3_600_000 === 0) return `${n / 3_600_000}시간`
  if (n % 60_000 === 0) return `${n / 60_000}분`
  return `${n}ms`
}
</script>

<template>
  <div class="kui">
    <nav class="side" aria-label="클러스터 메뉴">
      <p class="brand">Kafka UI</p>
      <p class="cluster"><span class="dot" aria-hidden="true" />local</p>
      <button :class="{ on: page.at === 'dashboard' }" @click="go({ at: 'dashboard' })">대시보드</button>
      <button :class="{ on: page.at === 'brokers' }" @click="go({ at: 'brokers' })">Brokers</button>
      <button :class="{ on: page.at === 'topics' || page.at === 'topic' }" @click="go({ at: 'topics' })">Topics</button>
      <button :class="{ on: page.at === 'groups' || page.at === 'group' }" @click="go({ at: 'groups' })">
        Consumers
      </button>
      <button :class="{ on: page.at === 'schemas' }" @click="go({ at: 'schemas' })">Schema Registry</button>
      <button :class="{ on: page.at === 'connect' }" @click="go({ at: 'connect' })">Kafka Connect</button>
      <p class="off">KSQL DB 는 이 회사에서 쓰지 않아요</p>
    </nav>

    <main class="main">
      <p v-if="!loaded" class="muted pad">클러스터에 연결하는 중…</p>

      <!-- dashboard -->
      <section v-else-if="page.at === 'dashboard'" class="pad">
        <h1>대시보드</h1>
        <table class="grid">
          <thead>
            <tr>
              <th>클러스터</th>
              <th>버전</th>
              <th>Brokers</th>
              <th>Partitions</th>
              <th>Topics</th>
              <th>Production</th>
              <th>Consumption</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><span class="state ok">online</span> local</td>
              <td>{{ KAFKA_VERSION }}</td>
              <td class="num">{{ BROKERS.length }}</td>
              <td class="num">{{ partitionsTotal }}</td>
              <td class="num">{{ topics.filter((t) => !t.internal).length }}</td>
              <td class="num">{{ topics.reduce((a, t) => a + t.perMin, 0) }} msg/분</td>
              <td class="num">{{ groups.filter((g) => g.state === 'Stable').length }} 그룹</td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- brokers -->
      <section v-else-if="page.at === 'brokers'" class="pad">
        <h1>Brokers</h1>
        <div class="stats">
          <div>
            <span>Broker 수</span><strong>{{ BROKERS.length }}</strong>
          </div>
          <div><span>Controller</span><strong>KRaft</strong></div>
          <div>
            <span>버전</span><strong>{{ KAFKA_VERSION }}</strong>
          </div>
          <div>
            <span>Online partitions</span><strong>{{ partitionsTotal }} / {{ partitionsTotal }}</strong>
          </div>
          <div><span>URP (복제 밀림)</span><strong>0</strong></div>
        </div>
        <table class="grid">
          <thead>
            <tr>
              <th>Broker ID</th>
              <th>Host</th>
              <th class="num">Leaders</th>
              <th class="num">Replicas</th>
              <th class="num">Segment size</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="b in BROKERS" :key="b">
              <td>{{ b }}</td>
              <td class="mono">{{ brokerHost(b) }}</td>
              <td class="num">{{ leaderCount(b) }}</td>
              <td class="num">{{ replicaCount(b) }}</td>
              <td class="num">{{ humanBytes(brokerBytes(b)) }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- topics -->
      <section v-else-if="page.at === 'topics'" class="pad">
        <div class="head">
          <h1>Topics</h1>
          <button class="primary" @click="form.open = !form.open">+ 토픽 추가</button>
        </div>
        <form v-if="form.open" class="panel" @submit.prevent="createTopic">
          <label>이름 <input v-model="form.name" required placeholder="payments" class="mono" /></label>
          <label
            >파티션 수 <input v-model.number="form.partitions" type="number" min="1" max="50" class="short"
          /></label>
          <label
            >Replication factor
            <select v-model.number="form.rf">
              <option v-for="n in 3" :key="n" :value="n">{{ n }}</option>
            </select>
          </label>
          <label
            >min.insync.replicas
            <select v-model.number="form.minIsr">
              <option v-for="n in 3" :key="n" :value="n">{{ n }}</option>
            </select>
          </label>
          <label
            >보존 기간
            <select v-model="form.retention">
              <option v-for="r in RETENTION" :key="r.ms" :value="r.ms">{{ r.label }}</option>
            </select>
          </label>
          <label
            >cleanup.policy
            <select v-model="form.policy">
              <option>delete</option>
              <option>compact</option>
            </select>
          </label>
          <button class="primary" type="submit">만들기</button>
        </form>
        <div class="tools">
          <input v-model="search" placeholder="토픽 이름으로 찾기" aria-label="토픽 찾기" />
          <label class="check"><input v-model="showInternal" type="checkbox" /> 내부 토픽도 보기</label>
        </div>
        <table class="grid click">
          <thead>
            <tr>
              <th>Topic name</th>
              <th class="num">Partitions</th>
              <th class="num">Out of sync replicas</th>
              <th class="num">Replication factor</th>
              <th class="num">Number of messages</th>
              <th class="num">Size</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="t in visibleTopics" :key="t.name" @click="openTopic(t.name)">
              <td class="mono strong">{{ t.name }} <span v-if="t.internal" class="tag">IN</span></td>
              <td class="num">{{ t.partitions.length }}</td>
              <td class="num">0</td>
              <td class="num">{{ t.replication }}</td>
              <td class="num">{{ t.messages.toLocaleString() }}</td>
              <td class="num">{{ humanBytes(t.bytes) }}</td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- one topic -->
      <section v-else-if="page.at === 'topic' && topic" class="pad">
        <p class="crumb"><button class="link" @click="go({ at: 'topics' })">Topics</button> / {{ topic.name }}</p>
        <div class="head">
          <h1 class="mono">{{ topic.name }}</h1>
          <button
            class="primary"
            @click="((produce.open = !produce.open), page.at === 'topic' && (page.tab = 'messages'), loadMessages())"
          >
            메시지 보내기
          </button>
        </div>
        <div class="tabs" role="tablist">
          <button
            v-for="[id, label] in [
              ['overview', 'Overview'],
              ['messages', 'Messages'],
              ['consumers', 'Consumers'],
              ['settings', 'Settings'],
            ] as const"
            :key="id"
            role="tab"
            :aria-selected="page.tab === id"
            @click="openTopic(topic.name, id)"
          >
            {{ label }}
          </button>
        </div>

        <template v-if="page.tab === 'overview'">
          <div class="stats">
            <div>
              <span>Partitions</span><strong>{{ topic.partitions.length }}</strong>
            </div>
            <div>
              <span>Replication factor</span><strong>{{ topic.replication }}</strong>
            </div>
            <div><span>URP</span><strong>0</strong></div>
            <div>
              <span>In sync replicas</span
              ><strong
                >{{ topic.partitions.length * topic.replication }} /
                {{ topic.partitions.length * topic.replication }}</strong
              >
            </div>
            <div>
              <span>Message count</span><strong>{{ topic.messages.toLocaleString() }}</strong>
            </div>
            <div>
              <span>보존</span
              ><strong>{{ retentionText(topic.configs['retention.ms'] ?? TOPIC_DEFAULTS['retention.ms']!) }}</strong>
            </div>
          </div>
          <table class="grid">
            <thead>
              <tr>
                <th>Partition ID</th>
                <th>Leader</th>
                <th>Replicas</th>
                <th class="num">First offset</th>
                <th class="num">Next offset</th>
                <th class="num">Message count</th>
                <th>쏠림</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="p in topic.partitions" :key="p.partition">
                <td>{{ p.partition }}</td>
                <td>{{ p.leader }}</td>
                <td>
                  <span v-for="r in p.replicas" :key="r" :class="['rep', { lead: r === p.leader }]">{{ r }}</span>
                </td>
                <td class="num">{{ p.start }}</td>
                <td class="num">{{ p.end }}</td>
                <td class="num">{{ (p.end - p.start).toLocaleString() }}</td>
                <td class="barcell">
                  <span
                    class="bar"
                    :style="{
                      width: `${Math.round(((p.end - p.start) / Math.max(1, ...topic.partitions.map((x) => x.end - x.start))) * 100)}%`,
                    }"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </template>

        <template v-else-if="page.tab === 'messages'">
          <form v-if="produce.open" class="panel" @submit.prevent="sendMessage">
            <label>Key <input v-model="produce.key" placeholder="(비우면 null)" class="mono" /></label>
            <label
              >Partition
              <select v-model.number="produce.partition">
                <option :value="-1">자동 (키의 murmur2)</option>
                <option v-for="p in topic.partitions" :key="p.partition" :value="p.partition">{{ p.partition }}</option>
              </select>
            </label>
            <label class="wide"
              >Value <textarea v-model="produce.value" rows="3" class="mono" required placeholder='{"order_id": 1}' />
            </label>
            <button class="primary" type="submit">보내기</button>
          </form>
          <div class="tools">
            <select v-model.number="seek.partition" aria-label="파티션">
              <option :value="-1">모든 파티션</option>
              <option v-for="p in topic.partitions" :key="p.partition" :value="p.partition">
                Partition {{ p.partition }}
              </option>
            </select>
            <select v-model="seek.from" aria-label="어디부터">
              <option value="newest">최신부터</option>
              <option value="oldest">처음부터</option>
              <option value="offset">오프셋부터</option>
            </select>
            <input
              v-if="seek.from === 'offset'"
              v-model.number="seek.offset"
              type="number"
              min="0"
              class="short"
              aria-label="오프셋"
            />
            <input v-model="seek.filter" placeholder="키 · 값에서 찾기" aria-label="메시지 찾기" />
            <button @click="loadMessages">새로 고침</button>
            <button :aria-pressed="consume.open" @click="consume.open = !consume.open">컨슈머 그룹으로 읽기</button>
          </div>
          <form v-if="consume.open" class="panel" @submit.prevent="consumeAsGroup">
            <p class="wide muted">
              위 표는 들여다보기만 해요 (오프셋이 그대로). 그룹으로 읽으면 콘솔 컨슈머가 그룹에 들어가 읽고, 어디까지
              읽었는지 (오프셋) 를 그룹에 저장해요.
            </p>
            <label
              >Consumer group <input v-model="consume.group" class="mono" required placeholder="edu-reader"
            /></label>
            <label class="check"
              ><input v-model="consume.fromBeginning" type="checkbox" /> 처음부터 (--from-beginning)</label
            >
            <button class="primary" type="submit">그룹으로 읽기</button>
            <pre v-if="consume.out" class="wide consumed">{{ consume.out }}</pre>
          </form>
          <table class="grid msgs">
            <thead>
              <tr>
                <th class="num">Offset</th>
                <th class="num">Partition</th>
                <th>Timestamp</th>
                <th>Key</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              <template v-for="m in messages" :key="msgKey(m)">
                <tr class="click" @click="openMsg = openMsg === msgKey(m) ? null : msgKey(m)">
                  <td class="num">{{ m.offset }}</td>
                  <td class="num">{{ m.partition }}</td>
                  <td>{{ time(m.t) }}</td>
                  <td class="mono">{{ m.key ?? 'null' }}</td>
                  <td class="mono ellipsis">{{ m.value }}</td>
                </tr>
                <tr v-if="openMsg === msgKey(m)" class="detail">
                  <td colspan="5">
                    <pre>{{ pretty(m.value) }}</pre>
                  </td>
                </tr>
              </template>
            </tbody>
          </table>
          <p v-if="!messages.length" class="muted">메시지가 없어요.</p>
        </template>

        <template v-else-if="page.tab === 'consumers'">
          <table class="grid click">
            <thead>
              <tr>
                <th>Consumer group ID</th>
                <th>State</th>
                <th class="num">Consumer lag</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="g in groupsOf(topic.name)" :key="g.id" @click="go({ at: 'group', id: g.id })">
                <td class="mono strong">{{ g.id }}</td>
                <td>
                  <span :class="['state', g.state === 'Stable' ? 'ok' : 'idle']">{{ g.state.toUpperCase() }}</span>
                </td>
                <td class="num">{{ lagOf(g, topic.name).toLocaleString() }}</td>
              </tr>
            </tbody>
          </table>
          <p v-if="!groupsOf(topic.name).length" class="muted">이 토픽을 읽는 컨슈머 그룹이 없어요.</p>
        </template>

        <template v-else>
          <table class="grid">
            <thead>
              <tr>
                <th>Key</th>
                <th>Value</th>
                <th>기본값</th>
                <th />
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in settingRows" :key="s.key" :class="{ custom: s.custom }">
                <td class="mono">{{ s.key }}</td>
                <td>
                  <form v-if="editing[s.key] !== undefined" class="inline" @submit.prevent="saveSetting(s.key)">
                    <input v-model="editing[s.key]" class="mono" :aria-label="s.key" />
                    <button class="primary" type="submit">저장</button>
                    <button type="button" @click="delete editing[s.key]">취소</button>
                  </form>
                  <span v-else class="mono"
                    >{{ s.value
                    }}<small v-if="s.key === 'retention.ms'" class="muted"> ({{ retentionText(s.value) }})</small></span
                  >
                </td>
                <td class="mono muted">{{ TOPIC_DEFAULTS[s.key] }}</td>
                <td class="actions">
                  <button v-if="editing[s.key] === undefined" @click="editing[s.key] = s.value">수정</button>
                  <button v-if="s.custom" @click="resetSetting(s.key)">기본값으로</button>
                </td>
              </tr>
            </tbody>
          </table>
          <div class="panel">
            <label
              >파티션 수 늘리기 (줄일 수는 없어요)
              <input v-model.number="partitionsTo" type="number" :min="topic.partitions.length" class="short" />
            </label>
            <button @click="addPartitions">적용</button>
            <span class="spacer" />
            <button v-if="!confirmDelete" class="danger" @click="confirmDelete = true">토픽 삭제</button>
            <template v-else>
              <span>{{ topic.name }} 와 메시지를 모두 지울까요?</span>
              <button class="danger" @click="deleteTopic">삭제</button>
              <button @click="confirmDelete = false">취소</button>
            </template>
          </div>
        </template>
      </section>

      <!-- schema registry -->
      <SchemaRegistryPage
        v-else-if="page.at === 'schemas'"
        :ws="ws"
        :active="active && page.at === 'schemas'"
        @ran="(cmd, out, bad) => (lastCmd = { cmd, out, bad })"
      />

      <!-- kafka connect -->
      <KafkaConnectPage
        v-else-if="page.at === 'connect'"
        :ws="ws"
        :active="active && page.at === 'connect'"
        @ran="(cmd, out, bad) => (lastCmd = { cmd, out, bad })"
      />

      <!-- consumer groups -->
      <section v-else-if="page.at === 'groups'" class="pad">
        <h1>Consumers</h1>
        <div class="tools"><input v-model="search" placeholder="그룹 ID 로 찾기" aria-label="그룹 찾기" /></div>
        <table class="grid click">
          <thead>
            <tr>
              <th>Group ID</th>
              <th class="num">Num of members</th>
              <th class="num">Num of topics</th>
              <th class="num">Consumer lag</th>
              <th>Coordinator</th>
              <th>State</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="g in visibleGroups" :key="g.id" @click="go({ at: 'group', id: g.id })">
              <td class="mono strong">{{ g.id }}</td>
              <td class="num">{{ g.members.length }}</td>
              <td class="num">{{ g.topics.length }}</td>
              <td class="num">{{ g.lag.toLocaleString() }}</td>
              <td>{{ g.coordinator }}</td>
              <td>
                <span :class="['state', g.state === 'Stable' ? 'ok' : 'idle']">{{ g.state.toUpperCase() }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <!-- one group -->
      <section v-else-if="page.at === 'group' && group" class="pad">
        <p class="crumb"><button class="link" @click="go({ at: 'groups' })">Consumers</button> / {{ group.id }}</p>
        <div class="head">
          <h1 class="mono">{{ group.id }}</h1>
          <div class="row">
            <button class="primary" @click="openReset">오프셋 리셋</button>
            <button class="danger" @click="deleteGroup">그룹 삭제</button>
          </div>
        </div>
        <div class="stats">
          <div>
            <span>State</span
            ><strong :class="group.state === 'Stable' ? '' : 'muted'">{{ group.state.toUpperCase() }}</strong>
          </div>
          <div>
            <span>Members</span><strong>{{ group.members.length }}</strong>
          </div>
          <div>
            <span>Assigned topics</span><strong>{{ group.topics.length }}</strong>
          </div>
          <div>
            <span>Assigned partitions</span><strong>{{ group.partitions.filter((p) => p.member).length }}</strong>
          </div>
          <div>
            <span>Coordinator ID</span><strong>{{ group.coordinator }}</strong>
          </div>
          <div>
            <span>Total lag</span><strong>{{ group.lag.toLocaleString() }}</strong>
          </div>
        </div>

        <form v-if="reset.open" class="panel" @submit.prevent="applyReset">
          <label
            >Topic
            <select v-model="reset.topic">
              <option v-for="t in topics.filter((x) => !x.internal)" :key="t.name">{{ t.name }}</option>
            </select>
          </label>
          <label
            >Reset type
            <select v-model="reset.how">
              <option value="earliest">EARLIEST (처음부터)</option>
              <option value="latest">LATEST (끝으로, 밀린 건 건너뜀)</option>
              <option value="offset">SPECIFIC OFFSET</option>
              <option value="datetime">TIMESTAMP</option>
            </select>
          </label>
          <label v-if="reset.how === 'offset'"
            >Offset <input v-model.number="reset.offset" type="number" min="0" class="short"
          /></label>
          <label v-if="reset.how === 'datetime'">시각 <input v-model="reset.at" type="datetime-local" /></label>
          <fieldset v-if="resetTopic" class="parts">
            <legend>파티션 (안 고르면 전부)</legend>
            <label v-for="p in resetTopic.partitions" :key="p.partition" class="check">
              <input v-model="reset.parts" type="checkbox" :value="p.partition" /> {{ p.partition }}
            </label>
          </fieldset>
          <button class="primary" type="submit">리셋</button>
          <button type="button" @click="reset.open = false">닫기</button>
          <p v-if="group.state !== 'Empty'" class="warn wide">
            지금 {{ group.members.length }}개 컨슈머가 읽고 있어요. Kafka 는 그룹이 Empty 일 때만 오프셋을 바꿀 수
            있어서, 앱을 먼저 멈춰야 해요.
          </p>
        </form>

        <div class="split">
          <div>
            <h2>파티션</h2>
            <div class="scroll">
              <table class="grid">
                <thead>
                  <tr>
                    <th>Topic</th>
                    <th class="num">Partition</th>
                    <th>Consumer ID</th>
                    <th class="num">Consumer lag</th>
                    <th class="num">Current offset</th>
                    <th class="num">End offset</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="p in group.partitions" :key="`${p.topic}:${p.partition}`">
                    <td class="mono">{{ p.topic }}</td>
                    <td class="num">{{ p.partition }}</td>
                    <td class="mono" :title="p.member ? `${p.member.id} (${p.member.host})` : ''">
                      {{ p.member ? shortId(p.member.id) : '-' }}
                    </td>
                    <td :class="['num', { hot: (p.lag ?? 0) > 100 }]">{{ p.lag ?? '-' }}</td>
                    <td class="num">{{ p.current ?? '-' }}</td>
                    <td class="num">{{ p.end }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <aside class="sim">
            <h2>앱 (시뮬레이션)</h2>
            <template v-if="group.app">
              <p class="muted small">
                {{ group.app.topic }} 토픽을 읽는 회사 앱이에요. 인스턴스 하나가 1분에 {{ group.app.perMin }}건
                처리해요.
              </p>
              <div class="row">
                <span>인스턴스</span>
                <button
                  :disabled="group.app.instances <= 0"
                  aria-label="하나 줄이기"
                  @click="scale(group.app.instances - 1)"
                >
                  −
                </button>
                <strong>{{ group.app.instances }}</strong>
                <button
                  :disabled="group.app.instances >= 12"
                  aria-label="하나 늘리기"
                  @click="scale(group.app.instances + 1)"
                >
                  +
                </button>
              </div>
            </template>
            <p v-else class="muted small">밤에만 도는 배치나 콘솔 컨슈머가 쓰는 그룹이에요. 지금은 읽는 앱이 없어요.</p>
            <label
              >배정 방식
              <select
                :value="group.strategy"
                @change="setStrategy(($event.target as HTMLSelectElement).value as Strategy)"
              >
                <option v-for="s in STRATEGIES" :key="s" :value="s">{{ STRATEGY_NAME[s] }}</option>
              </select>
            </label>
            <h3>리밸런스 기록</h3>
            <ol class="history">
              <li v-for="h in group.history" :key="`${h.gen}-${h.at}`">
                <strong>세대 {{ h.gen }}</strong> {{ h.reason }}
                <small>{{ ago(h.at) }} · 옮긴 파티션 {{ h.moved }} · 멈춘 파티션 {{ h.paused }}</small>
              </li>
              <li v-if="!group.history.length" class="muted">없음</li>
            </ol>
            <template v-if="group.jumps.length">
              <h3>건너뛴 오프셋</h3>
              <ul class="history">
                <li v-for="j in group.jumps" :key="`${j.tp}-${j.at}`" class="warn">
                  {{ j.tp }}: {{ j.from }} → {{ j.to }}
                  <small>보존 기간에 지워진 구간이라 {{ group.reset }} 로 이동</small>
                </li>
              </ul>
            </template>
          </aside>
        </div>
      </section>

      <p v-else class="muted pad">
        찾을 수 없어요. <button class="link" @click="go({ at: 'topics' })">토픽 목록으로</button>
      </p>
    </main>

    <footer v-if="lastCmd" :class="['cmd', { bad: lastCmd.bad }]">
      <span class="muted">같은 일을 명령어로</span>
      <code>{{ lastCmd.cmd }}</code>
      <span>→ {{ lastCmd.out }}</span>
    </footer>
  </div>
</template>

<style scoped>
.kui {
  display: grid;
  grid-template-columns: 172px minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr) auto;
  height: 100%;
  min-height: 0;
  background: #fff;
  color: #111418;
  font-size: 13px;
}
.side {
  grid-row: 1 / 3;
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 12px 8px;
  background: #111418;
  color: #c9d6e1;
}
.brand {
  margin: 0 8px 10px;
  color: #fff;
  font-weight: 800;
  font-size: 15px;
}
.cluster {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0 8px 6px;
  color: #fff;
  font-weight: 700;
}
.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #8fcdf0;
}
.side button {
  padding: 7px 10px 7px 22px;
  border: 0;
  border-radius: 6px;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.side button:hover {
  background: #222830;
}
.side button.on {
  background: #8fcdf0;
  color: #111418;
  font-weight: 700;
}
.off {
  margin: auto 8px 0;
  font-size: 11px;
  color: #6f8597;
  line-height: 1.4;
}
.main {
  overflow: auto;
  min-height: 0;
}
.pad {
  padding: 16px 20px 24px;
}
h1 {
  margin: 0 0 12px;
  font-size: 20px;
}
h2 {
  margin: 12px 0 8px;
  font-size: 14px;
}
h3 {
  margin: 14px 0 6px;
  font-size: 12px;
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.crumb {
  margin: 0 0 6px;
  color: var(--muted);
  font-size: 12px;
}
.link {
  padding: 0;
  border: 0;
  background: none;
  color: #1d6fa5;
  font: inherit;
  cursor: pointer;
  text-decoration: underline;
}
.mono {
  font-family: var(--mono);
}
.strong {
  font-weight: 700;
}
.muted {
  color: var(--muted);
}
.small {
  font-size: 12px;
}
button,
select,
input,
textarea {
  font: inherit;
}
button {
  padding: 5px 11px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  color: #111418;
  cursor: pointer;
}
button:hover:not(:disabled) {
  border-color: #7cc4f0;
}
button:disabled {
  opacity: 0.4;
  cursor: default;
}
button:focus-visible,
input:focus-visible,
select:focus-visible,
textarea:focus-visible {
  outline: 2px solid #8fcdf0;
  outline-offset: 1px;
}
.primary {
  border-color: #111418;
  background: #111418;
  color: #fff;
  font-weight: 700;
}
.danger {
  border-color: #111418;
}
.danger:hover {
  background: #111418;
  color: #fff;
}
input,
select,
textarea {
  padding: 5px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  color: #111418;
}
.short {
  width: 76px;
}
.tools {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 10px;
}
.tools input:not([type]) {
  width: 220px;
}
.check {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}
.panel {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 10px 14px;
  margin: 0 0 14px;
  padding: 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #f3f9fd;
}
.panel label {
  display: grid;
  gap: 4px;
  font-size: 12px;
  color: #3b4652;
}
.panel .wide {
  flex-basis: 100%;
}
.panel textarea {
  width: 100%;
}
.panel .check {
  display: inline-flex;
}
.spacer {
  flex: 1;
}
.consumed {
  max-height: 160px;
  margin: 0;
  padding: 8px 10px;
  overflow: auto;
  border-radius: 6px;
  background: #111418;
  color: #c9d6e1;
  font-family: var(--mono);
  font-size: 12px;
  white-space: pre-wrap;
}
.parts {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 10px;
  margin: 0;
  padding: 4px 8px 6px;
  border: 1px solid var(--line);
  border-radius: 6px;
}
.parts legend {
  font-size: 11px;
  color: var(--muted);
}
.warn {
  margin: 0;
  font-size: 12px;
  font-weight: 600;
}
.stats {
  display: flex;
  flex-wrap: wrap;
  gap: 1px;
  margin: 0 0 14px;
  border: 1px solid var(--line);
  border-radius: 8px;
  overflow: hidden;
  background: var(--line);
}
.stats > div {
  flex: 1 1 120px;
  display: grid;
  gap: 2px;
  padding: 9px 12px;
  background: #fff;
}
.stats span {
  font-size: 11px;
  color: var(--muted);
}
.stats strong {
  font-size: 16px;
}
.tabs {
  display: flex;
  gap: 2px;
  margin: 8px 0 14px;
  border-bottom: 1px solid var(--line);
}
.tabs button {
  border: 0;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  padding: 7px 12px;
}
.tabs button[aria-selected='true'] {
  border-bottom-color: #111418;
  font-weight: 700;
}
.grid {
  width: 100%;
  border-collapse: collapse;
}
.grid th {
  padding: 7px 8px;
  border-bottom: 1px solid var(--line);
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
  text-align: left;
  white-space: nowrap;
}
.grid td {
  padding: 7px 8px;
  border-bottom: 1px solid #eef2f5;
  white-space: nowrap;
}
.grid .num {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.grid.click tbody tr,
tr.click {
  cursor: pointer;
}
.grid.click tbody tr:hover,
tr.click:hover {
  background: #f3f9fd;
}
.grid tr.custom td:first-child {
  font-weight: 700;
}
.grid tr.detail td {
  background: #f3f9fd;
}
.grid pre {
  margin: 0;
  font-family: var(--mono);
  font-size: 12px;
  white-space: pre-wrap;
}
.msgs {
  table-layout: fixed;
}
.msgs th:nth-child(1),
.msgs th:nth-child(2) {
  width: 64px;
}
.msgs th:nth-child(3) {
  width: 150px;
}
.msgs th:nth-child(4) {
  width: 70px;
}
.ellipsis {
  overflow: hidden;
  text-overflow: ellipsis;
}
.tag {
  margin-left: 4px;
  padding: 0 4px;
  border: 1px solid #111418;
  border-radius: 3px;
  font-size: 10px;
  font-family: inherit;
}
.state {
  display: inline-block;
  padding: 1px 7px;
  border-radius: 10px;
  font-size: 11px;
  font-weight: 700;
}
.state.ok {
  background: #8fcdf0;
  color: #111418;
}
.state.idle {
  background: #eef2f5;
  color: #3b4652;
}
.rep {
  display: inline-block;
  min-width: 18px;
  margin-right: 3px;
  padding: 0 4px;
  border: 1px solid var(--line);
  border-radius: 4px;
  text-align: center;
}
.rep.lead {
  background: #111418;
  border-color: #111418;
  color: #fff;
}
.barcell {
  width: 120px;
}
.bar {
  display: block;
  height: 8px;
  border-radius: 4px;
  background: #8fcdf0;
}
.hot {
  font-weight: 800;
  text-decoration: underline;
  text-decoration-color: #8fcdf0;
  text-decoration-thickness: 3px;
}
.inline {
  display: flex;
  gap: 6px;
}
.actions {
  text-align: right;
}
.actions button + button {
  margin-left: 4px;
}
.scroll {
  overflow-x: auto;
}
.split {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 230px;
  gap: 18px;
}
.sim {
  padding: 2px 0 0 16px;
  border-left: 1px solid var(--line);
}
.sim label {
  display: grid;
  gap: 4px;
  margin-top: 12px;
  font-size: 12px;
}
.sim .row strong {
  min-width: 20px;
  text-align: center;
  font-size: 16px;
}
.history {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
  font-size: 12px;
}
.history small {
  display: block;
  color: var(--muted);
}
.cmd {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 7px 14px;
  border-top: 1px solid var(--line);
  background: #111418;
  color: #c9d6e1;
  font-size: 12px;
  overflow: hidden;
  white-space: nowrap;
}
.cmd code {
  color: #8fcdf0;
  font-family: var(--mono);
  overflow: hidden;
  text-overflow: ellipsis;
}
.cmd.bad span:last-child {
  color: #fff;
  font-weight: 700;
}
</style>
