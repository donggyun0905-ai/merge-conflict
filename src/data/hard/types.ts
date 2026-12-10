import type { BankCheck, BankSetup, BankStep } from '../bank/types'
import type { RankId } from '../ranks'
import type { StackId } from '../stacks'
import type { StaffId } from '../staff'

/**
 * Hard work (하드 업무): optional, long missions with no hints, taken from the portal board.
 * Written in the problem bank's declarative shape (setup · checks · solution), so the same runner
 * lays them out and judges them. Everything lives in ~/hard/<id>; data uses tables `hard_*`, Redis
 * keys `hard:*`, the Mongo database `hard` and topics `hard-*`, so starting again can wipe it clean.
 */
export interface HardStep {
  /** What has to be true, as the ticket says it (no how). */
  label: string
  check: BankCheck[]
  /** One way to get there, run from the mission folder (the tests run it). */
  solve: BankStep[]
  /**
   * A company job only (하드 업무 stay hint-free): the idea to look up when a newcomer is stuck,
   * shown folded under the step. Names the feature and its shape, not the whole answer.
   */
  tip?: string
}

export interface HardMission {
  id: string
  title: string
  /** The first rank that may take it. */
  rank: RankId
  /** The stack whose mastery opens it and grows most. */
  stack: StackId
  minMastery: number
  /** Who hands it over (and says the closing line). */
  from: StaffId
  /** The situation, told when it starts and kept on the board. */
  brief: string
  files?: Record<string, string>
  setup?: BankSetup[]
  steps: HardStep[]
  prize: number
  mastery: number
  /** Title the player may wear after clearing it (칭호). */
  badge: string
  /** Said by `from` when it is done. */
  done: string
  /**
   * A company's work (8-11, data/companies.ts): it opens only once the player owns that company
   * (51%), ignores rank and mastery, and is listed on its own card, not the hard board.
   */
  company?: string
}
