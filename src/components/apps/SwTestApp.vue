<script setup lang="ts">
import { computed, onUnmounted, ref, watch } from 'vue'
import { swKindName, swProblemById, swProblems } from '../../data/swTest'
import {
  MOCK_MINUTES,
  finishMock,
  grade,
  isSolved,
  leaveMock,
  mockScore,
  mockSecondsLeft,
  runSample,
  startMock,
  stateOf,
  sw,
} from '../../game/swTest'
import { store } from '../../game/store'

/**
 * SW역량테스트 연습실: problems in the format of Samsung's SW competency test (read stdin, print `#t answer`),
 * solved in Python. Practice any problem, or take a mock exam: two problems, 240 minutes.
 */
defineProps<{ active: boolean }>()

const list = computed(() =>
  sw.mode === 'mock' && sw.mock ? sw.mock.problems.map((id) => swProblemById[id]!) : swProblems,
)
const problem = computed(() => swProblemById[sw.current]!)
const state = computed(() => stateOf(sw.current))
const showTip = ref(false)
const statementEl = ref<HTMLElement | null>(null)
watch(
  () => sw.current,
  () => {
    showTip.value = false
    statementEl.value?.scrollTo({ top: 0 })
  },
)

// Mock exam clock; time up hands it in.
const left = ref(mockSecondsLeft())
const timer = setInterval(() => {
  left.value = mockSecondsLeft()
  if (sw.mock && !sw.mock.endedAt && left.value <= 0) finishMock()
}, 1000)
onUnmounted(() => clearInterval(timer))
const leftText = computed(() => {
  const s = left.value
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
})

function begin() {
  if (!confirm(`모의고사를 시작할까요? 2문제, ${MOCK_MINUTES}분이에요. 시간은 게임 밖 실제 시간으로 흘러요.`)) return
  startMock()
  left.value = mockSecondsLeft()
}
function handIn() {
  if (!confirm('모의고사를 끝낼까요? 지금까지 가장 좋은 채점 결과가 남아요.')) return
  finishMock()
}

/** Tab indents four spaces instead of leaving the editor. */
function onKey(e: KeyboardEvent) {
  const s = state.value
  if (e.key === 'Tab') {
    e.preventDefault()
    const el = e.target as HTMLTextAreaElement
    const at = el.selectionStart
    s.code = s.code.slice(0, at) + '    ' + s.code.slice(el.selectionEnd)
    requestAnimationFrame(() => el.setSelectionRange(at + 4, at + 4))
  } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
    e.preventDefault()
    void runSample(sw.current)
  }
}

