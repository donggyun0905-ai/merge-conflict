import type { TeamStep } from './types'

/**
 * The morning standup (데일리 스크럼): every team project has one right after the card is taken.
 * Each person says what they did yesterday, what they do today and what blocks them, in a minute.
 */
export function standupStep(card: string): TeamStep {
  return {
    label: `아침 스탠드업: 팀원들 이야기를 듣고, 내 차례에 오늘 할 일 (${card}) 말하기`,
    hint: `board standup → board standup "어제 SPEC 읽음 · 오늘 ${card} 시작 · 막힌 것 없음"`,
    gui: '팀 보드 앱 → "스탠드업" → 아래 칸에 내 말 쓰고 "말하기"',
    teach:
      '회사는 매일 아침 15분 스탠드업 (데일리 스크럼) 으로 시작해요. 한 사람씩 어제 한 일 · 오늘 할 일 · 막힌 것만 짧게 말해요. 긴 이야기는 끝나고 따로 해요. 내 말에는 카드 번호를 넣어야 팀이 보드에서 바로 찾아요.',
    check: [{ standup: { mentions: [card] } }],
    solve: [{ sh: 'board standup' }, { sh: `board standup "어제 SPEC 읽음 · 오늘 ${card} 시작 · 막힌 것 없음"` }],
  }
}
