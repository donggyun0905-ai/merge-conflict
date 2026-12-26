import { computed, reactive } from 'vue'
import { balance } from '../config/balance'
import type { BossId } from '../data/messages'
import { bosses } from '../data/messages'
import { blackRequirements, promotionFrom } from '../data/promotions'
import type { InterviewQuestion, PromotionContext, PromotionDef } from '../data/promotions'
import { rankById } from '../data/ranks'
import { emit, on } from './events'
import { note, post, say, store } from './store'
import { onPath } from './path'
import { careerHire, heldBack, onBlack, optionalTraining, ownWork, rankFloor } from './black'
import { won } from './wallet'
import { staffLabel } from '../data/staff'
import { assign } from './work'
import { maybeShowEnding } from './ending'
import { bossFor } from '../data/bosses'
import { masteryOf } from './mastery'

const P = balance.promotion
const MA = balance.mastery

/** The next step up from the current rank, if the game has one. */
export const nextPromotion = computed<PromotionDef | null>(() => promotionFrom[store.career.rank] ?? null)

/** The task before the interview: at the subsidiary, the boss that stands in front of this rank. */
export const taskOf = (def: PromotionDef): string => (onBlack() && bossFor(def.from)?.missionId) || def.missionId
/** Passed already (in an earlier attempt, or before there was a boss). */
const taskDone = (def: PromotionDef) => !!(store.records[taskOf(def)] ?? store.records[def.missionId])

/** Days worked before joining, counted for a 경력직 slot's promotions once it is at 본사. */
const creditDays = () => (careerHire() && !onBlack() ? balance.black.creditDays : 0)

export function promotionContext(): PromotionContext {
  const stars = Object.values(store.records).reduce((sum, r) => sum + r.stars, 0)
  return {
    day: store.career.day + creditDays(),
    // A 경력직 slot passes the 기초 교육 among a rank's work without taking it.
    done: (id) => !!store.records[id] || optionalTraining(id),
    own: ownWork,
    held: heldBack,
    stars,
    affinity: store.affinity,
    lastGrade: store.review.history.at(-1)?.grade ?? null,
    incidentsResolved: Object.values(store.incidentLog).filter((s) => s === 'resolved').length,
    learned: Object.keys(store.textbook.learned).length,
    reviews: store.review.history.length,
    capstones: store.capstone.history.length,
  }
}

/** Each requirement of the next promotion and whether it is met now. */
export function requirementStatus(): { label: string; met: boolean }[] {
  const def = nextPromotion.value
  if (!def) return []
  const ctx = promotionContext()
  const asked = (onBlack() && blackRequirements[def.from]) || def.requirements
  return asked.map((r) => ({
    label: r.days && creditDays() ? `${r.label} (경력 ${creditDays()}일 포함)` : r.label,
    met: r.met(ctx),
  }))
}

export function eligible(): boolean {
  return (
    !onPath('founder') &&
    !!nextPromotion.value &&
    store.promotion.stage === null &&
    store.career.day >= store.promotion.nextTryDay &&
    requirementStatus().every((r) => r.met)
  )
}

/** HR opens a promotion review: first the task. */
export function beginPromotion() {
  const def = nextPromotion.value
  if (!def || store.promotion.stage) return
  store.promotion.to = def.to
  store.flags.dbAccess = true
  note('angel', `${staffLabel('eunbi')}: ${rankById[def.to].name} 진급 심사 대상자로 선정되었습니다`)
  emit('promotion.started', { to: def.to })
  if (taskDone(def)) {
    // The task was passed in an earlier attempt: straight to the interview.
    store.promotion.stage = 'interview'
    post({
      from: 'angel',
      text: '진급 심사 재도전이에요! 과제는 지난번에 통과했으니 바로 면접이에요. 포털에서 시작해요.',
    })
  } else {
    store.promotion.stage = 'task'
    post({
      from: 'angel',
      text: `축하해요, ${rankById[def.to].name} 진급 심사 대상이에요! 먼저 진급 과제부터 할게요`,
    })
    assign(taskOf(def))
  }
}

// ── Interview ──

export interface PromotionResult {
  task: number
  interview: number
  letters: BossId[]
  portfolio: number
  total: number
  passed: boolean
}

export const interview = reactive({
  phase: 'idle' as 'idle' | 'question' | 'reply' | 'result',
  index: 0,
  /** Right or wrong, per question. */
  good: [] as boolean[],
  /** Per question: option indexes hidden by a friendly boss. */
  hidden: [] as number[][],
  /** Per question: the order the options are shown in (option indexes). */
  order: [] as number[][],
  reply: '',
  result: null as PromotionResult | null,
})

export const currentQuestion = computed<InterviewQuestion | null>(
  () => nextPromotion.value?.interview[interview.index] ?? null,
)

