import { DEALS, deal } from './black/deal'
import { graded } from './difficulty'
import type { MissionDef } from './types'

/**
 * 판마다 다른 문제 for the hand-written 일반 missions (docs/GAPS_PLAN.md G-13): a mission's facts are read with
 * `perDeal` each time they are needed, so its files, checks and texts all follow the game in play. The first
 * value is the one saves from before were dealt.
 */
export const perDeal = <T>(first: T, ...others: T[]): T => [first, ...others][deal.now % (others.length + 1)]!

/** A mission whose texts say dealt numbers: built once for each deal, and read as the one in play. */
export function dealtMission(make: () => MissionDef): MissionDef {
  const made = new Map<number, MissionDef>()
  const now = () => {
    const n = deal.now % DEALS
    if (!made.has(n)) made.set(n, graded(make()))
    return made.get(n)!
  }
  const def = {} as MissionDef
  for (const key of Object.keys(now()) as (keyof MissionDef)[])
    Object.defineProperty(def, key, { enumerable: true, get: () => now()[key] })
  return def
}
