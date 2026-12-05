import type { BossId } from '../data/messages'
import { accidentPrompts } from '../data/accidents'
import { generalPrompts } from '../data/replies'
import type { ReplyOption } from '../data/replies'
import { missions } from '../missions'
import { emit } from './events'
import { adjustAffinity, say, sayMine, store } from './store'

const TYPING_MS = 1100

/** Every reply prompt in the game: general ones plus each mission's own. */
export const allPrompts: Record<string, ReplyOption[]> = Object.assign(
  {},
  generalPrompts,
  accidentPrompts,
  ...missions.map((m) => m.story.prompts ?? {}),
)

/** Reply choices currently offered in a room. */
export function optionsFor(room: BossId): ReplyOption[] {
  const id = store.pending[room]
  return (id && allPrompts[id]) || []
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
  const promptId = store.pending[room]
  const option = optionsFor(room)[index]
  if (!promptId || !option) return
  store.pending[room] = null
  sayMine(room, option.text)

  for (const [boss, delta] of Object.entries(option.effects) as [BossId, number][]) {
    adjustAffinity(boss, delta, room)
  }
  emit('reply.sent', { room, promptId, index })

  for (const reaction of option.reactions) {
    store.typing = reaction.from
    await sleep(TYPING_MS)
    store.typing = null
    say(reaction.from, reaction.text, reaction.prompt)
  }
}
