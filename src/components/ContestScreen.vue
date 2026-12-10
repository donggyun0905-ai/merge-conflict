<script setup lang="ts">
import GameIcon from './GameIcon.vue'
import { computed, onUnmounted, ref, watch } from 'vue'
import { balance } from '../config/balance'
import { contestProblemById, levelName } from '../data/contest'
import {
  closeContest,
  contest,
  finishContest,
  myScore,
  problemScore,
  runSamples,
  secondsLeft,
  setLang,
  submitProblem,
} from '../game/contest'
import { pyShow } from '../contest/judge'
import { won } from '../game/wallet'

const current = ref('')
const problem = computed(() => contestProblemById[current.value] ?? null)
const state = computed(() => (current.value ? contest.states[current.value] : undefined))
const points = (id: string) => balance.contest.points[contestProblemById[id]!.level]
const maxScore = computed(() => contest.problems.reduce((s, id) => s + points(id), 0))

// Countdown; the contest is handed in when time is up.
const left = ref(balance.contest.seconds)
let timer: ReturnType<typeof setInterval> | undefined
watch(
  () => contest.phase,
  (phase) => {
    clearInterval(timer)
    if (phase !== 'coding') return
    current.value = contest.problems[0] ?? ''
    left.value = secondsLeft()
    timer = setInterval(() => {
      left.value = secondsLeft()
      if (left.value <= 0) finishContest()
    }, 500)
  },
  { immediate: true },
)
onUnmounted(() => clearInterval(timer))
const leftText = computed(() => `${Math.floor(left.value / 60)}:${String(left.value % 60).padStart(2, '0')}`)

/** Tab indents instead of leaving the editor. */
function onKey(e: KeyboardEvent) {
  const s = state.value
  if (!s) return
  if (e.key === 'Tab') {
    e.preventDefault()
    const el = e.target as HTMLTextAreaElement
    const at = el.selectionStart
    const indent = contest.lang === 'py' ? '    ' : '  '
    s.code = s.code.slice(0, at) + indent + s.code.slice(el.selectionEnd)
    requestAnimationFrame(() => el.setSelectionRange(at + indent.length, at + indent.length))
  } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault()
    void runSamples(current.value)
  }
}

function handIn() {
  const unsent = contest.problems.filter((id) => !contest.states[id]?.submitted).length
  if (unsent && !confirm(`아직 제출하지 않은 문제가 ${unsent}개 있어요. 대회를 끝낼까요?`)) return
  finishContest()
}

