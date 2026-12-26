<script setup lang="ts">
import { hintTiers } from '../../missions/hintTiers'
import GameIcon from '../GameIcon.vue'
import RichText from '../RichText.vue'
import BossAvatar from '../BossAvatar.vue'
import { openChapter } from '../../game/textbook'
import { chapterById } from '../../data/textbook'
import { computed, onBeforeUnmount, ref, toRef, watch } from 'vue'
import { bosses } from '../../data/messages'
import { missions, missionById } from '../../missions'
import type { MissionDef } from '../../missions'
import { store } from '../../game/store'
import NamingNote from './NamingNote.vue'
import { careerHire, onBlack, optionalTraining, undrawnWork } from '../../game/black'
import {
  archiveView,
  leavePractice,
  practice,
  practiceMission,
  practiceWorkspace,
  showHint,
  startPractice,
  TRAINING_FILTER,
  UNDRAWN_FILTER,
  usesSql,
} from '../../game/practice'
import BossBar from '../BossBar.vue'
import BossScreen from '../BossScreen.vue'
import { bossByMission } from '../../data/bosses'
import { rematch } from '../../game/rematch'
import TerminalPane from '../TerminalPane.vue'
import EditorPane from '../EditorPane.vue'
import SqlApp from './SqlApp.vue'
import { gallery as galleryData, isIncidentMission, missionOpen } from '../../game/gallery'

/**
 * Finished work, replayed on a practice PC. In the PC it lists the slot's own records; with
 * `gallery` (the title screen) it lists what any slot has seen, and runs keep their results there.
 */
const props = defineProps<{ active: boolean; gallery?: boolean }>()

interface CardRecord {
  stars: number
  bestSeconds: number | null
  /** Slot records only. */
  runs: number | null
  doneAt: string | null
}
function recordOf(id: string): CardRecord | null {
  if (!props.gallery) return store.records[id] ?? null
  if (!missionOpen(id)) return null
  const g = galleryData.missions[id]
  return { stars: g?.stars ?? 0, bestSeconds: g?.bestSeconds ?? null, runs: null, doneAt: null }
}
const backLabel = computed(() => (props.gallery ? '← 업무 도감' : '← 기록실'))

// ── list ────────────────────────────────────────────
const skill = toRef(archiveView, 'skill')
/** A 경력직 slot was never given the 기초 교육: it can take any of it here (optional). */
const hasTraining = computed(() => !props.gallery && careerHire())
const training = (id: string) => !props.gallery && optionalTraining(id)
/** A new game hands out only some of the work: the rest, up to the slot's rank, can be taken here. */
const undrawn = (id: string) => !props.gallery && undrawnWork(id)
const hasUndrawn = computed(() => !props.gallery && (onBlack() || missions.some((m) => undrawn(m.id))))
const openHere = (id: string) => training(id) || undrawn(id)
const tagsOf = (m: MissionDef) => m.skill.split(' · ')
/** Every tool on its own (a mission's `SQL · ERD` is under both), the most used first. */
const allSkills = (() => {
  const count = new Map<string, number>()
  for (const t of missions.flatMap(tagsOf)) count.set(t, (count.get(t) ?? 0) + 1)
  return [...count.keys()].sort((a, b) => count.get(b)! - count.get(a)!)
})()
const FEW = 12
const moreSkills = ref(false)
const skills = computed(() => [
  '전체',
  ...(hasTraining.value ? [TRAINING_FILTER] : []),
  ...(hasUndrawn.value ? [UNDRAWN_FILTER] : []),
  ...(moreSkills.value ? allSkills : allSkills.slice(0, FEW)),
])
const onlySeen = ref(false)
const shown = computed(() =>
  missions.filter(
    (m) =>
      (skill.value === '전체' ||
        (skill.value === TRAINING_FILTER
          ? training(m.id)
          : skill.value === UNDRAWN_FILTER
            ? undrawn(m.id)
            : tagsOf(m).includes(skill.value))) &&
      (!onlySeen.value || recordOf(m.id)),
  ),
)
const doneCount = computed(() =>
  props.gallery
    ? missions.filter((m) => galleryData.missions[m.id]).length
    : missions.filter((m) => store.records[m.id]).length,
)

