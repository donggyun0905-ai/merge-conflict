<script setup lang="ts">
import { computed, ref } from 'vue'
import { rankById } from '../../data/ranks'
import { staffLabel } from '../../data/staff'
import type { TeamProject } from '../../data/team'
import { openApp } from '../../os/windows'
import { store } from '../../game/store'
import {
  activeTeam,
  checkTeam,
  finishDemo,
  quitTeam,
  restartTeam,
  startTeam,
  teamBoard,
  teamFolder,
  teamStepIndex,
} from '../../game/team'
import type { TeamState } from '../../game/team'
import { won } from '../../game/wallet'
import { mainWorkspace } from '../../game/workspaces'
import { onFounder } from '../../game/founder'

/** 팀 프로젝트 on the portal: start one, follow its steps (terminal and app hints), and the demo. */
const open = ref<string | null>(store.team.active)
const busy = ref(false)
const tried = ref(false)
const confirmQuit = ref(false)

// On the 창업 루트 only the 창업 projects show; in the company only the company ones.
const listed = computed(() => teamBoard.value.filter((x) => x.state !== 'founder' && x.state !== 'company'))
const founderView = computed(() => onFounder())

const doneSteps = computed(() => store.team.done.filter(Boolean).length)
const folder = (p: TeamProject) => teamFolder(p).replace('/home/intern', '~')

function stateText(p: TeamProject, s: TeamState): string {
  if (s === 'cleared') return '완료'
  if (s === 'active') return `진행 중 ${doneSteps.value}/${stepsOf(p).length}`
  if (s === 'rank') return `${rankById[p.rank].name}부터`
  if (s === 'busy') return '다른 프로젝트 진행 중'
  if (s === 'founder') return '창업 중에는 없음'
  if (s === 'company') return '창업하면 열려요'
  return '시작 가능'
}

/** The role picked before starting (projects with roles). */
const role = ref<string | null>(null)
/** Steps whose folded hints are open (projects that are not the 교육 프로젝트). */
const hintsOpen = ref(new Set<number>())
const showHint = (i: number) => (hintsOpen.value = new Set(hintsOpen.value).add(i))
const hintsShown = (p: TeamProject, i: number) => p.edu !== false || hintsOpen.value.has(i)
/** The steps as played: the active project carries the picked role's steps. */
const stepsOf = (p: TeamProject) => (activeTeam.value?.id === p.id ? activeTeam.value.steps : p.steps)

function start(id: string) {
  if (startTeam(mainWorkspace, id, role.value)) {
    hintsOpen.value = new Set()
    open.value = id
    tried.value = false
    answers.value = []
    result.value = null
  }
}
async function check() {
  busy.value = true
  await checkTeam(mainWorkspace)
  busy.value = false
  tried.value = true
}
function quit() {
  quitTeam()
  confirmQuit.value = false
}

// ── demo ──
const demoOpen = ref(false)
const answers = ref<number[]>([])
const result = ref<number | null>(null)
const atDemo = computed(() => activeTeam.value && teamStepIndex.value === activeTeam.value.steps.length - 1)
const allAnswered = computed(() => !!activeTeam.value && answers.value.length === activeTeam.value.demo.length)
function pick(qi: number, oi: number) {
  if (result.value !== null) return
  const next = [...answers.value]
  next[qi] = oi
  answers.value = next
}
async function submitDemo() {
  const p = activeTeam.value
  if (!p) return
  const shown = answers.value.slice()
  result.value = p.demo.filter((q, i) => shown[i] === q.answer).length
  await finishDemo(mainWorkspace, shown)
}
</script>

