import { reactive } from 'vue'
import { achievementById } from '../data/achievements'
import { bosses } from '../data/messages'
import { rankById } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { missionById } from '../missions'
import { dailyById } from '../data/daily'
import { hardById } from '../data/hard'
import { incidents } from '../data/incidents'
import { on } from './events'
import { activeIncident } from './incidents'
import { store } from './store'
import { won } from './wallet'
import { currentMission } from './work'

/**
 * Screen effects: short moments drawn over the game by FxLayer.vue. Stars and paper for finished
 * work, a tick and a filling bar for a finished step, numbers that float up when money or a boss's mood changes, the badge card turning over on
 * a promotion, a shake when an emergency breaks out (the red edge itself follows `store.incident`).
 * With reduced motion the layer keeps only the colors: nothing shakes, jumps or flies.
 */

export type FxItem =
  | { id: number; kind: 'stars'; count: number; title: string; kicker: string; note: string }
  | { id: number; kind: 'step'; missionId: string; done: number; total: number; label: string; next: string }
  | { id: number; kind: 'float'; text: string; tone: 'up' | 'down' }
  | { id: number; kind: 'promotion'; from: string; to: string }

type NewFx = FxItem extends infer T ? (T extends FxItem ? Omit<T, 'id'> : never) : never

/** How long each effect stays on screen (ms). */
export const FX_MS = { stars: 3400, step: 3000, float: 1800, promotion: 3600, shake: 500 } as const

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
  // Finished work waits for someone to see it: it goes at the first key or mouse move after its time.
  timer(() => (item.kind === 'stars' ? whenPlayerMoves(() => removeFx(id)) : removeFx(id)), FX_MS[item.kind])
  return id
}

/** Run `fn` at the player's next key, click or mouse move (at once where there is no window). */
function whenPlayerMoves(fn: () => void) {
  if (typeof window === 'undefined') return fn()
  const kinds = ['pointermove', 'pointerdown', 'keydown', 'wheel'] as const
  const go = () => {
    for (const k of kinds) window.removeEventListener(k, go, true)
    fn()
  }
  for (const k of kinds) window.addEventListener(k, go, true)
}

/** The work a step or a mission belongs to, with what is done so far: the emergency or the job in hand. */
function workOf(missionId: string) {
  const incident = activeIncident.value
  if (incident?.mission.id === missionId && store.incident)
    return { steps: incident.mission.steps, done: store.incident.done }
  const mission = currentMission.value
  return mission?.id === missionId ? { steps: mission.steps, done: store.work.done } : null
}

/** A step got done: one card, filled further when several steps are found done in the same check. */
function showStep(missionId: string, stepId: string) {
  const work = workOf(missionId)
  const step = work?.steps.find((s) => s.id === stepId)
  if (!work || !step) return
  const next = work.steps.find((_, i) => !work.done[i])
  // The last step: the whole job's card comes right after.
  if (!next) return dropSteps()
  dropSteps()
  addFx({
    kind: 'step',
    missionId,
    done: work.steps.filter((_, i) => work.done[i]).length,
    total: work.steps.length,
    label: step.label,
    next: next.label,
  })
}

const dropSteps = () => {
  for (const i of fx.items.filter((x) => x.kind === 'step')) removeFx(i.id)
}

/** The big card: what was finished, and a line under it. */
function showDone(kicker: string, title: string, note = '') {
  dropSteps()
  addFx({ kind: 'stars', count: 3, kicker, title, note })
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
  on('mission.step', ({ missionId, stepId }) => showStep(missionId, stepId))
  on('mission.completed', ({ missionId }) => {
    const steps = (workOf(missionId) ?? missionById[missionId])?.steps.length
    const next = store.work.current === missionId ? store.work.queue[0] : store.work.current
    const after = next && missionById[next] && next !== missionId ? `다음 업무 · ${missionById[next].title}` : ''
    showDone(
      incidents.some((d) => d.missionId === missionId) ? '긴급 상황 해결' : '업무 완료',
      missionTitle(missionId),
      [steps ? `${steps}단계 모두 완료` : '', after].filter(Boolean).join('  ·  '),
    )
  })
  on('teach.done', ({ title }) => showDone('가르쳐 줬어요', title))
  on('side.clue', ({ title }) => showDone('단서를 찾았어요', title))
  on('side.closed', ({ title }) => showDone('사건 해결', title))
  on('daily.solved', ({ templateId }) => showDone('오늘의 문제 통과', dailyById[templateId]?.title ?? '오늘의 문제'))
  on('hard.cleared', ({ id }) => showDone('하드 업무 완료', hardById[id]?.title ?? '하드 업무'))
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
