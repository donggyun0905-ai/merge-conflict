<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { staffById } from '../../data/staff'
import { CARD_STATES } from '../../data/team/types'
import type { CardState } from '../../data/team/types'
import { activeTeam, cardsOf, reviewOf, teamPeople, teamStepIndex } from '../../game/team'
import { won } from '../../game/wallet'
import { store } from '../../game/store'
import { createShell } from '../../terminal/shell'
import { plainText } from '../../terminal/io'
import { mainWorkspace } from '../../game/workspaces'

/**
 * 팀 보드 (Jira-like): the running team project's cards in four columns. Every button runs the
 * same `board …` line the terminal would (so the steps are judged the same), and shows its output.
 */
let buffer = ''
const shell = createShell({ write: (t) => (buffer += t), clear: () => {} }, mainWorkspace)
const busy = ref(false)
const lastCommand = ref('')
const lastOutput = ref('')
const specOpen = ref(false)
const spec = ref('')

const p = activeTeam
const cards = computed(() => (p.value ? cardsOf(p.value) : []))
const column = (s: CardState) => cards.value.filter((c) => c.state === s)
const step = computed(() => (p.value && teamStepIndex.value !== null ? p.value.steps[teamStepIndex.value] : null))

async function run(line: string) {
  if (busy.value) return
  busy.value = true
  buffer = ''
  lastCommand.value = line
  try {
    await shell.run(line)
  } finally {
    lastOutput.value = plainText(buffer).trim()
    busy.value = false
  }
}

async function toggleSpec() {
  specOpen.value = !specOpen.value
  if (!specOpen.value || !p.value) return
  buffer = ''
  await shell.run('board spec')
  spec.value = plainText(buffer).trim()
}

