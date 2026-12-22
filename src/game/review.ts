import { learnedQuestions, questionById } from './textbook'
import { addWeak, chapterOfQuestion, easeWeak } from './weak'
import { LETTER_PENALTY } from '../data/discipline'
import { reactive } from 'vue'
import { balance } from '../config/balance'
import { examQuestions } from '../data/exam'
import type { ExamQuestion } from '../data/exam'
import { examDb, sameRows } from '../sql/db'
import { emit, on } from './events'
import { adjustAffinity, post, say, store } from './store'
import { onPath } from './path'
import type { ReviewRecord } from './store'
import { won } from './wallet'
import { intelligence } from './mastery'
import { certPoints } from './shop'
import { notesReviewPoints } from './notes'
import { takeDevilRaise } from './bondScenes'
import { legalDone } from './legal'

const R = balance.review

let random = Math.random
/** Replace the dice (tests). */
export function setReviewRandom(fn: () => number) {
  random = fn
}

export const isReviewDay = (day: number) => day > 0 && day % R.everyDays === 0

// ── Performance: what the player did this quarter ──

export interface Performance {
  affinity: number
  missions: number
  incidents: number
  study: number
  /** 지능 gained this quarter (mastery). */
  growth: number
  /** Points lost for 시말서 handed in this quarter (0 or less). */
  letters: number
  /** Certificates bought at the mall (game/shop.ts); missing in old results. */
  certs?: number
  /** 개발일지 · ADR written this quarter (game/notes.ts); missing in old results. */
  notes?: number
  total: number
}

const MA = balance.mastery

const clamp = (n: number, lo = 0, hi = 100) => Math.min(hi, Math.max(lo, Math.round(n)))

export function performance(): Performance {
  const q = store.review.quarter
  const affinity = ((store.affinity.angel + store.affinity.devil) / 2) * 0.4
  const missions = Math.min(q.missions, 5) * 6
  const incidents = clamp((q.incidentsResolved - q.incidentsFailed) * 15, -30, 30)
  const study = Math.min(store.stats.study - q.studyAtStart, 5) * 2
  // Saves from before mastery start the quarter at today's 지능.
  const grown = intelligence.value - (q.intelligenceAtStart ?? intelligence.value)
  const growth = Math.round(Math.min(MA.reviewCap, Math.max(0, grown) * MA.reviewPerPoint))
  // Saves from before 시말서 have no count yet.
  const letters = 0 - Math.min(q.letters ?? 0, 3) * LETTER_PENALTY
  const certs = certPoints()
  const notes = notesReviewPoints()
  const parts = { affinity: Math.round(affinity), missions, incidents, study, growth, letters, certs, notes }
  return { ...parts, total: clamp(affinity + missions + incidents + study + growth + letters + certs + notes) }
}

export function gradeFor(total: number) {
  return R.grades.find((g) => total >= g.min) ?? R.grades[R.grades.length - 1]!
}

export const totalScore = (exam: number, perf: number) => Math.round(exam * R.examWeight + perf * (1 - R.examWeight))

// ── The exam ──

export interface ReviewResult {
  exam: number
  performance: Performance
  total: number
  grade: string
  /** Salary change in % before negotiating. */
  raise: number
}

export type NegotiationChoice = 'accept' | 'push' | 'plea'

export const exam = reactive({
  phase: 'idle' as 'idle' | 'exam' | 'grading' | 'result' | 'done',
  questions: [] as string[],
  answers: [] as (number | string | null)[],
  correct: [] as boolean[],
  startedAt: 0,
  result: null as ReviewResult | null,
  /** After negotiating: what was said and the final raise. */
  outcome: null as { lines: { from: 'angel' | 'devil'; text: string }[]; raise: number } | null,
})

function shuffle<T>(list: T[]): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

