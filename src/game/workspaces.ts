import { mainDisk } from '../terminal/fs'
import { mainDb } from '../sql/db'
import type { Workspace } from '../terminal/workspace'
import { openInEditor, store } from './store'
import { checkWork } from './work'
import { checkIncident } from './incidents'
import { emit } from './events'

/** The real workday: the main disk, saved with the game, watched by the bosses. */
export const mainWorkspace: Workspace = {
  disk: mainDisk,
  db: mainDb,
  get sqlHistory() {
    return store.sqlHistory
  },
  get pythonRuns() {
    return store.pythonRuns
  },
  practice: false,
  get cwd() {
    return store.cwd
  },
  set cwd(value) {
    store.cwd = value
  },
  get openFilePath() {
    return store.openFilePath
  },
  set openFilePath(value) {
    store.openFilePath = value
  },
  get pushes() {
    return store.pushes
  },
  openFile: openInEditor,
  afterChange: async () => {
    await checkWork()
    await checkIncident()
  },
  onMainPushRejected: () => emit('push.rejected', { branch: 'main' }),
}
