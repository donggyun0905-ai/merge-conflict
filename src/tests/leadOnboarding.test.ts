import { describe, expect, it } from 'vitest'
import { rankTrack } from '../data/campaign'
import { missionById } from '../missions'
import { FILLED, leadOnboarding, onboardingProblem } from '../missions/leadOnboarding'

describe('리드 업무: 신입 온보딩 계획 (G-9c-5)', () => {
  it('리드 순번에 있고, 모범 계획은 통과한다', () => {
    expect(missionById[leadOnboarding.id]!.title).toBe(leadOnboarding.title)
    expect(rankTrack.lead).toContain(leadOnboarding.id)
    expect(onboardingProblem(FILLED)).toBeNull()
  })

  it('위험한 첫 주 · 빠진 일 · db-write · 1:1 없음을 알려 준다', () => {
    expect(onboardingProblem(FILLED.replace('- T-8 대시보드 문구 고치기', '- T-5 결제 모듈'))).toContain('위험')
    expect(onboardingProblem(FILLED.replace('- T-8 대시보드 문구 고치기', ''))).toContain('plan.py')
    expect(onboardingProblem(FILLED.replace('db-read (윤성호 승인)', 'db-write (마도진 승인)'))).toContain('db-write')
    expect(onboardingProblem(FILLED + '- db-write 는 없음\n')).toBeNull()
    expect(onboardingProblem(FILLED.replace('30일째 리드와 1:1', '30일째'))).toContain('1:1')
    expect(onboardingProblem(FILLED.replace('이서준. 신입', '아직. 신입'))).toContain('멘토')
    expect(onboardingProblem(null)).toContain('없어요')
  })
})
