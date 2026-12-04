import { mainDisk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { openInEditor, store } from './store'
import { checkWork } from './work'
import { emit } from './events'

/** The real workday: the main disk, saved with the game, watched by the bosses. */
export const mainWorkspace: Workspace = {
  disk: mainDisk,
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
  afterChange: () => checkWork(),
  onMainPushRejected: () => emit('push.rejected', { branch: 'main' }),
}
