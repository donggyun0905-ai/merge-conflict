import { computed } from 'vue'
import { hardById, hardMissions } from '../data/hard'
import type { HardMission } from '../data/hard'
import { layOutHard, stepHolds } from '../data/hard/run'
import { ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { stackById } from '../data/stacks'
import type { Workspace } from '../terminal/workspace'
import { emit } from './events'
import { outfitsForHard } from '../data/looks'
import { recordHard } from './gallery'
import { addMastery, masteryOf } from './mastery'
import { note, say, store } from './store'
import { earn, won } from './wallet'

/**
 * Hard work (하드 업무): long optional missions from the portal board. One at a time, no hints,
 * no deadline: the work PC checks the steps in order after every command, and starting again lays
 * the folder out fresh. Clearing one pays a prize, grows the stack a lot, and gives a title.
 */
const rankIndex = (r: RankId) => ranks.findIndex((x) => x.id === r)

export type HardState = 'cleared' | 'active' | 'open' | 'rank' | 'mastery' | 'busy'

export function hardState(m: HardMission): HardState {
  const h = store.hard
  if (h.cleared[m.id]) return 'cleared'
  if (h.active === m.id) return 'active'
  if (rankIndex(store.career.rank) < rankIndex(m.rank)) return 'rank'
  if (masteryOf(m.stack) < m.minMastery) return 'mastery'
  if (h.active) return 'busy'
  return 'open'
}

/** The board: every hard mission with where the player stands on it. */
export const hardBoard = computed(() => hardMissions.map((m) => ({ mission: m, state: hardState(m) })))

export const activeHard = computed(() => (store.hard.active ? (hardById[store.hard.active] ?? null) : null))

/** Titles the player has earned (one per cleared mission). */
export const earnedBadges = computed(() => hardMissions.filter((m) => store.hard.cleared[m.id]).map((m) => m.badge))

export const hardFolder = (m: HardMission) => `~/hard/${m.id}`

let preparing: Promise<void> = Promise.resolve()
export const hardReady = () => preparing

function layOut(ws: Workspace, m: HardMission) {
  preparing = preparing.then(async () => {
    try {
      await layOutHard(ws, m)
    } catch (e) {
      console.error(`하드 업무 준비 실패: ${m.id}`, e)
    }
  })
  return preparing
}

/** Take a mission from the board. False if it is not open. */
export function startHard(ws: Workspace, id: string): boolean {
  const m = hardById[id]
  if (!m || hardState(m) !== 'open') return false
  store.hard.active = id
  store.hard.done = m.steps.map(() => false)
  say(m.from, `하드 업무 · ${m.title}\n${m.brief}\n폴더: ${hardFolder(m)} · 단계 ${m.steps.length}개 · 힌트 없음`)
  void layOut(ws, m)
  return true
}

/** Lay the folder and data out again and start over from step one. */
export function restartHard(ws: Workspace): boolean {
  const m = activeHard.value
  if (!m) return false
  store.hard.done = m.steps.map(() => false)
  note(m.from, `하드 업무 · ${m.title} 를 처음부터 다시 시작해요.`)
  void layOut(ws, m)
  return true
}

/** Put it back on the board (its folder stays until the next one is taken). */
export function quitHard() {
  const m = activeHard.value
  if (!m) return
  store.hard.active = null
  store.hard.done = []
  note(m.from, `하드 업무 · ${m.title} 를 내려놓았어요. 언제든 다시 할 수 있어요.`)
}

export function wearBadge(badge: string | null) {
  if (badge === null || earnedBadges.value.includes(badge)) store.hard.badge = badge
}

/** After every command at work: steps that now hold are done, in order. */
export async function checkHard(ws: Workspace) {
  await preparing
  const m = activeHard.value
  if (!m) return
  const h = store.hard
  for (const [i, step] of m.steps.entries()) {
    if (h.done[i]) continue
    const ok = await stepHolds(ws, m, i).catch(() => false)
    if (!ok || store.hard.active !== m.id) return
    h.done[i] = true
    if (i < m.steps.length - 1) note(m.from, `하드 업무 ${i + 1}/${m.steps.length} · ${step.label}`)
  }
  cleared(m)
}

function cleared(m: HardMission) {
  const h = store.hard
  h.active = null
  h.done = []
  h.cleared[m.id] = store.career.day
  earn(m.prize, `하드 업무 · ${m.title}`)
  const gained = addMastery(m.stack, m.mastery)
  note(
    m.from,
    `하드 업무 완료 · ${m.title} · ${stackById[m.stack].name} +${gained.toFixed(1).replace(/\.0$/, '')} · +${won(m.prize)} · 칭호 「${m.badge}」`,
  )
  say(m.from, m.done)
  if (!h.badge) h.badge = m.badge
  for (const o of outfitsForHard(Object.keys(h.cleared).length))
    note(m.from, `새 옷이 열렸어요 · ${o.name}. 집 거울 앞에서 갈아입을 수 있어요.`)
  recordHard(m.id, store.career.day)
  emit('hard.cleared', { id: m.id })
}