const isCurrentWork = (m: MissionDef) => m.id === store.work.current && !store.work.completed

// ── review (walkthrough) ────────────────────────────
const reviewId = ref<string | null>(null)
const review = computed(() => (reviewId.value ? missionById[reviewId.value] : null))

/** Walkthrough opened beside a running practice: costs the clean-run stars. */
const peekOpen = ref(false)
function togglePeek() {
  peekOpen.value = !peekOpen.value
  if (peekOpen.value && practice.status === 'running') practice.peeked = true
}

// ── practice ────────────────────────────────────────
const def = computed(() => practiceMission())
const currentStep = computed(() => practice.steps.findIndex((s) => !s.done))
/** The hint of a step comes in parts (missions/hintTiers.ts): those shown so far. */
const partsOf = (i: number) => (def.value ? hintTiers(def.value, def.value.steps[i]!) : [])
const shownHint = (i: number) => partsOf(i).slice(0, i === currentStep.value ? practice.hintParts : 1)
const asked = computed(() => practice.hints.includes(practice.steps[currentStep.value]?.id ?? ''))
const moreHint = computed(
  () => currentStep.value >= 0 && (!asked.value || practice.hintParts < partsOf(currentStep.value).length),
)

async function start(id: string, fight = false) {
  reviewId.value = null
  peekOpen.value = false
  await startPractice(id, { gallery: props.gallery, fight })
}
/** Another go at the same thing: the fight again, or the work again. */
const again = () => def.value && start(def.value.id, !!rematch.boss)
/** A boss beaten without walking into a trap. */
const flawless = (id: string) =>
  props.gallery ? !!galleryData.missions[id]?.flawless : !!store.boss.flawless?.includes(id)

function exitPractice() {
  leavePractice()
  peekOpen.value = false
}

const now = ref(Date.now())
let ticker: ReturnType<typeof setInterval> | undefined
watch(
  () => practice.status,
  (status) => {
    clearInterval(ticker)
    if (status === 'running') ticker = setInterval(() => (now.value = Date.now()), 1000)
  },
  { immediate: true },
)
onBeforeUnmount(() => clearInterval(ticker))

const elapsed = computed(() =>
  practice.status === 'done' && practice.result
    ? practice.result.seconds
    : Math.max(0, Math.round((now.value - practice.startedAt) / 1000)),
)

// ── helpers ─────────────────────────────────────────
function clock(seconds: number | null) {
  if (seconds === null) return '—'
  const m = Math.floor(seconds / 60)
  const s = seconds % 60
  return m ? `${m}분 ${String(s).padStart(2, '0')}초` : `${s}초`
}

const starRow = (n: number) => [1, 2, 3].map((i) => i <= n)
</script>

