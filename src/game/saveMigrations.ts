import type { Progress } from './store'

export const SAVE_VERSION = 7

export interface SaveData {
  version: number
  diskId: string
  savedAt: number
  progress: Progress
}

const REWORKED = new Set([
  'black-weekend-hotfix',
  'black-request-flood',
  'black-prod-db-order',
  'black-oncall-roster',
  'black-hidden-outage',
  'black-untested-backup',
  'black-hiring-case',
  'black-working-agreement',
  'black-bus-factor',
])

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
  // v3 draws its icons instead of using emoji; messages already in the save lose theirs too.
  2: (save) => ({
    ...save,
    version: 3,
    progress: {
      ...save.progress,
      messages: (save.progress.messages ?? []).map((m: { text?: string }) =>
        typeof m.text === 'string' ? { ...m, text: stripEmoji(m.text) } : m,
      ),
    },
  }),
  // v4 shows a short introduction on the very first visit; players with an older save have played already.
  3: (save) => ({ ...save, version: 4, progress: { ...save.progress, introSeen: true } }),
  // v5 has save slots, each with the player's name. Older saves become slot 1 and have no name yet.
  4: (save) => ({ ...save, version: 5, progress: { profile: { name: null }, ...save.progress } }),
  // v6 (8-5 책상 꾸미기) keeps more on the desk than the gifts owned: fill the new parts in.
  5: (save) => ({
    ...save,
    version: 6,
    progress: {
      ...save.progress,
      desk: {
        owned: [],
        placed: {},
        stickers: [],
        color: null,
        off: [],
        plants: {},
        bloomed: [],
        ...(save.progress.desk ?? {}),
      },
    },
  }),
  // v7 (2026-12-23): nine of the subsidiary's jobs became other, longer work under the same ids. One of
  // them left open belongs to the old version: take it back, and it is handed out again another morning.
  6: (save) => {
    const work = save.progress.work ?? {}
    const open = REWORKED.has(work.current) && !work.completed
    return {
      ...save,
      version: 7,
      progress: {
        ...save.progress,
        ...(open ? { work: { ...work, current: null, done: [], completed: false, deadline: null, late: false } } : {}),
      },
    }
  },
}

/** Remove emoji from a line of text, tidying the spaces around them. */
export function stripEmoji(text: string): string {
  return text.replace(/^(?:\p{Extended_Pictographic}️?)+\s*/u, '').replace(/\s*(?:\p{Extended_Pictographic}️?)+/gu, '')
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
