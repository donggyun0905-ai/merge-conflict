import { reactive } from 'vue'
import { firstDayMessages } from '../data/messages'
import type { BossId, Message } from '../data/messages'
import { HOME } from '../terminal/fs'
import { openApp } from '../os/windows'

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
    seenByRoom: { angel: 0, devil: 0 } as Record<BossId, number>, // messages read per chat room
  }
}
export type Progress = ReturnType<typeof initialProgress>

export const store = reactive({
  view: 'office' as View, // every visit starts at the desk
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
  openApp('editor')
}

export function unreadIn(room: BossId): number {
  return Math.max(0, store.messages.filter((m) => m.from === room).length - store.seenByRoom[room])
}

export function totalUnread(): number {
  return unreadIn('angel') + unreadIn('devil')
}
