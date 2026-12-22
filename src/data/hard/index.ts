import { blackFriday } from './blackFriday'
import { commuteBatch } from './commuteBatch'
import { couponOpen } from './couponOpen'
import { eventMigration } from './eventMigration'
import { nightOutage } from './nightOutage'
import { paymentOutage } from './paymentOutage'
import { releaseRescue } from './releaseRescue'
import { settlement } from './settlement'
import { slowDashboard } from './slowDashboard'
import { companyMissions } from './company'
import type { HardMission } from './types'

export type { HardMission, HardStep } from './types'

/** Every hard mission, easiest rank first. */
export const hardMissions: HardMission[] = [
  nightOutage,
  settlement,
  commuteBatch,
  blackFriday,
  slowDashboard,
  couponOpen,
  paymentOutage,
  eventMigration,
  releaseRescue,
]

/** The board's missions and the companies' jobs (8-11), which run the same way. */
export const hardById: Record<string, HardMission> = Object.fromEntries(
  [...hardMissions, ...companyMissions].map((m) => [m.id, m]),
)

export { companyMissions }
