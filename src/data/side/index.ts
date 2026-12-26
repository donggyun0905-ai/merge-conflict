import { emptyColumn, threeAm, twoSales } from './data'
import { hellCases } from './hell'
import { fullDisk, ghostMembers, slowThursday } from './ops'
import { cloudBill, hotKey, lateOrders, oldToken, softDrift, winningTest } from './late'
import type { SideCase } from './types'

export type { CaseWorld, Clue, SideCase, Suspect } from './types'

/** In the order they come, one at a time: the first one the rank allows. */
export const sideCases: SideCase[] = [
  threeAm,
  fullDisk,
  twoSales,
  slowThursday,
  lateOrders,
  hotKey,
  oldToken,
  emptyColumn,
  cloudBill,
  winningTest,
  softDrift,
  ghostMembers,
]
export { hellCases }
export const sideCaseById: Record<string, SideCase> = Object.fromEntries(
  [...sideCases, ...hellCases].map((c) => [c.id, c]),
)
