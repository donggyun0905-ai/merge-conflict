import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { promotionFrom } from '../data/promotions'
import { rankById } from '../data/ranks'
import { rankTrack } from '../data/campaign'
import { chapters } from '../data/textbook'
import { startDay } from '../game/career'
import { completeWork } from '../game/debug'
import {
  answerInterview,
  closeInterview,
  currentQuestion,
  eligible,
  interview,
  nextQuestion,
  scorePromotion,
  startInterview,
} from '../game/promotion'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import type { MissionRecord } from '../game/store'
import { setRandom } from '../game/visits'

const record = (stars: number): MissionRecord => ({
  doneAt: 'Day 1 10:00',
  runs: 1,
  stars,
  bestSeconds: 60,
  bestCommands: 5,
})
const def = promotionFrom.intern!

/** An intern who meets every requirement. */
function readyIntern() {
  store.records['commute-dust-grade'] = record(3)
  store.affinity = { angel: 65, devil: 40 }
  store.career.day = 11
}

/** Answer every interview question, rightly or wrongly. */
function sitInterview(right: boolean) {
  startInterview()
  while (interview.phase !== 'result') {
    const options = currentQuestion.value!.options
    const pick = options.findIndex((o, i) => o.good === right && !interview.hidden[interview.index]?.includes(i))
    answerInterview(pick)
    nextQuestion()
  }
}

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  interview.phase = 'idle'
  setRandom(() => 0.99)
})

describe('진급 심사', { timeout: 30_000 }, () => {
  it('요건을 다 채워야 심사 대상이 된다', () => {
    expect(eligible()).toBe(false)
    readyIntern()
    expect(eligible()).toBe(true)
    store.affinity = { angel: 50, devil: 50 }
    expect(eligible()).toBe(false)
  })

  it('요건을 채운 날 아침에 진급 과제가 배정된다', () => {
    readyIntern()
    startDay(12)
    expect(store.promotion.stage).toBe('task')
    expect(store.flags.dbAccess).toBe(true)
    expect([store.work.current, ...store.work.queue]).toContain(def.missionId)
  })

  it('과제를 끝내면 면접 단계로 넘어간다', () => {
    readyIntern()
    startDay(12)
    while (store.work.current !== def.missionId && store.work.current) {
      completeWork()
      store.work.current = store.work.queue.shift() ?? null
    }
    if (store.work.current === def.missionId) completeWork()
    expect(store.promotion.stage).toBe('interview')
  })

  it('면접을 잘 보면 주니어로 승진하고 연봉이 오른다', () => {
    readyIntern()
    store.records[def.missionId] = record(2)
    store.promotion.stage = 'interview'
    sitInterview(true)
    expect(interview.result?.passed).toBe(true)
    expect(store.career.rank).toBe('junior')
    expect(store.wallet.salary).toBeGreaterThanOrEqual(rankById.junior.salary)
    expect(store.banner?.kicker).toContain('승진')
    closeInterview()
    expect(store.examOpen).toBe(false)
  })

  it('떨어지면 직급은 그대로고 다음 분기에 재도전한다', () => {
    readyIntern()
    store.promotion.stage = 'interview'
    sitInterview(false)
    expect(interview.result?.passed).toBe(false)
    expect(store.career.rank).toBe('intern')
    expect(store.promotion.nextTryDay).toBe(store.career.day + balance.promotion.retryAfterDays)
    expect(eligible()).toBe(false)
  })

  it('호감도가 높은 상사는 오답 하나를 빼 주고, 80 이상이면 추천서를 쓴다', () => {
    readyIntern()
    store.affinity = { angel: 85, devil: 10 }
    store.promotion.stage = 'interview'
    startInterview()
    def.interview.forEach((q, i) => {
      expect(interview.hidden[i]?.length).toBe(q.from === 'angel' ? 1 : 0)
    })
    const score = scorePromotion(def, 0)
    expect(score.letters).toEqual(['angel'])
  })
})

