import type { Progress } from './store'

export const SAVE_VERSION = 2

export interface SaveData {
  version: number
  diskId: string
  savedAt: number
  progress: Progress
}

/**
 * Upgrades from each old save version to the next one.
 * Add an entry here whenever the shape of `Progress` changes.
 */
// Old saves are untyped JSON from earlier versions of the game.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type OldSave = Record<string, any>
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

/** Bring a save of any older version up to date; null if it cannot be read. */
export function migrate(save: OldSave): SaveData | null {
  let data = save
  while (data.version < SAVE_VERSION) {
    const step = migrations[data.version]
    if (!step) return null
    data = step(data)
  }
  return data.version === SAVE_VERSION ? (data as SaveData) : null
}