<template>
  <div class="archive">
    <!-- ── practice run ── -->
    <div v-if="def && practice.status !== 'idle'" class="practice">
      <BossScreen practice />
      <header class="run-bar">
        <button class="ghost" @click="exitPractice">{{ backLabel }}</button>
        <div class="run-title">
          <span class="chip">{{ rematch.boss ? '보스 재도전' : '연습' }}</span>
          <strong>{{ def.title }}</strong>
        </div>
        <div class="run-stats">
          <span title="걸린 시간"><GameIcon name="timer" /> {{ clock(elapsed) }}</span>
          <span title="입력한 명령 수"><GameIcon name="keyboard" /> {{ practice.commands }}</span>
        </div>
        <button class="ghost" @click="again">처음부터</button>
      </header>
      <BossBar v-if="!practice.result" practice />

      <div class="run-body">
        <aside class="side">
          <template v-if="!peekOpen">
            <NamingNote :mission="def" />
            <p class="side-label">진행 단계</p>
            <ol class="steps">
              <li v-for="(s, i) in practice.steps" :key="s.id" :class="{ done: s.done, current: i === currentStep }">
                <span class="tick">{{ s.done ? '✓' : i + 1 }}</span>
                <span class="step-text">
                  {{ s.label }}
                  <template v-if="practice.hints.includes(s.id) && !s.done">
                    <span v-for="(part, k) in shownHint(i)" :key="k" class="hint"><RichText :text="part" /></span>
                  </template>
                  <span v-if="practice.hints.includes(s.id) && !s.done && def.steps[i].gui && !moreHint" class="hint">
                    앱:
                    <RichText :text="def.steps[i].gui!" />
                  </span>
                </span>
              </li>
            </ol>
            <div class="side-actions">
              <button
                v-if="currentStep >= 0 && moreHint"
                class="soft"
                @click="showHint(practice.steps[currentStep].id)"
              >
                <GameIcon name="bulb" /> {{ asked ? '힌트 더 보기' : '힌트 보기' }}
              </button>
              <button class="soft" @click="togglePeek"><GameIcon name="book" /> 풀이 보기</button>
            </div>
            <p class="side-note">
              힌트나 풀이 없이 끝내면 ★★, 목표({{ clock(def.parSeconds) }} · 명령 {{ def.parCommands }}개 이내)까지
              맞추면 ★★★
            </p>
          </template>
          <template v-else>
            <div class="peek-head">
              <p class="side-label">풀이</p>
              <button class="link" @click="togglePeek">닫기</button>
            </div>
            <ol class="solution compact">
              <li v-for="(s, i) in def.solution" :key="i">
                <strong>{{ s.title }}</strong>
                <p v-if="s.waitMinutes" class="wait">게임 시계로 {{ s.waitMinutes }}분쯤 기다린 뒤</p>
                <pre v-if="s.commands"><code>{{ s.commands.join('\n') }}</code></pre>
                <pre v-if="s.sql"><code>{{ s.sql.join('\n') }}</code></pre>
              </li>
            </ol>
          </template>
        </aside>

        <section class="work">
          <nav class="tabs">
            <button v-if="usesSql(def)" :class="{ on: practice.tab === 'sql' }" @click="practice.tab = 'sql'">
              DB 클라이언트
            </button>
            <button :class="{ on: practice.tab === 'terminal' }" @click="practice.tab = 'terminal'">터미널</button>
            <button :class="{ on: practice.tab === 'editor' }" @click="practice.tab = 'editor'">
              코드<span v-if="practice.openFilePath" class="file-dot" />
            </button>
          </nav>
          <div v-if="practice.status === 'loading'" class="loading">연습용 PC 준비 중…</div>
          <template v-else>
            <div v-show="practice.tab === 'terminal'" class="pane">
              <TerminalPane
                :key="practice.runId"
                :workspace="practiceWorkspace"
                :active="props.active && practice.tab === 'terminal' && practice.status === 'running'"
              />
            </div>
            <div v-show="practice.tab === 'editor'" class="pane light">
              <EditorPane :key="practice.runId" :workspace="practiceWorkspace" />
            </div>
            <div v-if="usesSql(def)" v-show="practice.tab === 'sql'" class="pane light">
              <SqlApp :key="practice.runId" :workspace="practiceWorkspace" />
            </div>
          </template>

          <div v-if="practice.status === 'done' && rematch.lost" class="result-veil">
            <div class="result">
              <p class="result-kicker">보스 재도전</p>
              <h2>{{ rematch.boss?.name }}에게 졌어요</h2>
              <ul v-if="rematch.traps.length" class="lessons">
                <li v-for="t in rematch.boss?.traps.filter((x) => rematch.traps.includes(x.id))" :key="t.id">
                  <RichText :text="t.lesson" />
                </li>
              </ul>
              <div class="result-actions">
                <button class="soft" @click="exitPractice">목록으로</button>
                <button class="primary" @click="again">다시 싸우기</button>
              </div>
            </div>
          </div>
          <div v-else-if="practice.status === 'done' && practice.result" class="result-veil">
            <div class="result">
              <p class="result-kicker">{{ rematch.boss ? '보스를 이겼어요' : '연습 완료' }}</p>
              <div class="stars big">
                <span v-for="(on, i) in starRow(practice.result.stars)" :key="i" :class="{ on }">★</span>
              </div>
              <dl>
                <div>
                  <dt>걸린 시간</dt>
                  <dd>{{ clock(practice.result.seconds) }}</dd>
                </div>
                <div>
                  <dt>입력한 명령</dt>
                  <dd>{{ practice.result.commands }}개</dd>
                </div>
                <div>
                  <dt>힌트 · 풀이</dt>
                  <dd>{{ practice.hints.length || practice.peeked ? '사용함' : '안 씀' }}</dd>
                </div>
                <div v-if="rematch.boss">
                  <dt>걸린 함정</dt>
                  <dd>{{ rematch.traps.length ? `${rematch.traps.length}번` : '없음' }}</dd>
                </div>
              </dl>
              <p v-if="practice.result.newBest" class="best"><GameIcon name="medal" /> 최고 기록!</p>
              <p v-if="practice.result.flawless" class="best">
                <GameIcon name="medal" /> 완승! 함정에 한 번도 안 걸렸어요
              </p>
              <div class="result-actions">
                <button class="soft" @click="exitPractice">목록으로</button>
                <button class="primary" @click="again">{{ rematch.boss ? '다시 싸우기' : '한 번 더' }}</button>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>

    <!-- ── walkthrough ── -->
    <div v-else-if="review" class="review">
      <header class="review-head">
        <button class="ghost" @click="reviewId = null">{{ backLabel }}</button>
        <div>
          <p class="meta">{{ review.rank }} · {{ review.skill }} · {{ review.service }}</p>
          <h1>{{ review.title }}</h1>
        </div>
      </header>
      <ol class="solution">
        <li v-for="(s, i) in review.solution" :key="i">
          <span class="num">{{ i + 1 }}</span>
          <div>
            <strong>{{ s.title }}</strong>
            <p>
              <RichText :text="s.text" />
            </p>
            <p v-if="s.waitMinutes" class="wait">게임 시계로 {{ s.waitMinutes }}분쯤 기다린 뒤</p>
            <pre v-if="s.commands"><code>{{ s.commands.join('\n') }}</code></pre>
            <pre v-if="s.sql"><code>{{ s.sql.join('\n') }}</code></pre>
          </div>
        </li>
      </ol>
      <footer class="review-foot">
        <button v-if="!gallery" class="soft" @click="openChapter(review.chapter)">
          <GameIcon name="book" /> 사내 위키: {{ chapterById[review.chapter]?.title }}
        </button>
        <button class="primary" @click="start(review.id)">직접 다시 해보기</button>
      </footer>
    </div>

    <!-- ── list ── -->
    <div v-else class="list">
      <header class="list-head">
        <div>
          <template v-if="gallery">
            <h1>업무 도감</h1>
            <p>어느 슬롯에서든 받아 본 업무를 게임을 시작하지 않고 연습할 수 있어요. 연습 기록은 도감에만 남아요.</p>
          </template>
          <template v-else>
            <h1>업무 기록실</h1>
            <p>끝낸 업무를 연습용 PC에서 다시 하거나 풀이로 복습할 수 있어요. 연습은 본 업무에 영향을 주지 않아요.</p>
          </template>
        </div>
        <div class="count">
          <strong>{{ doneCount }}</strong>
          <span>/ {{ missions.length }} {{ gallery ? '발견' : '완료' }}</span>
        </div>
      </header>

      <nav class="filters">
        <button v-for="s in skills" :key="s" :class="{ on: skill === s }" @click="skill = s">{{ s }}</button>
        <button v-if="!moreSkills" class="more" @click="moreSkills = true">
          나머지 {{ allSkills.length - FEW }}개 보기
        </button>
        <label class="only">
          <input v-model="onlySeen" type="checkbox" /> {{ gallery ? '찾은 업무만' : '끝낸 업무만' }}
        </label>
      </nav>

      <p v-if="!shown.length" class="none">
        {{ gallery ? '아직 찾은 업무가 없어요.' : '아직 끝낸 업무가 없어요. 업무를 끝내면 여기서 다시 풀 수 있어요.' }}
      </p>
      <ul class="cards">
        <li v-for="m in shown" :key="m.id" :class="['card', { locked: !recordOf(m.id) && !openHere(m.id) }]">
          <div class="card-top">
            <span class="chip">{{ m.skill }}</span>
            <span v-if="isIncidentMission(m.id)" class="chip urgent">긴급 장애</span>
            <span v-if="bossByMission[m.id] && (!gallery || recordOf(m.id))" class="chip urgent">보스</span>
            <span class="meta">{{ m.rank }} · {{ m.service }}</span>
            <span v-if="!gallery || recordOf(m.id)" :class="['from', m.from]">
              <BossAvatar :boss="m.from" /> {{ bosses[m.from].name }}
            </span>
          </div>
          <template v-if="gallery && !recordOf(m.id)">
            <h2 class="unknown">???</h2>
            <p class="summary">아직 어느 슬롯에서도 받지 않은 업무예요.</p>
          </template>
          <template v-else>
            <h2>{{ m.title }}</h2>
            <p class="summary">{{ m.summary }}</p>
          </template>

          <template v-if="recordOf(m.id)">
            <div class="record">
              <div class="stars">
                <span v-for="(on, i) in starRow(recordOf(m.id)!.stars)" :key="i" :class="{ on }">★</span>
              </div>
              <span>최고 {{ clock(recordOf(m.id)!.bestSeconds) }}</span>
              <span v-if="recordOf(m.id)!.runs !== null">연습 {{ recordOf(m.id)!.runs }}회</span>
              <span v-if="flawless(m.id)" title="함정에 한 번도 안 걸리고 이겼어요" class="flawless">완승</span>
              <span v-if="recordOf(m.id)!.doneAt" class="done-at">{{ recordOf(m.id)!.doneAt }} 완료</span>
            </div>
            <div class="card-actions">
              <button class="soft" @click="reviewId = m.id">풀이 복습</button>
              <template v-if="bossByMission[m.id]">
                <button class="soft" @click="start(m.id)">문제만 풀기</button>
                <button class="primary" @click="start(m.id, true)">다시 싸우기</button>
              </template>
              <button v-else class="primary" @click="start(m.id)">다시 하기</button>
            </div>
          </template>
          <template v-else-if="openHere(m.id)">
            <p class="lock-note">
              {{
                undrawn(m.id)
                  ? '이번 판에는 나오지 않은 업무예요. 풀어 보고 싶으면 골라서 해요.'
                  : '안 해도 되는 교육이에요.'
              }}
              연습용 PC 에서 하고, 하던 업무는 그대로예요.
            </p>
            <div class="card-actions">
              <button class="soft" @click="reviewId = m.id">풀이 보기</button>
              <button v-if="bossByMission[m.id]" class="primary" @click="start(m.id, true)">싸워 보기</button>
              <button v-else class="primary" @click="start(m.id)">
                {{ undrawn(m.id) ? '풀어 보기' : '교육 받기' }}
              </button>
            </div>
          </template>
          <p v-else-if="!gallery" class="lock-note">
            <GameIcon name="lock" />
            {{
              isCurrentWork(m)
                ? '지금 진행 중인 업무예요. 끝내면 여기서 다시 할 수 있어요.'
                : '아직 받지 않은 업무예요.'
            }}
          </p>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped>
