import { reactive } from 'vue'
import { pickLine } from '../data/reactions'
import type { ReactionContext } from '../data/reactions'
import { rankById } from '../data/ranks'
import { store, totalUnread } from './store'
import { nextPayday } from './wallet'

export function reactionContext(): ReactionContext {
  return {
    clock: store.clock,
    day: store.career.day,
    condition: store.condition.value,
    coffeeToday: store.condition.coffeeToday,
    cash: store.wallet.cash,
    rank: rankById[store.career.rank].name,
    incident: !!store.incident,
    unread: totalUnread(),
    hasWork: !!store.work.current && !store.work.completed,
    affinity: { ...store.affinity },
    payIn: nextPayday() - store.career.day,
  }
}

/** One thought bubble on screen at a time, placed where the player clicked. */
export const bubble = reactive({ text: '', x: 0, y: 0, key: 0 })
let timer: ReturnType<typeof setTimeout> | undefined

export function think(text: string, x: number, y: number) {
  Object.assign(bubble, { text, x, y, key: bubble.key + 1 })
  clearTimeout(timer)
  timer = setTimeout(() => (bubble.text = ''), 2800)
}

/**
 * React to a click on an object: show its next line next to the pointer.
 * `scope` keeps office, home and desktop counters apart.
 */
export function react(
  scope: string,
  id: string,
  table: Record<string, (c: ReactionContext) => (string | false)[]>,
  e: MouseEvent,
  container: HTMLElement | undefined,
) {
  const lines = table[id]
  if (!lines || !container) return
  const box = container.getBoundingClientRect()
  think(pickLine(lines, reactionContext(), `${scope}:${id}`), e.clientX - box.left, e.clientY - box.top)
}

/** Small things that stay as the player left them until the page reloads. */
export const sceneState = reactive({
  officeLamp: true,
  homeLamp: true,
  posterTilt: 0,
  drawerOpen: false,
})
