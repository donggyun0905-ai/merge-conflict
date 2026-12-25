import { describe, expect, it } from 'vitest'
import { rankTrack } from '../data/campaign'
import { missionById } from '../missions'
import {
  FORBIDDEN,
  INTERVIEW_FILLED,
  QUESTIONS,
  SCORECARD_FILLED,
  interviewOk,
  leadHiring,
  picked,
  scorecardOk,
  scores,
} from '../missions/leadHiring'

describe('리드 업무: 채용 (G-9c)', () => {
  it('리드 순번에 있고, 질문 은행에 금지 질문이 섞여 있다', () => {
    expect(missionById[leadHiring.id]!.title).toBe(leadHiring.title)
    expect(rankTrack.lead).toContain(leadHiring.id)
    for (const q of FORBIDDEN) expect(QUESTIONS.map(([id]) => id)).toContain(q)
  })

  it('채점 결과 읽기', () => {
    expect(scores('지원자 A: 4/4 통과\n지원자 B: 2/4 통과\n  - 빈 목록: …')).toEqual({ A: [4, 4], B: [2, 4] })
  })

  it('결과표: A · D 만, 근거와 함께', () => {
    expect(scorecardOk(SCORECARD_FILLED)).toBe(true)
    expect(scorecardOk(SCORECARD_FILLED.replace('지원자 A, 지원자 D', '지원자 A, 지원자 C, 지원자 D'))).toBe(false)
    expect(scorecardOk(SCORECARD_FILLED.replace('지원자 A, 지원자 D', '지원자 A'))).toBe(false)
    expect(scorecardOk('# 결과\n\n## 다음 면접\nA, D\n')).toBe(false)
  })

  it('면접 질문: 3개 이상, 경계값 질문 하나, 금지 질문은 없이', () => {
    expect(picked(INTERVIEW_FILLED)).toEqual(['Q1', 'Q4', 'Q7', 'Q6'])
    expect(interviewOk(INTERVIEW_FILLED)).toBe(true)
    expect(interviewOk(INTERVIEW_FILLED + '- Q5: 결혼 계획이 있으신가요?\n')).toBe(false)
    expect(interviewOk('# 면접\n\n## 질문\n- Q1\n- Q2\n- Q9\n')).toBe(false)
  })
})
