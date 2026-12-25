import { describe, expect, it } from 'vitest'
import { rankTrack } from '../data/campaign'
import { missionById } from '../missions'
import { FILLED, leadAppraisal, appraisalProblem } from '../missions/leadAppraisal'

describe('리드 업무: 팀원 평가 (G-9c-4)', () => {
  it('리드 순번에 있고, 모범 평가는 통과한다', () => {
    expect(missionById[leadAppraisal.id]!.title).toBe(leadAppraisal.title)
    expect(rankTrack.lead).toContain(leadAppraisal.id)
    expect(appraisalProblem(FILLED)).toBeNull()
  })

  it('성격 평가 · 장애 탓 · 최근 편향 · 근거와 다른 등급을 알려 준다', () => {
    expect(appraisalProblem(FILLED.replace('스스로 썼어요', '열정적으로 썼어요'))).toContain('태도')
    expect(appraisalProblem(FILLED.replace('W-07 정류장', 'W-11 장애, W-07 정류장'))).toContain('회고')
    expect(appraisalProblem(FILLED.replace('W-07 정류장', 'W-05 즐겨찾기'))).toContain('늦은 일')
    expect(appraisalProblem(FILLED.replace('기대 충족', '기대 미달'))).toContain('맞지 않아요')
    expect(appraisalProblem(FILLED.replace('W-01 버스', 'W-99 버스'))).toContain('없는 id')
    const onlyMarch = `## 잘한 것\n- W-09 계약 테스트\n- W-10 리뷰\n\n## 아쉬운 것\n- W-07 늦음\n\n## 다음 분기 목표\n- 공유\n\n## 등급\n기대 충족\n`
    expect(appraisalProblem(onlyMarch)).toBeNull()
    expect(appraisalProblem(onlyMarch.replace('W-07 늦음', '6일 늦음'))).toContain('늦은 일')
    expect(appraisalProblem(null)).toContain('없어요')
  })
})
