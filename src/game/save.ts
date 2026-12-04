import { reactive, watch } from 'vue'
import { prepareMainDisk } from '../terminal/seed'
import { wipeDiskOnNextLoad } from '../terminal/fs'
import { initialProgress, store } from './store'
import type { Progress } from './store'
import { installRules } from './rules'
import { startDay } from './career'
import { SAVE_VERSION, migrate } from './saveMigrations'
import type { OldSave, SaveData } from './saveMigrations'

const SAVE_KEY = 'merge-conflict:save'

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
}

function startAutosave(diskId: string) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const write = () => {
    clearTimeout(timer)
    timer = undefined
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
  window.addEventListener('pagehide', () => timer !== undefined && write())
  write()
}

/** Resolves once the disk is ready and the game is restored or freshly started. */
export const gameReady: Promise<void> = (async () => {
  installRules()
  const { diskId } = await prepareMainDisk()
  const data = load(diskId)
  if (data) {
    apply(data)
    saveInfo.resumed = true
  } else {
    startDay(1)
  }
  startAutosave(diskId)
})()

/** Throw away the save and the disk, then start a fresh first day. */
export function startNewGame() {
  localStorage.removeItem(SAVE_KEY)
  wipeDiskOnNextLoad()
  location.reload()
}
