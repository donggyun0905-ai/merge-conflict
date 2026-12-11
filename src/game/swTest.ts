import { computed, reactive } from 'vue'
import { judgeSw } from '../contest/swJudge'
import type { SwRunResult } from '../contest/swJudge'
import { swMockPairs, swProblemById, swProblems, swTemplate } from '../data/swTest'
import { addMastery } from './mastery'
import { note, store } from './store'

/** The real test: two problems in 240 minutes. */
export const MOCK_MINUTES = 240
/** Python mastery for the first full solve of a problem (study gives small rewards only). */
export const SOLVE_MASTERY = 2

export interface SwProblemState {
  code: string
  /** Last run on the sample input. */
  sample: SwRunResult | null
  /** Last grading: hidden cases passed out of all. */
  passed: number
  total: number
  graded: boolean
  busy: boolean
}

export const sw = reactive({
  mode: 'practice' as 'practice' | 'mock',
  current: swProblems[0]!.id,
  states: {} as Record<string, SwProblemState>,
  /** The mock exam in progress or just ended. */
  mock: null as null | { problems: string[]; startedAt: number; endedAt: number | null },
})

export function stateOf(id: string): SwProblemState {
  sw.states[id] ??= { code: swTemplate, sample: null, passed: 0, total: 0, graded: false, busy: false }
  return sw.states[id]
}

export const isSolved = (id: string) => store.swTest.solved.includes(id)

/** Run on the sample input (not graded). */
export async function runSample(id: string) {
  const p = swProblemById[id]
  const s = stateOf(id)
  if (!p || s.busy) return
  s.busy = true
  try {
    s.sample = await judgeSw(s.code, p.sample)
  } finally {
    s.busy = false
  }
}

/** Grade on the hidden inputs. The first full pass counts as solved. */
export async function grade(id: string) {
  const p = swProblemById[id]
  const s = stateOf(id)
  if (!p || s.busy) return
  if (sw.mode === 'mock' && sw.mock?.endedAt) return
  s.busy = true
  try {
    let passed = 0
    let total = 0
    for (const file of p.hidden) {
      const r = await judgeSw(s.code, file)
      passed += r.cases.filter((c) => c.ok).length
      total += r.cases.length
    }
    // In a mock exam the best submission stays, like the real test's last-correct rule.
    s.passed = sw.mode === 'mock' ? Math.max(s.passed, passed) : passed
    s.total = total
    s.graded = true
    if (passed === total && !isSolved(id)) {
      store.swTest.solved.push(id)
      const gained = addMastery('python', SOLVE_MASTERY)
      note('angel', `SW역량테스트 연습 "${p.title}" 통과${gained ? ` · Python +${gained}` : ''}`)
    }
  } finally {
    s.busy = false
  }
}

// ── Mock exam ──

/** Seconds left in the mock exam (0 when there is none). */
export function mockSecondsLeft(now = Date.now()): number {
  if (!sw.mock) return 0
  const end = sw.mock.startedAt + MOCK_MINUTES * 60_000
  return Math.max(0, Math.ceil((end - (sw.mock.endedAt ?? now)) / 1000))
}

/** Start a mock exam: the next pair of problems, fresh code. */
export function startMock(now = Date.now()) {
  const pair = swMockPairs[store.swTest.mocks.length % swMockPairs.length]!
  for (const id of pair)
    sw.states[id] = { code: swTemplate, sample: null, passed: 0, total: 0, graded: false, busy: false }
  sw.mock = { problems: [...pair], startedAt: now, endedAt: null }
  sw.mode = 'mock'
  sw.current = pair[0]
}

export const mockScore = computed(() => {
  const ids = sw.mock?.problems ?? []
  const passed = ids.reduce((n, id) => n + (sw.states[id]?.passed ?? 0), 0)
  const total = ids.reduce((n, id) => n + countCases(id), 0)
  return {
    passed,
    total,
    full: ids.filter((id) => sw.states[id]?.total && sw.states[id]!.passed === sw.states[id]!.total).length,
  }
})

/** Hidden test cases of a problem (every `#t` in its expected outputs). */
export function countCases(id: string): number {
  return swProblemById[id]!.hidden.reduce((n, f) => n + (f.output.match(/^#\d+/gm)?.length ?? 0), 0)
}

/** Hand in (or time is up): record it. */
export function finishMock(now = Date.now()) {
  if (!sw.mock || sw.mock.endedAt) return
  const end = Math.min(now, sw.mock.startedAt + MOCK_MINUTES * 60_000)
  sw.mock.endedAt = end
  const { passed, total, full } = mockScore.value
  const minutes = Math.round((end - sw.mock.startedAt) / 60_000)
  store.swTest.mocks.push({ day: store.career.day, problems: [...sw.mock.problems], passed, total, minutes })
  note('angel', `SW역량테스트 모의고사: 2문제 중 ${full}문제 완전 통과 (${passed}/${total} 케이스, ${minutes}분)`)
}

/** Back to practice after a mock exam. */
export function leaveMock() {
  if (sw.mock && !sw.mock.endedAt) return
  sw.mock = null
  sw.mode = 'practice'
}
