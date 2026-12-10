import { migrate } from './saveMigrations'
import type { OldSave } from './saveMigrations'
import type { Look } from '../data/looks'
import { isPathId } from '../data/paths'
import type { PathId } from '../data/paths'

/**
 * Three save slots. Each slot has its own progress, PC disk, company database and cloud save
 * code, kept under its own names in the browser. Slot 1 uses the names the game had before
 * slots, so an existing game simply becomes slot 1.
 *
 * The slot in play is chosen when the page loads; switching slots reloads the page.
 * This module touches only localStorage and IndexedDB, so the disk and database modules can
 * import it without starting the game.
 */

export const SLOTS = [1, 2, 3] as const
export type SlotId = (typeof SLOTS)[number]

const ACTIVE_KEY = 'merge-conflict:slot'

/** Where one slot keeps its things. */
export interface SlotStorage {
  /** localStorage: the save game. */
  save: string
  /** localStorage: the cloud save code and ranking name. */
  cloud: string
  /** localStorage: wipe the disk on the next load (a new game was started). */
  wipeFlag: string
  /** IndexedDB: the PC disk (LightningFS). */
  disk: string
  /** IndexedDB: the company database (PGlite stores it as `/pglite/<name>`). */
  db: string
  /** IndexedDB: this morning's copy of the save, disk and database (오늘 처음부터, game/morning.ts). */
  morning: string
}

export function slotStorage(slot: SlotId): SlotStorage {
  const key = (base: string) => (slot === 1 ? base : `${base}:${slot}`)
  const name = (base: string) => (slot === 1 ? base : `${base}-${slot}`)
  return {
    save: key('merge-conflict:save'),
    cloud: key('merge-conflict:cloud'),
    wipeFlag: key('merge-conflict:wipe-disk'),
    disk: name('merge-conflict-disk'),
    db: name('merge-conflict-db'),
    morning: name('merge-conflict-morning'),
  }
}

const isSlot = (n: unknown): n is SlotId => SLOTS.includes(n as SlotId)

function readActive(): SlotId {
  const n = Number(localStorage.getItem(ACTIVE_KEY))
  return isSlot(n) ? n : 1
}

/** The slot this page is playing (fixed until the next load). */
export const activeSlot: SlotId = readActive()
/** Storage names of the slot in play. */
export const active: SlotStorage = slotStorage(activeSlot)

/** Make `slot` the one played after the next reload. */
export function chooseSlot(slot: SlotId) {
  localStorage.setItem(ACTIVE_KEY, String(slot))
}

/** What a slot card shows, read straight from storage without loading the game. */
export interface SlotSummary {
  slot: SlotId
  /** Nothing saved in this slot yet. */
  empty: boolean
  name: string | null
  rank: string | null
  day: number | null
  savedAt: number | null
  /** How the player looks in this slot (for the face on the card). */
  look: Look | null
  /** Hard missions cleared (outfits from them show on the card). */
  hard?: number
  /** The path the slot is on (세 갈래 엔딩); older saves are on the CTO path. */
  path?: PathId
  /** Clothes and accessories bought at 다티몰 (`look-<id>`, 8-6), so the card shows them. */
  bought?: string[]
}

export function slotSummary(slot: SlotId): SlotSummary {
  const none: SlotSummary = {
    slot,
    empty: true,
    name: null,
    rank: null,
    day: null,
    savedAt: null,
    look: null,
    hard: 0,
    path: 'cto',
  }
  try {
    const raw = JSON.parse(localStorage.getItem(slotStorage(slot).save) ?? 'null') as OldSave | null
    const data = raw && migrate(raw)
    if (!data) return none
    const { profile, career, look, hard, path, shop } = data.progress
    return {
      slot,
      empty: false,
      name: profile.name,
      rank: career.rank,
      day: career.day,
      savedAt: data.savedAt,
      look: look ?? null,
      hard: Object.keys(hard?.cleared ?? {}).length,
      path: isPathId(path?.id) ? path.id : 'cto',
      bought: Object.keys(shop?.owned ?? {}).filter((id) => id.startsWith('look-')),
    }
  } catch {
    return none
  }
}

export const slotSummaries = (): SlotSummary[] => SLOTS.map(slotSummary)

/** Delete one IndexedDB database. False if that failed or it is open somewhere (another tab; it goes once that closes). */
function deleteIdb(name: string): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(true)
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(name)
    req.onsuccess = () => resolve(true)
    req.onerror = req.onblocked = () => resolve(false)
  })
}

/**
 * Erase a slot that is not being played: its save, cloud code, disk, database and morning copy.
 * The slot in play is restarted with `startNewGame` instead, since its disk and database are open.
 * (A save already uploaded stays on the server; the code to fetch it is what goes.)
 * Resolves false when another tab still has the slot open: its disk or database is erased once
 * that tab closes, so the player should close it.
 */
export async function deleteSlot(slot: SlotId): Promise<boolean> {
  if (slot === activeSlot) throw new Error('The slot in play cannot be deleted while it is open.')
  const s = slotStorage(slot)
  for (const key of [s.save, s.cloud, s.wipeFlag]) localStorage.removeItem(key)
  const done = await Promise.all([s.disk, `${s.disk}_lock`, `/pglite/${s.db}`, s.morning].map(deleteIdb))
  return done.every(Boolean)
}

// ── Across one reload (this tab only) ──
// The title screen decides what happens next, then reloads the page into the chosen slot.

const ENTER_KEY = 'merge-conflict:enter'
const NAME_KEY = 'merge-conflict:new-name'
const MODE_KEY = 'merge-conflict:new-mode'
const session = () => (typeof sessionStorage === 'undefined' ? null : sessionStorage)

/** After the next reload, go straight into the game instead of the title screen. */
export function requestEnter() {
  session()?.setItem(ENTER_KEY, '1')
}

/** Whether this load should skip the title screen (asked once: the flag is used up). */
export function takeEnter(): boolean {
  const s = session()
  const on = s?.getItem(ENTER_KEY) === '1'
  s?.removeItem(ENTER_KEY)
  return on
}

/** The name typed on the title screen, for the slot that opens after the reload. */
export function setPendingName(name: string) {
  session()?.setItem(NAME_KEY, name)
}

/** The new-game mode chosen on the title screen (블랙기업), for the slot that opens after the reload. */
export function setPendingMode(mode: 'black' | null) {
  if (mode) session()?.setItem(MODE_KEY, mode)
  else session()?.removeItem(MODE_KEY)
}

/** The new-game mode waiting for this load (used up once read). */
export function takePendingMode(): 'black' | null {
  const s = session()
  const mode = s?.getItem(MODE_KEY) === 'black' ? 'black' : null
  s?.removeItem(MODE_KEY)
  return mode
}

/** The name waiting for this load, if any (used up once read). */
export function takePendingName(): string | null {
  const s = session()
  const name = s?.getItem(NAME_KEY) ?? null
  s?.removeItem(NAME_KEY)
  return name
}
