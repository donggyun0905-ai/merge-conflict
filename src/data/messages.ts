export type BossId = 'angel' | 'devil'

export interface Boss {
  id: BossId
  name: string
  title: string
  emoji: string
}

export interface Message {
  from: BossId
  time: string
  text: string
}

export const bosses: Record<BossId, Boss> = {
  angel: { id: 'angel', name: '한결', title: '팀장', emoji: '😇' },
  devil: { id: 'devil', name: '마도진', title: '실장', emoji: '😈' },
}

export const firstDayMessages: Message[] = [
  {
    from: 'angel',
    time: '09:02',
    text: '입사 축하해요! 오늘은 천천히 사내 위키에서 Git 문서부터 읽어봐요.',
  },
  {
    from: 'devil',
    time: '09:05',
    text: '신입? 마침 잘 왔네. 맑은 출근길 버그 리포트 들어왔어. 오늘 안에 PR 올려.',
  },
  {
    from: 'angel',
    time: '09:06',
    text: '…실장님 말씀도 맞긴 해요. 막히면 언제든 물어봐요.',
  },
]
