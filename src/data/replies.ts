import type { BossId } from './messages'

export interface Reaction {
  from: BossId
  text: string
  /** Offer another set of replies after this reaction. */
  prompt?: string
}

export interface ReplyOption {
  text: string
  /** Affinity change per boss. */
  effects: Partial<Record<BossId, number>>
  reactions: Reaction[]
}

/**
 * Reply choices offered in the messenger, keyed by prompt id.
 * Pleasing one boss sometimes costs you with the other — that is the merge conflict.
 */
export const prompts: Record<string, ReplyOption[]> = {
  // 😈 "오늘 안에 고쳐서 올려."
  'd1-start': [
    {
      text: '네, 바로 확인하겠습니다!',
      effects: { devil: 5 },
      reactions: [{ from: 'devil', text: '말보다 결과로 보여줘.' }],
    },
    {
      text: '혹시 Git 문서부터 읽고 시작해도 될까요?',
      effects: { devil: -5, angel: 5 },
      reactions: [
        { from: 'devil', text: '…읽는 건 퇴근하고 해. 민원은 지금 들어오고 있어.' },
        { from: 'angel', text: '(실장님께 들었어요) 공부부터 하려는 자세 좋아요. 위키 Git 문서 5번만 봐도 충분해요 😊' },
      ],
    },
    {
      text: '마감이 정확히 언제인가요?',
      effects: {},
      reactions: [{ from: 'devil', text: '오늘 18시. 그 전에 PR 올라와 있어야 해.' }],
    },
  ],

  // 😇 "터미널을 열고 ls로 둘러본 다음…"
  'a1-start': [
    {
      text: '감사합니다! 막히면 여쭤볼게요.',
      effects: { angel: 5 },
      reactions: [{ from: 'angel', text: '언제든지요! 저도 첫 PR 올릴 때 엄청 떨었어요.' }],
    },
    {
      text: '혹시 옆에서 같이 봐주실 수 있나요?',
      effects: { angel: 2 },
      reactions: [
        { from: 'angel', text: '지금 회의 들어가야 해서요… 대신 위키 Git 문서 5번 순서대로 하면 돼요!' },
      ],
    },
  ],

  // 😈 after trying to push straight to main
  'd-mainpush': [
    {
      text: '죄송합니다. 브랜치 만들어서 올리겠습니다.',
      effects: { devil: 3 },
      reactions: [{ from: 'devil', text: '그래야지. 같은 실수 두 번은 없어.' }],
    },
    {
      text: 'main 보호 규칙은 처음 들었는데요…',
      effects: { devil: -8 },
      reactions: [
        { from: 'devil', text: '포털 공지에 있잖아. 읽고 와.' },
        { from: 'angel', text: '실장님 기분이 좀… 😅 포털 공지 한 번 같이 확인해 봐요.' },
      ],
    },
  ],

  // 😈 "PR 봤어. 신입치곤 나쁘지 않네."
  'd-done': [
    {
      text: '감사합니다! 내일도 잘 부탁드립니다.',
      effects: { devil: 5 },
      reactions: [{ from: 'devil', text: '내일 9시. 늦지 마.' }],
    },
    {
      text: '한결 팀장님이 많이 도와주셨어요.',
      effects: { devil: -3, angel: 5 },
      reactions: [
        { from: 'devil', text: '흠. 혼자서도 할 줄 알아야 해.' },
        { from: 'angel', text: '에이, 인턴님이 다 한 거예요 😊 (실장님께 제 얘기 하셨다면서요?)' },
      ],
    },
  ],

  // 😇 "첫 PR 축하해요!"
  'a-done': [
    {
      text: '감사합니다! 덕분에 Git 흐름을 이해했어요.',
      effects: { angel: 5 },
      reactions: [{ from: 'angel', text: '그게 제일 중요해요. 내일은 SQL도 조금 봐둘까요?' }],
    },
    {
      text: '실장님이 무서워서 빨리 했어요 😅',
      effects: { angel: 2, devil: -2 },
      reactions: [{ from: 'angel', text: '하하, 실장님도 속은 따뜻한 분이에요. 아마도요…?' }],
    },
  ],
}
