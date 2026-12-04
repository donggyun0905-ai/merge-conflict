import { reactive, watch } from 'vue'
import { diskReady } from '../terminal/seed'
import { wipeDiskOnNextLoad } from '../terminal/fs'
import { initialProgress, store } from './store'
import type { Progress } from './store'
import { mission, restoreMission } from './mission'

const SAVE_KEY = 'merge-conflict:save'
const SAVE_VERSION = 1

interface SaveData {
  version: number
  diskId: string
  savedAt: number
  progress: Progress
  mission: { done: boolean[]; completed: boolean }
}

export const saveInfo = reactive({
  resumed: false,
  savedAt: null as number | null,
})

function currentProgress(): Progress {
  const keys = Object.keys(initialProgress()) as (keyof Progress)[]
  return JSON.parse(JSON.stringify(Object.fromEntries(keys.map((k) => [k, store[k]])))) as Progress
}

function snapshot(diskId: string): SaveData {
  return {
    version: SAVE_VERSION,
    diskId,
    savedAt: Date.now(),
    progress: currentProgress(),
    mission: { done: mission.steps.map((s) => s.done), completed: mission.completed },
  }
}

function load(diskId: string): SaveData | null {
  try {
    const data = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as SaveData | null
    // A save only belongs to the disk it was made on; anything else is stale.
    if (data && data.version === SAVE_VERSION && data.diskId === diskId) return data
  } catch {
    /* corrupt save: start over */
  }
  return null
}

function apply(data: SaveData) {
  Object.assign(store, { ...initialProgress(), ...data.progress })
  restoreMission(data.mission.done, data.mission.completed)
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
    () => JSON.stringify([currentProgress(), mission.steps, mission.completed]),
    () => {
      clearTimeout(timer)
      timer = setTimeout(write, 300)
    },
  )
  window.addEventListener('pagehide', () => timer !== undefined && write())
  write()
}

/** Resolves once the disk is ready and any save game has been restored. */
export const gameReady: Promise<void> = (async () => {
  const { diskId } = await diskReady
  const data = load(diskId)
  if (data) {
    apply(data)
    saveInfo.resumed = true
  }
  startAutosave(diskId)
})()

/** Throw away the save and the disk, then start a fresh first day. */
export function startNewGame() {
  localStorage.removeItem(SAVE_KEY)
  wipeDiskOnNextLoad()
  location.reload()
}
