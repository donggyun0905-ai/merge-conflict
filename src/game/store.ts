import { reactive } from 'vue'
import { firstDayMessages } from '../data/messages'
import type { BossId, Message } from '../data/messages'
import { HOME } from '../terminal/fs'

export type AppTab = 'terminal' | 'editor' | 'sql' | 'wiki'

export interface PushRecord {
  branch: string
  oid: string
}

let clockMinutes = 9 * 60 + 6

export const store = reactive({
  activeTab: 'terminal' as AppTab,
  messages: [...firstDayMessages] as Message[],
  cwd: HOME,
  openFilePath: null as string | null,
  pushes: [] as PushRecord[],
})

export function say(from: BossId, text: string) {
  clockMinutes += 4 + Math.floor(Math.random() * 6)
  const hh = String(Math.floor(clockMinutes / 60)).padStart(2, '0')
  const mm = String(clockMinutes % 60).padStart(2, '0')
  store.messages.push({ from, time: `${hh}:${mm}`, text })
}

export function openInEditor(path: string) {
  store.openFilePath = path
  store.activeTab = 'editor'
}