describe('진급 심사: 주니어 → 미들', { timeout: 30_000 }, () => {
  const mid = promotionFrom.junior!

  /** A junior who meets every requirement. */
  function readyJunior() {
    store.career.rank = 'junior'
    store.career.day = 41
    for (const id of rankTrack.junior ?? []) store.records[id] = record(2)
    store.incidentLog = { 'db-delete': 'resolved', 'server-down': 'resolved' }
    for (const c of chapters.slice(0, 10)) store.textbook.learned[c.id] = 20
    store.affinity = { angel: 60, devil: 65 }
    store.review.history = [{ day: 20, exam: 80, performance: 70, total: 76, grade: 'B', raise: 3, salaryAfter: 0 }]
  }

  it('요건을 하나라도 못 채우면 심사 대상이 아니다', () => {
    readyJunior()
    expect(eligible()).toBe(true)
    const breakers: (() => void)[] = [
      () => delete store.records['api-timeout-logs'],
      () => (store.incidentLog = { 'db-delete': 'resolved', 'server-down': 'failed' }),
      () => delete store.textbook.learned[chapters[0]!.id],
      () => (store.affinity.devil = 59),
      () => (store.review.history = []),
      () => (store.review.history[0]!.grade = 'C'),
      () => (store.career.day = 39),
    ]
    for (const [i, breakIt] of breakers.entries()) {
      Object.assign(store, initialProgress())
      readyJunior()
      breakIt()
      expect(eligible(), `요건 ${i}`).toBe(false)
    }
  })

  it('요건을 채운 날 아침에 회고 과제가 배정되고, 면접에 붙으면 미들이 된다', () => {
    readyJunior()
    startDay(42)
    expect(store.promotion.stage).toBe('task')
    expect([store.work.current, ...store.work.queue]).toContain(mid.missionId)
    store.records[mid.missionId] = record(3)
    store.promotion.stage = 'interview'
    startInterview()
    while (interview.phase !== 'result') {
      const options = currentQuestion.value!.options
      answerInterview(options.findIndex((o) => o.good))
      nextQuestion()
    }
    expect(interview.result?.passed).toBe(true)
    expect(store.career.rank).toBe('mid')
    expect(store.wallet.salary).toBeGreaterThanOrEqual(rankById.mid.salary)
    closeInterview()
  })
})

