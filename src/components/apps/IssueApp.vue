<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { PROJECT, STATUSES, STATUS_LABEL, commentTicket, moveTicket, readTracker } from '../../tickets/tracker'
import type { Ticket, TicketStatus, TrackerState } from '../../tickets/tracker'
import { mainWorkspace } from '../../game/workspaces'

/**
 * 이슈 트래커: the team's board (what Jira · Linear look like). Columns 할 일 → 진행 중 → 리뷰 → 완료,
 * a ticket per job, comments under each. Same engine and state file as the `ticket` command; the
 * terminal can change the board while the app is open, so it reads the file again every moment.
 */
const ws = mainWorkspace
const s = ref<TrackerState | null>(null)
const picked = ref<string | null>(null)
const draft = ref('')
const msg = ref<{ ok: boolean; text: string } | null>(null)

async function load() {
  s.value = await readTracker(ws.disk)
  if (!picked.value) picked.value = s.value.tickets.find((t) => t.status !== 'done')?.key ?? null
}
let timer: ReturnType<typeof setInterval> | null = null
onMounted(() => {
  void load()
  timer = setInterval(() => void load(), 1500)
})
onUnmounted(() => {
  if (timer) clearInterval(timer)
})

const column = (status: TicketStatus) => (s.value?.tickets ?? []).filter((t) => t.status === status).reverse()
const current = computed<Ticket | null>(() => s.value?.tickets.find((t) => t.key === picked.value) ?? null)

async function done(r: { ok: boolean; message: string }) {
  msg.value = { ok: r.ok, text: r.message }
  await load()
  await ws.afterChange()
}
const move = async (to: TicketStatus) => current.value && done(await moveTicket(ws.disk, current.value.key, to))
async function comment() {
  if (!current.value) return
  const r = await commentTicket(ws.disk, current.value.key, draft.value)
  if (r.ok) draft.value = ''
  await done(r)
}
const moves: { to: TicketStatus; label: string }[] = [
  { to: 'todo', label: '할 일로' },
  { to: 'doing', label: '진행 중으로' },
  { to: 'review', label: '리뷰로' },
]
const clock = (ms: number) => {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}
</script>

<template>
  <div class="ui">
    <section class="board">
      <header class="top">
        <strong>{{ PROJECT }} 보드</strong>
        <small v-if="s && !s.keyRule">주니어부터는 커밋 메시지에 티켓 키를 넣어요. 예) fix: {{ PROJECT }}-104 …</small>
        <small v-else-if="s">커밋 메시지에 티켓 키를 넣어요. 키가 없으면 PR 리뷰에서 코멘트가 달려요.</small>
      </header>
      <div class="cols">
        <div v-for="st in STATUSES" :key="st" class="col">
          <h4>
            {{ STATUS_LABEL[st] }} <span>{{ column(st).length }}</span>
          </h4>
          <button
            v-for="t in column(st)"
            :key="t.key"
            class="card"
            :class="{ on: t.key === picked }"
            @click="picked = t.key"
          >
            <span class="key">{{ t.key }}</span>
            <span class="title">{{ t.title }}</span>
            <span class="meta">{{ t.priority }} · {{ t.reporter }}</span>
          </button>
          <p v-if="!column(st).length" class="empty">없음</p>
        </div>
      </div>
    </section>

    <aside v-if="current" class="detail">
      <span class="key">{{ current.key }}</span>
      <h3>{{ current.title }}</h3>
      <dl>
        <dt>상태</dt>
        <dd>{{ STATUS_LABEL[current.status] }}</dd>
        <dt>우선순위</dt>
        <dd>{{ current.priority }}</dd>
        <dt>담당</dt>
        <dd>{{ current.assignee }}</dd>
        <dt>요청</dt>
        <dd>{{ current.reporter }}</dd>
        <dt>지나온 상태</dt>
        <dd>{{ current.history.map((h) => STATUS_LABEL[h.status]).join(' → ') }}</dd>
      </dl>
      <div v-if="current.status !== 'done'" class="moves">
        <button
          v-for="m in moves"
          :key="m.to"
          :disabled="current.status === m.to"
          :class="{ primary: m.to === 'review' }"
          @click="move(m.to)"
        >
          {{ m.label }}
        </button>
      </div>
      <p v-else class="state">팀장이 확인하고 완료로 옮겼어요.</p>
      <p v-if="msg" class="msg" :class="{ bad: !msg.ok }">{{ msg.text }}</p>

      <h4>댓글</h4>
      <ul class="comments">
        <li v-for="(c, i) in current.comments" :key="i">
          <b>{{ c.who }}</b> <small>{{ clock(c.at) }}</small>
          <p>{{ c.text }}</p>
        </li>
        <li v-if="!current.comments.length" class="empty">아직 댓글이 없어요.</li>
      </ul>
      <textarea v-model="draft" rows="3" placeholder="무엇을 했는지 한 줄" />
      <button class="primary" :disabled="!draft.trim()" @click="comment">댓글 달기</button>
      <p class="state">터미널: ticket move {{ current.key }} 리뷰 · ticket comment {{ current.key }} '…'</p>
    </aside>
    <aside v-else class="detail empty">티켓을 고르면 여기에 보여요.</aside>
  </div>
</template>

<style scoped>
.ui {
  display: flex;
  height: 100%;
  min-height: 0;
  background: #fff;
  font-size: 13px;
  color: #111418;
}
.board {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: #f3f9fd;
}
.top {
  display: flex;
  align-items: baseline;
  gap: 12px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--line);
  background: #fff;
}
.top small {
  color: var(--muted);
}
.cols {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  padding: 12px;
  overflow: auto;
}
.col {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
}
.col h4 {
  margin: 0 0 4px;
  font-size: 12px;
  color: var(--muted);
}
.col h4 span {
  margin-left: 4px;
  padding: 0 6px;
  border-radius: 8px;
  background: #e6f4fc;
  color: #111418;
}
.card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: #fff;
  text-align: left;
  font: inherit;
  cursor: pointer;
}
.card.on {
  border-color: #121417;
  box-shadow: 0 0 0 1px #121417;
}
.key {
  font-family: var(--mono, monospace);
  font-size: 11px;
  color: #1d6fa5;
}
.title {
  line-height: 1.4;
}
.meta,
.empty,
.state {
  color: var(--muted);
  font-size: 12px;
}
.detail {
  width: 300px;
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border-left: 1px solid var(--line);
  overflow: auto;
}
.detail.empty {
  justify-content: center;
  align-items: center;
}
h3 {
  margin: 0;
  font-size: 15px;
  line-height: 1.4;
}
h4 {
  margin: 6px 0 0;
  font-size: 12px;
}
dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 4px 12px;
  margin: 0;
}
dt {
  color: var(--muted);
}
dd {
  margin: 0;
}
.moves {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
button {
  font: inherit;
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  cursor: pointer;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
.primary {
  background: #121417;
  border-color: #121417;
  color: #8fcdf0;
}
.msg {
  margin: 0;
  font-size: 12px;
}
.msg.bad {
  color: #111418;
  font-weight: 600;
}
.comments {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.comments p {
  margin: 2px 0 0;
  line-height: 1.5;
}
.comments small {
  color: var(--muted);
}
textarea {
  font: inherit;
  padding: 6px 8px;
  border: 1px solid var(--line);
  border-radius: 6px;
  resize: vertical;
}
</style>
