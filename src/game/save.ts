import { reactive, watch } from 'vue'
import { diskReady } from '../terminal/seed'
import { wipeDiskOnNextLoad } from '../terminal/fs'
import { initialProgress, store } from './store'
import type { Progress } from './store'
import { installRules } from './rules'
import { startDay } from './career'

const SAVE_KEY = 'merge-conflict:save'
const SAVE_VERSION = 2

interface SaveData {
  version: number
  diskId: string
  savedAt: number
  progress: Progress
}

/**
 * Upgrades from each old save version to the next one.
 * Add an entry here whenever the shape of `Progress` changes.
 */
type OldSave = Record<string, any>
const migrations: Record<number, (save: OldSave) => OldSave> = {
  // v1 kept the Day 1 mission next to the progress; v2 has career + work inside it.
  1: (save) => {
    const mission = save.mission ?? { done: [], completed: false }
    const records = { ...(save.progress.records ?? {}) }
    if (mission.completed && !records['commute-dust-grade']) {
      records['commute-dust-grade'] = { doneAt: 'Day 1', runs: 0, stars: 0, bestSeconds: null, bestCommands: null }
    }
    return {
      version: 2,
      diskId: save.diskId,
      savedAt: save.savedAt,
      progress: {
        ...save.progress,
        records,
        career: { day: 1, rank: 'intern' },
        work: { current: 'commute-dust-grade', done: mission.done, completed: mission.completed, queue: [] },
      },
    }
  },
}

function migrate(save: OldSave): SaveData | null {
  let data = save
  while (data.version < SAVE_VERSION) {
    const step = migrations[data.version]
    if (!step) return null
    data = step(data)
  }
  return data.version === SAVE_VERSION ? (data as SaveData) : null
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
  const { diskId } = await diskReady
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
