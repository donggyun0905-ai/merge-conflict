<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { SCORE, reachRanks } from '../../cloud/score'
import { rankById } from '../../data/ranks'
import type { RankId } from '../../data/ranks'
import { stacks } from '../../data/stacks'
import { titleById } from '../../data/titles'
import type { StackId } from '../../data/stacks'
import { cloud, formatCode, joinBoard, leaveBoard, loadFrom, refreshTop, setAuto, upload } from '../../game/cloud'
import type { BoardId, BoardRow } from '../../game/cloud'
import { store } from '../../game/store'

/** Back the game up to the cloud, carry it to another device, and see the ranking. */
const tab = ref<'save' | 'rank'>('save')
const showCode = ref(false)
const typed = ref('')
// The ranking name starts as the player's own name for this slot.
const name = ref(cloud.name ?? store.profile.name ?? '')
const confirmLoad = ref(false)
const copied = ref(false)

const when = (at: number | null) =>
  at ? new Date(at * 1000).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'short' }) : ''

async function copy() {
  if (!cloud.code) return
  await navigator.clipboard?.writeText(formatCode(cloud.code)).catch(() => {})
  copied.value = true
  setTimeout(() => (copied.value = false), 1600)
}

async function load() {
  if (!confirmLoad.value) {
    confirmLoad.value = true
    return
  }
  confirmLoad.value = false
  await loadFrom(typed.value)
}

// ── Boards ──
type Kind = 'total' | 'speed' | 'craft' | 'stack' | 'streak'
const kinds: { id: Kind; name: string }[] = [
  { id: 'total', name: '종합' },
  { id: 'speed', name: '속도' },
  { id: 'craft', name: '장인' },
  { id: 'stack', name: '스택별' },
  { id: 'streak', name: '꾸준함' },
]
const kind = computed<Kind>(() => cloud.board.split(':')[0] as Kind)
const speedRank = ref<RankId>('junior')
const stackId = ref<StackId>('linux')
function boardOf(k: Kind): BoardId {
  if (k === 'speed') return `speed:${speedRank.value}`
  if (k === 'stack') return `stack:${stackId.value}`
  return k
}
const show = (k: Kind) => void refreshTop(boardOf(k))

const about: Record<Kind, string> = {
  total: `커리어 점수 = 직급(인턴 0 … CTO ${SCORE.rank[5]}) + 숙련도 합 × ${SCORE.mastery} + 별 × ${SCORE.star} + 하드 업무 × ${SCORE.hard} + 해결한 장애 × ${SCORE.incident} + 엔딩 ${SCORE.ending}. 근무일과 돈은 넣지 않아요.`,
  speed: '그 직급에 오른 근무일이 빠를수록 위예요.',
  craft: '하드 업무를 많이 깬 순, 같으면 별이 많은 순이에요.',
  stack: '그 스택 숙련도(0~100)가 높은 순이에요.',
  streak: '오늘의 문제를 하루도 빠짐없이 푼 최고 연속 일수예요.',
}
const valueHead = computed(
  () => ({ total: '커리어 점수', speed: '도달', craft: '하드 · 별', stack: '숙련도', streak: '최고 연속' })[kind.value],
)
function valueText(r: BoardRow): string {
  if (kind.value === 'speed') return `Day ${r.value}`
  if (kind.value === 'craft') return `${r.hard} · ${r.stars}`
  if (kind.value === 'streak') return `${r.value}일`
  return r.value.toLocaleString('ko-KR')
}
/** The words of the title worn (8-8); ids this build does not know show nothing. */
const titleName = (r: BoardRow) => (r.title ? (titleById[r.title]?.name ?? '') : '')
const isMe = (r: BoardRow, i: number) =>
  kind.value === 'total' ? cloud.place === i + 1 : !!cloud.name && r.name === cloud.name

onMounted(() => void refreshTop())
</script>

