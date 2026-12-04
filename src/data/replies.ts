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

// Pleasing one boss sometimes costs you with the other — that is the merge conflict.
// Mission-specific choices live in the mission files (src/missions).

/** Reply choices that are not tied to one mission, keyed by prompt id. */
export const generalPrompts: Record<string, ReplyOption[]> = {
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
}