describe('진급 심사: 미들 → 시니어', { timeout: 30_000 }, () => {
  const senior = promotionFrom.mid!
  const review = (day: number, grade: string) => ({
    day,
    exam: 80,
    performance: 70,
    total: 76,
    grade,
    raise: 3,
    salaryAfter: 0,
  })

  /** A mid-level developer who meets every requirement. */
  function readyMid() {
    store.career.rank = 'mid'
    store.career.day = 91
    for (const id of rankTrack.mid ?? []) store.records[id] = record(2)
    store.incidentLog = { a: 'resolved', b: 'resolved', c: 'resolved', d: 'resolved' }
    for (const c of chapters.slice(0, 18)) store.textbook.learned[c.id] = 20
    store.affinity = { angel: 62, devil: 61 }
    store.review.history = [review(20, 'A'), review(40, 'B')]
    store.capstone.history = [{ round: 1 } as (typeof store.capstone.history)[number]]
  }

  it('미들 업무에 챗봇 폴백이 들어 있고, 과제는 온콜 런북이다', () => {
    expect(rankTrack.mid).toContain('chatbot-llm-fallback')
    expect(senior.to).toBe('senior')
    expect(senior.missionId).toBe('chatbot-oncall-runbook')
    expect(senior.interview.every((q) => q.options.filter((o) => o.good).length === 1)).toBe(true)
  })

  it('요건을 하나라도 못 채우면 심사 대상이 아니다', () => {
    readyMid()
    expect(eligible()).toBe(true)
    const breakers: (() => void)[] = [
      () => delete store.records['chatbot-llm-fallback'],
      () => (store.incidentLog = { a: 'resolved', b: 'resolved', c: 'resolved', d: 'failed' }),
      () => delete store.textbook.learned[chapters[0]!.id],
      () => (store.affinity.angel = 59),
      () => (store.affinity.devil = 59),
      () => (store.review.history = [review(20, 'A')]),
      () => (store.review.history[1]!.grade = 'C'),
      () => (store.capstone.history = []),
      () => (store.career.day = 89),
    ]
    for (const [i, breakIt] of breakers.entries()) {
      Object.assign(store, initialProgress())
      readyMid()
      breakIt()
      expect(eligible(), `요건 ${i}`).toBe(false)
    }
  })

  it('과제가 배정되고, 면접에 붙으면 시니어가 된다', () => {
    readyMid()
    startDay(92)
    expect(store.promotion.stage).toBe('task')
    expect([store.work.current, ...store.work.queue]).toContain(senior.missionId)
    store.records[senior.missionId] = record(3)
    store.promotion.stage = 'interview'
    startInterview()
    while (interview.phase !== 'result') {
      const options = currentQuestion.value!.options
      answerInterview(options.findIndex((o) => o.good))
      nextQuestion()
    }
    expect(interview.result?.passed).toBe(true)
    expect(store.career.rank).toBe('senior')
    expect(store.wallet.salary).toBeGreaterThanOrEqual(rankById.senior.salary)
    closeInterview()
  })
})

describe('진급 심사: 시니어 → 리드', { timeout: 30_000 }, () => {
  const lead = promotionFrom.senior!
  const review = (day: number, grade: string) => ({
    day,
    exam: 90,
    performance: 80,
    total: 87,
    grade,
    raise: 5,
    salaryAfter: 0,
  })

  /** A senior who meets every requirement. */
  function readySenior() {
    store.career.rank = 'senior'
    store.career.day = 151
    for (const id of rankTrack.senior ?? []) store.records[id] = record(2)
    store.incidentLog = Object.fromEntries(['a', 'b', 'c', 'd', 'e', 'f'].map((k) => [k, 'resolved' as const]))
    for (const c of chapters.slice(0, 24)) store.textbook.learned[c.id] = 20
    store.affinity = { angel: 72, devil: 71 }
    store.review.history = [review(20, 'B'), review(60, 'A'), review(120, 'A')]
    store.capstone.history = [{ round: 1 }, { round: 2 }] as typeof store.capstone.history
  }

  it('시니어 업무에 상담 에이전트가 들어 있고, 과제는 코드 리뷰다', () => {
    expect(rankTrack.senior).toEqual(expect.arrayContaining(['engram-outbox', 'support-agent-graph']))
    expect(lead.to).toBe('lead')
    expect(lead.missionId).toBe('lead-code-review')
    expect(lead.interview.every((q) => q.options.filter((o) => o.good).length === 1)).toBe(true)
  })

  it('요건을 하나라도 못 채우면 심사 대상이 아니다', () => {
    readySenior()
    expect(eligible()).toBe(true)
    const breakers: (() => void)[] = [
      () => delete store.records['support-agent-graph'],
      () => (store.incidentLog.f = 'failed'),
      () => delete store.textbook.learned[chapters[0]!.id],
      () => (store.affinity.angel = 69),
      () => (store.affinity.devil = 69),
      () => (store.review.history = store.review.history.slice(1)),
      () => (store.review.history[2]!.grade = 'B'),
      () => (store.capstone.history = store.capstone.history.slice(1)),
      () => (store.career.day = 149),
    ]
    for (const [i, breakIt] of breakers.entries()) {
      Object.assign(store, initialProgress())
      readySenior()
      breakIt()
      expect(eligible(), `요건 ${i}`).toBe(false)
    }
  })

  it('과제가 배정되고, 면접에 붙으면 리드가 된다', () => {
    readySenior()
    startDay(152)
    expect(store.promotion.stage).toBe('task')
    expect([store.work.current, ...store.work.queue]).toContain(lead.missionId)
    store.records[lead.missionId] = record(3)
    store.promotion.stage = 'interview'
    startInterview()
    while (interview.phase !== 'result') {
      const options = currentQuestion.value!.options
      answerInterview(options.findIndex((o) => o.good))
      nextQuestion()
    }
    expect(interview.result?.passed).toBe(true)
    expect(store.career.rank).toBe('lead')
    expect(store.wallet.salary).toBeGreaterThanOrEqual(rankById.lead.salary)
    closeInterview()
  })
})

