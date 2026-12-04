import { bosses } from '../data/messages'
import type { BossId } from '../data/messages'
import { prompts } from '../data/replies'
import type { ReplyOption } from '../data/replies'
import { note, say, sayMine, store } from './store'

const TYPING_MS = 1100

/** Reply choices currently offered in a room. */
export function optionsFor(room: BossId): ReplyOption[] {
  const id = store.pending[room]
  return (id && prompts[id]) || []
}

export function moodOf(value: number): string {
  if (value >= 80) return '신뢰'
  if (value >= 60) return '호의적'
  if (value >= 40) return '보통'
  if (value >= 20) return '냉랭'
  return '최악'
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** The player picks a reply: send it, change affinity, then let the bosses react. */
export async function reply(room: BossId, index: number) {
  const option = optionsFor(room)[index]
  if (!option) return
  store.pending[room] = null
  sayMine(room, option.text)

  for (const [boss, delta] of Object.entries(option.effects) as [BossId, number][]) {
    if (!delta) continue
    store.affinity[boss] = Math.min(100, Math.max(0, store.affinity[boss] + delta))
    const b = bosses[boss]
    note(room, `${b.emoji} ${b.name} ${b.title} 호감도 ${delta > 0 ? '+' : '−'}${Math.abs(delta)}`)
  }

  for (const reaction of option.reactions) {
    store.typing = reaction.from
    await sleep(TYPING_MS)
    store.typing = null
    say(reaction.from, reaction.text, reaction.prompt)
  }
}
