import type { Season } from '../data/calendar'
import { dateOfDay, seasonOf } from '../data/calendar'
import type { PathId } from '../data/paths'
import type { RankId } from '../data/ranks'
import type { StaffId } from '../data/staff'
import { pathId } from './path'
import type { SceneDef, SceneResult } from './scene'
import { sceneSeen } from './scene'
import { store } from './store'

/**
 * Picking a cutscene for something done again and again (coffee, lunch, a team dinner…), so the
 * same scene does not come every time (STAGE8_PLAN.md 3장):
 *
 * - A pool has several variants; a variant can ask for a moment (`when`: Monday, after an emergency …).
 * - The last half of the pool seen is left out; when nothing is left, the one seen longest ago comes back.
 * - One scene per pool a day: the second time that day, the caller shows only the numbers.
 * - A rare variant turns up 5% of the time.
 * - A variant seen before plays its short version (the "repeat scenes short" setting, on by default).
 * - Picks come from the day, not Math.random: the same day picks the same way.
 */

/** What a variant can look at. */
export interface CutCtx {
  day: number
  rank: RankId
  /** 0 = Monday … 4 = Friday */
  weekday: number
  season: Season
  path: PathId
  /** Who came along (lunch with …), or who was met (café, pantry). */
  with?: StaffId
  /** A second person at lunch. */
  also?: StaffId
  /** What was ordered (balance.lunch.menus id). */
  menu?: string
  /** An emergency broke out today. */
  incidentToday: boolean
  /** Minutes since midnight on the game clock. */
  clock: number
  /** 동료 호감도 by person. */
  bond: Partial<Record<StaffId, number>>
}

export interface CutsceneVariant {
  /** Also the id of the scenes it builds, so "seen before" (short version) can be told. */
  id: string
  when?: (c: CutCtx) => boolean
  rare?: boolean
  long: (c: CutCtx) => SceneDef
  short?: (c: CutCtx) => SceneDef
}

/** Chance of a pool's rare variant. */
export const RARE_CHANCE = 0.05

/**
 * What a queued cutscene does once played in the game (never on an album replay), by cutscene id.
 * Game modules fill it in when they install their rules (bondScenes.ts …).
 */
export const afterCut: Record<string, (result: SceneResult) => void> = {}

/** The moment now, for variants to look at. */
export function cutCtx(extra: Partial<CutCtx> = {}): CutCtx {
  const day = store.career.day
  const date = dateOfDay(day)
  return {
    day,
    rank: store.career.rank,
    weekday: date.weekday,
    season: seasonOf(date),
    path: pathId(),
    incidentToday: store.lastIncidentDay === day,
    clock: store.clock,
    bond: { ...(store.bond?.level ?? {}) },
    ...extra,
  }
}

/**
 * A number in [0, 1) from text, the same every time for the same text: FNV-1a, then a final mix
 * (murmur3's fmix32). Without the mix, texts that differ only in the last digit (`lunch:41`,
 * `lunch:42` …) land close together and a 5% roll came out 0% to 12% depending on the pool.
 */
export function seeded(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 0x100000000
}

/** What the pools remember (a save key of its own, so older saves start it empty). */
const memory = () => store.cutscenes

/** A scene from this pool was already played today. */
export const playedToday = (pool: string, day = store.career.day) => memory().today[pool] === day

/**
 * The variant to play for `pool` now, or null when the pool already played today or nothing fits.
 * Reads the memory only; `takeVariant` records the pick.
 */
export function pickVariant(pool: string, list: CutsceneVariant[], c: CutCtx): CutsceneVariant | null {
  if (playedToday(pool, c.day)) return null
  const fits = list.filter((v) => !v.when || v.when(c))
  if (!fits.length) return null
  const recent = memory().recent[pool] ?? []
  const roll = seeded(`${pool}:${c.day}`)
  const rare = fits.filter((v) => v.rare && !recent.includes(v.id))
  if (rare.length && roll < RARE_CHANCE) return rare[Math.floor(seeded(`${pool}:${c.day}:rare`) * rare.length)]!
  const usual = fits.filter((v) => !v.rare)
  const fresh = usual.filter((v) => !recent.includes(v.id))
  if (fresh.length) return fresh[Math.floor(seeded(`${pool}:${c.day}:pick`) * fresh.length)]!
  // Everything was seen lately: the one seen longest ago.
  return [...usual].sort((a, b) => recent.indexOf(a.id) - recent.indexOf(b.id))[0] ?? null
}

/** Remember the pick: played today, and among the recent ones (half the pool). */
export function rememberVariant(pool: string, id: string, size: number, day = store.career.day) {
  const m = memory()
  const keep = Math.max(1, Math.floor(size / 2))
  const list = (m.recent[pool] ?? []).filter((x) => x !== id)
  list.push(id)
  m.recent[pool] = list.slice(-keep)
  m.today[pool] = day
}

/** Repeat scenes play their short version (a setting, on unless turned off). */
export const shortScenes = () => store.prefs.shortScenes !== false

/**
 * Pick, remember and build the scene for `pool`, or null (then the caller shows only the numbers).
 * A variant seen before plays short when it has a short version.
 */
export function takeVariant(pool: string, list: CutsceneVariant[], c: CutCtx = cutCtx()): SceneDef | null {
  const v = pickVariant(pool, list, c)
  if (!v) return null
  rememberVariant(pool, v.id, list.length, c.day)
  return v.short && shortScenes() && sceneSeen(v.id) ? v.short(c) : v.long(c)
}