.archive {
  container-type: inline-size;
  height: 100%;
  background: var(--bg);
  overflow: hidden;
}
button {
  border: 0;
  cursor: pointer;
  font-size: 13px;
}
.primary {
  padding: 8px 14px;
  border-radius: 10px;
  background: var(--accent);
  color: #fff;
  font-weight: 600;
}
.primary:hover {
  background: #2a2f36;
}
.soft {
  padding: 8px 12px;
  border-radius: 10px;
  background: var(--surface);
  border: 1px solid var(--line);
}
.soft:hover {
  background: var(--sky-soft);
  border-color: var(--sky);
}
.ghost {
  padding: 6px 10px;
  border-radius: 8px;
  background: none;
  color: var(--muted);
}
.ghost:hover {
  background: rgba(17, 20, 24, 0.05);
  color: var(--text);
}
.link {
  background: none;
  color: var(--sky-strong);
  padding: 0;
}
.chip {
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--sky-soft);
  color: var(--code);
  font-size: 11px;
  font-weight: 700;
}
.chip.urgent {
  background: var(--devil-soft);
  color: var(--devil);
}
.card h2.unknown {
  color: var(--faint);
  letter-spacing: 0.1em;
}
.meta {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
code {
  font-family: var(--mono);
  font-size: 12px;
  color: var(--code);
  background: var(--surface-2);
  padding: 1px 5px;
  border-radius: 5px;
}
pre {
  margin: 8px 0 0;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--term-bg);
  overflow-x: auto;
}
pre code {
  padding: 0;
  background: none;
  color: #e8eef4;
  font-size: 12.5px;
  line-height: 1.6;
}

