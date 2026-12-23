<script setup lang="ts">
import { companyName } from '../data/blackCast'
import GameIcon from './GameIcon.vue'
import BossAvatar from './BossAvatar.vue'
import { computed, onUnmounted, ref, watch } from 'vue'
import { balance } from '../config/balance'
import type { ExamQuestion } from '../data/exam'
import { bosses } from '../data/messages'
import { closeExam, exam, negotiate, negotiationChoices, secondsLeft, submitExam } from '../game/review'
import { store } from '../game/store'
import { won } from '../game/wallet'
import { questionById } from '../game/textbook'
import { examDb, tryQuery } from '../sql/db'
import type { SqlResult } from '../sql/db'

const questions = computed<ExamQuestion[]>(() => exam.questions.map((id) => questionById(id)!))
const answered = computed(() => exam.answers.filter((a) => a !== null && a !== '').length)
const skillName = { git: 'Git', sql: 'SQL', work: '회사 생활' }

// Countdown; the exam is handed in when time is up.
const left = ref(balance.review.examSeconds)
let timer: ReturnType<typeof setInterval> | undefined
watch(
  () => exam.phase,
  (phase) => {
    clearInterval(timer)
    if (phase !== 'exam') return
    left.value = secondsLeft()
    timer = setInterval(() => {
      left.value = secondsLeft()
      if (left.value <= 0) void submitExam()
    }, 500)
  },
  { immediate: true },
)
onUnmounted(() => clearInterval(timer))
const leftText = computed(() => `${Math.floor(left.value / 60)}:${String(left.value % 60).padStart(2, '0')}`)

// Trying out SQL answers before handing in.
const previews = ref<Record<number, { result: SqlResult | null; error: string | null; busy: boolean }>>({})
async function tryAnswer(i: number) {
  const sql = String(exam.answers[i] ?? '')
  if (!sql.trim()) return
  previews.value[i] = { result: null, error: null, busy: true }
  previews.value[i] = { ...(await tryQuery(examDb, sql)), busy: false }
}

function handIn() {
  if (answered.value < questions.value.length && !confirm('아직 안 푼 문제가 있어요. 그래도 제출할까요?')) return
  void submitExam()
}

