import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { promotionFrom } from '../data/promotions'
import { rankById } from '../data/ranks'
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
