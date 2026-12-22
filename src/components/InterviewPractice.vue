<script setup lang="ts">
import { computed, nextTick, onUnmounted, ref, watch } from 'vue'
import { interviewTopicById } from '../data/interview'
import { chapterById } from '../data/textbook'
import { roomName } from '../data/staff'
import {
  answerPractice,
  answered,
  closePractice,
  nextPractice,
  percent,
  PRACTICE,
  question,
  session,
  togglePoint,
  turn,
} from '../game/interviewPractice'
import { openChapter } from '../game/textbook'
import { store } from '../game/store'
import PersonAvatar from './PersonAvatar.vue'

/** 면접 연습: the question and its follow-ups, then the answers beside what a good answer says. */
const text = ref('')
const hint = ref(false)
const leaving = ref(false)
const box = ref<HTMLTextAreaElement | null>(null)
const page = ref<HTMLElement | null>(null)

const asker = computed(() => (question.value ? interviewTopicById[question.value.topic].from : null))
const title = computed(() => (session.topic ? `${interviewTopicById[session.topic].name} 면접 연습` : '모의 면접'))
const step = computed(() => (session.followUp ? `꼬리질문 ${answered.value.length}` : '질문'))
const last = computed(() => session.index + 1 >= session.questions.length)

// ── Time spent on this answer (real seconds) ──
const seconds = ref(0)
let timer: ReturnType<typeof setInterval> | undefined
const clock = computed(() => `${Math.floor(seconds.value / 60)}:${String(seconds.value % 60).padStart(2, '0')}`)

watch(
  () => [session.phase, session.index, session.followUp] as const,
  async ([phase]) => {
    clearInterval(timer)
    text.value = ''
    hint.value = false
    leaving.value = false
    seconds.value = 0
    if (phase === 'question') timer = setInterval(() => (seconds.value += 1), 1000)
    await nextTick()
    page.value?.scrollTo({ top: 0 })
    if (phase === 'question') box.value?.focus()
  },
)
onUnmounted(() => clearInterval(timer))

const send = () => text.value.trim() && answerPractice(text.value)

/** Show what a good answer has, and go back to writing. */
function showHint() {
  hint.value = true
  box.value?.focus()
}

function leave() {
  // Halfway the answers would be lost, so ask once.
  if (session.phase === 'result' || leaving.value) closePractice()
  else leaving.value = true
}

// ── Result ──
const rows = computed(() => session.questions.map((q, i) => ({ q, pct: percent(session.turns[i] ?? []) })))
const total = computed(() => percent(session.turns.flat()))
/** Points not said, to go over again. */
const missed = computed(() =>
  session.turns.flatMap((turns) =>
    turns.flatMap((t) => t.turn.points.filter((_, i) => !t.hits[i]).map((p) => ({ ask: t.turn.ask, label: p.label }))),
  ),
)
/** Chapters of the questions that were not ready yet. */
const toRead = computed(() => [
  ...new Set(rows.value.filter((r) => r.pct < PRACTICE.readyPct).flatMap((r) => r.q.chapters)),
])

function read(id: string) {
  closePractice()
  store.view = 'computer'
  openChapter(id)
}
</script>

