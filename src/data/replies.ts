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
  // 두 상사의 길 (game/fork.ts): index 0 is 한결's way (a test first), 1 is 마도진's (ship today).
  'fork-way': [
    {
      text: '테스트부터 쓰고 올릴게요.',
      effects: { angel: 3, devil: -2 },
      reactions: [
        { from: 'devil', text: '…오늘 안에만 끝내. 알아서 해.' },
        { from: 'angel', text: '좋아요! 업무에 테스트 단계가 하나 더 붙었어요. 고친 값을 테스트가 지켜 줄 거예요.' },
      ],
    },
    {
      text: '네, 오늘 바로 올리겠습니다.',
      effects: { devil: 3, angel: -1 },
      reactions: [
        { from: 'devil', text: '그래, 그게 일이야.' },
        { from: 'angel', text: '(조용히) 나중에 같은 문제로 다시 오지 않으면 좋겠네요…' },
      ],
    },
  ],
  // 돌아온 선택 (지옥회사): the last step now, or later (it comes back, missions/black/comeback.ts).
  'fork-way-hell': [
    {
      text: '그것까지 하고 올릴게요.',
      effects: { angel: 3, devil: -2 },
      reactions: [
        { from: 'devil', text: '…오늘 안에만 끝내. 난 분명히 됐다고 했어.' },
        { from: 'angel', text: '업무에 단계가 하나 더 붙었어요. 조금 늦어도, 다시 오지는 않을 거예요.' },
      ],
    },
    {
      text: '네, 오늘 바로 올리겠습니다.',
      effects: { devil: 3, angel: -1 },
      reactions: [
        { from: 'devil', text: '그래, 그거야. 나중 일은 나중의 네가 하는 거야.' },
        { from: 'angel', text: '…나중의 당신이 저한테 올 것 같은데요.' },
      ],
    },
  ],
  // after trying to push straight to main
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
        { from: 'angel', text: '실장님 기분이 좀… 포털 공지 한 번 같이 확인해 봐요.' },
      ],
    },
  ],
}
