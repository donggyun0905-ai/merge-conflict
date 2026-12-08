import type { Look } from './looks'
import type { PathId } from './paths'
import type { RankId } from './ranks'

/**
 * 2세 (STAGE8_PLAN.md 8-10): after an ending, the next generation starts over in the same slot.
 * The parent (the player before) stays as the family's 고문: a word now and then, a family tip
 * once a week. game/heir.ts does the moving over.
 */

/** A player who handed the slot to their child. */
export interface Parent {
  name: string
  look: Look
  path: PathId
  rank: RankId
  /** The day they handed over. */
  day: number
}

/** The generation's title (an event title, titles.ts). */
export function generationTitleSource(generation: number): string | null {
  if (generation < 2) return null
  return `heir-${Math.min(generation, 4)}`
}

/** What the parent says some mornings (shown over the screen; the latest on the portal card). */
export const parentWords: Record<PathId, string[]> = {
  cto: [
    '커밋 메시지는 미래의 너에게 쓰는 편지야. 나도 그렇게 배웠어.',
    'main 에 바로 push 하지 마. 그 회사는 아직도 그거 막아 뒀을 거야.',
    '한결 팀장한테 안부 전해 줘. 아직도 메신저에 정리 잘해 두시지?',
    '모르는 건 물어봐. 내가 제일 늦게 배운 게 그거였어.',
    '퇴근은 제때. CTO 해 보니 그게 제일 어렵더라.',
  ],
  black: [
    '마감보다 몸이 먼저야. 나는 그걸 너무 늦게 알았어.',
    '자회사 얘기 나오면 일단 한결 팀장 찾아가. 그분은 믿어도 돼.',
    '인수인계 문서는 꼭 남겨. 전임자 짐 상자 기억나지?',
    '야근이 실력은 아니야. 기록이 실력이지.',
  ],
  founder: [
    '회사 다니면서 배운 게 창업할 때 다 쓰이더라. 하나도 버릴 게 없어.',
    '데모데이는 떨려도 괜찮아. 코드가 대신 말해 줘.',
    '작게 만들고 빨리 보여 줘. 나는 그게 제일 남는 장사였어.',
    '팀장님들한테 잘해. 나중에 첫 투자자가 될 수도 있어.',
  ],
}
