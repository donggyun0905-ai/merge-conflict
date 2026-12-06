import { blackFriday } from './blackFriday'
import { commuteBatch } from './commuteBatch'
import { eventMigration } from './eventMigration'
import { nightOutage } from './nightOutage'
import { releaseRescue } from './releaseRescue'
import { settlement } from './settlement'
import type { HardMission } from './types'

export type { HardMission, HardStep } from './types'

/** Every hard mission, easiest rank first. */
export const hardMissions: HardMission[] = [
  nightOutage,
  settlement,
  commuteBatch,
  blackFriday,
  eventMigration,
  releaseRescue,
]

export const hardById: Record<string, HardMission> = Object.fromEntries(hardMissions.map((m) => [m.id, m]))