.stars {
  display: flex;
  gap: 1px;
  color: var(--line);
  font-size: 15px;
}
.stars .on {
  color: #e3a21a;
}
.stars.big {
  justify-content: center;
  font-size: 34px;
  gap: 4px;
}

.flawless {
  color: var(--text);
  font-weight: 700;
}
.lessons {
  margin: 0;
  padding-left: 18px;
  font-size: 13px;
  line-height: 1.6;
  text-align: left;
}

/* list */
.list {
  height: 100%;
  overflow-y: auto;
  padding: 22px 24px;
}
.list-head {
  display: flex;
  align-items: flex-start;
  gap: 20px;
  margin-bottom: 16px;
}
.list-head h1 {
  margin: 0 0 4px;
  font-size: 20px;
}
.list-head p {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
}
.count {
  margin-left: auto;
  text-align: right;
  white-space: nowrap;
}
.count strong {
  font-size: 26px;
}
.count span {
  font-size: 13px;
  color: var(--muted);
}
.filters {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 14px;
}
.filters button {
  padding: 6px 12px;
  white-space: nowrap;
  border-radius: 999px;
  background: var(--surface);
  border: 1px solid var(--line);
}
.filters button.on {
  background: var(--accent);
  border-color: var(--accent);
  color: #fff;
}
.filters .more {
  border-style: dashed;
  color: var(--muted);
}
.only {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-left: auto;
  font-size: 13px;
}
.none {
  margin: 24px 0;
  text-align: center;
  color: var(--muted);
}
.cards {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 12px;
}
.card {
  padding: 16px;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.card.locked {
  box-shadow: none;
  border: 1px dashed var(--line);
  background: transparent;
}
.card-top {
  display: flex;
  align-items: center;
  gap: 8px;
}
.from {
  margin-left: auto;
  font-size: 12px;
  color: var(--muted);
}
.card h2 {
  margin: 0;
  font-size: 15px;
}
.summary {
  margin: 0;
  font-size: 13px;
  color: var(--muted);
  line-height: 1.5;
}
.record {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12px;
  color: var(--muted);
}
.done-at {
  margin-left: auto;
  color: var(--faint);
}
.card-actions {
  display: flex;
  justify-content: flex-end;
  gap: 6px;
  margin-top: 4px;
}
.lock-note {
  margin: 4px 0 0;
  font-size: 12px;
  color: var(--faint);
}

/* review */
.review {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.review-head {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  padding: 16px 20px 12px;
  border-bottom: 1px solid var(--line);
  background: var(--surface);
}
.review-head h1 {
  margin: 2px 0 0;
  font-size: 18px;
}
.solution {
  list-style: none;
  margin: 0;
  padding: 18px 22px;
  display: flex;
  flex-direction: column;
  gap: 16px;
  overflow-y: auto;
  flex: 1;
}
.solution li {
  display: flex;
  gap: 12px;
}
.solution .wait {
  margin: 4px 0;
  color: #6b7280;
  font-size: 12px;
}
.solution li > div {
  flex: 1;
  min-width: 0;
  max-width: 560px;
}
.solution .num {
  flex: none;
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--accent);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
}
.solution p {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--muted);
}
.solution.compact {
  padding: 0;
  gap: 12px;
}
.solution.compact li {
  flex-direction: column;
  gap: 0;
  font-size: 13px;
}
.review-foot {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  padding: 12px 20px;
  border-top: 1px solid var(--line);
  background: var(--surface);
}

