import { reactive } from 'vue'
import type { Disk } from '../terminal/fs'
import type { Db } from '../sql/db'

/**
 * 오늘 처음부터: start the day over from the morning.
 *
 * Main missions share one `commute-app` repository across days, so one mission cannot be rolled
 * back on its own. Instead the whole slot is copied each morning, once the day's work is handed out
 * and the PC is set up: the save game, every file on the PC disk, and the company database.
 * Starting over puts all three back and reloads the page. Only today's copy is kept (the next
 * morning replaces it), in IndexedDB under the slot's `morning` name (slots.ts).
 *
 * Things outside the slot (achievements' gallery, the notebook, saves already sent to the cloud)
 * stay as they are. It is free and has no limit (decided 2026-12-10): a way out of a stuck day.
 */

/** One file or folder of the PC disk (a folder has no `data`). */
export interface DiskEntry {
  path: string
  mode: number
  data?: Uint8Array
}

/** What a morning copy holds. */
export interface Morning {
  day: number
  /** The save game (`SaveData`, save.ts) as it was when the day began. */
  save: unknown
  disk: DiskEntry[]
  /** The company database, as `Db.dump` gives it. */
  db: Uint8Array
  /** How many times this day has been started over. */
  restarts: number
}

/** What the buttons show: the day today's copy is from, and how often it was used. */
export const morningInfo = reactive({ day: null as number | null, restarts: 0 })

// ── The PC disk ──

/** Every file and folder on a disk, parents first. */
export async function readDisk(disk: Disk): Promise<DiskEntry[]> {
  const out: DiskEntry[] = []
  async function walk(dir: string) {
    for (const name of (await disk.pfs.readdir(dir)).sort()) {
      const path = dir === '/' ? `/${name}` : `${dir}/${name}`
      const st = await disk.pfs.stat(path)
      if (st.isDirectory()) {
        out.push({ path, mode: st.mode })
        await walk(path)
      } else {
        out.push({ path, mode: st.mode, data: (await disk.pfs.readFile(path)) as Uint8Array })
      }
    }
  }
  await walk('/')
  return out
}

/** Erase a disk and put `entries` (from `readDisk`) back on it. */
export async function writeDisk(disk: Disk, entries: DiskEntry[]) {
  await disk.wipe()
  for (const e of entries) {
    if (e.data) await disk.pfs.writeFile(e.path, e.data, { mode: e.mode })
    else await disk.pfs.mkdir(e.path, { mode: e.mode })
  }
}

// ── Where the copy is kept ──

const STORE = 'morning'
const KEY = 'today'

function openIdb(name: string): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function inStore<T>(name: string, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const idb = await openIdb(name)
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = idb.transaction(STORE, mode)
      const req = run(tx.objectStore(STORE))
      tx.oncomplete = () => resolve(req.result as T)
      tx.onerror = tx.onabort = () => reject(tx.error ?? req.error)
    })
  } finally {
    idb.close()
  }
}

/** Today's copy, if there is one. */
export async function readMorning(name: string): Promise<Morning | null> {
  if (typeof indexedDB === 'undefined') return null
  try {
    return (await inStore<Morning | undefined>(name, 'readonly', (s) => s.get(KEY))) ?? null
  } catch {
    return null
  }
}

async function writeMorning(name: string, m: Morning) {
  await inStore(name, 'readwrite', (s) => s.put(m, KEY))
  morningInfo.day = m.day
  morningInfo.restarts = m.restarts
}

/** Throw the copy away (a new game in this slot). */
export function forgetMorning(name: string): Promise<void> {
  morningInfo.day = null
  morningInfo.restarts = 0
  if (typeof indexedDB === 'undefined') return Promise.resolve()
  return new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(name)
    req.onsuccess = req.onerror = req.onblocked = () => resolve()
  })
}

/** Fill `morningInfo` from the copy kept for this slot. */
export async function loadMorningInfo(name: string) {
  const m = await readMorning(name)
  morningInfo.day = m?.day ?? null
  morningInfo.restarts = m?.restarts ?? 0
}

// ── Taking and using a copy ──

export interface MorningPlace {
  /** IndexedDB name of the copy. */
  name: string
  disk: Disk
  db: Db
}

/** Copy the slot as it is now as the morning of `day`. */
export async function takeMorning(place: MorningPlace, day: number, save: unknown): Promise<void> {
  const [disk, db] = [await readDisk(place.disk), await place.db.dump()]
  await writeMorning(place.name, { day, save, disk, db, restarts: 0 })
}

/**
 * Put the disk and database back as they were this morning and count the restart.
 * Returns the save game to write in place of the current one (the caller reloads the page),
 * or null when there is no copy of `day`.
 */
export async function restoreMorning(place: MorningPlace, day: number): Promise<unknown> {
  const m = await readMorning(place.name)
  if (!m || m.day !== day) return null
  await writeDisk(place.disk, m.disk)
  await place.db.restore(m.db)
  await writeMorning(place.name, { ...m, restarts: m.restarts + 1 })
  return m.save
}