<template>
  <Transition name="practice">
    <div v-if="session.phase !== 'idle'" class="veil">
      <section class="paper" role="dialog" aria-modal="true" :aria-label="title">
        <header>
          <div>
            <p class="kicker">연습이라 점수가 진급이나 연봉에 들어가지 않아요</p>
            <h2>{{ session.phase === 'result' ? '연습 결과' : title }}</h2>
          </div>
          <span v-if="session.phase !== 'result'" class="pill"
            >{{ session.index + 1 }}/{{ session.questions.length }}</span
          >
        </header>

        <div ref="page" class="body">
          <template v-if="session.phase === 'question' && question && turn && asker">
            <ol v-if="answered.length" class="before" aria-label="앞에서 한 이야기">
              <li v-for="(t, i) in answered" :key="i">
                <p class="q">{{ t.turn.ask }}</p>
                <p class="a">{{ t.spoken ? '(소리 내어 답했어요)' : t.said || '(모르겠다고 했어요)' }}</p>
              </li>
            </ol>
            <div class="asker" aria-live="polite">
              <span class="avatar"><PersonAvatar :id="asker" size="100%" /></span>
              <div>
                <strong>{{ roomName(asker) }}</strong> <small>{{ step }}</small>
                <p class="say">{{ turn.ask }}</p>
              </div>
            </div>
            <label class="answer">
              <span class="sr">내 답</span>
              <textarea
                ref="box"
                v-model="text"
                rows="6"
                :maxlength="PRACTICE.maxChars"
                placeholder="면접에서 말하듯이 써 보세요. 결론부터 말하면 좋아요."
                @keydown.ctrl.enter.prevent="send"
                @keydown.meta.enter.prevent="send"
              />
            </label>
            <p class="meta">
              <span>{{ clock }} 지남 · {{ session.followUp ? '30초' : '1분' }} 안팎이 좋아요</span>
              <span>{{ text.length }}/{{ PRACTICE.maxChars }}자</span>
            </p>
            <div v-if="hint" class="hint">
              <strong>이런 내용이 들어가면 좋아요</strong>
              <ul>
                <li v-for="p in turn.points" :key="p.label">{{ p.label }}</li>
              </ul>
            </div>
            <div class="acts">
              <button v-if="!hint" class="soft" @click="showHint">힌트 보기</button>
              <button class="soft" @click="answerPractice('')">모르겠어요</button>
              <button
                class="soft"
                title="글로 쓰지 않고, 끝난 뒤 말한 것을 직접 체크해요"
                @click="answerPractice('', true)"
              >
                소리 내어 답했어요
              </button>
              <button class="primary" :disabled="!text.trim()" title="Ctrl + Enter" @click="send">답하기</button>
            </div>
          </template>

          <template v-else-if="session.phase === 'feedback' && question">
            <p class="lead">낱말로 찾은 것이라 틀릴 수 있어요. 다른 말로 했거나 말하지 않은 것은 눌러서 고쳐 주세요.</p>
            <article v-for="(t, i) in answered" :key="i" class="turn">
              <h3>
                <small>{{ t.followUp ? `꼬리질문 ${i}` : '질문' }}</small> {{ t.turn.ask }}
              </h3>
              <p class="mine">
                <b>내 답</b>
                {{ t.spoken ? '소리 내어 답했어요. 말한 것을 아래에서 체크하세요.' : t.said || '모르겠다고 했어요.' }}
              </p>
              <ul class="points">
                <li v-for="(p, j) in t.turn.points" :key="p.label">
                  <button
                    role="checkbox"
                    :aria-checked="t.hits[j]"
                    :class="{ on: t.hits[j] }"
                    @click="togglePoint(i, j)"
                  >
                    <span class="check" aria-hidden="true">{{ t.hits[j] ? '✓' : '' }}</span>{{ p.label }}
                  </button>
                </li>
              </ul>
              <p class="model"><b>예시 답</b> {{ t.turn.answer }}</p>
            </article>
            <div class="acts">
              <span class="pct">핵심 {{ percent(answered) }}%</span>
              <button class="primary" @click="nextPractice">{{ last ? '결과 보기' : '다음 질문' }}</button>
            </div>
          </template>

          <template v-else-if="session.phase === 'result'">
            <p class="total">
              말한 핵심 <strong>{{ total }}%</strong>
            </p>
            <ul class="rows">
              <li v-for="r in rows" :key="r.q.id">
                <span>{{ r.q.ask }}</span>
                <b :class="{ ready: r.pct >= PRACTICE.readyPct }">{{ r.pct }}%</b>
              </li>
            </ul>
            <details v-if="missed.length">
              <summary>빠뜨린 것 {{ missed.length }}개 다시 보기</summary>
              <ul class="missed">
                <li v-for="(m, i) in missed" :key="i">
                  <small>{{ m.ask }}</small>{{ m.label }}
                </li>
              </ul>
            </details>
            <div v-if="toRead.length" class="read">
              <strong>위키에서 다시 읽기</strong>
              <div>
                <button v-for="id in toRead" :key="id" class="soft" @click="read(id)">
                  {{ chapterById[id]!.title }}
                </button>
              </div>
            </div>
            <p class="lead">
              다음에는 안 해 본 질문과 점수가 낮은 질문부터 나와요. 쓴 답은 저장하지 않아요. 면접 방식은 회사와 해마다
              다르니 지원할 때 채용 공고를 확인하세요.
            </p>
            <div class="acts"><button class="primary" @click="closePractice">마치기</button></div>
          </template>
        </div>

        <footer v-if="session.phase !== 'result'">
          <span v-if="leaving" role="alert">지금 질문에 쓴 답은 사라져요.</span>
          <button v-if="leaving" class="link" @click="leaving = false">계속하기</button>
          <button class="link" @click="leave">{{ leaving ? '그만두기' : '그만하기' }}</button>
        </footer>
      </section>
    </div>
  </Transition>
</template>

