import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { promotions, promotionFrom } from '../data/promotions'
import { stackIds } from '../data/stacks'
import { emit } from '../game/events'
import {
  gainForMission,
  gainForReference,
  intelligence,
  missionRank,
  missionStacks,
  seedMastery,
} from '../game/mastery'
import { interview, startInterview } from '../game/promotion'
import { performance } from '../game/review'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { missionById, missions } from '../missions'

const M = balance.mastery

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  interview.phase = 'idle'
})

describe('숙련도와 지능', () => {
  it('모든 업무가 스택 하나 이상을 키운다 (주 스택이 먼저)', () => {
    for (const m of missions) expect(missionStacks(m).length, m.id).toBeGreaterThan(0)
    expect(missionStacks(missionById['rebalance-storm']!)).toEqual(['kafka'])
    expect(missionStacks(missionById['coupon-redis-lock']!)).toEqual(['redis', 'python'])
    expect(missionStacks(missionById['payment-exactly-once']!)).toEqual(['kafka', 'duck'])
    expect(missionStacks(missionById['lead-code-review']!)).toEqual(['leadership', 'security'])
    expect(missionStacks(missionById['lead-sprint-plan']!)).toEqual(['python', 'leadership'])
    expect(missionRank(missionById['junior-daily-report']!)).toBe('intern')
  })

  it('업무를 끝내면 오르고, 같은 스택 · 같은 난이도를 반복하면 덜 오른다', () => {
    const git = missionById['commute-dust-grade']!
    const first = gainForMission(git).git!
    const second = gainForMission(git).git!
    expect(first).toBe(M.missionPoints.intern)
    expect(second).toBeCloseTo(first * M.repeatFactor)
    // A harder Git mission is a new kind of work: full points again.
    expect(gainForMission(missionById['cherry-pick-hotfix']!).git).toBeCloseTo(M.missionPoints.mid)
    for (let i = 0; i < 60; i++) gainForMission(git)
    expect(store.mastery.level.git).toBeLessThanOrEqual(100)
    expect(gainForMission(git).git ?? 0).toBeGreaterThanOrEqual(0)
  })

  it('지능은 숙련도의 합이고, 업무 완료 이벤트로 오르며 메신저에 알린다', () => {
    expect(intelligence.value).toBe(0)
    store.mastery.seeded = true
    emit('mission.completed', { missionId: 'engram-consumer-lag' })
    expect(store.mastery.level.kafka).toBe(M.missionPoints.senior)
    expect(store.mastery.level.python).toBe(M.missionPoints.senior / 2)
    expect(intelligence.value).toBe(Math.round(M.missionPoints.senior * 1.5))
    expect(store.messages.map((m) => m.text)).toContain('숙련도 Kafka +9 · Python +5')
  })

  it('예전 세이브는 끝낸 업무로 한 번만 채운다', () => {
    store.records['commute-dust-grade'] = {
      doneAt: 'Day 1 10:00',
      runs: 0,
      stars: 0,
      bestSeconds: null,
      bestCommands: null,
    }
    store.records['db-delete-accident'] = {
      doneAt: 'Day 3 11:00',
      runs: 0,
      stars: 0,
      bestSeconds: null,
      bestCommands: null,
    }
    seedMastery()
    seedMastery()
    expect(store.mastery.level.git).toBe(M.missionPoints.intern)
    expect(store.mastery.level.sql).toBe(M.missionPoints.intern)
  })

  it('레퍼런스 예시 실행은 하루 몇 번까지만 센다', () => {
    store.career.day = 4
    for (let i = 0; i < 10; i++) gainForReference('kafka')
    expect(store.mastery.level.kafka).toBe(M.referencePoints * M.referencePerDay)
    store.career.day = 5
    expect(gainForReference('pipeline')).toBe(M.referencePoints)
    expect(store.mastery.level.duck).toBe(M.referencePoints)
  })

  it('연봉 평가: 이번 분기에 오른 지능만큼 성과 점수 (상한 있음)', () => {
    store.mastery.seeded = true
    store.review.quarter.intelligenceAtStart = 0
    expect(performance().growth).toBe(0)
    store.mastery.level.sql = 10
    expect(performance().growth).toBe(Math.round(10 * M.reviewPerPoint))
    store.mastery.level.git = 80
    expect(performance().growth).toBe(M.reviewCap)
  })

  it('진급 면접: 모든 질문에 스택이 있고, 그 스택 숙련도가 높으면 오답 하나가 가려진다', () => {
    for (const p of promotions) for (const q of p.interview) expect(stackIds, q.text).toContain(q.stack)
    const def = promotionFrom.intern!
    store.affinity = { angel: 0, devil: 0 }
    store.promotion.stage = 'interview'
    store.mastery.level.git = M.interviewHint
    startInterview()
    for (const [i, q] of def.interview.entries()) {
      const hidden = interview.hidden[i]!
      expect(hidden.length, q.text).toBe(q.stack === 'git' ? 1 : 0)
      for (const h of hidden) expect(q.options[h]!.good).toBe(false)
    }
  })
})