<template>
  <div class="cloud-app">
    <nav class="tabs" role="tablist">
      <button role="tab" :aria-selected="tab === 'save'" @click="tab = 'save'">클라우드 저장</button>
      <button role="tab" :aria-selected="tab === 'rank'" @click="tab = 'rank'">랭킹</button>
    </nav>

    <p v-if="cloud.off" class="banner">클라우드가 아직 꺼져 있어요. 게임은 지금처럼 이 브라우저에 자동 저장돼요.</p>
    <p v-else-if="cloud.message" class="banner" :class="{ error: cloud.error }" role="status">{{ cloud.message }}</p>

    <section v-if="tab === 'save'" class="pane">
      <div class="card">
        <h3>내 저장 코드</h3>
        <template v-if="cloud.code">
          <p class="code">
            <code>{{ showCode ? formatCode(cloud.code) : '••••-••••-••••-' + cloud.code.slice(-4) }}</code>
            <button class="ghost" @click="showCode = !showCode">{{ showCode ? '가리기' : '보기' }}</button>
            <button class="ghost" @click="copy">{{ copied ? '복사됨' : '복사' }}</button>
          </p>
          <p class="note">
            이 코드가 열쇠예요. 다른 기기에서 이 코드를 넣으면 이어서 할 수 있어요. 남에게 알려 주지 마세요.
          </p>
        </template>
        <p v-else class="note">처음 올리면 이 브라우저만의 저장 코드가 만들어져요. 계정은 필요 없어요.</p>
        <div class="actions">
          <button class="primary" :disabled="cloud.busy" @click="upload">지금 올리기</button>
          <label class="check">
            <input
              type="checkbox"
              :checked="cloud.auto"
              @change="setAuto(($event.target as HTMLInputElement).checked)"
            />
            잘 때마다 자동으로 올리기
          </label>
          <span v-if="cloud.savedAt" class="note">마지막으로 올린 때: {{ when(cloud.savedAt) }}</span>
        </div>
      </div>

      <div class="card">
        <h3>다른 기기의 게임 이어하기</h3>
        <form class="row" @submit.prevent="load">
          <input
            v-model="typed"
            placeholder="XXXX-XXXX-XXXX-XXXX"
            maxlength="24"
            autocomplete="off"
            spellcheck="false"
          />
          <button class="primary" :disabled="cloud.busy || !typed.trim()">
            {{ confirmLoad ? '정말 불러오기' : '불러오기' }}
          </button>
        </form>
        <p v-if="confirmLoad" class="warn">
          이 브라우저의 진행 상황이 그 코드의 게임으로 바뀌어요. 한 번 더 누르면 불러와요.
        </p>
        <p class="note">진행 상황(직급 · 기록 · 메시지)만 옮겨져요. 터미널 파일은 각 기기의 PC 에 따로 있어요.</p>
      </div>
    </section>

    <section v-else class="pane">
      <div class="card">
        <h3>랭킹에 이름 올리기</h3>
        <form class="row" @submit.prevent="joinBoard(name)">
          <input v-model="name" placeholder="표시할 이름 (2~12자)" maxlength="12" />
          <button class="primary" :disabled="cloud.busy">{{ cloud.name ? '이름 바꾸기' : '올리기' }}</button>
          <button v-if="cloud.name" type="button" class="ghost" :disabled="cloud.busy" @click="leaveBoard">
            내리기
          </button>
        </form>
        <p class="note">
          기록은 클라우드에 올린 세이브로 서버가 매기고, 올릴 때마다 갱신돼요.
          <b v-if="cloud.name && cloud.place">종합 {{ cloud.place }}위 · {{ cloud.name }}</b>
        </p>
      </div>

      <div class="boards">
        <div class="kinds" role="tablist" aria-label="랭킹 보드">
          <button v-for="k in kinds" :key="k.id" role="tab" :aria-selected="kind === k.id" @click="show(k.id)">
            {{ k.name }}
          </button>
        </div>
        <select v-if="kind === 'speed'" v-model="speedRank" aria-label="직급" @change="show('speed')">
          <option v-for="r in reachRanks" :key="r" :value="r">{{ rankById[r].name }}</option>
        </select>
        <select v-if="kind === 'stack'" v-model="stackId" aria-label="스택" @change="show('stack')">
          <option v-for="st in stacks" :key="st.id" :value="st.id">{{ st.name }}</option>
        </select>
      </div>
      <p class="note about">{{ about[kind] }}</p>

      <table v-if="cloud.top.length" class="board">
        <thead>
          <tr>
            <th>#</th>
            <th>이름</th>
            <th>직급</th>
            <th class="num">{{ valueHead }}</th>
            <th class="num">근무일</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(r, i) in cloud.top" :key="i" :class="{ me: isMe(r, i) }">
            <td>{{ i + 1 }}</td>
            <td>
              {{ r.name }}<small v-if="titleName(r)" class="worn">{{ titleName(r) }}</small>
            </td>
            <td>{{ r.rank }}</td>
            <td class="num">{{ valueText(r) }}</td>
            <td class="num">{{ r.day }}일</td>
          </tr>
        </tbody>
      </table>
      <p v-else-if="!cloud.off" class="note empty">이 보드엔 아직 아무도 없어요.</p>
      <button class="ghost refresh" :disabled="cloud.busy" @click="refreshTop()">새로고침</button>
    </section>
  </div>