/** Paragraphs and "- " lists from a problem statement. */
const blocks = computed(() =>
  (problem.value?.statement ?? '')
    .split('\n')
    .map((line) => ({ list: line.startsWith('- '), text: line.replace(/^- /, '') })),
)
const codeParts = (text: string) =>
  text.split(/(`[^`]+`)/).map((t) => ({ code: t.startsWith('`'), t: t.replace(/`/g, '') }))
/** A value as the chosen language writes it. */
const show = (v: unknown) => (contest.lang === 'py' ? pyShow(v) : JSON.stringify(v))
</script>

<template>
  <Transition name="exam">
    <div v-if="contest.phase !== 'idle'" class="veil">
      <section class="paper" role="dialog" aria-label="사내 코딩 대회">
        <header>
          <div>
            <p class="kicker">(주)다티부스 · 사내 코딩 대회</p>
            <h2>Day {{ contest.day }} 알고리즘 대회</h2>
          </div>
          <div v-if="contest.phase === 'coding'" class="meta">
            <span class="langs" role="group" aria-label="언어">
              <button :class="{ on: contest.lang === 'py' }" @click="setLang('py')">Python</button>
              <button :class="{ on: contest.lang === 'js' }" @click="setLang('js')">JavaScript</button>
            </span>
            <span class="pill">{{ myScore }} / {{ maxScore }}점</span>
            <span class="pill timer" :class="{ low: left <= 60 }"><GameIcon name="timer" /> {{ leftText }}</span>
            <button class="primary" @click="handIn">대회 끝내기</button>
          </div>
        </header>

        <div v-if="contest.phase === 'coding'" class="coding">
          <nav class="problems">
            <button v-for="(id, i) in contest.problems" :key="id" :class="{ on: current === id }" @click="current = id">
              <span class="num">{{ String.fromCharCode(65 + i) }}</span>
              <span class="p-body">
                <strong>{{ contestProblemById[id]!.title }}</strong>
                <small>
                  {{ levelName[contestProblemById[id]!.level] }} · {{ points(id) }}점
                  <template v-if="contest.states[id]?.submitted"> · 획득 {{ problemScore(id) }}</template>
                </small>
              </span>
              <span
                v-if="contest.states[id]?.submitted"
                class="badge"
                :class="{ full: problemScore(id) === points(id) }"
              >
                {{ contest.states[id]!.passed }}/{{ contest.states[id]!.total }}
              </span>
            </button>
            <p class="rules">
              {{ contest.lang === 'py' ? 'Python' : '자바스크립트' }}로 <code>solution</code> 함수를 완성하세요. 언어는
              위에서 바꿀 수 있고, 언어마다 코드가 따로 남아요. 예제는 몇 번이든 실행해 볼 수 있고, 제출하면 숨은
              테스트까지 채점해서 통과한 비율만큼 점수를 받아요. 가장 좋은 제출이 남아요.
              <template v-if="contest.lang === 'py'"
                >삼성 SW역량테스트도 Python 으로 볼 수 있어요 (C · C++ · Java · Python).</template
              >
            </p>
          </nav>

          <div v-if="problem && state" class="work">
            <article class="statement">
              <h3>{{ problem.title }}</h3>
              <template v-for="(b, i) in blocks" :key="i">
                <p :class="{ li: b.list }">
                  <template v-for="(part, j) in codeParts(b.text)" :key="j">
                    <code v-if="part.code">{{ part.t }}</code>
                    <template v-else>{{ part.t }}</template>
                  </template>
                </p>
              </template>
              <h4>예제</h4>
              <table class="samples">
                <thead>
                  <tr>
                    <th>입력</th>
                    <th>정답</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="(c, i) in problem.samples" :key="i">
                    <td>
                      <code>{{ c.args.map(show).join(', ') }}</code>
                    </td>
                    <td>
                      <code>{{ show(c.expected) }}</code>
                    </td>
                  </tr>
                </tbody>
              </table>
            </article>

            <div class="editor">
              <textarea v-model="state.code" spellcheck="false" @keydown="onKey" />
              <div class="bar">
                <small>Tab 들여쓰기 · Ctrl+Enter 예제 실행</small>
                <span>
                  <button :disabled="state.busy" @click="runSamples(current)">예제 실행</button>
                  <button class="submit" :disabled="state.busy" @click="submitProblem(current)">
                    {{ state.busy ? '채점 중…' : '제출' }}
                  </button>
                </span>
              </div>
              <div class="out">
                <p v-if="!state.sample" class="muted">예제를 실행하면 결과가 여기에 나와요.</p>
                <p v-else-if="state.sample.compileError" class="err">
                  <GameIcon name="warn" /> {{ state.sample.compileError }}
                </p>
                <ul v-else>
                  <li v-for="(r, i) in state.sample.cases" :key="i" :class="r.ok ? 'ok' : 'bad'">
                    <b>{{ r.ok ? '✓' : '✗' }} 예제 {{ i + 1 }}</b>
                    <span v-if="r.error"> — 오류: {{ r.error }}</span>
                    <span v-else-if="!r.ok">
                      — 반환 <code>{{ r.got }}</code>, 정답 <code>{{ show(problem.samples[i]?.expected) }}</code></span
                    >
                  </li>
                </ul>
                <p v-if="state.submitted" class="score">
                  제출 결과: 전체 {{ state.total }}개 중 {{ state.passed }}개 통과 → {{ problemScore(current) }}점
                </p>
              </div>
            </div>
          </div>
        </div>

        <div v-else class="result">
          <div class="rank">
            <span :class="['big', `r${contest.rank}`]"
              ><GameIcon :name="contest.rank === 1 ? 'trophy' : 'medal'" :size="44"
            /></span>
            <div>
              <strong>{{ contest.rank }}위</strong>
              <span>{{ contest.standings.length }}명 중 · {{ myScore }}점</span>
              <span v-if="contest.prize" class="prize">상금 {{ won(contest.prize) }} 입금</span>
            </div>
          </div>
          <ol class="board">
            <li v-for="(s, i) in contest.standings" :key="s.name" :class="{ me: s.me }">
              <span class="pos">{{ i + 1 }}</span>
              <span class="who">
                <strong>{{ s.name }}</strong>
                <small>{{ s.team }}</small>
              </span>
              <span class="pts">{{ s.score }}점</span>
            </li>
          </ol>
          <footer>
            <button class="primary" @click="closeContest">확인</button>
          </footer>
        </div>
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
  padding: 20px;
  background: rgba(14, 18, 23, 0.55);
}
.paper {
  display: flex;
  flex-direction: column;
  width: min(1120px, 100%);
  height: min(760px, 100%);
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: 0 24px 60px rgba(14, 18, 23, 0.3);
  overflow: hidden;
}
.paper:has(.result) {
  height: auto;
  width: min(560px, 100%);
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 20px;
  border-bottom: 1px solid var(--line);
}
.kicker {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
h2 {
  margin: 2px 0 0;
  font-size: 18px;
}
.meta {
  display: flex;
  align-items: center;
  gap: 6px;
}
.pill {
  padding: 5px 12px;
  border-radius: 999px;
  background: var(--sky-soft);
  font-size: 13px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.langs {
  display: flex;
  padding: 2px;
  border-radius: 999px;
  background: var(--sky-soft);
}
.langs button {
  padding: 3px 10px;
  border: 0;
  border-radius: 999px;
  background: none;
  font: inherit;
  font-size: 12px;
  font-weight: 600;
  color: var(--muted);
  cursor: pointer;
}
.langs button.on {
  background: var(--accent);
  color: #fff;
}
.timer.low {
  background: var(--devil);
  color: #fff;
}
button.primary {
  padding: 8px 16px;
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.coding {
  display: flex;
  flex: 1;
  min-height: 0;
}
.problems {
  display: flex;
  flex-direction: column;
  gap: 6px;
  width: 230px;
  flex: none;
  padding: 12px;
  border-right: 1px solid var(--line);
  background: var(--surface-2);
  overflow-y: auto;
}
.problems button {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px;
  border: 1px solid transparent;
  border-radius: var(--radius-sm);
  background: none;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.problems button:hover {
  background: var(--sky-soft);
}
.problems button.on {
  border-color: var(--sky-strong);
  background: var(--surface);
}
.num {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  flex: none;
  border-radius: 8px;
  background: var(--accent);
  color: #fff;
  font-size: 13px;
  font-weight: 700;
}
.p-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
.p-body strong {
  font-size: 13px;
}
.p-body small {
  font-size: 11px;
  color: var(--muted);
}
.badge {
  padding: 2px 7px;
  border-radius: 999px;
  background: var(--warn-soft);
  font-size: 11px;
  font-weight: 700;
}
.badge.full {
  background: var(--ok-soft);
  color: var(--ok);
}
.rules {
  margin: 8px 2px 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--muted);
}
.work {
  display: grid;
  flex: 1;
  grid-template-columns: 1fr 1.1fr;
  min-width: 0;
  min-height: 0;
}
.statement {
  padding: 16px 18px;
  border-right: 1px solid var(--line);
  overflow-y: auto;
  font-size: 14px;
  line-height: 1.6;
}
.statement h3 {
  margin: 0 0 10px;
}
.statement h4 {
  margin: 16px 0 6px;
  font-size: 13px;
  color: var(--muted);
}
.statement p {
  margin: 0 0 6px;
}
.statement p.li {
  padding-left: 14px;
  text-indent: -10px;
}
.statement p.li::before {
  content: '• ';
}
code {
  padding: 1px 5px;
  border-radius: 5px;
  background: var(--surface-2);
  font-family: var(--mono);
  font-size: 12px;
}
.samples {
  width: 100%;
  border-collapse: collapse;
  font-size: 12px;
}
.samples th,
.samples td {
  padding: 5px 8px;
  border: 1px solid var(--line);
  text-align: left;
  vertical-align: top;
}
.samples th {
  background: var(--sky-soft);
}
.samples code {
  padding: 0;
  background: none;
  word-break: break-all;
}
.editor {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
}
.editor textarea {
  flex: 1;
  min-height: 200px;
  padding: 12px 14px;
  border: 0;
  outline: none;
  resize: none;
  background: var(--term-bg);
  color: #e8eef4;
  font-family: var(--mono);
  font-size: 13px;
  line-height: 1.55;
  tab-size: 2;
}
.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  background: var(--surface-2);
}
.bar small {
  color: var(--faint);
}
.bar button {
  margin-left: 6px;
  padding: 6px 12px;
  border: 1px solid var(--line);
  border-radius: 8px;
  background: var(--surface);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}
.bar button.submit {
  border-color: var(--accent);
  background: var(--accent);
  color: #fff;
  font-weight: 700;
}
.bar button:disabled {
  opacity: 0.6;
}
.out {
  max-height: 190px;
  padding: 10px 14px;
  border-top: 1px solid var(--line);
  overflow-y: auto;
  font-size: 13px;
}
.out ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.out li {
  margin-bottom: 4px;
}
.out .ok b {
  color: var(--ok);
}
.out .bad b {
  color: var(--devil);
}
.muted {
  margin: 0;
  color: var(--faint);
}
.err {
  margin: 0;
  color: var(--devil);
  font-family: var(--mono);
  font-size: 12px;
}
.score {
  margin: 8px 0 0;
  padding: 6px 10px;
  border-radius: 8px;
  background: var(--sky-soft);
  font-weight: 600;
}
.result {
  padding: 20px;
}
.rank {
  display: flex;
  align-items: center;
  gap: 16px;
}
.big {
  font-size: 56px;
}
.rank div {
  display: flex;
  flex-direction: column;
}
.rank strong {
  font-size: 28px;
}
.rank span {
  color: var(--muted);
}
.rank .prize {
  color: var(--ok);
  font-weight: 700;
}
.board {
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin: 18px 0 0;
  padding: 0;
  list-style: none;
}
.board li {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
}
.board li.me {
  background: var(--sky-soft);
  outline: 1.5px solid var(--sky-strong);
}
.pos {
  width: 20px;
  font-weight: 800;
}
.who {
  display: flex;
  flex: 1;
  flex-direction: column;
}
.who small {
  font-size: 11px;
  color: var(--muted);
}
.pts {
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
footer {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
.exam-enter-active,
.exam-leave-active {
  transition: opacity 0.2s;
}
.exam-enter-from,
.exam-leave-to {
  opacity: 0;
}
</style>