const lines = (text: string) => text.split('\n').map((l) => ({ list: l.startsWith('- '), text: l.replace(/^- /, '') }))
const codeParts = (text: string) =>
  text.split(/(`[^`]+`)/).map((t) => ({ code: t.startsWith('`'), t: t.replace(/`/g, '') }))
const solvedCount = computed(() => store.swTest.solved.length)
const lastMocks = computed(() => store.swTest.mocks.slice(-3).reverse())
</script>

<template>
  <div class="sw">
    <nav class="side">
      <div class="modes" role="tablist">
        <button
          role="tab"
          :aria-selected="sw.mode === 'practice'"
          :class="{ on: sw.mode === 'practice' }"
          :disabled="!!sw.mock && !sw.mock.endedAt"
          @click="leaveMock()"
        >
          연습
        </button>
        <button
          role="tab"
          :aria-selected="sw.mode === 'mock'"
          :class="{ on: sw.mode === 'mock' }"
          @click="sw.mock ? (sw.mode = 'mock') : begin()"
        >
          모의고사
        </button>
      </div>

      <div v-if="sw.mode === 'mock' && sw.mock" class="clock" :class="{ low: left <= 600 && !sw.mock.endedAt }">
        <strong>{{ sw.mock.endedAt ? '끝' : leftText }}</strong>
        <small>{{ mockScore.passed }}/{{ mockScore.total }} 케이스 · {{ mockScore.full }}/2 문제 통과</small>
        <button v-if="!sw.mock.endedAt" class="primary" @click="handIn">모의고사 끝내기</button>
        <button v-else @click="leaveMock()">연습으로 돌아가기</button>
      </div>

      <button
        v-for="p in list"
        :key="p.id"
        class="prob"
        :class="{ on: sw.current === p.id }"
        @click="sw.current = p.id"
      >
        <span class="p-body">
          <strong>{{ p.title }}</strong>
          <small>{{ swKindName[p.kind] }}</small>
        </span>
        <span v-if="stateOf(p.id).graded" class="badge" :class="{ full: stateOf(p.id).passed === stateOf(p.id).total }">
          {{ stateOf(p.id).passed }}/{{ stateOf(p.id).total }}
        </span>
        <span v-else-if="sw.mode === 'practice' && isSolved(p.id)" class="badge full">통과</span>
      </button>

      <p class="rules">
        삼성 SW역량테스트처럼 <b>표준 입력</b>을 읽고 <code>#번호 답</code>을 출력해요 (SW Expert Academy 형식). 실제
        시험은 2문제 {{ MOCK_MINUTES }}분, C · C++ · Java · Python 이고 인터넷 검색이 안 돼요. 여기서는 Python 으로
        풀어요.
      </p>
      <p class="rules">통과 {{ solvedCount }}/{{ swProblems.length }}문제</p>
      <ul v-if="lastMocks.length" class="history">
        <li v-for="(m, i) in lastMocks" :key="i">
          Day {{ m.day }} 모의고사 · {{ m.passed }}/{{ m.total }} 케이스 · {{ m.minutes }}분
        </li>
      </ul>
    </nav>

    <article ref="statementEl" class="statement">
      <h3>
        {{ problem.title }} <small>{{ swKindName[problem.kind] }}</small>
      </h3>
      <template v-for="(b, i) in lines(problem.statement)" :key="'s' + i">
        <p :class="{ li: b.list }">
          <template v-for="(part, j) in codeParts(b.text)" :key="j">
            <code v-if="part.code">{{ part.t }}</code>
            <template v-else>{{ part.t }}</template>
          </template>
        </p>
      </template>
      <h4>입력</h4>
      <p v-for="(b, i) in lines(problem.input)" :key="'i' + i" class="li">{{ b.text }}</p>
      <h4>출력</h4>
      <p v-for="(b, i) in lines(problem.output)" :key="'o' + i" class="li">
        <template v-for="(part, j) in codeParts(b.text)" :key="j">
          <code v-if="part.code">{{ part.t }}</code>
          <template v-else>{{ part.t }}</template>
        </template>
      </p>
      <div class="io">
        <div>
          <h4>예제 입력</h4>
          <pre>{{ problem.sample.input }}</pre>
        </div>
        <div>
          <h4>예제 출력</h4>
          <pre>{{ problem.sample.output }}</pre>
        </div>
      </div>
      <template v-if="sw.mode === 'practice'">
        <button class="tip-btn" @click="showTip = !showTip">{{ showTip ? '팁 접기' : '막히면 팁 보기' }}</button>
        <p v-if="showTip" class="tip">{{ problem.tip }}</p>
      </template>
    </article>

    <div class="editor">
      <textarea v-model="state.code" spellcheck="false" wrap="off" aria-label="Python 코드" @keydown="onKey" />
      <div class="bar">
        <small>Python · Tab 들여쓰기 · Ctrl+Enter 예제 실행</small>
        <span>
          <button :disabled="state.busy" @click="runSample(sw.current)">예제 실행</button>
          <button
            class="primary"
            :disabled="state.busy || (sw.mode === 'mock' && !!sw.mock?.endedAt)"
            @click="grade(sw.current)"
          >
            {{ state.busy ? '채점 중…' : '채점' }}
          </button>
        </span>
      </div>
      <div class="out">
        <p v-if="!state.sample && !state.graded" class="muted">
          예제 실행은 예제 입력으로 돌려 보고, 채점은 숨은 입력 {{ problem.hidden.length }}개로 모든 케이스를 봐요.
        </p>
        <template v-if="state.sample">
          <p v-if="state.sample.timedOut" class="err">시간 초과: 끝나지 않는 반복문이나 너무 느린 풀이는 아닐까요?</p>
          <pre v-if="state.sample.error" class="err">{{ state.sample.error }}</pre>
          <ul>
            <li v-for="c in state.sample.cases" :key="c.t" :class="c.ok ? 'ok' : 'bad'">
              <b>{{ c.ok ? '✓' : '✗' }} 예제 #{{ c.t }}</b>
              <span v-if="!c.ok">
                — 출력 <code>{{ c.got ?? '(없음)' }}</code>, 정답 <code>{{ c.want }}</code></span
              >
            </li>
          </ul>
          <details v-if="state.sample.stdout">
            <summary>출력 전체</summary>
            <pre>{{ state.sample.stdout }}</pre>
          </details>
        </template>
        <p v-if="state.graded" class="score">
          채점: 숨은 케이스 {{ state.total }}개 중 {{ state.passed }}개 통과
          <template v-if="state.passed === state.total"> · 통과!</template>
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sw {
  display: grid;
  grid-template-columns: 220px minmax(0, 1fr) minmax(0, 1.1fr);
  height: 100%;
  min-height: 0;
  background: #fff;
  font-size: 13px;
}
.side {
  display: flex;
  flex-direction: column;
  gap: 6px;
  overflow-y: auto;
  padding: 10px;
  border-right: 1px solid var(--line);
  background: #f3f9fd;
}
.modes {
  display: flex;
  gap: 4px;
}
.modes button {
  flex: 1;
}
button {
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: 6px;
  background: #fff;
  font: inherit;
  cursor: pointer;
}
button:hover:not(:disabled) {
  border-color: #7cc4f0;
}
button:disabled {
  opacity: 0.4;
  cursor: default;
}
button.on,
button.primary {
  border-color: #111418;
  background: #111418;
  color: #fff;
}
button:focus-visible,
textarea:focus-visible {
  outline: 2px solid #2f8fd0;
  outline-offset: 1px;
}
.clock {
  display: grid;
  gap: 4px;
  padding: 8px;
  border-radius: 8px;
  background: #fff;
  border: 1px solid var(--line);
}
.clock strong {
  font-size: 20px;
  font-variant-numeric: tabular-nums;
}
.clock.low strong {
  color: var(--devil);
}
.clock small {
  color: var(--muted);
}
.prob {
  display: flex;
  align-items: center;
  gap: 6px;
  text-align: left;
}
.prob .p-body {
  display: grid;
  flex: 1;
}
.prob small {
  opacity: 0.7;
}
.badge {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--warn-soft);
  color: #111418;
  font-size: 11px;
  font-weight: 700;
}
.badge.full {
  background: var(--ok-soft);
  color: var(--ok);
}
.rules {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 12px;
  line-height: 1.5;
}
.history {
  margin: 0;
  padding-left: 16px;
  color: var(--muted);
  font-size: 12px;
}
.statement {
  overflow-y: auto;
  padding: 12px 16px;
  line-height: 1.6;
}
.statement h3 {
  margin: 0 0 8px;
  font-size: 16px;
}
.statement h3 small {
  color: var(--muted);
  font-size: 12px;
  font-weight: 500;
}
.statement h4 {
  margin: 12px 0 4px;
  font-size: 13px;
}
.statement p {
  margin: 0 0 4px;
}
.statement p.li {
  padding-left: 12px;
  text-indent: -10px;
}
.statement p.li::before {
  content: '· ';
}
code,
pre {
  font-family: var(--mono);
  font-size: 12px;
}
code {
  padding: 0 4px;
  border-radius: 4px;
  background: #e4f2fb;
}
.io {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
}
pre {
  margin: 0;
  padding: 6px 8px;
  overflow-x: auto;
  border-radius: 6px;
  background: #f3f9fd;
  white-space: pre;
}
.tip-btn {
  margin-top: 12px;
}
.tip {
  padding: 6px 10px;
  border-left: 3px solid #111418;
  background: #f3f9fd;
}
.editor {
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-left: 1px solid var(--line);
}
textarea {
  flex: 1;
  min-height: 0;
  padding: 10px 12px;
  border: 0;
  background: #111418;
  color: #e4f2fb;
  font-family: var(--mono);
  font-size: 13px;
  line-height: 1.5;
  resize: none;
  tab-size: 4;
}
.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 6px 8px;
  border-top: 1px solid var(--line);
  background: #f3f9fd;
}
.bar small {
  color: var(--muted);
}
.out {
  max-height: 40%;
  overflow-y: auto;
  padding: 8px 10px;
  border-top: 1px solid var(--line);
}
.out ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.out .ok b {
  color: var(--ok);
}
.out .bad b,
.err {
  color: var(--devil);
}
.muted {
  color: var(--muted);
}
.score {
  margin: 6px 0 0;
  font-weight: 700;
}
</style>
