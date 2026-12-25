import { describe, expect, it } from 'vitest'
import { rankTrack } from '../data/campaign'
import { missionById } from '../missions'
import { FAILED, FILLED, USERS, ctoNotice, noticeProblem } from '../missions/ctoNotice'

describe('CTO 업무: 장애 대외 공지 (G-9d-2)', () => {
  it('CTO 순번에 있고, 숫자는 기록과 맞고, 모범 공지는 통과한다', () => {
    expect(missionById[ctoNotice.id]!.title).toBe(ctoNotice.title)
    expect(rankTrack.cto).toContain(ctoNotice.id)
    expect(USERS).toBeGreaterThan(200)
    expect(FAILED).toBeGreaterThan(USERS)
    expect(noticeProblem(FILLED)).toBeNull()
  })

  it('줄여 말하기 · 남 탓 · 직원 이름 · 기한 없는 약속을 알려 준다', () => {
    expect(noticeProblem(FILLED.replace('출근길 앱을 쓸 수 없었습니다', '일시적인 지연이 있었습니다'))).toContain(
      '일시적',
    )
    expect(noticeProblem(FILLED.replace('저희가 출근 시간대에', '외부 클라우드 업체의 문제로 저희가'))).toContain(
      '클라우드',
    )
    expect(
      noticeProblem(
        FILLED.replace('저희 작업 절차의 문제입니다.', '담당 오태식의 문제입니다.').replace('저희가', '팀이'),
      ),
    ).toBeTruthy()
    expect(noticeProblem(FILLED + '\n담당: 오태식\n')).toContain('직원 이름')
    expect(noticeProblem(FILLED.replace(' (4월 30일까지)', ''))).toContain('언제까지')
    expect(noticeProblem(FILLED.replace('진심으로 죄송합니다', '양해 바랍니다'))).toContain('사과')
    expect(noticeProblem(FILLED.replace('- 개인정보 유출은 없었습니다.\n', ''))).toContain('유출')
    expect(noticeProblem(null)).toContain('없어요')
  })
})
