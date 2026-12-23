<script setup lang="ts">
import { computed, ref } from 'vue'
import { companyById } from '../../data/companies'
import type { CompanyId } from '../../data/companies'
import type { HardMission } from '../../data/hard'
import { rankById } from '../../data/ranks'
import { stackById } from '../../data/stacks'
import { staffLabel } from '../../data/staff'
import {
  activeHard,
  checkHard,
  companyBoard,
  earnedBadges,
  hardBoard,
  hardFolder,
  quitHard,
  restartHard,
  startHard,
  wearBadge,
} from '../../game/hard'
import type { HardState } from '../../game/hard'
import { masteryOf } from '../../game/mastery'
import { store } from '../../game/store'
import { won } from '../../game/wallet'
import { mainWorkspace } from '../../game/workspaces'
import RichText from '../RichText.vue'

/**
 * 하드 업무 board; with `company`, the jobs of the companies the player owns (8-11), which run the
 * same way (one at a time with the hard missions) but have no rank or mastery gate.
 */
const props = defineProps<{ company?: boolean }>()
const board = computed(() => (props.company ? companyBoard.value : hardBoard.value))

const open = ref<string | null>(store.hard.active)
const busy = ref(false)
const tried = ref(false)
const confirmQuit = ref(false)
/** Steps whose 막히면 tip is unfolded (company jobs only; they fold again on a new start). */
const tipsOpen = ref(new Set<number>())
const showTip = (i: number) => (tipsOpen.value = new Set(tipsOpen.value).add(i))

const cleared = computed(() => board.value.filter((r) => r.state === 'cleared').length)
const where = (m: HardMission) =>
  m.company ? (companyById[m.company as CompanyId]?.name ?? '인수 회사') : rankById[m.rank].name
/** Where a job without files is done: its folder would be empty, so name the tool. */
const places: Partial<Record<string, string>> = {
  sql: 'DB 클라이언트 · hard_ 표',
  mongo: 'mongosh hard · MongoDB',
  redis: 'redis-cli · hard: 키',
  kafka: 'kafka-topics.sh · hard- 토픽',
}
const placeOf = (m: HardMission) => places[m.stack] ?? `${stackById[m.stack].name} · 폴더 없음`
const doneSteps = computed(() => store.hard.done.filter(Boolean).length)

function stateText(m: HardMission, s: HardState): string {
  if (s === 'cleared') return '완료'
  if (s === 'active') return `진행 중 ${doneSteps.value}/${m.steps.length}`
  if (s === 'rank') return `${rankById[m.rank].name}부터`
  if (s === 'mastery') return `${stackById[m.stack].name} ${m.minMastery} 필요`
  if (s === 'busy') return '다른 업무 진행 중'
  if (s === 'company') return '인수하면 열려요'
  return '도전 가능'
}

function start(id: string) {
  if (startHard(mainWorkspace, id)) {
    open.value = id
    tried.value = false
    tipsOpen.value = new Set()
  }
}
async function check() {
  busy.value = true
  await checkHard(mainWorkspace)
  busy.value = false
  tried.value = true
}
function quit() {
  quitHard()
  confirmQuit.value = false
}
</script>