const said = ref('')
async function speak() {
  const text = said.value.trim().replace(/["\\]/g, '')
  if (!text) return
  await run(`board standup "${text}"`)
  if (store.team.standup) said.value = ''
}

const newTitle = ref('')
async function addCard(kind: 'add' | 'bug') {
  const text = newTitle.value.trim().replace(/["\\]/g, '')
  if (!text) return
  await run(`board ${kind} "${text}"`)
  newTitle.value = ''
}

// PM: who may be picked for a card (everyone the cards are for; in a 창업 project, who is hired).
const team = computed(() => (!p.value ? [] : p.value.founder ? (store.team.hired ?? []) : teamPeople(p.value)))
const hired = (id: string) => (store.team.hired ?? []).includes(id)
const pick = reactive<Record<string, string>>({})

const owner = (c: { owner: string | null; mine: boolean }) =>
  c.mine ? '나' : c.owner ? (staffById[c.owner as keyof typeof staffById]?.name ?? c.owner) : '담당 없음'
</script>

<template>
  <div class="team-app">
    <p v-if="!p" class="empty">진행 중인 팀 프로젝트가 없어요. 포털의 팀 프로젝트 카드에서 시작해요.</p>
    <template v-else>
      <header>
        <b>{{ p.title }}</b>
        <span class="dim">~/team/{{ p.repo }}</span>
        <button class="ghost" @click="toggleSpec">{{ specOpen ? '요구사항 닫기' : '요구사항 보기' }}</button>
        <button class="ghost" :disabled="busy" @click="run('board standup')">스탠드업</button>
        <button class="ghost" :disabled="busy" @click="run('board')">새로 고침</button>
      </header>
      <pre v-if="specOpen" class="spec">{{ spec }}</pre>
      <p v-if="step" class="now"><b>지금 할 일</b> {{ step.label }}</p>
      <form class="standup" @submit.prevent="speak">
        <span v-if="store.team.standup" class="dim">스탠드업 · 나: {{ store.team.standup }}</span>
        <template v-else>
          <input v-model="said" placeholder="스탠드업 내 차례: 어제 … · 오늘 (카드 번호) … · 막힌 것 …" />
          <button class="ghost" :disabled="busy || !said.trim()">말하기</button>
        </template>
      </form>
      <form class="standup" @submit.prevent="addCard('add')">
        <input v-model="newTitle" placeholder="새 카드 제목 (스프린트 중 새 요청 · 버그)" />
        <button class="ghost" :disabled="busy || !newTitle.trim()">다음 스프린트로</button>
        <button type="button" class="ghost" :disabled="busy || !newTitle.trim()" @click="addCard('bug')">
          버그 카드
        </button>
      </form>

      <section v-if="p.founder" class="hire">
        <h3>
          채용 <small>창업 자금 {{ won(store.founder.fund) }}</small>
        </h3>
        <div v-for="c in p.founder.candidates" :key="c.id" class="who-row">
          <span>{{ staffById[c.id].name }} · {{ staffById[c.id].skills.join(' · ') }} · {{ won(c.cost) }}</span>
          <span v-if="hired(c.id)" class="dim">우리 팀</span>
          <button v-else class="ghost" :disabled="busy" @click="run(`board hire ${staffById[c.id].name}`)">채용</button>
        </div>
      </section>

      <div class="columns">
        <section v-for="s in CARD_STATES" :key="s.id" class="col">
          <h3>
            {{ s.name }} <small>{{ column(s.id).length }}</small>
          </h3>
          <article v-for="c in column(s.id)" :key="c.id" class="card" :class="{ mine: c.mine }">
            <div class="key">{{ c.id }} · {{ c.role }}</div>
            <div class="title">{{ c.title }}</div>
            <div class="who">{{ owner(c) }}</div>
            <code v-if="c.state !== 'todo'" class="branch">{{ c.branch }}</code>
            <div v-if="c.state === 'review' || c.state === 'done'" class="pr">PR #{{ c.pr }}</div>
            <p v-if="reviewOf(c.id)" class="review">
              <b>변경 요청</b> · {{ owner({ owner: reviewOf(c.id)!.from, mine: false }) }}<br />{{
                reviewOf(c.id)!.text
              }}
            </p>
            <div v-if="p.pm" class="acts">
              <template v-if="c.state === 'todo' || c.state === 'doing'">
                <select v-model="pick[c.id]" :disabled="busy">
                  <option value="">맡길 사람</option>
                  <option v-for="id in team" :key="id" :value="id">{{ owner({ owner: id, mine: false }) }}</option>
                </select>
                <button :disabled="busy || !pick[c.id]" @click="run(`board assign ${c.id} ${pick[c.id]}`)">
                  맡기기
                </button>
                <button :disabled="busy" @click="run(`board cut ${c.id}`)">이번 스프린트에서 빼기</button>
              </template>
              <template v-if="c.state === 'review'">
                <button :disabled="busy" @click="run(`board review ${c.id}`)">리뷰 보기</button>
                <button :disabled="busy" @click="run(`board approve ${c.id}`)">승인</button>
                <button :disabled="busy" @click="run(`board request ${c.id} &quot;테스트가 실패해요&quot;`)">
                  변경 요청
                </button>
              </template>
            </div>
            <div v-else class="acts">
              <button v-if="!c.owner && !c.mine" :disabled="busy" @click="run(`board take ${c.id}`)">
                내가 할게요
              </button>
              <button v-if="c.mine && c.state === 'doing'" :disabled="busy" @click="run(`board pr ${c.id}`)">
                PR 열기
              </button>
              <button v-if="c.mine && c.state === 'review'" :disabled="busy" @click="run(`board merge ${c.id}`)">
                머지
              </button>
            </div>
          </article>
        </section>
      </div>

      <div v-if="lastCommand" class="out">
        <code>$ {{ lastCommand }}</code>
        <pre>{{ lastOutput }}</pre>
      </div>
    </template>
  </div>
</template>

<style scoped>
.team-app {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
  padding: 12px;
  overflow: auto;
  font-size: 13px;
}
.empty {
  margin: auto;
  color: var(--muted);
}
header {
  display: flex;
  align-items: center;
  gap: 10px;
}
header b {
  font-size: 15px;
}
.dim {
  color: var(--muted);
  font-family: var(--mono);
  font-size: 12px;
}
.ghost {
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: none;
  color: var(--text);
  font: inherit;
  cursor: pointer;
}
.hire {
  display: grid;
  gap: 4px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 6px;
}
.hire h3 {
  margin: 0;
  font-size: 13px;
}
.hire small {
  font-weight: normal;
  color: var(--muted);
}
.who-row {
  display: flex;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  font-size: 12px;
}
.standup {
  display: flex;
  gap: 8px;
  align-items: center;
}
.standup input {
  flex: 1;
  padding: 5px 8px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: none;
  color: var(--text);
  font: inherit;
}
.review {
  margin: 6px 0 0;
  padding: 6px 8px;
  border-left: 3px solid var(--sky-strong);
  white-space: pre-wrap;
  font-size: 12px;
}
header .ghost:first-of-type {
  margin-left: auto;
}
.spec {
  max-height: 220px;
  margin: 0;
  padding: 10px;
  overflow: auto;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  font-family: var(--mono);
  font-size: 12px;
  white-space: pre-wrap;
}
.now {
  margin: 0;
  padding: 6px 10px;
  border-radius: var(--radius-sm);
  background: var(--sky-soft);
}
.columns {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}
.col {
  min-height: 160px;
  padding: 8px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}
.col h3 {
  margin: 0 0 8px;
  font-size: 12px;
}
.col h3 small {
  color: var(--muted);
}
.card {
  margin-bottom: 8px;
  padding: 8px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
}
.card.mine {
  border-color: var(--sky-strong);
}
.key,
.who,
.pr {
  color: var(--muted);
  font-size: 11.5px;
}
.title {
  margin: 2px 0;
  font-weight: 700;
}
.branch {
  display: block;
  margin-top: 4px;
  font-family: var(--mono);
  font-size: 11px;
  word-break: break-all;
}
.acts {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}
.acts button {
  padding: 3px 9px;
  border: 1px solid var(--text);
  border-radius: 7px;
  background: var(--text);
  color: var(--surface);
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.acts select {
  padding: 3px 6px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: none;
  color: var(--text);
  font: inherit;
  font-size: 12px;
}
.acts button:disabled {
  opacity: 0.5;
}
.out {
  padding: 8px 10px;
  border-radius: var(--radius-sm);
  background: #111418;
  color: #e4f2fb;
}
.out code {
  font-family: var(--mono);
  font-size: 12px;
}
.out pre {
  margin: 4px 0 0;
  font-family: var(--mono);
  font-size: 12px;
  white-space: pre-wrap;
}
</style>
