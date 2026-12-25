import { describe, expect, it } from 'vitest'
import { rankTrack } from '../data/campaign'
import { missionById } from '../missions'
import { FILLED, METRIC_DEFS, leadOkr, okrProblem } from '../missions/leadOkr'

describe('리드 업무: 분기 OKR (G-9c-3)', () => {
  it('리드 순번에 있고, 기준선은 최근 4주 평균이다', () => {
    expect(missionById[leadOkr.id]!.title).toBe(leadOkr.title)
    expect(rankTrack.lead).toContain(leadOkr.id)
    expect(METRIC_DEFS.map((m) => m.base)).toEqual([1150, 6.3, 10.5])
    expect(okrProblem(FILLED)).toBeNull()
  })

  it('할 일 KR · 틀린 기준선 · 숫자 든 Objective 를 알려 준다', () => {
    expect(okrProblem(FILLED.replace('- 1만 건당 오류 6.3 → 2.0', '- Kafka 3.7 로 올리기'))).toContain('할 일')
    expect(okrProblem(FILLED.replace('1150ms → 600ms', '1029ms → 600ms'))).toContain('최근 4주')
    expect(okrProblem(FILLED.replace('10.5분 → 3분', '10.5분 → 12분'))).toContain('낮아야')
    expect(okrProblem(FILLED.replace('믿고 보는 버스 정보', '버스 정보 p95 600ms'))).toContain('숫자')
    expect(okrProblem(FILLED.replace('"출근길 앱 신뢰 회복" 에', '에'))).toContain('회사')
    expect(okrProblem(null)).toContain('없어요')
  })
})