<template>
  <section class="card hard">
    <div class="head">
      <h2>{{ company ? '인수한 회사 업무' : '하드 업무' }}</h2>
      <span class="count">{{ cleared }}/{{ board.length }}</span>
      <span class="sub">{{
        company ? '회사마다 둘 · 하드 업무와 한 번에 하나' : '힌트 없음 · 기한 없음 · 언제든 다시'
      }}</span>
    </div>
    <ul>
      <li v-for="{ mission: m, state } in board" :key="m.id" :class="[state]">
        <button class="row" :aria-expanded="open === m.id" @click="open = open === m.id ? null : m.id">
          <span class="title">{{ m.title }}</span>
          <span class="meta">{{ where(m) }} · {{ stackById[m.stack].name }} · {{ won(m.prize) }}</span>
          <span class="state">{{ stateText(m, state) }}</span>
        </button>
        <div v-if="open === m.id" class="body">
          <p>{{ m.brief }}</p>
          <p class="where">
            <code v-if="m.files">cd {{ hardFolder(m) }}</code
            ><span v-else>{{ placeOf(m) }}</span> · {{ staffLabel(m.from) }} · 단계 {{ m.steps.length }}개 · 칭호 「{{
              m.badge
            }}」
          </p>
          <p v-if="state === 'mastery'" class="lock">
            지금 {{ stackById[m.stack].name }} 숙련도 {{ masteryOf(m.stack) }} · {{ m.minMastery }} 이상이면 열려요.
          </p>
          <ol v-if="state === 'active'" class="steps">
            <li v-for="(s, i) in m.steps" :key="i" :class="{ done: store.hard.done[i] }">
              <span class="check">{{ store.hard.done[i] ? '✓' : '' }}</span>
              <div class="step">
                {{ s.label }}
                <template v-if="s.tip && !store.hard.done[i]">
                  <p v-if="tipsOpen.has(i)" class="tip"><RichText :text="s.tip" /></p>
                  <button v-else class="tip-btn" @click="showTip(i)">막히면 보기</button>
                </template>
              </div>
            </li>
          </ol>
          <div class="actions">
            <button v-if="state === 'open'" class="solid-btn" @click="start(m.id)">도전하기</button>
            <template v-if="state === 'active' && activeHard">
              <p v-if="tried" class="why">아직 다음 단계 결과가 맞지 않아요.</p>
              <button class="solid-btn" :disabled="busy" @click="check">채점하기</button>
              <button class="ghost-btn" @click="restartHard(mainWorkspace)">처음부터 다시</button>
              <button v-if="!confirmQuit" class="ghost-btn" @click="confirmQuit = true">내려놓기</button>
              <button v-else class="ghost-btn" @click="quit">정말 내려놓기</button>
            </template>
          </div>
        </div>
      </li>
    </ul>
    <div v-if="!company && earnedBadges.length" class="badges">
      <span class="label">칭호</span>
      <button :aria-pressed="store.hard.badge === null" @click="wearBadge(null)">없음</button>
      <button v-for="b in earnedBadges" :key="b" :aria-pressed="store.hard.badge === b" @click="wearBadge(b)">
        {{ b }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.hard {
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
.count {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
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
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
  width: 100%;
  padding: 9px 2px;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.row:focus-visible {
  outline: 2px solid var(--sky-strong);
  outline-offset: 2px;
}
.title {
  flex: 1 0 100%;
  font-size: 14px;
  font-weight: 700;
}
.rank .title,
.mastery .title {
  color: var(--muted);
}
.meta {
  margin-right: auto;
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
.open .state {
  border-color: var(--text);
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
.rank .state,
.mastery .state,
.busy .state {
  color: var(--muted);
}
.body {
  padding: 0 2px 12px;
  font-size: 13px;
  line-height: 1.55;
}
.body p {
  margin: 0 0 6px;
}
.where,
.lock {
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
}
.step {
  flex: 1;
  min-width: 0;
}
.tip {
  margin: 4px 0 2px;
  padding: 6px 10px;
  border-radius: var(--radius-sm);
  background: var(--sky-soft);
  font-size: 12.5px;
  line-height: 1.55;
}
.tip-btn {
  display: block;
  margin-top: 2px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--sky-strong);
  font: inherit;
  font-size: 12px;
  font-weight: 700;
  cursor: pointer;
}
.steps li.done {
  color: var(--muted);
}
.check {
  display: inline-grid;
  flex: none;
  place-items: center;
  width: 16px;
  height: 16px;
  margin-top: 2px;
  border: 1.5px solid var(--text);
  border-radius: 4px;
  font-size: 11px;
  font-weight: 800;
}
.done .check {
  border-color: var(--sky-strong);
  background: var(--sky-strong);
  color: #fff;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
}
.actions .why {
  margin: 0 auto 0 0;
  font-weight: 700;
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
.badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding-top: 10px;
  border-top: 1px solid var(--line);
  font-size: 12px;
}
.badges .label {
  margin-right: 4px;
  color: var(--muted);
}
.badges button {
  padding: 3px 10px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: none;
  color: var(--text);
  font: inherit;
  cursor: pointer;
}
.badges button[aria-pressed='true'] {
  border-color: var(--sky-strong);
  background: var(--sky);
  font-weight: 700;
}
</style>
