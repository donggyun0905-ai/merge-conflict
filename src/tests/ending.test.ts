import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { promotionFrom } from '../data/promotions'
import { rankById } from '../data/ranks'
import { roomName, staffById } from '../data/staff'
import { closeEnding, ending, openEnding, retrospective, routeOf } from '../game/ending'
import {
  answerInterview,
  closeInterview,
  currentQuestion,
  interview,
  nextQuestion,
  startInterview,
} from '../game/promotion'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  interview.phase = 'idle'
  ending.open = false
  setRandom(() => 0.99)
})

/** A lead who is about to sit the CTO interview, with a career behind them. */
function leadAtInterview() {
  store.career.rank = 'lead'
  store.career.day = 250
  store.affinity = { angel: 92, devil: 81 }
  store.records['commute-dust-grade'] = { doneAt: 'Day 1', runs: 1, stars: 3, bestSeconds: 1, bestCommands: 1 }
  store.records['cto-build-vs-buy'] = { doneAt: 'Day 249', runs: 0, stars: 2, bestSeconds: null, bestCommands: null }
  store.incidentLog = { a: 'resolved', b: 'resolved', c: 'failed' }
  store.review.history = (['B', 'A', 'S', 'A'] as const).map((grade, i) => ({
    day: 30 * (i + 1),
    exam: 90,
    performance: 80,
    total: 88,
    grade,
    raise: 5,
    salaryAfter: 0,
  }))
  store.promotion.history = [
    { day: 12, to: 'junior', score: 80, passed: true },
    { day: 60, to: 'mid', score: 50, passed: false },
    { day: 75, to: 'mid', score: 82, passed: true },
    { day: 140, to: 'senior', score: 85, passed: true },
    { day: 200, to: 'lead', score: 90, passed: true },
  ]
  store.promotion.stage = 'interview'
}

function passInterview() {
  startInterview()
  while (interview.phase !== 'result') {
    answerInterview(currentQuestion.value!.options.findIndex((o) => o.good))
    nextQuestion()
  }
  expect(interview.result?.passed).toBe(true)
  closeInterview()
}

describe('CTO 엔딩 · 회고', () => {
  it('두 상사의 호감도 차이로 CTO 유형이 갈린다', () => {
    expect(routeOf({ angel: 95, devil: 80 })).toBe('tech')
    expect(routeOf({ angel: 80, devil: 95 })).toBe('manage')
    expect(routeOf({ angel: 85, devil: 82 })).toBe('balance')
  })

  it('CTO 면접에 붙고 결과 창을 닫으면 엔딩이 한 번 열린다', () => {
    leadAtInterview()
    expect(promotionFrom.lead?.to).toBe('cto')
    passInterview()
    expect(store.career.rank).toBe('cto')
    expect(ending.open).toBe(true)
    expect(store.examOpen).toBe(true) // the clock waits

    closeEnding()
    expect(ending.open).toBe(false)
    expect(store.examOpen).toBe(false)
    expect(store.ending).toEqual({ seen: true, day: 250, epilogue: false })
    expect(store.messages.at(-1)?.from).toBe('cto')

    // Seen once: opening it again from the portal is only a look back.
    const messages = store.messages.length
    openEnding()
    expect(ending.open).toBe(true)
    closeEnding()
    expect(store.messages.length).toBe(messages)
  })

  it('회고에 인턴부터 CTO 까지의 기록이 모인다', () => {
    leadAtInterview()
    passInterview()
    const r = retrospective()
    expect(r.timeline.map((t) => t.rank)).toEqual(['intern', 'junior', 'mid', 'senior', 'lead', 'cto'])
    expect(r.timeline.find((t) => t.rank === 'mid')?.day).toBe(75) // the passed try, not the failed one
    expect(r.missions).toBe(2)
    expect(r.stars).toBe(5)
    expect([r.incidentsResolved, r.incidentsFailed]).toEqual([2, 1])
    expect(r.bestGrade).toBe('S')
    expect(r.salary).toBeGreaterThanOrEqual(rankById.cto.salary)
    expect(r.route).toBe('tech')
    expect(r.letters.map((l) => l.from)).toEqual(['angel', 'devil'])
  })

  it('CTO 가 아니면 엔딩이 열리지 않는다', () => {
    openEnding()
    expect(ending.open).toBe(false)
  })

  it('플레이어가 CTO 가 되면 백도윤은 대표가 된다', () => {
    expect(roomName('cto')).toBe('백도윤 CTO')
    store.career.rank = 'cto'
    expect(staffById.cto.title).toBe('대표')
    expect(roomName('cto')).toBe('백도윤 대표')
    store.career.rank = 'lead'
    expect(staffById.cto.title).toBe('CTO')
  })
})