/* practice */
.practice {
  position: relative;
  height: 100%;
  display: flex;
  flex-direction: column;
}
.run-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  background: var(--surface);
  border-bottom: 1px solid var(--line);
}
.run-title {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  font-size: 14px;
}
.run-title strong {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.run-stats {
  margin-left: auto;
  display: flex;
  gap: 14px;
  font-size: 13px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.run-body {
  flex: 1;
  min-height: 0;
  display: flex;
}
.side {
  width: 250px;
  flex: none;
  padding: 14px;
  overflow-y: auto;
  background: var(--surface-2);
  border-right: 1px solid var(--line);
}
.side-label {
  margin: 0 0 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
}
.steps {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.steps li {
  display: flex;
  gap: 10px;
  font-size: 13px;
  color: var(--muted);
}
.steps li.current {
  color: var(--text);
  font-weight: 600;
}
.steps li.done {
  color: var(--ok);
}
.tick {
  flex: none;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1.5px solid var(--line);
  font-size: 11px;
  background: var(--surface);
}
.current .tick {
  border-color: var(--accent);
}
.done .tick {
  border-color: var(--ok);
  background: var(--ok);
  color: #fff;
}
.step-text {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  padding-top: 2px;
  overflow-wrap: anywhere;
}
.hint {
  padding: 8px 10px;
  border-radius: 8px;
  background: var(--warn-soft);
  color: var(--text);
  font-weight: 400;
  font-size: 12px;
  line-height: 1.55;
}
.side-actions {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-top: 16px;
}
.side-actions .soft {
  text-align: left;
}
.side-note {
  margin: 12px 0 0;
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--faint);
}
.peek-head {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
}
.work {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  position: relative;
  background: var(--term-bg);
}
.tabs {
  display: flex;
  gap: 2px;
  padding: 6px 8px 0;
  background: #151a21;
}
.tabs button {
  padding: 7px 14px;
  border-radius: 8px 8px 0 0;
  background: none;
  color: #93a1af;
  white-space: nowrap;
}
.tabs button.on {
  background: var(--term-bg);
  color: #e8eef4;
}
.file-dot {
  display: inline-block;
  width: 6px;
  height: 6px;
  margin-left: 6px;
  border-radius: 50%;
  background: var(--sky);
  vertical-align: middle;
}
.pane {
  flex: 1;
  min-height: 0;
}
.pane.light {
  background: var(--surface);
}
.pane > :deep(*) {
  height: 100%;
}
.loading {
  flex: 1;
  display: grid;
  place-items: center;
  color: #93a1af;
  font-size: 13px;
}

.result-veil {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: rgba(14, 18, 23, 0.55);
}
.result {
  width: 300px;
  padding: 22px;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: var(--shadow);
  text-align: center;
}
.result-kicker {
  margin: 0 0 6px;
  font-size: 13px;
  font-weight: 700;
  color: var(--ok);
}
.result dl {
  margin: 14px 0 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.result dl div {
  display: flex;
  justify-content: space-between;
  font-size: 13px;
}
.result dt {
  color: var(--muted);
}
.result dd {
  margin: 0;
  font-weight: 600;
}
.best {
  margin: 12px 0 0;
  font-size: 13px;
  font-weight: 700;
}
.result-actions {
  display: flex;
  gap: 8px;
  justify-content: center;
  margin-top: 16px;
}

/* A narrow window (a phone): the steps above, the terminal below, the result over both. */
@container (max-width: 560px) {
  .run-bar {
    gap: 8px;
  }
  .run-bar .chip {
    display: none;
  }
  .ghost {
    white-space: nowrap;
  }
  .run-body {
    position: relative;
    flex-direction: column;
  }
  .side {
    width: auto;
    max-height: 42%;
    border-right: 0;
    border-bottom: 1px solid var(--line);
  }
  .work {
    position: static;
    min-height: 0;
  }
  .result-veil {
    overflow: auto;
  }
  .card-actions {
    flex-wrap: wrap;
  }
  .card-actions button {
    white-space: nowrap;
  }
}
</style>
