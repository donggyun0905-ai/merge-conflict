import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { endDay, startDay } from '../game/career'
import { installRules } from '../game/rules'
import { exam, gradeFor, negotiate, scoreReview, startExam } from '../game/review'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'
import { examDb, sameRows } from '../sql/db'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  exam.phase = 'idle'
  setRandom(() => 0.99)
})

describe('연봉 평가', { timeout: 30_000 }, () => {
  it('등급 기준', () => {
    expect(gradeFor(95).grade).toBe('S')
    expect(gradeFor(75).grade).toBe('A')
    expect(gradeFor(39).grade).toBe('D')
  })

  it('20일째 아침에 평가일이 되고, 안 보고 퇴근하면 시험 0점으로 처리된다', () => {
    startDay(balance.review.everyDays)
    expect(store.review.due).toBe(true)
    store.work.completed = true
    endDay()
    expect(store.review.due).toBe(false)
    expect(store.review.history[0]?.exam).toBe(0)
  })

  it('결과를 받아들이면 연봉이 등급만큼 바뀐다', () => {
    startDay(balance.review.everyDays)
    startExam()
    exam.result = scoreReview(100)
    exam.phase = 'result'
    const before = store.wallet.salary
    negotiate('accept')
    const raise = exam.result.raise
    expect(store.wallet.salary).toBe(Math.round((before * (1 + raise / 100)) / 10_000) * 10_000)
    expect(store.review.due).toBe(false)
  })

  it('호감도가 높으면 추가 인상 요구가 통한다', () => {
    startDay(balance.review.everyDays)
    store.affinity = { angel: 90, devil: 80 }
    startExam()
    exam.result = scoreReview(100)
    exam.phase = 'result'
    negotiate('push')
    expect(exam.outcome?.raise).toBe(exam.result.raise + balance.review.pushBonus)
  })

  it('SQL 답은 결과 행으로 채점한다 (열 이름 · 순서 무관)', async () => {
    expect(
      await sameRows(
        examDb,
        `SELECT count(*) AS n FROM members WHERE grade='VIP'`,
        `SELECT count(*) FROM members WHERE grade = 'VIP'`,
      ),
    ).toBe(true)
    expect(
      await sameRows(examDb, `SELECT count(*) FROM members`, `SELECT count(*) FROM members WHERE grade = 'VIP'`),
    ).toBe(false)
  })
})
