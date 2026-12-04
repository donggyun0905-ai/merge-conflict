export type BossId = 'angel' | 'devil'

export interface Boss {
  id: BossId
  name: string
  title: string
  emoji: string
}

export interface Message {
  /** The chat room (boss) this message belongs to. */
  from: BossId
  time: string
  text: string
  /** Sent by the player. */
  mine?: boolean
  /** A small system note, e.g. an affinity change. */
  system?: boolean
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
    text: '신입? 마침 잘 왔네. 맑은 출근길에 미세먼지 45인데 "좋음"으로 뜬다고 민원 폭주야. 오늘 안에 고쳐서 올려.',
  },
  {
    from: 'angel',
    time: '09:06',
    text: '…실장님 말씀도 맞긴 해요. 바탕화면에서 터미널을 열고 `ls`로 둘러본 다음 `cd commute-app`으로 저장소에 들어가 봐요. 명령어가 궁금하면 `help`!',
  },
]
