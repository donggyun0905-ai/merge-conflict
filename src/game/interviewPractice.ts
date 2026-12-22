import { computed, reactive } from 'vue'
import { interviewTopics, practiceQuestions } from '../data/interview'
import type { FollowUp, InterviewTopicId, InterviewTurn, PracticeQuestion } from '../data/interview'
import { store } from './store'
import { addWeak, easeWeak } from './weak'

/**
 * 면접 연습 (업무 포털): the interviewer asks, the player answers in their own words, and up to two
 * follow-up questions come, the first about something the answer left out. Then the answers are laid
 * beside what a good answer says. Not the promotion interview (promotion.ts): nothing is won or lost.
 * What the player writes stays on the screen only; the save keeps just the scores.
 */

export const PRACTICE = {
  /** Questions in one topic's practice, and in the mixed mock interview. */
  perTopic: 3,
  mock: ['project', 'data', 'data', 'cs', 'people'] as const,
  followUps: 2,
  maxChars: 1000,
  /** From this share of the points, a question counts as ready. */
  readyPct: 75,
}
const DATA_TOPICS: InterviewTopicId[] = ['sql', 'spark', 'kafka', 'pipeline']

export interface TurnResult {
  turn: InterviewTurn
  followUp: boolean
  said: string
  /** Answered out loud: nothing to read, so the player checks the points themselves. */
  spoken: boolean
  /** Per point: said or not (found by its words, the player can correct it). */
  hits: boolean[]
}

export const session = reactive({
  phase: 'idle' as 'idle' | 'question' | 'feedback' | 'result',
  /** The topic, or null for the mixed mock interview. */
  topic: null as InterviewTopicId | null,
  questions: [] as PracticeQuestion[],
  index: 0,
  /** The turns answered so far, per question. */
  turns: [] as TurnResult[][],
  /** The follow-up being asked (null: the question itself). */
  followUp: null as FollowUp | null,
})

export const question = computed<PracticeQuestion | null>(() => session.questions[session.index] ?? null)
export const turn = computed<InterviewTurn | null>(() => session.followUp ?? question.value)
export const answered = computed<TurnResult[]>(() => session.turns[session.index] ?? [])

export const readAnswer = (t: InterviewTurn, said: string): boolean[] => t.points.map((p) => p.words.test(said))

/** What to ask next: first something the main answer missed, then the ones that dig deeper. */
export function nextFollowUp(q: PracticeQuestion, turns: TurnResult[]): FollowUp | null {
  const main = turns[0]
  if (!main || turns.length > PRACTICE.followUps) return null
  const asked = (f: FollowUp) => turns.some((t) => t.turn.ask === f.ask)
  const open = q.followUps.filter((f) => !asked(f))
  const missed = main.spoken ? undefined : open.find((f) => f.ifMissed !== undefined && !main.hits[f.ifMissed])
  return missed ?? open.find((f) => f.ifMissed === undefined) ?? null
}

/** Points said, of all the points asked about, in percent. */
export function percent(turns: TurnResult[]): number {
  const hits = turns.flatMap((t) => t.hits)
  return hits.length ? Math.round((hits.filter(Boolean).length / hits.length) * 100) : 0
}

const bestOf = (id: string) => store.interviewPractice.best[id]

/** Never asked first, then the weakest; ties in random order. */
function pick(pool: PracticeQuestion[], n: number): PracticeQuestion[] {
  return pool
    .map((q) => ({ q, best: bestOf(q.id) ?? -1, tie: Math.random() }))
    .sort((a, b) => a.best - b.best || a.tie - b.tie)
    .slice(0, n)
    .map((x) => x.q)
}

function mockQuestions(): PracticeQuestion[] {
  const out: PracticeQuestion[] = []
  for (const slot of PRACTICE.mock) {
    const used = new Set(out.map((q) => q.topic))
    const topics = slot === 'data' ? DATA_TOPICS.filter((t) => !used.has(t)) : [slot]
    out.push(
      ...pick(
        practiceQuestions.filter((q) => topics.includes(q.topic)),
        1,
      ),
    )
  }
  return out
}

/** Why it cannot start now, or null. */
export function practiceBlocker(): string | null {
  if (store.incident) return '긴급 장애가 끝난 뒤에 할 수 있어요.'
  if (store.examOpen) return '지금은 다른 화면이 열려 있어요.'
  return null
}

/** Start practising a topic, or the mixed mock interview (null). The game clock waits. */
export function startPractice(topic: InterviewTopicId | null): boolean {
  if (session.phase !== 'idle' || practiceBlocker()) return false
  const questions = topic
    ? pick(
        practiceQuestions.filter((q) => q.topic === topic),
        PRACTICE.perTopic,
      )
    : mockQuestions()
  Object.assign(session, { phase: 'question', topic, questions, index: 0, turns: questions.map(() => []) })
  session.followUp = null
  store.examOpen = true
  return true
}

/** Answer the question on screen. An empty answer is "모르겠어요"; `spoken`: said out loud. */
export function answerPractice(text: string, spoken = false) {
  const q = question.value
  const t = turn.value
  if (!q || !t || session.phase !== 'question') return
  const said = spoken ? '' : text.trim().slice(0, PRACTICE.maxChars)
  const turns = session.turns[session.index]!
  turns.push({ turn: t, followUp: !!session.followUp, said, spoken, hits: readAnswer(t, said) })
  session.followUp = nextFollowUp(q, turns)
  if (!session.followUp) session.phase = 'feedback'
}

/** The player corrects a point: said it in other words, or not really. */
export function togglePoint(turnIndex: number, point: number) {
  const t = answered.value[turnIndex]
  if (!t || session.phase !== 'feedback') return
  t.hits[point] = !t.hits[point]
}

/** From the feedback to the next question, or to the result. The best score is kept. */
export function nextPractice() {
  const q = question.value
  if (!q || session.phase !== 'feedback') return
  const said = percent(answered.value)
  if (said >= PRACTICE.readyPct) easeWeak(q.chapters[0])
  else addWeak(q.chapters[0], 'interview')
  store.interviewPractice.best[q.id] = Math.max(bestOf(q.id) ?? 0, said)
  if (session.index + 1 < session.questions.length) {
    session.index += 1
    session.phase = 'question'
  } else {
    store.interviewPractice.count += 1
    session.phase = 'result'
  }
}

/** Leave, also halfway (questions already looked back on keep their scores). */
export function closePractice() {
  if (session.phase === 'idle') return
  Object.assign(session, { phase: 'idle', topic: null, questions: [], index: 0, turns: [], followUp: null })
  store.examOpen = false
}

/** Per topic: questions ready, of how many. */
export const topicProgress = computed(() =>
  interviewTopics.map((t) => {
    const all = practiceQuestions.filter((q) => q.topic === t.id)
    return { topic: t, total: all.length, ready: all.filter((q) => (bestOf(q.id) ?? 0) >= PRACTICE.readyPct).length }
  }),
)