/** Questions on what the player has met: general ones plus those of missions they finished. */
export function pickQuestions(): ExamQuestion[] {
  const known = (q: ExamQuestion) => !q.missionId || !!store.records[q.missionId]
  // Learned textbook chapters add their check questions to the pool.
  const pool = [...examQuestions, ...learnedQuestions()]
  const choice = shuffle(pool.filter((q) => q.kind === 'choice' && known(q))).slice(0, R.choiceQuestions)
  const sql = store.flags.dbAccess
    ? shuffle(examQuestions.filter((q) => q.kind === 'sql' && known(q))).slice(0, R.sqlQuestions)
    : []
  return [...choice, ...sql]
}

export function startExam() {
  if (!store.review.due || exam.phase === 'exam') return
  const qs = pickQuestions()
  Object.assign(exam, {
    phase: 'exam',
    questions: qs.map((q) => q.id),
    answers: qs.map(() => null),
    correct: [],
    startedAt: Date.now(),
    result: null,
    outcome: null,
  })
  store.examOpen = true
}

async function isCorrect(q: ExamQuestion, answer: number | string | null): Promise<boolean> {
  if (answer === null || answer === '') return false
  if (q.kind === 'choice') return answer === q.answer
  return sameRows(examDb, String(answer), q.expected, q.ordered)
}

/** Score the exam and the quarter. */
export async function submitExam() {
  if (exam.phase !== 'exam') return
  exam.phase = 'grading'
  const qs = exam.questions.map((id) => questionById(id)!)
  exam.correct = await Promise.all(qs.map((q, i) => isCorrect(q, exam.answers[i] ?? null)))
  qs.forEach((q, i) => (exam.correct[i] ? easeWeak(chapterOfQuestion(q)) : addWeak(chapterOfQuestion(q), 'exam')))
  const score = qs.length ? Math.round((exam.correct.filter(Boolean).length / qs.length) * 100) : 0
  exam.result = scoreReview(score)
  exam.phase = 'result'
}

export function scoreReview(examScore: number): ReviewResult {
  const perf = performance()
  const total = totalScore(examScore, perf.total)
  const g = gradeFor(total)
  return { exam: examScore, performance: perf, total, grade: g.grade, raise: g.raise }
}

/** Negotiation options after seeing the result. */
export function negotiationChoices(result: ReviewResult): { id: NegotiationChoice; text: string }[] {
  const list: { id: NegotiationChoice; text: string }[] = [
    { id: 'accept', text: '알겠습니다. 그대로 받아들이겠습니다.' },
  ]
  if (result.raise >= 0) list.push({ id: 'push', text: '이번 분기 성과를 봐서… 조금만 더 올려 주실 수 있을까요?' })
  else list.push({ id: 'plea', text: '다음 분기엔 꼭 만회하겠습니다. 이번만 동결해 주실 수 없을까요?' })
  return list
}

/** Settle the salary and close the review. */
export function negotiate(choice: NegotiationChoice) {
  const result = exam.result
  if (!result || exam.phase !== 'result') return
  const lines: { from: 'angel' | 'devil'; text: string }[] = []
  let raise = result.raise
  const avg = (store.affinity.angel + store.affinity.devil) / 2

  if (choice === 'push') {
    if (avg >= R.pushNeedsAffinity) {
      raise += R.pushBonus
      lines.push({ from: 'devil', text: `…좋아. 이번 분기는 인정할게. ${R.pushBonus}%p 더 얹어 주지.` })
      lines.push({ from: 'angel', text: '축하해요! 평소에 잘해 둔 덕분이에요' })
    } else {
      adjustAffinity('devil', -R.pushFailPenalty)
      lines.push({ from: 'devil', text: '지금 이 점수로? 협상은 실적 있는 사람이 하는 거야.' })
    }
  } else if (choice === 'plea') {
    if (store.affinity.angel >= R.pleaNeedsAngel) {
      raise = 0
      lines.push({ from: 'angel', text: '실장님, 이번 분기에 사고 대응도 하고 고생 많았어요. 동결로 해 주세요.' })
      lines.push({ from: 'devil', text: '…팀장이 그렇게까지 말하면. 이번만이야. 다음 분기엔 없어.' })
    } else {
      lines.push({ from: 'devil', text: '숫자는 숫자야. 다음 분기에 실력으로 보여 줘.' })
    }
  } else {
    lines.push(
      raise > 0
        ? { from: 'angel', text: '수고 많았어요! 다음 분기도 같이 잘해 봐요' }
        : raise === 0
          ? { from: 'devil', text: '동결이야. 현상 유지는 퇴보랑 같아.' }
          : { from: 'devil', text: '삭감이야. 다음 분기에도 이러면 면담할 거야.' },
    )
  }

  // 마도진 at 인연 100: once, a little more (8-1).
  const extra = takeDevilRaise()
  if (extra) {
    raise += extra
    lines.push({ from: 'devil', text: `…그리고 이번엔 내가 ${extra}%p 더 얹지. 한 번뿐이야.` })
  }
  applyReview(result, raise)
  exam.outcome = { lines, raise }
  exam.phase = 'done'
}

