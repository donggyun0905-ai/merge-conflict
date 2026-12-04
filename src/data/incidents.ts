import type { BossId, Line } from './messages'

/** An emergency at work: a mission with a deadline that interrupts whatever the player is doing. */
export interface IncidentDef {
  id: string
  /** The mission that fixes it (its story is told as usual). */
  missionId: string
  /** First day it can happen. */
  minDay: number
  /** In-game minute of the day it breaks out (if the player is at work). */
  startAt: number
  /** In-game minutes to fix it. */
  limitMinutes: number
  /** Won, paid when fixed in time. */
  reward: number
  success: Partial<Record<BossId, number>>
  failure: Partial<Record<BossId, number>>
  /** What the bosses say when time runs out (someone else cleans up). */
  failLines: Line[]
}

export const incidents: IncidentDef[] = [
  {
    id: 'db-delete',
    missionId: 'db-delete-accident',
    minDay: 2,
    startAt: 10 * 60 + 30,
    limitMinutes: 240,
    reward: 300_000,
    success: { devil: 8, angel: 3 },
    failure: { devil: -12 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 인프라팀이 밤새 백업 돌려서 복구했어. …긴급 상황에 손 놓고 있는 사람은 필요 없어.',
      },
      { from: 'angel', text: '괜찮아요, 다음엔 꼭 같이 해결해요. 기록실에서 다시 연습해 볼 수 있어요.' },
    ],
  },
  {
    id: 'broken-release',
    missionId: 'broken-release',
    minDay: 6,
    startAt: 14 * 60,
    limitMinutes: 120,
    reward: 200_000,
    success: { devil: 6, angel: 2 },
    failure: { devil: -8 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 배포는 내일로 밀렸고 박 대리가 직접 고쳤어. 배포 일정 깨지면 다 같이 욕먹는 거야.',
      },
      { from: 'angel', text: '충돌 정리는 기록실에서 다시 연습해 봐요. 다음엔 꼭 같이 막아요!' },
    ],
  },
  {
    id: 'secret-leak',
    missionId: 'secret-leak',
    minDay: 9,
    startAt: 11 * 60,
    limitMinutes: 90,
    reward: 250_000,
    success: { devil: 7, angel: 3 },
    failure: { devil: -10 },
    failLines: [
      {
        from: 'devil',
        text: '시간 끝. 보안팀이 브랜치째 정리했어. 키 유출은 회사 전체 문제야. 다음엔 이렇게 느리면 안 돼.',
      },
      { from: 'angel', text: '키 관리는 처음엔 다 어려워요. 기록실에서 .gitignore 부터 다시 해 봐요.' },
    ],
  },
  {
    id: 'grade-accident',
    missionId: 'grade-update-accident',
    minDay: 12,
    startAt: 15 * 60,
    limitMinutes: 120,
    reward: 300_000,
    success: { devil: 8, angel: 3 },
    failure: { devil: -12 },
    failLines: [
      { from: 'devil', text: '시간 끝. DBA가 이력 테이블로 되돌렸어. VIP 고객센터 전화가 50통 왔다더라.' },
      { from: 'angel', text: 'UPDATE … FROM 은 처음 보면 헷갈려요. 기록실에서 천천히 다시 풀어 봐요.' },
    ],
  },
]

export const incidentById = Object.fromEntries(incidents.map((i) => [i.id, i])) as Record<string, IncidentDef>
