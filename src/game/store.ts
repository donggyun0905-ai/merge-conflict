import { reactive } from 'vue'
import { firstDayMessages } from '../data/messages'
import type { BossId, Message } from '../data/messages'
import { HOME } from '../terminal/fs'
import { openApp } from '../os/windows'
import type { PushRecord } from '../terminal/workspace'

export type View = 'office' | 'computer'

export type { PushRecord } from '../terminal/workspace'

/** What the mission archive remembers about one mission. */
export interface MissionRecord {
  /** When it was first finished at work, e.g. "Day 1 10:42". */
  doneAt: string
  /** Finished practice runs. */
  runs: number
  /** Best practice result, 0 ~ 3. */
  stars: number
  bestSeconds: number | null
  bestCommands: number | null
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
    affinity: { angel: 50, devil: 50 } as Record<BossId, number>, // 0 ~ 100
    pending: { devil: 'd1-start', angel: 'a1-start' } as Record<BossId, string | null>, // reply prompt id per room
    records: {} as Record<string, MissionRecord>, // finished missions, by mission id
  }
}
export type Progress = ReturnType<typeof initialProgress>

export const store = reactive({
  view: 'office' as View, // every visit starts at the desk
  typing: null as BossId | null, // boss currently typing a reply
  ...initialProgress(),
})

export function stamp(): string {
  const hh = String(Math.floor(store.clock / 60)).padStart(2, '0')
  const mm = String(store.clock % 60).padStart(2, '0')
  return `${hh}:${mm}`
}

/** A boss sends a message; `prompt` offers the player reply choices. */
export function say(from: BossId, text: string, prompt?: string) {
  store.clock += 4 + Math.floor(Math.random() * 6)
  store.messages.push({ from, time: stamp(), text })
  if (prompt) store.pending[from] = prompt
}

/** The player sends a message in a boss's room. */
export function sayMine(room: BossId, text: string) {
  store.clock += 1
  store.messages.push({ from: room, time: stamp(), text, mine: true })
}

/** A small centered note in a room. */
export function note(room: BossId, text: string) {
  store.messages.push({ from: room, time: stamp(), text, system: true })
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