<style scoped>
.veil {
  position: absolute;
  inset: 0;
  z-index: 55;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(14, 18, 23, 0.55);
}
.paper {
  display: flex;
  flex-direction: column;
  width: min(720px, 100%);
  max-height: 100%;
  min-height: 0;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: 0 24px 60px rgba(14, 18, 23, 0.3);
  overflow: hidden;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 20px;
  border-bottom: 1px solid var(--line);
}
.kicker {
  margin: 0;
  color: var(--muted);
  font-size: 12px;
}
h2 {
  margin: 2px 0 0;
  font-size: 18px;
}
.pill {
  flex: none;
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--sky-soft);
  font-size: 13px;
  font-weight: 600;
}
.body {
  min-height: 0;
  padding: 18px 20px;
  overflow-y: auto;
  font-size: 14px;
  line-height: 1.6;
}
.body p {
  margin: 0;
}
.before {
  margin: 0 0 16px;
  padding: 0 0 12px;
  border-bottom: 1px solid var(--line);
  list-style: none;
  font-size: 13px;
}
.before li + li {
  margin-top: 8px;
}
.before .q {
  color: var(--muted);
}
.before .a {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.asker {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}
.asker small {
  margin-left: 4px;
  color: var(--sky-strong);
  font-weight: 700;
}
.avatar {
  flex: none;
  width: 48px;
  height: 48px;
}
.body .say {
  margin-top: 2px;
  font-size: 17px;
  font-weight: 600;
  line-height: 1.5;
}
.answer {
  display: block;
  margin-top: 14px;
}
.sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}
textarea {
  display: block;
  width: 100%;
  padding: 12px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: inherit;
  font: inherit;
  resize: vertical;
}
textarea:focus-visible,
button:focus-visible,
summary:focus-visible {
  outline: 2px solid var(--sky-strong);
  outline-offset: 1px;
}
.body .meta {
  display: flex;
  justify-content: space-between;
  margin-top: 6px;
  color: var(--muted);
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.hint {
  margin-top: 12px;
  padding: 10px 14px;
  border-radius: var(--radius-sm);
  background: var(--sky-soft);
  font-size: 13px;
}
.hint ul {
  margin: 4px 0 0;
  padding-left: 18px;
}
.acts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 16px;
}
.acts .primary {
  margin-left: auto;
}
button {
  font: inherit;
  cursor: pointer;
}
.primary {
  padding: 10px 22px;
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: #fff;
  font-weight: 700;
}
.primary:disabled {
  opacity: 0.4;
  cursor: default;
}
.soft {
  padding: 8px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text);
  font-size: 13px;
}
.soft:hover {
  border-color: var(--sky);
  background: var(--sky-soft);
}
.body .lead {
  color: var(--muted);
  font-size: 13px;
}
.turn {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--line);
}
h3 {
  margin: 0 0 8px;
  font-size: 15px;
  line-height: 1.5;
}
h3 small {
  margin-right: 4px;
  color: var(--sky-strong);
  font-size: 12px;
}
.mine,
.model {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.mine b,
.model b {
  margin-right: 6px;
  font-size: 12px;
}
.model {
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}
.points {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 8px 0;
  padding: 0;
  list-style: none;
}
.points button {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 4px 6px;
  border: 0;
  border-radius: 6px;
  background: none;
  color: var(--muted);
  text-align: left;
}
.points button:hover {
  background: var(--sky-soft);
}
.points button.on {
  color: var(--text);
  font-weight: 600;
}
.check {
  display: grid;
  flex: none;
  place-items: center;
  width: 18px;
  height: 18px;
  border: 1.5px solid var(--faint);
  border-radius: 5px;
  color: #fff;
  font-size: 12px;
  font-weight: 800;
}
.on .check {
  border-color: var(--sky-strong);
  background: var(--sky-strong);
}
.pct {
  font-weight: 700;
}
.total strong {
  margin-left: 6px;
  font-size: 26px;
}
.rows,
.missed {
  margin: 10px 0 14px;
  padding: 0;
  list-style: none;
}
.rows li {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding: 8px 0;
  border-top: 1px solid var(--line);
}
.rows b {
  font-variant-numeric: tabular-nums;
}
.rows b.ready {
  color: var(--sky-strong);
}
summary {
  font-weight: 600;
  cursor: pointer;
}
.missed li {
  padding: 5px 0;
}
.missed small {
  display: block;
  color: var(--muted);
}
.read {
  margin: 14px 0;
}
.read div {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 6px;
}
footer {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 12px;
  padding: 8px 20px;
  border-top: 1px solid var(--line);
  color: var(--muted);
  font-size: 13px;
}
.link {
  padding: 4px;
  border: 0;
  background: none;
  color: var(--muted);
  font-size: 13px;
  text-decoration: underline;
}
.practice-enter-active,
.practice-leave-active {
  transition: opacity 0.2s;
}
.practice-enter-from,
.practice-leave-to {
  opacity: 0;
}
</style>
