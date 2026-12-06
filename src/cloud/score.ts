/**
 * The career score and the numbers behind every ranking board, read from a saved game's progress.
 * Used by the server (functions/api) and by the game's 커리어 기록 card, so it imports only plain
 * data (no Vue, no browser).
 */
import { ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { stacks } from '../data/stacks'
import type { StackId } from '../data/stacks'

export const stackIds = stacks.map((s) => s.id)
/** Ranks that are reached by promotion (the speed board has one per rank). */
export const reachRanks: RankId[] = ['junior', 'mid', 'senior', 'lead', 'cto']

/** What each thing is worth in the career score. Days worked and money don't count. */
export const SCORE = {
  /** Per rank, intern … CTO. */
  rank: [0, 100, 200, 300, 400, 500],
  mastery: 2,
  star: 3,
  hard: 20,
  incident: 10,
  ending: 100,
}

/**
 * Most mastery (sum over all stacks) a save may hold at each rank, plus MASTERY_PER_DAY for every
 * day worked (daily problems keep it growing). Real play stays far below; anything above is a save
 * that was edited.
 */
export const MASTERY_CAP: Record<RankId, number> = {
  intern: 250,
  junior: 400,
  mid: 600,
  senior: 800,
  lead: 1000,
  cto: 1000,
}
/** At most this many finished missions per working day (plus a few). */
export const MASTERY_PER_DAY = 2
export const MISSIONS_PER_DAY = 3
export const HARD_MAX = 60

export interface Career {
  rank: RankId
  rankName: string
  rankIndex: number
  day: number
  stars: number
  missions: number
  /** Mastery per stack, rounded. */
  mastery: Record<StackId, number>
  masterySum: number
  hard: number
  incidents: number
  /** Best run of days with every daily problem solved. */
  streak: number
  ending: boolean
  /** Working day each rank was reached on. */
  reached: Partial<Record<RankId, number>>
  score: number
}

const int = (v: unknown, lo: number, hi: number): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi ? v : null

/** Most mastery a real save holds at `rank` on `day`. */
export const masteryCap = (rank: RankId, day: number) =>
  Math.min(stackIds.length * 100, MASTERY_CAP[rank] + day * MASTERY_PER_DAY)

export function careerScore(c: Omit<Career, 'score'>): number {
  return (
    SCORE.rank[c.rankIndex]! +
    c.masterySum * SCORE.mastery +
    c.stars * SCORE.star +
    c.hard * SCORE.hard +
    c.incidents * SCORE.incident +
    (c.ending ? SCORE.ending : 0)
  )
}

/** The career in a save's progress, or null when its numbers can't be real. */
export function readCareer(progress: unknown): Career | null {
  const p = progress as Record<string, unknown> | null
  if (!p || typeof p !== 'object') return null
  const career = p.career as { day?: unknown; rank?: unknown } | undefined
  const rankIndex = ranks.findIndex((r) => r.id === career?.rank)
  const day = int(career?.day, 1, 100_000)
  if (rankIndex < 0 || day === null) return null
  const rank = ranks[rankIndex]!.id

  const records = Object.values((p.records ?? {}) as Record<string, { stars?: unknown }>)
  if (records.length > day * MISSIONS_PER_DAY + 10) return null
  let stars = 0
  for (const r of records) {
    const s = int(r?.stars, 0, 3)
    if (s === null) return null
    stars += s
  }

  const level = ((p.mastery as { level?: Record<string, unknown> } | undefined)?.level ?? {}) as Record<string, unknown>
  const mastery = {} as Record<StackId, number>
  let masterySum = 0
  for (const id of stackIds) {
    const v = level[id] ?? 0
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100) return null
    mastery[id] = Math.round(v)
    masterySum += mastery[id]
  }
  if (masterySum > masteryCap(rank, day)) return null

  const hard = Object.keys(((p.hard as { cleared?: object } | undefined)?.cleared ?? {}) as object).length
  if (hard > HARD_MAX) return null
  const incidents = Object.values((p.incidentLog ?? {}) as Record<string, unknown>).filter(
    (v) => v === 'resolved',
  ).length
  if (incidents > day) return null
  const streak = int((p.daily as { best?: unknown } | undefined)?.best ?? 0, 0, day)
  if (streak === null) return null
  const ending = (p.ending as { seen?: unknown } | undefined)?.seen === true
  if (ending && rank !== 'cto') return null

  const reached: Partial<Record<RankId, number>> = {}
  const history = ((p.promotion as { history?: unknown } | undefined)?.history ?? []) as {
    day?: unknown
    to?: unknown
    passed?: unknown
  }[]
  if (Array.isArray(history))
    for (const h of history) {
      const at = int(h?.day, 1, day)
      const to = reachRanks.find((r) => r === h?.to)
      if (h?.passed === true && at !== null && to && ranks.findIndex((r) => r.id === to) <= rankIndex)
        reached[to] = Math.min(reached[to] ?? at, at)
    }

  const c = {
    rank,
    rankName: ranks[rankIndex]!.name,
    rankIndex,
    day,
    stars,
    missions: records.length,
    mastery,
    masterySum,
    hard,
    incidents,
    streak,
    ending,
    reached,
  }
  return { ...c, score: careerScore(c) }
}
