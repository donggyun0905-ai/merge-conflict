import { reactive } from 'vue'
import { achievementById } from '../data/achievements'
import { bosses } from '../data/messages'
import { rankById } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { missionById } from '../missions'
import { on } from './events'
import { won } from './wallet'

/**
 * Screen effects: short moments drawn over the game by FxLayer.vue. Stars and paper for finished
 * work, numbers that float up when money or a boss's mood changes, the badge card turning over on
 * a promotion, a shake when an emergency breaks out (the red edge itself follows `store.incident`).
 * With reduced motion the layer keeps only the colors: nothing shakes, jumps or flies.
 */

export type FxItem =
  | { id: number; kind: 'stars'; count: number; title: string }
  | { id: number; kind: 'float'; text: string; tone: 'up' | 'down' }
  | { id: number; kind: 'promotion'; from: string; to: string }

type NewFx = FxItem extends infer T ? (T extends FxItem ? Omit<T, 'id'> : never) : never

/** How long each effect stays on screen (ms). */
export const FX_MS = { stars: 2400, float: 1800, promotion: 3600, shake: 500 } as const

export const fx = reactive({
  items: [] as FxItem[],
  /** The whole screen shakes once; `n` changes every time. */
  shake: 0,
})

let nextId = 1
type Timer = (fn: () => void, ms: number) => unknown
let timer: Timer = (fn, ms) => setTimeout(fn, ms)

/** Tests run effects without waiting (or keep them on screen with a timer that never fires). */
export function useFxTimer(t: Timer) {
  timer = t
}

/** Show an effect; it removes itself after its time. Returns its id. */
export function addFx(item: NewFx): number {
  const id = nextId++
  fx.items.push({ ...item, id } as FxItem)
  // Floating numbers pile up in a burst; keep the screen readable.
  const floats = fx.items.filter((i) => i.kind === 'float')
  if (floats.length > 4) removeFx(floats[0]!.id)
  timer(() => removeFx(id), FX_MS[item.kind])
  return id
}

export function removeFx(id: number) {
  const i = fx.items.findIndex((x) => x.id === id)
  if (i >= 0) fx.items.splice(i, 1)
}

export function shakeScreen() {
  fx.shake += 1
}

/** A number that floats up: `+30,000원`, `마도진 실장 호감도 −2`. */
export function floatText(text: string, tone: 'up' | 'down') {
  addFx({ kind: 'float', text, tone })
}

/** Effects for what happens in the game (installed once, when the game starts). */
export function installFxRules() {
  on('mission.completed', ({ missionId }) => addFx({ kind: 'stars', count: 3, title: missionTitle(missionId) }))
  on('money.changed', ({ amount }) => {
    if (amount) floatText(`${amount > 0 ? '+' : '−'}${won(Math.abs(amount))}`, amount > 0 ? 'up' : 'down')
  })
  on('affinity.changed', ({ boss, delta }) => {
    const b = bosses[boss]
    floatText(`${b.name} ${b.title} 호감도 ${delta > 0 ? '+' : '−'}${Math.abs(delta)}`, delta > 0 ? 'up' : 'down')
  })
  on('achievement.unlocked', ({ id }) => {
    const a = achievementById[id]
    if (a) floatText(`업적 · ${a.name}`, 'up')
  })
  on('incident.started', () => shakeScreen())
  on('career.promoted', ({ from, to }) => addFx({ kind: 'promotion', from: rankName(from), to: rankName(to) }))
}

const rankName = (id: string) => rankById[id as RankId]?.name ?? id

const missionTitle = (id: string) => missionById[id]?.title ?? '업무 완료'
