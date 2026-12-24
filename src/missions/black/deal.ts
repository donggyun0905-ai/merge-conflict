import { reactive } from 'vue'
import type { BlackSpec } from './kit'

/**
 * 판마다 다른 문제: every 지옥회사 game deals the same jobs with other numbers, names and dates, so an
 * answer remembered from the last one is of no use. A job is written once as a function of `pick`,
 * and whatever its answers come from is picked there; the answers are worked out from it.
 */
export const DEALS = 4

/** The deal of the save slot in play (game/black.ts keeps it in step; 0 for saves from before). */
export const deal = reactive({ now: 0 })

/** One of these for each deal, in order (a shorter list goes round). */
export type Pick = <T>(first: T, ...others: T[]) => T

export type Dealt = BlackSpec & { at: (n: number) => BlackSpec }

export function dealt(make: (pick: Pick) => BlackSpec): Dealt {
  const made: BlackSpec[] = []
  const at = (n: number) => {
    const i = n % DEALS
    return (made[i] ??= make((...all) => all[i % all.length]!))
  }
  return { ...at(0), at }
}

/** A job as it is dealt in this game. */
export const inPlay = (s: BlackSpec | Dealt): BlackSpec => ('at' in s ? s.at(deal.now) : s)
