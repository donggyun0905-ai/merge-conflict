<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { mainWorkspace } from '../../game/workspaces'
import { lagHistory, messageAt, readCluster, recordLag } from '../../game/kafkaView'
import type { ClusterView } from '../../game/kafkaView'

/** How far ahead of the committed offset to look for a broken message (one consumer batch). */
const BATCH_SCAN = 200

const props = withDefaults(defineProps<{ active?: boolean }>(), { active: true })

const cluster = ref<ClusterView | null>(null)
const refreshedAt = ref('')
/** 'group' for the consumer group, 'log' for the outbox's published events. */
const view = ref<'group' | 'log'>('group')
const partition = ref(0)

async function refresh() {
  const next = await readCluster(mainWorkspace.disk)
  cluster.value = next
  const group = next.groups[0]
  if (group) recordLag(group.totalLag)
  if (!group && next.logs.length) view.value = 'log'
  refreshedAt.value = new Date().toLocaleTimeString('ko-KR', { hour12: false })
}

// The files change whenever a Python script runs: look again every moment while the window is up.
let timer: ReturnType<typeof setInterval> | undefined
watch(
  () => props.active,
  (on) => {
    clearInterval(timer)
    if (!on) return
    void refresh()
    timer = setInterval(() => void refresh(), 1500)
  },
  { immediate: true },
)
onBeforeUnmount(() => clearInterval(timer))

const group = computed(() => cluster.value?.groups[0] ?? null)
const log = computed(() => cluster.value?.logs[0] ?? null)
const empty = computed(() => !!cluster.value && !group.value && !log.value)
const maxLag = computed(() => Math.max(1, ...(group.value?.partitions.map((p) => p.lag) ?? [0])))
const dlqIds = computed(() => new Set(group.value?.dlq.map((m) => m.id) ?? []))

/** Falling behind, keeping up or idle. */
const pace = computed(() => {
  const g = group.value
  if (!g) return null
  if (g.capacity === 0) return { tone: 'bad', text: '읽는 컨슈머가 없어요' }
  if (g.capacity < g.incoming) return { tone: 'bad', text: '들어오는 속도를 못 따라가요' }
  if (g.totalLag === 0) return { tone: 'ok', text: '모두 따라잡았어요' }
  return { tone: 'ok', text: '따라잡는 중이에요' }
})

/** Look at messages around this offset instead of the committed one. */
const focus = ref<number | null>(null)
watch(partition, () => (focus.value = null))

/** A message nobody can read, waiting ahead on the chosen partition (one batch away at most). */
const broken = computed(() => {
  const p = group.value?.partitions[partition.value]
  if (!p) return null
  for (let o = p.committed; o < Math.min(p.end, p.committed + BATCH_SCAN); o++) {
    const m = messageAt(p.partition, o)
    if (m.text === null && !dlqIds.value.has(m.id)) return m
  }
  return null
})

/** A few messages around where the group stands on the chosen partition. */
const messages = computed(() => {
  const p = group.value?.partitions[partition.value]
  if (!p) return []
  const at = focus.value ?? p.committed
  const from = Math.max(0, at - 3)
  const to = Math.min(p.end, at + 6)
  return Array.from({ length: Math.max(0, to - from) }, (_, i) => {
    const m = messageAt(p.partition, from + i)
    const status: 'done' | 'waiting' | 'dlq' = dlqIds.value.has(m.id)
      ? 'dlq'
      : m.offset < p.committed
        ? 'done'
        : 'waiting'
    return { ...m, status, next: m.offset === p.committed }
  })
})
const statusName = { done: '처리됨', waiting: '대기', dlq: 'DLQ' } as const

