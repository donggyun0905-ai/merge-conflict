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
]

export const incidentById = Object.fromEntries(incidents.map((i) => [i.id, i])) as Record<string, IncidentDef>
