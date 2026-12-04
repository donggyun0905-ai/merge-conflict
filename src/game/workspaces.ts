import { mainDisk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { openInEditor, say, store } from './store'
import { checkMission } from './mission'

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
  afterChange: () => checkMission(),
  onMainPushRejected() {
    if (store.flags.warnedMain) return
    store.flags.warnedMain = true
    say('devil', 'main에 직접 push? 여기 회사야. 브랜치 따서 올려.', 'd-mainpush')
  },
}