const choices = computed(() => (exam.result ? negotiationChoices(exam.result) : []))
const newSalary = computed(() =>
  exam.result ? Math.round((store.wallet.salary * (1 + exam.result.raise / 100)) / 10_000) * 10_000 : 0,
)
const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`)
</script>

<template>
  <Transition name="exam">
    <div v-if="exam.phase !== 'idle'" class="veil">
      <section class="paper" role="dialog" aria-label="분기 연봉 평가">
        <header>
          <div>
            <p class="kicker">(주){{ companyName() }} · 분기 연봉 평가</p>
            <h2>Day {{ store.career.day }} 평가 시험</h2>
          </div>
          <div v-if="exam.phase === 'exam'" class="meta">
            <span class="pill">{{ answered }}/{{ questions.length }} 답함</span>
            <span class="pill timer" :class="{ low: left <= 60 }"><GameIcon name="timer" /> {{ leftText }}</span>
          </div>
        </header>

        <!-- Exam -->
        <div v-if="exam.phase === 'exam'" class="body">
          <ol class="questions">
            <li v-for="(q, i) in questions" :key="q.id">
              <p class="q">
                <span class="tag">{{ skillName[q.skill] }}</span>
                {{ q.question }}
              </p>
              <div v-if="q.kind === 'choice'" class="choices">
                <label v-for="(c, j) in q.choices" :key="j" :class="{ on: exam.answers[i] === j }">
                  <input v-model="exam.answers[i]" type="radio" :name="q.id" :value="j" />
                  {{ c }}
                </label>
              </div>
              <div v-else class="sql">
                <textarea
                  v-model="exam.answers[i] as string"
                  spellcheck="false"
                  placeholder="SELECT …"
                  @keydown.ctrl.enter.prevent="tryAnswer(i)"
                />
                <div class="sql-bar">
                  <small>회사 DB 사본에서 실행돼요 (바뀐 내용은 저장되지 않음) · Ctrl+Enter</small>
                  <button @click="tryAnswer(i)">실행해 보기</button>
                </div>
                <div v-if="previews[i]" class="preview">
                  <p v-if="previews[i].busy" class="muted">실행 중…</p>
                  <p v-else-if="previews[i].error" class="error"><GameIcon name="warn" /> {{ previews[i].error }}</p>
                  <table v-else-if="previews[i].result">
                    <thead>
                      <tr>
                        <th v-for="c in previews[i].result!.columns" :key="c">{{ c }}</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(row, r) in previews[i].result!.rows.slice(0, 8)" :key="r">
                        <td v-for="c in previews[i].result!.columns" :key="c">{{ row[c] }}</td>
                      </tr>
                    </tbody>
                  </table>
                  <p v-if="previews[i].result && previews[i].result!.rows.length > 8" class="muted">
                    … 총 {{ previews[i].result!.rows.length }}행
                  </p>
                </div>
              </div>
            </li>
          </ol>
          <footer>
            <button class="primary" @click="handIn">제출하기</button>
          </footer>
        </div>

        <div v-else-if="exam.phase === 'grading'" class="body center">채점 중…</div>

        <!-- Result & negotiation -->
        <div v-else-if="exam.result" class="body">
          <div class="score">
            <div class="grade" :class="exam.result.grade">{{ exam.result.grade }}</div>
            <dl>
              <dt>시험 ({{ Math.round(balance.review.examWeight * 100) }}%)</dt>
              <dd>
                {{ exam.result.exam }}점
                <small>{{ exam.correct.filter(Boolean).length }}/{{ questions.length }} 정답</small>
              </dd>
              <dt>분기 실적 ({{ Math.round((1 - balance.review.examWeight) * 100) }}%)</dt>
              <dd>
                {{ exam.result.performance.total }}점
                <small>
                  호감도 {{ exam.result.performance.affinity }} · 업무 {{ exam.result.performance.missions }} · 장애
                  대응 {{ sign(exam.result.performance.incidents) }} · 공부 {{ exam.result.performance.study }} · 성장
                  {{ exam.result.performance.growth ?? 0 }}
                  <template v-if="exam.result.performance.notes">
                    · 개발 노트 {{ exam.result.performance.notes }}</template
                  ><template v-if="exam.result.performance.certs">
                    · 자격증 {{ exam.result.performance.certs }}</template
                  >
                  <template v-if="exam.result.performance.letters">
                    · 시말서 {{ exam.result.performance.letters }}</template
                  >
                </small>
              </dd>
              <dt>종합</dt>
              <dd class="total">{{ exam.result.total }}점</dd>
            </dl>
          </div>

          <p class="salary">
            연봉 {{ won(store.wallet.salary) }}
            <template v-if="exam.phase === 'result'">
              → <b :class="exam.result.raise >= 0 ? 'up' : 'down'">{{ won(newSalary) }}</b>
              <span>({{ sign(exam.result.raise) }}%)</span>
            </template>
            <template v-else-if="exam.outcome">
              <span>(최종 {{ sign(exam.outcome.raise) }}%)</span>
            </template>
          </p>

          <details class="review">
            <summary>문제별 채점 보기</summary>
            <ol>
              <li v-for="(q, i) in questions" :key="q.id" :class="exam.correct[i] ? 'right' : 'wrong'">
                <b>{{ exam.correct[i] ? '✓' : '✗' }}</b> {{ q.question }}
                <small v-if="q.kind === 'choice'">정답: {{ q.choices[q.answer] }} — {{ q.explain }}</small>
                <small v-else
                  >예시 답: <code>{{ q.expected }}</code></small
                >
              </li>
            </ol>
          </details>

          <div v-if="exam.phase === 'result'" class="nego">
            <p class="nego-title">
              <BossAvatar boss="devil" /> {{ bosses.devil.name }} {{ bosses.devil.title }}: "결과는 이래. 할 말 있어?"
            </p>
            <button v-for="c in choices" :key="c.id" @click="negotiate(c.id)">{{ c.text }}</button>
          </div>

          <div v-else-if="exam.outcome" class="nego">
            <p v-for="(l, i) in exam.outcome.lines" :key="i" class="line" :class="l.from">
              <BossAvatar :boss="l.from" /> {{ l.text }}
            </p>
            <footer>
              <button class="primary" @click="closeExam">확인</button>
            </footer>
          </div>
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
  padding: 24px;
  background: rgba(14, 18, 23, 0.55);
}
.paper {
  display: flex;
  flex-direction: column;
  width: min(780px, 100%);
  max-height: 100%;
  border-radius: var(--radius);
  background: var(--surface);
  box-shadow: 0 24px 60px rgba(14, 18, 23, 0.3);
  overflow: hidden;
}
header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 20px;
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
.timer.low {
  background: var(--devil);
  color: #fff;
}
.body {
  padding: 16px 20px;
  overflow-y: auto;
}
.center {
  padding: 60px;
  text-align: center;
  color: var(--muted);
}
.questions {
  display: flex;
  flex-direction: column;
  gap: 18px;
  margin: 0;
  padding-left: 20px;
}
.q {
  margin: 0 0 8px;
  font-weight: 600;
  line-height: 1.5;
}
.tag {
  margin-right: 6px;
  padding: 2px 8px;
  border-radius: 999px;
  background: var(--accent-soft);
  font-size: 11px;
  font-weight: 700;
  color: var(--muted);
}
.choices {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.choices label {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  font-size: 14px;
  cursor: pointer;
}
.choices label.on {
  border-color: var(--sky-strong);
  background: var(--sky-soft);
}
.sql textarea {
  width: 100%;
  height: 70px;
  padding: 8px 10px;
  border: 0;
  border-radius: var(--radius-sm) var(--radius-sm) 0 0;
  background: var(--term-bg);
  color: #e8eef4;
  font-family: var(--mono);
  font-size: 13px;
  resize: vertical;
  box-sizing: border-box;
}
.sql-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 5px 8px;
  border-radius: 0 0 var(--radius-sm) var(--radius-sm);
  background: var(--surface-2);
}
.sql-bar small,
.muted {
  color: var(--faint);
  font-size: 12px;
}
.sql-bar button {
  padding: 4px 10px;
  border: 1px solid var(--line);
  border-radius: 7px;
  background: var(--surface);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.preview {
  margin-top: 6px;
  overflow-x: auto;
}
.preview table {
  border-collapse: collapse;
  font-family: var(--mono);
  font-size: 12px;
}
.preview th,
.preview td {
  padding: 3px 8px;
  border: 1px solid var(--line);
  text-align: left;
}
.preview th {
  background: var(--sky-soft);
}
.error {
  margin: 0;
  color: var(--devil);
  font-family: var(--mono);
  font-size: 12px;
}
footer {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
button.primary {
  padding: 10px 22px;
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--accent);
  color: #fff;
  font: inherit;
  font-weight: 700;
  cursor: pointer;
}
.score {
  display: flex;
  align-items: center;
  gap: 24px;
}
.grade {
  display: grid;
  place-items: center;
  width: 96px;
  height: 96px;
  flex: none;
  border-radius: 24px;
  background: var(--sky-soft);
  font-size: 52px;
  font-weight: 800;
}
.grade.S,
.grade.A {
  background: var(--ok-soft);
  color: var(--ok);
}
.grade.C {
  background: var(--warn-soft);
  color: var(--warn);
}
.grade.D {
  background: var(--devil-soft);
  color: var(--devil);
}
.score dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 6px 14px;
  margin: 0;
  font-size: 14px;
}
.score dt {
  color: var(--muted);
}
.score dd {
  margin: 0;
  font-weight: 700;
}
.score small {
  margin-left: 6px;
  color: var(--faint);
  font-weight: 400;
}
.score .total {
  font-size: 18px;
}
.salary {
  margin: 16px 0 10px;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  background: var(--surface-2);
  font-size: 15px;
}
.salary .up {
  color: var(--ok);
}
.salary .down {
  color: var(--devil);
}
.salary span {
  margin-left: 4px;
  color: var(--muted);
}
.review {
  margin-bottom: 12px;
  font-size: 13px;
}
.review summary {
  cursor: pointer;
  color: var(--sky-strong);
}
.review ol {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding-left: 18px;
}
.review small {
  display: block;
  color: var(--muted);
}
.review .right b {
  color: var(--ok);
}
.review .wrong b {
  color: var(--devil);
}
.nego {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.nego-title {
  margin: 0 0 4px;
  font-weight: 600;
}
.nego > button {
  padding: 10px 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius-sm);
  background: var(--surface);
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.nego > button:hover {
  border-color: var(--sky-strong);
  background: var(--sky-soft);
}
.line {
  align-self: flex-start;
  margin: 0;
  padding: 8px 12px;
  border-radius: 12px;
}
.line.angel {
  background: var(--angel-soft);
}
.line.devil {
  background: var(--devil-soft);
}
.exam-enter-active,
.exam-leave-active {
  transition: opacity 0.25s;
}
.exam-enter-from,
.exam-leave-to {
  opacity: 0;
}
</style>
