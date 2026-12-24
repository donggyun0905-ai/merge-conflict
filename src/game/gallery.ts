import { reactive } from 'vue'
import { missions } from '../missions'
import { incidents } from '../data/incidents'
import { achievements } from '../data/achievements'
import { hardMissions } from '../data/hard'
import { outfits } from '../data/looks'
import { ranks } from '../data/ranks'
import { isPathId, pathIds, paths } from '../data/paths'
import type { PathId } from '../data/paths'
import type { RankId } from '../data/ranks'
import { staff } from '../data/staff'
import { cutsceneInfo } from '../data/cutscenes'
import type { StaffId } from '../data/staff'
import { migrate } from './saveMigrations'
import type { OldSave } from './saveMigrations'
import { SLOTS, slotStorage } from './slots'
import type { Progress } from './store'

/**
 * The gallery: everything the player has come across, in any save slot. It is kept apart from
 * the slots, so erasing a slot does not close what it opened.
 *
 * Something is open once a slot has seen it: a mission handed out, a coworker who wrote in the
 * messenger, an outfit the player's rank reached. Practice runs from the gallery keep their own
 * best results here and never touch a slot.
 */

const KEY = 'merge-conflict:gallery'
/** Lines kept per person (newest last), so the storage stays small. */
export const LINES_KEPT = 60

export interface GalleryMission {
  stars: number
  bestSeconds: number | null
  /** A boss beaten without walking into a trap (game/rematch.ts). */
  flawless?: true
}

export interface GalleryPerson {
  /** Highest affinity reached (the bosses' affinity, colleagues' 동료 호감도). */
  affinity: number | null
  /** Things they said, in the order first heard. */
  lines: string[]
}

export interface GalleryData {
  missions: Record<string, GalleryMission>
  people: Partial<Record<StaffId, GalleryPerson>>
  topRank: RankId
  /** Achievements earned in any slot (id → first "Day N"). */
  achievements: Record<string, string>
  /** Hard missions cleared in any slot (id → first day cleared). */
  hard: Record<string, number>
  /** Endings seen in any slot (path → the day it was first reached). */
  endings: Partial<Record<PathId, number>>
  /** Cutscenes played to the end (skipped ones too), for the album: when first seen. */
  scenes: Record<string, { day: number; rank: RankId; at: number }>
  /** Show everything, opened or not (a setting, for players who do not mind spoilers). */
  openAll: boolean
}

const empty = (): GalleryData => ({
  missions: {},
  people: {},
  topRank: 'intern',
  achievements: {},
  hard: {},
  endings: {},
  scenes: {},
  openAll: false,
})

function read(): GalleryData {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<GalleryData> | null
    return { ...empty(), ...(raw ?? {}) }
  } catch {
    return empty()
  }
}

export const gallery = reactive<GalleryData>(read())

function write() {
  localStorage.setItem(KEY, JSON.stringify(gallery))
}

const rankIndex = (r: RankId) => ranks.findIndex((x) => x.id === r)
const isRank = (r: unknown): r is RankId => ranks.some((x) => x.id === r)
const isStaff = (id: unknown): id is StaffId => staff.some((s) => s.id === id)

/** Fold one slot's progress into the gallery. Returns whether anything new opened or improved. */
export function collect(progress: Partial<Progress>): boolean {
  let changed = false
  const seen = (id: string) => {
    if (!gallery.missions[id]) {
      gallery.missions[id] = { stars: 0, bestSeconds: null }
      changed = true
    }
    return gallery.missions[id]
  }

  for (const [id, rec] of Object.entries(progress.records ?? {})) {
    const g = seen(id)
    if (rec.stars > g.stars) {
      g.stars = rec.stars
      changed = true
    }
    if (rec.bestSeconds !== null && (g.bestSeconds === null || rec.bestSeconds < g.bestSeconds)) {
      g.bestSeconds = rec.bestSeconds
      changed = true
    }
  }
  for (const id of progress.boss?.flawless ?? []) {
    const g = seen(id)
    if (g.flawless) continue
    g.flawless = true
    changed = true
  }
  if (progress.work?.current) seen(progress.work.current)

  const rank = progress.career?.rank
  if (isRank(rank) && rankIndex(rank) > rankIndex(gallery.topRank)) {
    gallery.topRank = rank
    changed = true
  }

  for (const m of progress.messages ?? []) {
    if (m.mine || m.system || !isStaff(m.from)) continue
    const person = (gallery.people[m.from] ??= { affinity: null, lines: [] })
    if (!person.lines.includes(m.text)) {
      person.lines.push(m.text)
      if (person.lines.length > LINES_KEPT) person.lines.splice(0, person.lines.length - LINES_KEPT)
      changed = true
    }
  }
  for (const [id, value] of Object.entries({ ...(progress.affinity ?? {}), ...(progress.bond?.level ?? {}) })) {
    if (!isStaff(id)) continue
    const person = (gallery.people[id] ??= { affinity: null, lines: [] })
    const best = Math.round(value ?? 0)
    if (person.affinity === null || best > person.affinity) {
      person.affinity = best
      changed = true
    }
  }

  for (const [id, at] of Object.entries(progress.achievements ?? {})) {
    if (gallery.achievements[id]) continue
    gallery.achievements[id] = at
    changed = true
  }

  for (const [id, day] of Object.entries(progress.hard?.cleared ?? {})) {
    if (gallery.hard[id]) continue
    gallery.hard[id] = day
    changed = true
  }

  // A slot reaches its path's ending once (the CTO path: the ending screen after the interview).
  const path = isPathId(progress.path?.id) ? progress.path.id : 'cto'
  if (progress.ending?.seen && !gallery.endings[path]) {
    gallery.endings[path] = progress.ending.day ?? progress.career?.day ?? 1
    changed = true
  }

  if (changed) write()
  return changed
}

