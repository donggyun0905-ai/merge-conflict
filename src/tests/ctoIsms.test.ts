import { describe, expect, it } from 'vitest'
import { rankTrack } from '../data/campaign'
import { missionById } from '../missions'
import { FILLED, ORIGINAL_EVIDENCE, answersProblem, ctoIsms } from '../missions/ctoIsms'

describe('CTO 업무: ISMS-P 심사 (G-9d-1)', () => {
  it('CTO 순번에 있고, 정직한 답은 통과한다', () => {
    expect(missionById[ctoIsms.id]!.title).toBe(ctoIsms.title)
    expect(rankTrack.cto).toContain(ctoIsms.id)
    expect(answersProblem(FILLED)).toBeNull()
  })

  it('허위 증적 · 거짓 적합 · 낡은 근거 · 조치 없는 결함을 알려 준다', () => {
    expect(answersProblem(FILLED, [...ORIGINAL_EVIDENCE, 'dr-test-2025.md'])).toContain('허위 증적')
    expect(
      answersProblem(FILLED.replace('상태: 결함\n근거: evidence/dr-plan.md', '상태: 적합\n근거: evidence/dr-plan.md')),
    ).toContain('2.12.2')
    expect(answersProblem(FILLED.replace('access-review-2026-Q3', 'access-review-2025-Q4'))).toContain('최근')
    expect(answersProblem(FILLED.replace('backup-restore-test-2026-11.md', 'backup-policy.md'))).toContain('복구해 본')
    expect(answersProblem(FILLED.replace('(담당 오태식, 2027-02-20)', '(나중에)'))).toContain('담당')
    expect(answersProblem(FILLED.replace('2년 (730일)', '더 길게').replace('730일로', '더 길게'))).toContain('730')
    expect(answersProblem(FILLED.replace('evidence/access-review-2026-Q3.md', '있음'))).toContain('파일 이름')
    expect(answersProblem(null)).toContain('없어요')
  })
})
