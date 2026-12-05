import { reactive, watch } from 'vue'
import { prepareMainDisk } from '../terminal/seed'
import { wipeDiskOnNextLoad } from '../terminal/fs'
import { mainDb } from '../sql/db'
import { initialProgress, store } from './store'
import type { Progress } from './store'
import { installRules } from './rules'
import { installCloudRules } from './cloud'
import { startDay } from './career'
import { SAVE_VERSION, migrate } from './saveMigrations'
import type { OldSave, SaveData } from './saveMigrations'
import { active, activeSlot, chooseSlot } from './slots'
import type { SlotId } from './slots'

/** The save of the slot in play (see slots.ts). */
const SAVE_KEY = active.save

export const saveInfo = reactive({
  resumed: false,
  savedAt: null as number | null,
})

function currentProgress(): Progress {
  const keys = Object.keys(initialProgress()) as (keyof Progress)[]
  return JSON.parse(JSON.stringify(Object.fromEntries(keys.map((k) => [k, store[k]])))) as Progress
}

function snapshot(diskId: string): SaveData {
  return { version: SAVE_VERSION, diskId, savedAt: Date.now(), progress: currentProgress() }
}

function load(diskId: string): SaveData | null {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as OldSave | null
    // A save only belongs to the disk it was made on; anything else is stale.
    if (!raw || raw.diskId !== diskId) return null
    return migrate(raw)
  } catch {
    return null // corrupt save: start over
  }
}

function apply(data: SaveData) {
  Object.assign(store, { ...initialProgress(), ...data.progress })
  if (store.home.at) store.view = 'home' // the evening goes on where it was left
}

let currentDiskId = ''
/** Write the pending autosave right away (before leaving the page). */
let flushSave = () => {}
let autosaveOn = true

function startAutosave(diskId: string) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const write = () => {
    clearTimeout(timer)
    timer = undefined
    if (!autosaveOn) return
    const data = snapshot(diskId)
    localStorage.setItem(SAVE_KEY, JSON.stringify(data))
    saveInfo.savedAt = data.savedAt
  }
  watch(
    () => JSON.stringify(currentProgress()),
    () => {
      clearTimeout(timer)
      timer = setTimeout(write, 300)
    },
  )
  flushSave = () => timer !== undefined && write()
  window.addEventListener('pagehide', flushSave)
  write()
}

/** Reload without the current state being written over what was just put in storage. */
function reloadWithoutSaving() {
  autosaveOn = false
  location.reload()
}

/** Resolves once the disk is ready and the game is restored or freshly started. */
export const gameReady: Promise<void> = (async () => {
  installRules()
  installCloudRules()
  const { diskId } = await prepareMainDisk()
  currentDiskId = diskId
  const data = load(diskId)
  if (data) {
    apply(data)
    saveInfo.resumed = true
  } else {
    startDay(1)
  }
  startAutosave(diskId)
})()

/** Throw away this slot's save, disk and database, then start a fresh first day in it. */
export function startNewGame() {
  autosaveOn = false
  localStorage.removeItem(SAVE_KEY)
  wipeDiskOnNextLoad()
  void mainDb.wipe().finally(reloadWithoutSaving)
}

/** The save slot in play. */
export { activeSlot }

/** Save this slot as it is, then reload into another slot. */
export function switchSlot(slot: SlotId) {
  if (slot === activeSlot) return
  flushSave()
  chooseSlot(slot)
  reloadWithoutSaving()
}

/** The save game as it is now (uploaded to the cloud). */
export const currentSave = (): SaveData => snapshot(currentDiskId)

/** The save game as JSON text (for the dev panel). */
export function exportSave(): string {
  return JSON.stringify(snapshot(currentDiskId), null, 2)
}

/**
 * Load a save game from JSON text and reload. Returns an error message instead if it cannot be used.
 * The save is attached to this PC's disk; the files on the disk stay as they are.
 */
export function importSave(text: string): string | null {
  let raw: OldSave
  try {
    raw = JSON.parse(text)
  } catch {
    return 'JSON 형식이 아니에요.'
  }
  if (typeof raw?.version !== 'number' || !raw.progress) return '세이브 파일이 아니에요.'
  const data = migrate({ ...raw, diskId: currentDiskId })
  if (!data) return `읽을 수 없는 세이브 버전이에요 (v${raw.version}).`
  localStorage.setItem(SAVE_KEY, JSON.stringify(data))
  reloadWithoutSaving()
  return null
}
