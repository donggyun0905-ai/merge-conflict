import { reactive } from 'vue'
import { firstDayMessages } from '../data/messages'
import type { BossId, Message } from '../data/messages'
import { HOME } from '../terminal/fs'

export type AppTab = 'terminal' | 'editor' | 'sql' | 'wiki'
export type View = 'office' | 'computer'

export interface PushRecord {
  branch: string
  oid: string
}

/** Everything about the player's progress that goes into a save game. */
export function initialProgress() {
  return {
    messages: [...firstDayMessages] as Message[],
    cwd: HOME,
    openFilePath: null as string | null,
    pushes: [] as PushRecord[],
    clock: 9 * 60 + 6, // in-game minutes since midnight
    flags: { warnedMain: false },
    seenMessages: 0, // messages already read on the computer
  }
}
export type Progress = ReturnType<typeof initialProgress>

export const store = reactive({
  view: 'office' as View, // every visit starts at the desk
  activeTab: 'terminal' as AppTab,
  ...initialProgress(),
})

export function say(from: BossId, text: string) {
  store.clock += 4 + Math.floor(Math.random() * 6)
  const hh = String(Math.floor(store.clock / 60)).padStart(2, '0')
  const mm = String(store.clock % 60).padStart(2, '0')
  store.messages.push({ from, time: `${hh}:${mm}`, text })
}

export function openInEditor(path: string) {
  store.openFilePath = path
  store.activeTab = 'editor'
}