export function startInterview() {
  const def = nextPromotion.value
  if (!def || store.promotion.stage !== 'interview' || interview.phase !== 'idle') return
  Object.assign(interview, {
    phase: 'question',
    index: 0,
    good: [],
    // A boss who likes you, or knowing the question's stack well (mastery), takes one wrong answer
    // off the table.
    hidden: def.interview.map((q) => {
      const wrong = q.options.map((o, i) => (o.good ? -1 : i)).filter((i) => i >= 0)
      // 한결 at 인연 100 takes one more off her own questions (8-1).
      const hide =
        Number(store.affinity[q.from] >= P.hintAffinity) +
        Number(masteryOf(q.stack) >= MA.interviewHint) +
        Number(q.from === 'angel' && store.affinity.angel >= 100)
      // Always leave one wrong answer, so there is still a choice to make.
      return wrong.slice(0, Math.min(hide, wrong.length - 1))
    }),
    order: def.interview.map((q) => shuffle(q.options.map((_, i) => i))),
    reply: '',
    result: null,
  })
  store.examOpen = true
}

function shuffle<T>(list: T[]): T[] {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[list[i], list[j]] = [list[j]!, list[i]!]
  }
  return list
}

export function answerInterview(option: number) {
  const q = currentQuestion.value
  const o = q?.options[option]
  if (!q || !o || interview.phase !== 'question') return
  interview.good.push(o.good)
  interview.reply = o.reply
  interview.phase = 'reply'
}

export function nextQuestion() {
  const def = nextPromotion.value
  if (!def || interview.phase !== 'reply') return
  if (interview.index + 1 < def.interview.length) {
    interview.index += 1
    interview.phase = 'question'
  } else {
    finishInterview(def)
  }
}

export function scorePromotion(def: PromotionDef, rightAnswers: number): PromotionResult {
  const task = taskDone(def) ? P.taskPoints : 0
  const interviewScore = Math.round((rightAnswers / Math.max(1, def.interview.length)) * P.interviewPoints)
  const letters = (['angel', 'devil'] as BossId[]).filter((b) => store.affinity[b] >= P.letterAffinity)
  const portfolio = Math.min(store.stats.portfolio * P.portfolioPoints, P.portfolioCap)
  const total = Math.min(100, task + interviewScore + letters.length * P.letterPoints + portfolio)
  return { task, interview: interviewScore, letters, portfolio, total, passed: total >= P.passScore }
}

function finishInterview(def: PromotionDef) {
  const result = scorePromotion(def, interview.good.filter(Boolean).length)
  interview.result = result
  interview.phase = 'result'
  store.promotion.history.push({ day: store.career.day, to: def.to, score: result.total, passed: result.passed })
  store.promotion.stage = null
  store.promotion.to = null
  if (result.passed) promote(def)
  else {
    store.promotion.nextTryDay = store.career.day + P.retryAfterDays
    say('devil', `${result.total}점. 이번엔 아니야. 다음 분기에 다시 보자.`)
    say('angel', '아쉬워요… 하지만 거의 다 왔어요. 기록실에서 연습하고 다시 도전해요!')
  }
}

/** The new rank, the new salary and a small ceremony. */
export function promote(def: PromotionDef) {
  const from = store.career.rank
  store.career.rank = def.to
  const floor = rankFloor(def.to)
  const raised = Math.round((store.wallet.salary * (1 + P.minRaise / 100)) / 10_000) * 10_000
  store.wallet.salary = Math.max(floor, raised)
  const name = rankById[def.to].name
  store.banner = { kicker: '승진', title: def.to === 'cto' ? name : `${name} 개발자` }
  note('angel', `${name} 승진 · 연봉 ${won(store.wallet.salary)}`)
  say('angel', `${name} 승진 축하해요!! 오늘 저녁은 제가 쏠게요`)
  say('devil', `${name}부터는 핑계 안 통해. 기대한다.`)
  emit('career.promoted', { from, to: def.to })
}

/** Leave the interview room. */
export function closeInterview() {
  if (interview.phase !== 'result') return
  interview.phase = 'idle'
  store.examOpen = false
  store.clock = Math.min(balance.lastMinute, store.clock + 60)
  maybeShowEnding()
}

export const interviewer = computed(() => (currentQuestion.value ? bosses[currentQuestion.value.from] : null))

export function installPromotionRules() {
  on('day.started', () => {
    if (eligible()) beginPromotion()
  })

  on('mission.completed', ({ missionId }) => {
    const def = nextPromotion.value
    if (!def || store.promotion.stage !== 'task' || ![taskOf(def), def.missionId].includes(missionId)) return
    store.promotion.stage = 'interview'
  })
}
