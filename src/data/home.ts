import type { IconName } from './icons'
import type { HouseId } from './homes'
/** Growth that evening activities build up (used later by the salary exam and promotions). */
export type StatId = 'study' | 'portfolio'

export const statNames: Record<StatId, string> = {
  study: '공부',
  portfolio: '포트폴리오',
}

export interface HomeActivity {
  id: string
  icon: IconName
  label: string
  desc: string
  /** In-game minutes it takes. */
  minutes: number
  condition?: number
  /** Won. */
  cost?: number
  stats?: Partial<Record<StatId, number>>
  /** Only offered when the day's work was left unfinished. */
  needsOpenWork?: boolean
  /** Opens the PC instead of resolving at once (remote overtime). Can be done any number of times. */
  remoteWork?: boolean
  /** Only in this home or a bigger one (이사, 8-7). */
  house?: HouseId
}

/** What the player can do at home in the evening. Each one (except remote work) once a night. */
export const homeActivities: HomeActivity[] = [
  {
    id: 'remote-work',
    icon: 'laptop',
    label: '재택 야근',
    desc: '노트북을 열고 남은 업무를 끝낸다. 끝내면 실장 호감도 +, 대신 피곤해진다.',
    minutes: 0,
    needsOpenWork: true,
    remoteWork: true,
  },
  {
    id: 'game',
    icon: 'gamepad',
    label: '게임 한 판',
    desc: '머리를 비운다.',
    minutes: 60,
    condition: 8,
  },
  {
    id: 'workout',
    icon: 'run',
    label: '동네 한 바퀴 뛰기',
    desc: '몸이 개운해진다.',
    minutes: 60,
    condition: 6,
  },
  {
    id: 'delivery',
    icon: 'bowl',
    label: '야식 배달',
    desc: '오늘 하루 수고한 나에게.',
    minutes: 30,
    condition: 6,
    cost: 18_000,
  },
  {
    id: 'gym',
    icon: 'run',
    label: '건물 헬스장',
    desc: '엘리베이터 타고 지하로. 날씨 걱정 없이 40분.',
    minutes: 40,
    condition: 6,
    house: 'officetel',
  },
  {
    id: 'study',
    icon: 'books',
    label: '공부',
    desc: '오늘 쓴 명령어와 위키를 복습한다. 연봉 협상 시험에 도움이 된다.',
    minutes: 90,
    condition: -5,
    stats: { study: 1 },
  },
  {
    id: 'side-project',
    icon: 'wrench',
    label: '사이드 프로젝트',
    desc: '개인 저장소에 커밋을 쌓는다. 진급 심사에 도움이 된다.',
    minutes: 120,
    condition: -7,
    stats: { portfolio: 1 },
  },
  {
    id: 'invite',
    icon: 'people',
    label: '손님 초대',
    desc: '인연 80 이상인 동료를 불러 집들이를 해요. 일주일에 한 번.',
    minutes: 150,
    condition: 5,
    cost: 60_000,
    house: 'apartment',
  },
]

export const homeActivityById = Object.fromEntries(homeActivities.map((a) => [a.id, a])) as Record<string, HomeActivity>