</template>

<style scoped>
.cloud-app {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow-y: auto;
  padding: 14px 18px;
  font-size: 14px;
}
.tabs {
  display: flex;
  gap: 6px;
  margin-bottom: 12px;
}
.tabs button {
  padding: 7px 14px;
  border: 1px solid var(--line);
  border-radius: 999px;
  background: var(--surface);
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.tabs button[aria-selected='true'] {
  border-color: #121417;
  background: #121417;
  color: #fff;
}
.banner {
  margin: 0 0 12px;
  padding: 9px 12px;
  border-radius: var(--radius-sm);
  background: var(--sky-soft);
}
.banner.error {
  background: #fdecea;
  color: #8f2d25;
}
.pane {
  display: grid;
  gap: 12px;
}
.card {
  padding: 14px 16px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
}
h3 {
  margin: 0 0 8px;
  font-size: 15px;
}
.code {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
}
.code code {
  padding: 6px 10px;
  border-radius: 8px;
  background: #121417;
  color: #8fcdf0;
  font-size: 15px;
  letter-spacing: 0.06em;
}
.note {
  margin: 8px 0 0;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--muted);
}
.note b {
  display: block;
  margin-top: 4px;
  color: #121417;
}
.warn {
  margin: 8px 0 0;
  font-size: 12.5px;
  color: #8f2d25;
}
.actions,
.row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 10px;
}
.row input {
  flex: 1;
  min-width: 180px;
  padding: 8px 10px;
  border: 1px solid var(--line);
  border-radius: 8px;
  font: inherit;
}
.check {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}
button.primary {
  padding: 8px 16px;
  border: 0;
  border-radius: 8px;
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
button.ghost {
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  color: inherit;
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
.board {
  width: 100%;
  border-collapse: collapse;
  font-size: 13.5px;
}
.board th,
.board td {
  padding: 7px 8px;
  border-bottom: 1px solid var(--line);
  text-align: left;
}
.board th {
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}
.board .worn {
  display: block;
  color: var(--muted);
  font-size: 11px;
  line-height: 1.3;
}
.board tr.me td {
  background: var(--sky-soft);
  font-weight: 700;
}
.boards {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.kinds {
  display: flex;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--surface-2);
}
.kinds button {
  padding: 5px 12px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: var(--muted);
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.kinds button[aria-selected='true'] {
  background: var(--surface);
  color: #121417;
  box-shadow: 0 1px 2px rgba(17, 20, 24, 0.12);
}
.kinds button:focus-visible {
  outline: 2px solid var(--sky-strong);
}
.boards select {
  padding: 6px 8px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  font: inherit;
  font-size: 13px;
}
.about {
  margin: 0;
}
.board .num {
  text-align: right;
  font-variant-numeric: tabular-nums;
}
.empty {
  text-align: center;
}
.refresh {
  justify-self: end;
}
</style>
