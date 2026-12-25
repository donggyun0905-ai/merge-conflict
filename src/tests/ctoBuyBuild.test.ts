import { describe, expect, it } from 'vitest'
import { rankTrack } from '../data/campaign'
import { missionById } from '../missions'
import { FILLED, TCO, buyBuildProblem, ctoBuyBuild } from '../missions/ctoBuyBuild'

describe('CTO 업무: 사서 쓸까 만들까 (G-9d-3)', () => {
  it('CTO 순번에 있고, 3년 총비용은 운영 인력까지 넣어 센다', () => {
    expect(missionById[ctoBuyBuild.id]!.title).toBe(ctoBuyBuild.title)
    expect(rankTrack.cto).toContain(ctoBuyBuild.id)
    expect(TCO).toEqual({ 'buy-saas': 14900, build: 26880, 'open-source': 17120 })
    expect(buyBuildProblem(FILLED)).toBeNull()
  })

  it('운영 인력을 뺀 비용 · 다른 결정 · 대응 없는 위험 · 숫자 없는 재검토를 알려 준다', () => {
    expect(buyBuildProblem(FILLED.replace('build: 26880만원', 'build: 8880만원'))).toContain('운영하는 사람')
    expect(buyBuildProblem(FILLED.replace('buy-saas. 3년', 'build. 3년'))).toContain('가장 낮아요')
    expect(buyBuildProblem(FILLED.replace(' → 계약에 인상 상한 (연 10%) 확인, 다년 계약 협상', ''))).toContain('대응')
    expect(buyBuildProblem(FILLED.replace('벤더 종속', '외부 의존'))).toContain('종속')
    expect(
      buyBuildProblem(FILLED.replace('- 발송이 월 5천만 건을 넘거나, 가격이 연 10% 넘게 오르면 다시 계산', '- 나중에')),
    ).toContain('숫자')
    expect(buyBuildProblem(null)).toContain('없어요')
  })
})