function applyReview(result: ReviewResult, raise: number) {
  const before = store.wallet.salary
  const after = Math.round((before * (1 + raise / 100)) / 10_000) * 10_000
  store.wallet.salary = after
  const record: ReviewRecord = {
    day: store.career.day,
    exam: result.exam,
    performance: result.performance.total,
    total: result.total,
    grade: result.grade,
    raise,
    salaryAfter: after,
    legal: legalDone(),
  }
  store.review.history.push(record)
  store.review.due = false
  store.review.quarter = {
    startDay: store.career.day + 1,
    missions: 0,
    incidentsResolved: 0,
    incidentsFailed: 0,
    studyAtStart: store.stats.study,
    letters: 0,
    intelligenceAtStart: intelligence.value,
  }
  const sign = raise > 0 ? `+${raise}` : `${raise}`
  post({ from: 'angel', text: `분기 평가 결과: ${result.grade}등급 · 연봉 ${sign}% → ${won(after)}` })
  if (!record.legal)
    post({
      from: 'angel',
      text: '올해 법정 의무교육은 "미이수" 로 기록됐어요. 그룹웨어 `의무교육` 탭에서 언제든 마칠 수 있어요.',
    })
  // Two D grades in a row: the devil wants a word.
  const last = store.review.history.slice(-2)
  if (last.length === 2 && last.every((r) => r.grade === 'D')) {
    say('devil', '두 분기 연속 D야. 내일 아침 9시, 내 자리로 와. 면담이야.')
  }
  emit('review.finished', { grade: result.grade, raise })
}

/** Leave the exam screen; the review took a while. */
export function closeExam() {
  if (exam.phase === 'exam' || exam.phase === 'grading') return
  exam.phase = 'idle'
  store.examOpen = false
  store.clock = Math.min(balance.lastMinute, store.clock + R.minutes)
}

/** Seconds left on the exam. */
export const secondsLeft = () => Math.max(0, R.examSeconds - Math.floor((Date.now() - exam.startedAt) / 1000))

export function installReviewRules() {
  on('day.started', ({ day }) => {
    if (!isReviewDay(day) || onPath('founder')) return
    store.review.due = true
    post({
      from: 'angel',
      at: '09:01',
      text: '오늘은 분기 연봉 평가 날이에요! 포털에서 평가 시험을 볼 수 있어요. 퇴근 전에 꼭 봐요',
    })
  })

  // Quarter performance
  on('mission.completed', () => (store.review.quarter.missions += 1))
  on('incident.resolved', () => (store.review.quarter.incidentsResolved += 1))
  on('incident.failed', () => (store.review.quarter.incidentsFailed += 1))

  // Going home without taking the exam: graded on performance alone.
  on('day.ended', () => {
    if (!store.review.due) return
    say('devil', '평가 시험을 안 보고 퇴근해? 시험 점수는 0점 처리야.')
    applyReview(scoreReview(0), gradeFor(totalScore(0, performance().total)).raise)
  })
}