/** Read every slot's save into the gallery (when the title screen opens). */
export function collectAllSlots() {
  for (const slot of SLOTS) {
    try {
      const raw = JSON.parse(localStorage.getItem(slotStorage(slot).save) ?? 'null') as OldSave | null
      const data = raw && migrate(raw)
      if (data) collect(data.progress)
    } catch {
      // a broken save opens nothing
    }
  }
}

/** A practice run from the gallery finished. Returns whether it beat the gallery's best time. */
export function recordGalleryRun(missionId: string, stars: number, seconds: number, flawless = false): boolean {
  const g = (gallery.missions[missionId] ??= { stars: 0, bestSeconds: null })
  g.stars = Math.max(g.stars, stars)
  const best = g.bestSeconds === null || seconds < g.bestSeconds
  if (best) g.bestSeconds = seconds
  if (flawless) g.flawless = true
  write()
  return best
}

/** A hard mission was cleared in the slot in play. */
export function recordHard(id: string, day = 1) {
  if (gallery.hard[id]) return
  gallery.hard[id] = day
  write()
}

/** A cutscene was played in the slot in play (kept from the first time). */
export function recordScene(id: string, day: number, rank: RankId) {
  if (gallery.scenes[id]) return
  gallery.scenes[id] = { day, rank, at: Date.now() }
  write()
}

export function setOpenAll(on: boolean) {
  gallery.openAll = on
  write()
}

// ── What is open ──

export const missionOpen = (id: string) => gallery.openAll || !!gallery.missions[id]
export const hardOpen = (id: string) => gallery.openAll || !!gallery.hard[id]
export const endingOpen = (id: PathId) => gallery.openAll || !!gallery.endings[id]
export const sceneOpen = (id: string) => gallery.openAll || !!gallery.scenes[id]

/** The endings the gallery lists: built paths only, in the order of the paths. */
export const galleryEndings = () =>
  pathIds
    .filter((id) => paths[id].playable)
    .map((id) => ({ ...paths[id], day: gallery.endings[id] ?? null, shown: endingOpen(id) }))
export const personMet = (id: StaffId) => gallery.openAll || !!gallery.people[id]
/** `hard`: an outfit earned by clearing that many hard missions (counted over every slot). */
export const outfitOpen = (from: RankId, hard = 0) =>
  gallery.openAll || (rankIndex(from) <= rankIndex(gallery.topRank) && hard <= Object.keys(gallery.hard).length)

const incidentMissions = new Set(incidents.map((i) => i.missionId))
export const isIncidentMission = (id: string) => incidentMissions.has(id)

/** How much of each part is open (ignores "open all": this is what the player really found). */
export function collection() {
  const found = {
    missions: missions.filter((m) => gallery.missions[m.id]).length,
    people: staff.filter((s) => gallery.people[s.id]).length,
    outfits: outfits.filter(
      (o) => rankIndex(o.from) <= rankIndex(gallery.topRank) && (o.hard ?? 0) <= Object.keys(gallery.hard).length,
    ).length,
    achievements: achievements.filter((a) => gallery.achievements[a.id]).length,
    hard: hardMissions.filter((m) => gallery.hard[m.id]).length,
    endings: pathIds.filter((id) => paths[id].playable && gallery.endings[id]).length,
    scenes: cutsceneInfo.filter((c) => !c.dev && gallery.scenes[c.id]).length,
  }
  const total = {
    missions: missions.length,
    people: staff.length,
    outfits: outfits.length,
    achievements: achievements.length,
    hard: hardMissions.length,
    endings: pathIds.filter((id) => paths[id].playable).length,
    scenes: cutsceneInfo.filter((c) => !c.dev).length,
  }
  const all = Object.values(found).reduce((a, b) => a + b, 0)
  const max = Object.values(total).reduce((a, b) => a + b, 0)
  return { found, total, percent: Math.floor((all / max) * 100) }
}

/** Forget everything (tests). */
export function resetGallery() {
  Object.assign(gallery, empty())
  localStorage.removeItem(KEY)
}