describe('진급 심사: 리드 → CTO', { timeout: 30_000 }, () => {
  const cto = promotionFrom.lead!
  const review = (day: number, grade: string) => ({
    day,
    exam: 95,
    performance: 85,
    total: 92,
    grade,
    raise: 6,
    salaryAfter: 0,
  })

  /** A lead who meets every requirement. */
  function readyLead() {
    store.career.rank = 'lead'
    store.career.day = 241
    for (const id of rankTrack.lead ?? []) store.records[id] = record(2)
    store.incidentLog = Object.fromEntries('abcdefgh'.split('').map((k) => [k, 'resolved' as const]))
    for (const c of chapters.slice(0, 28)) store.textbook.learned[c.id] = 20
    store.affinity = { angel: 82, devil: 81 }
    store.review.history = [review(20, 'B'), review(80, 'A'), review(140, 'A'), review(200, 'S')]
    store.capstone.history = [{ round: 1 }, { round: 2 }, { round: 3 }] as typeof store.capstone.history
  }

  it('리드 업무에 1:1 이 들어 있고, 과제는 ADR 이다', () => {
    expect(rankTrack.lead).toEqual(expect.arrayContaining(['lead-sprint-plan', 'lead-one-on-one']))
    expect(cto.to).toBe('cto')
    expect(cto.missionId).toBe('cto-build-vs-buy')
    expect(chapters.length).toBeGreaterThanOrEqual(28)
    expect(cto.interview.every((q) => q.options.filter((o) => o.good).length === 1)).toBe(true)
  })

  it('요건을 하나라도 못 채우면 심사 대상이 아니다', () => {
    readyLead()
    expect(eligible()).toBe(true)
    const breakers: (() => void)[] = [
      () => delete store.records['lead-one-on-one'],
      () => (store.incidentLog.h = 'failed'),
      () => delete store.textbook.learned[chapters[0]!.id],
      () => (store.affinity.angel = 79),
      () => (store.affinity.devil = 79),
      () => (store.review.history = store.review.history.slice(1)),
      () => (store.review.history[3]!.grade = 'B'),
      () => (store.capstone.history = store.capstone.history.slice(1)),
      () => (store.career.day = 239),
    ]
    for (const [i, breakIt] of breakers.entries()) {
      Object.assign(store, initialProgress())
      readyLead()
      breakIt()
      expect(eligible(), `요건 ${i}`).toBe(false)
    }
  })

  it('과제가 배정되고, 면접에 붙으면 CTO 가 된다', () => {
    readyLead()
    startDay(242)
    expect(store.promotion.stage).toBe('task')
    expect([store.work.current, ...store.work.queue]).toContain(cto.missionId)
    store.records[cto.missionId] = record(3)
    store.promotion.stage = 'interview'
    startInterview()
    while (interview.phase !== 'result') {
      const options = currentQuestion.value!.options
      answerInterview(options.findIndex((o) => o.good))
      nextQuestion()
    }
    expect(interview.result?.passed).toBe(true)
    expect(store.career.rank).toBe('cto')
    expect(store.wallet.salary).toBeGreaterThanOrEqual(rankById.cto.salary)
    closeInterview()
  })
})