<template>
  <section class="card team">
    <div class="head">
      <h2>팀 프로젝트</h2>
      <span v-if="founderView" class="sub">창업 자금으로 팀을 꾸려서 · 투자 심사역에게 보여 줘요</span>
      <span v-else class="sub">대표님이 맡긴 일을 팀이 나눠서 · 이번 주 순번 업무는 쉼</span>
    </div>
    <ul>
      <li v-for="{ project: p, state } in listed" :key="p.id" :class="[state]">
        <button class="row" :aria-expanded="open === p.id" @click="open = open === p.id ? null : p.id">
          <span class="title">{{ p.title }}</span>
          <span class="meta">{{ rankById[p.rank].name }}부터 · 팀 {{ p.cards.length }}명 · {{ won(p.prize) }}</span>
          <span class="state">{{ stateText(p, state) }}</span>
        </button>
        <div v-if="open === p.id" class="body">
          <p>{{ p.brief }}</p>
          <p class="where">
            <code>cd {{ folder(p) }}</code> · <code>board</code> · {{ staffLabel(p.from) }} · 단계
            {{ stepsOf(p).length }}개{{ p.edu === false ? ' · 힌트는 접혀 있어요' : ' · 교육 프로젝트' }}
          </p>
          <ol v-if="state === 'active'" class="steps">
            <li v-for="(s, i) in stepsOf(p)" :key="i" :class="{ done: store.team.done[i], now: teamStepIndex === i }">
              <span class="check">{{ store.team.done[i] ? '✓' : i + 1 }}</span>
              <div class="step">
                {{ s.label }}
                <template v-if="teamStepIndex === i">
                  <template v-if="hintsShown(p, i)">
                    <p class="hint"><b>터미널</b> {{ s.hint }}</p>
                    <p class="hint"><b>앱</b> {{ s.gui }}</p>
                  </template>
                  <button v-else class="hint-btn" @click="showHint(i)">막히면 힌트 보기</button>
                </template>
              </div>
            </li>
          </ol>

          <div v-if="state === 'active' && atDemo" class="demo">
            <button v-if="!demoOpen" class="solid-btn" @click="demoOpen = true">데모 시작</button>
            <template v-else>
              <div v-for="(q, qi) in p.demo" :key="qi" class="q">
                <p class="qtext">대표님: {{ q.q }}</p>
                <button
                  v-for="(o, oi) in q.options"
                  :key="oi"
                  class="opt"
                  :aria-pressed="answers[qi] === oi"
                  :disabled="result !== null"
                  @click="pick(qi, oi)"
                >
                  {{ o }}
                </button>
                <p v-if="result !== null" class="why">
                  {{ answers[qi] === q.answer ? '맞아요.' : '아쉬워요.' }} {{ q.why }}
                </p>
              </div>
              <button v-if="result === null" class="solid-btn" :disabled="!allAnswered" @click="submitDemo">
                발표 마치기
              </button>
            </template>
          </div>
          <p v-if="result !== null && state === 'cleared'" class="why">데모 {{ result }}/{{ p.demo.length }}</p>

          <div v-if="state === 'open' && p.roles" class="roles">
            <span class="label">내 역할</span>
            <button
              v-for="r in p.roles"
              :key="r.card"
              class="opt role"
              :aria-pressed="role === r.card"
              @click="role = r.card"
            >
              {{ r.name }} <small>{{ r.card }}</small>
            </button>
          </div>
          <div class="actions">
            <button
              v-if="state === 'open'"
              class="solid-btn"
              :disabled="!!p.roles && !p.roles.some((r) => r.card === role)"
              @click="start(p.id)"
            >
              {{ p.roles && !role ? '역할을 고르세요' : '시작하기' }}
            </button>
            <template v-if="state === 'active'">
              <button class="ghost-btn" @click="openApp('team')">팀 보드 열기</button>
              <p v-if="tried" class="why">아직 지금 단계 결과가 맞지 않아요. 힌트를 다시 봐요.</p>
              <button class="ghost-btn" :disabled="busy" @click="check">확인하기</button>
              <button class="ghost-btn" @click="restartTeam(mainWorkspace)">처음부터 다시</button>
              <button v-if="!confirmQuit" class="ghost-btn" @click="confirmQuit = true">내려놓기</button>
              <button v-else class="ghost-btn" @click="quit">정말 내려놓기</button>
            </template>
          </div>
        </div>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.team {
  margin-bottom: 14px;
  padding: 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
}
.head {
  display: flex;
  align-items: baseline;
  gap: 10px;
}
.head h2 {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
}
.sub {
  margin-left: auto;
  color: var(--muted);
  font-size: 12px;
}
ul {
  margin: 10px 0 0;
  padding: 0;
  list-style: none;
}
ul > li {
  border-top: 1px solid var(--line);
}
.row {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 9px 2px;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.title {
  font-size: 14px;
  font-weight: 700;
}
.rank .title {
  color: var(--muted);
}
.meta {
  margin-left: auto;
  color: var(--muted);
  font-size: 12px;
  white-space: nowrap;
}
.state {
  flex: none;
  min-width: 92px;
  padding: 2px 9px;
  border: 1px solid var(--line);
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  text-align: center;
}
.active .state {
  border-color: var(--sky-strong);
  background: var(--sky);
}
.cleared .state {
  border-color: var(--text);
  background: var(--text);
  color: var(--surface);
}
.body {
  padding: 0 2px 12px;
  font-size: 13px;
  line-height: 1.55;
}
.body p {
  margin: 0 0 6px;
}
.where {
  color: var(--muted);
}
code {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--surface-2);
  color: var(--text);
  font-family: var(--mono);
  font-size: 12px;
}
.steps {
  margin: 8px 0;
  padding: 0;
  list-style: none;
}
.steps li {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 3px 0;
  color: var(--muted);
}
.steps li.now {
  color: var(--text);
  font-weight: 600;
}
.steps li.done {
  color: var(--text);
}
.check {
  flex: none;
  width: 18px;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.step {
  flex: 1;
  min-width: 0;
}
.hint {
  margin: 4px 0 2px;
  padding: 6px 10px;
  border-radius: var(--radius-sm);
  background: var(--sky-soft);
  font-size: 12.5px;
  font-weight: 400;
}
.hint-btn {
  display: block;
  margin-top: 4px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--sky-strong);
  font: inherit;
  font-size: 12.5px;
  font-weight: 400;
  text-decoration: underline;
  cursor: pointer;
}
.roles {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  margin: 8px 0;
}
.roles .label {
  color: var(--muted);
  font-size: 12px;
}
.opt.role {
  display: inline-block;
  width: auto;
  margin: 0;
}
.demo {
  margin: 10px 0;
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
}
.q {
  margin-bottom: 10px;
}
.qtext {
  font-weight: 700;
}
.opt {
  display: block;
  width: 100%;
  margin: 4px 0;
  padding: 6px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.opt[aria-pressed='true'] {
  border-color: var(--sky-strong);
  background: var(--sky);
}
.why {
  color: var(--muted);
  font-size: 12.5px;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 8px;
}
.solid-btn,
.ghost-btn {
  padding: 6px 12px;
  border: 1px solid var(--text);
  border-radius: 8px;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.solid-btn {
  background: var(--text);
  color: var(--surface);
}
.ghost-btn {
  background: none;
  color: var(--text);
}
.solid-btn:disabled {
  opacity: 0.5;
}
</style>
