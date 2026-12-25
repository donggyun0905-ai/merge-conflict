import { describe, expect, it } from 'vitest'
import { rankTrack } from '../data/campaign'
import { missionById } from '../missions'
import { ERRORS, FILLED, MINUTES, leadPostmortem, postmortemProblem } from '../missions/leadPostmortem'

describe('리드 업무: 장애 회고 (G-9c-2)', () => {
  it('리드 순번에 있고, 영향 숫자는 기록과 맞다', () => {
    expect(missionById[leadPostmortem.id]!.title).toBe(leadPostmortem.title)
    expect(rankTrack.lead).toContain(leadPostmortem.id)
    expect(MINUTES).toBe(23)
    expect(ERRORS).toBeGreaterThan(5000)
    expect(postmortemProblem(FILLED)).toBeNull()
  })

  it('사람 탓 · 빠진 숫자 · 담당 없는 액션을 알려 준다', () => {
    expect(postmortemProblem(FILLED.replace('설정 저장소에는', '이서준 씨의 실수로 설정 저장소에는'))).toContain('실수')
    expect(
      postmortemProblem(FILLED.replace('설정 저장소에는 리뷰 규칙이 없고', '이서준이 리뷰 없이 머지했고')),
    ).toContain('사람 이름')
    expect(postmortemProblem(FILLED.replace(`${MINUTES}분`, '한참'))).toContain('분 수')
    expect(postmortemProblem(FILLED.replace('(담당 최유나, 3/19)', '(나중에)'))).toContain('담당')
    expect(postmortemProblem(null)).toContain('없어요')
  })
})
