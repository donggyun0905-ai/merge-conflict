import { emptyColumn, threeAm, twoSales } from './data'
import { fullDisk, ghostMembers, slowThursday } from './ops'
import type { SideCase } from './types'

export type { CaseWorld, Clue, SideCase, Suspect } from './types'

/** In the order they come, one at a time. */
export const sideCases: SideCase[] = [threeAm, fullDisk, twoSales, slowThursday, emptyColumn, ghostMembers]
export const sideCaseById: Record<string, SideCase> = Object.fromEntries(sideCases.map((c) => [c.id, c]))