/** The lag history as an SVG line. */
const spark = computed(() => {
  const pts = lagHistory
  if (pts.length < 2) return null
  const max = Math.max(1, ...pts)
  const w = 240
  const h = 44
  const step = w / (pts.length - 1)
  return {
    w,
    h,
    d: pts
      .map((v, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)} ${(h - 4 - (v / max) * (h - 8)).toFixed(1)}`)
      .join(' '),
  }
})

const brokerName = { up: '정상', down: '연결 안 됨' } as const
const recentEvents = computed(() => (log.value?.events ?? []).slice(-12).reverse())
</script>

<template>
  <div class="console">
    <header class="top">
      <div>
        <p class="eyebrow">engram-kafka 클러스터</p>
        <h1>이벤트 콘솔</h1>
      </div>
      <div class="meta">
        <span v-if="cluster?.broker" :class="['pill', cluster.broker === 'up' ? 'ok' : 'bad']">
          브로커 {{ brokerName[cluster.broker] }}
        </span>
        <span class="muted">새로 고침 {{ refreshedAt || '…' }}</span>
      </div>
    </header>

    <div v-if="empty" class="empty">
      <strong>아직 볼 수 있는 토픽이 없어요</strong>
      <p>Engram 업무를 받으면 홈 폴더의 Kafka 시뮬레이션이 여기에 나타나요.</p>
    </div>

    <div v-else-if="cluster" class="layout">
      <nav class="side" aria-label="토픽">
        <p class="section">컨슈머 그룹</p>
        <button v-if="group" :class="{ on: view === 'group' }" @click="view = 'group'">
          <span class="name">{{ group.group }}</span>
          <small>{{ group.topic }}</small>
          <span :class="['badge', group.totalLag ? 'bad' : 'ok']">Lag {{ group.totalLag }}</span>
        </button>
        <p v-else class="none">없음</p>
        <p class="section">토픽 로그</p>
        <button v-if="log" :class="{ on: view === 'log' }" @click="view = 'log'">
          <span class="name">{{ log.topic }}</span>
          <small>Engram 수집 · relay 발행</small>
          <span class="badge">{{ log.events.length }}건</span>
        </button>
        <p v-else class="none">없음</p>
      </nav>

      <main v-if="view === 'group' && group" class="main">
        <div class="tiles">
          <div class="tile">
            <span>총 Lag</span>
            <strong :class="group.totalLag ? 'bad' : 'ok'">{{ group.totalLag.toLocaleString() }}</strong>
            <svg v-if="spark" :viewBox="`0 0 ${spark.w} ${spark.h}`" class="spark" aria-label="Lag 추이">
              <path :d="spark.d" />
            </svg>
          </div>
          <div class="tile">
            <span>컨슈머</span>
            <strong>{{ group.consumers }}개</strong>
            <small v-if="group.idle" class="bad">{{ group.idle }}개는 맡은 파티션이 없어 놀아요</small>
            <small v-else>파티션 {{ group.partitions.length }}개</small>
          </div>
          <div class="tile">
            <span>10분 동안</span>
            <strong>{{ group.incoming }} 유입 · {{ group.capacity }} 처리</strong>
            <small v-if="pace" :class="pace.tone">{{ pace.text }}</small>
          </div>
          <div class="tile">
            <span>DLQ (격리)</span>
            <strong>{{ group.dlq.length }}건</strong>
            <small>{{ group.dlq.length ? '사람이 봐야 해요' : '깨진 메시지 없음' }}</small>
          </div>
        </div>

        <table class="parts">
          <thead>
            <tr>
              <th>파티션</th>
              <th>컨슈머</th>
              <th class="num">커밋 위치</th>
              <th class="num">끝 위치</th>
              <th>Lag</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="p in group.partitions"
              :key="p.partition"
              :class="{ on: partition === p.partition }"
              @click="partition = p.partition"
            >
              <td>p{{ p.partition }}</td>
              <td>
                <span v-if="p.consumer !== null" class="chip">C{{ p.consumer + 1 }}</span>
                <span v-else class="muted">없음</span>
              </td>
              <td class="num">{{ p.committed }}</td>
              <td class="num">{{ p.end }}</td>
              <td class="lag">
                <span class="bar"><span :style="{ width: `${(p.lag / maxLag) * 100}%` }" /></span>
                <b :class="p.lag ? 'bad' : 'ok'">{{ p.lag }}</b>
              </td>
            </tr>
          </tbody>
        </table>

        <section class="msgs">
          <h2>
            p{{ partition }} 메시지 <small>{{ focus === null ? '커밋 위치 앞뒤' : `오프셋 ${focus} 앞뒤` }}</small>
            <button v-if="focus !== null" class="link" @click="focus = null">커밋 위치로</button>
          </h2>
          <p v-if="broken" class="alert">
            <b>읽을 수 없는 메시지</b> <code>{{ broken.id }}</code> (오프셋 {{ broken.offset }}): text 가 없어요.
            컨슈머가 여기서 죽으면 이 파티션은 앞으로 가지 못해요.
            <button class="link" @click="focus = broken.offset">보기</button>
          </p>
          <p v-if="!messages.length" class="muted">메시지가 없어요</p>
          <ul v-else>
            <li v-for="m in messages" :key="m.id" :class="[m.status, { next: m.next }]">
              <span class="off">{{ m.offset }}</span>
              <span :class="['st', m.status]">{{ statusName[m.status] }}</span>
              <code>{{ m.id }}</code>
              <span class="ch">{{ m.channel }}</span>
              <span class="tx">{{ m.text ?? '(text 없음)' }}</span>
              <span v-if="m.next" class="here">다음에 읽을 곳</span>
            </li>
          </ul>
        </section>

        <section v-if="group.dlq.length" class="msgs">
          <h2>DLQ</h2>
          <ul>
            <li v-for="m in group.dlq" :key="m.id" class="dlq">
              <code>{{ m.id }}</code><span class="tx">{{ m.reason }}</span>
            </li>
          </ul>
        </section>
      </main>

      <main v-else-if="log" class="main">
        <div class="tiles">
          <div class="tile">
            <span>발행된 이벤트</span>
            <strong>{{ log.events.length }}건</strong>
          </div>
          <div v-if="log.unsent !== null" class="tile">
            <span>outbox 미발행</span>
            <strong :class="log.unsent ? 'bad' : 'ok'">{{ log.unsent }}건</strong>
            <small>전체 {{ log.outbox }}행 · relay.py 가 보내요</small>
          </div>
          <div v-if="cluster.broker" class="tile">
            <span>브로커</span>
            <strong :class="cluster.broker === 'up' ? 'ok' : 'bad'">{{ brokerName[cluster.broker] }}</strong>
            <small>{{ cluster.broker === 'up' ? '발행할 수 있어요' : '발행이 실패해요' }}</small>
          </div>
        </div>
        <section class="msgs">
          <h2>최근 이벤트 <small>새것부터</small></h2>
          <p v-if="!recentEvents.length" class="muted">아직 발행된 이벤트가 없어요</p>
          <ul v-else>
            <li v-for="(e, i) in recentEvents" :key="i">
              <span class="off">{{ log.events.length - 1 - i }}</span>
              <code>{{ e.id }}</code>
              <span class="ch">{{ e.channel }}</span>
            </li>
          </ul>
        </section>
      </main>
    </div>
  </div>
</template>

<style scoped>
.console {
  display: flex;
  flex-direction: column;
  height: 100%;
  background: #f7fafc;
  color: #121417;
  font-size: 13px;
}
.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: #121417;
  color: #fff;
}
.eyebrow {
  margin: 0;
  font-size: 11px;
  color: #8fcdf0;
}
h1 {
  margin: 2px 0 0;
  font-size: 17px;
}
.meta {
  display: flex;
  align-items: center;
  gap: 10px;
}
.pill {
  padding: 3px 10px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
}
.pill.ok {
  background: #8fcdf0;
  color: #121417;
}
.pill.bad {
  background: #e06c5b;
  color: #fff;
}
.top .muted {
  color: rgba(255, 255, 255, 0.6);
  font-size: 12px;
}
.empty {
  margin: auto;
  text-align: center;
  color: var(--muted);
}
.empty strong {
  color: #121417;
  font-size: 15px;
}
.layout {
  flex: 1;
  display: grid;
  grid-template-columns: 210px 1fr;
  min-height: 0;
}
.side {
  padding: 10px;
  border-right: 1px solid var(--line);
  background: #fff;
}
.section {
  margin: 8px 4px 6px;
  font-size: 11px;
  font-weight: 700;
  color: var(--muted);
}
.side button {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 2px 6px;
  width: 100%;
  padding: 8px 10px;
  border: 0;
  border-radius: var(--radius-sm);
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.side button.on,
.side button:hover {
  background: var(--sky-soft);
}
.side .name {
  font-weight: 700;
}
.side small {
  grid-column: 1;
  color: var(--muted);
  font-size: 11px;
}
.badge {
  grid-row: 1 / span 2;
  grid-column: 2;
  align-self: center;
  padding: 2px 8px;
  border-radius: 999px;
  background: #eef2f5;
  font-size: 11px;
  font-weight: 700;
  white-space: nowrap;
}
.badge.bad {
  background: #fde4df;
  color: #b23b2a;
}
.badge.ok {
  background: #dff1fb;
  color: #1d6fa5;
}
.none {
  margin: 0 6px;
  color: var(--faint);
  font-size: 12px;
}
.main {
  padding: 14px 16px;
  overflow-y: auto;
}
.tiles {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 10px;
}
.tile {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: #fff;
}
.tile > span {
  font-size: 11px;
  color: var(--muted);
}
.tile strong {
  font-size: 18px;
}
.tile small {
  font-size: 11px;
  color: var(--muted);
}
.spark {
  width: 100%;
  height: 32px;
}
.spark path {
  fill: none;
  stroke: #2f8fd0;
  stroke-width: 2;
  stroke-linejoin: round;
}
.ok {
  color: #1d6fa5;
}
.bad {
  color: #c0392b;
}
.tile small.ok {
  color: #1d6fa5;
}
.tile small.bad {
  color: #c0392b;
}
.parts {
  width: 100%;
  margin-top: 14px;
  border-collapse: collapse;
  background: #fff;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
}
.parts th {
  padding: 7px 10px;
  border-bottom: 1px solid var(--line);
  font-size: 11px;
  font-weight: 600;
  color: var(--muted);
  text-align: left;
}
.parts td {
  padding: 7px 10px;
  border-bottom: 1px solid #f0f3f6;
  font-family: var(--mono);
}
.parts tbody tr {
  cursor: pointer;
}
.parts tbody tr:hover,
.parts tbody tr.on {
  background: var(--sky-soft);
}
.num {
  text-align: right;
}
.chip {
  padding: 1px 7px;
  border-radius: 6px;
  background: #121417;
  color: #8fcdf0;
  font-size: 11px;
}
.muted {
  color: var(--faint);
}
.lag {
  display: flex;
  align-items: center;
  gap: 8px;
}
.bar {
  flex: 1;
  height: 8px;
  border-radius: 4px;
  background: #eef2f5;
  overflow: hidden;
}
.bar span {
  display: block;
  height: 100%;
  background: #e06c5b;
  transition: width 0.4s ease;
}
.lag b {
  min-width: 36px;
  text-align: right;
}
.msgs {
  margin-top: 16px;
}
.msgs h2 {
  margin: 0 0 6px;
  font-size: 13px;
}
.msgs h2 small {
  margin-left: 6px;
  font-weight: 400;
  color: var(--muted);
}
.msgs ul {
  margin: 0;
  padding: 0;
  list-style: none;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: #fff;
}
.msgs li {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 10px;
  border-bottom: 1px solid #f0f3f6;
}
.msgs li:last-child {
  border-bottom: 0;
}
.msgs li.next {
  box-shadow: inset 3px 0 0 #2f8fd0;
}
.msgs li.dlq {
  background: #fff5f3;
}
.off {
  min-width: 34px;
  font-family: var(--mono);
  color: var(--muted);
  text-align: right;
}
.st {
  padding: 1px 7px;
  border-radius: 6px;
  font-size: 11px;
  font-weight: 700;
}
.st.done {
  background: #dff1fb;
  color: #1d6fa5;
}
.st.waiting {
  background: #eef2f5;
  color: var(--muted);
}
.st.dlq {
  background: #fde4df;
  color: #b23b2a;
}
code {
  font-family: var(--mono);
  font-size: 12px;
}
.ch {
  color: var(--muted);
  font-size: 12px;
}
.tx {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.alert {
  margin: 0 0 8px;
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: #fff5f3;
  color: #8a2d20;
  line-height: 1.5;
}
.link {
  margin-left: 6px;
  padding: 0;
  border: 0;
  background: none;
  color: #2f8fd0;
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.here {
  font-size: 11px;
  font-weight: 700;
  color: #2f8fd0;
}
</style>
