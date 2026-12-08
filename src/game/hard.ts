import { computed } from 'vue'
import { companyMissions, hardById, hardMissions } from '../data/hard'
import type { HardMission } from '../data/hard'
import { layOutHard, stepHolds } from '../data/hard/run'
import { ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { stackById } from '../data/stacks'
import type { Workspace } from '../terminal/workspace'
import { emit } from './events'
import { outfitsForHard } from '../data/looks'
import { companyById } from '../data/companies'
import type { CompanyId } from '../data/companies'
import { hardCleared } from './look'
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

export type HardState = 'cleared' | 'active' | 'open' | 'rank' | 'mastery' | 'busy' | 'company'

export function hardState(m: HardMission): HardState {
  const h = store.hard
  if (h.cleared[m.id]) return 'cleared'
  if (h.active === m.id) return 'active'
  // A company's job (8-11): owning the company is the only gate.
  if (m.company) {
    if (store.companies?.owned[m.company] === undefined) return 'company'
  } else {
    if (rankIndex(store.career.rank) < rankIndex(m.rank)) return 'rank'
    if (masteryOf(m.stack) < m.minMastery) return 'mastery'
  }
  if (h.active) return 'busy'
  return 'open'
}

/** The board: every hard mission with where the player stands on it. */
export const hardBoard = computed(() => hardMissions.map((m) => ({ mission: m, state: hardState(m) })))

/** The jobs of the companies the player owns (8-11), on a card of their own. */
export const companyBoard = computed(() =>
  companyMissions.filter((m) => hardState(m) !== 'company').map((m) => ({ mission: m, state: hardState(m) })),
)

export const activeHard = computed(() => (store.hard.active ? (hardById[store.hard.active] ?? null) : null))

/** Titles the player has earned (one per cleared mission). */
export const earnedBadges = computed(() =>
  [...hardMissions, ...companyMissions].filter((m) => store.hard.cleared[m.id]).map((m) => m.badge),
)

export const hardFolder = (m: HardMission) => `~/hard/${m.id}`

/** What the messages call it: 하드 업무, or the company's name for a company's job. */
const kind = (m: HardMission) =>
  m.company ? `${companyById[m.company as CompanyId]?.name ?? '인수 회사'} 업무` : '하드 업무'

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
  say(m.from, `${kind(m)} · ${m.title}\n${m.brief}\n폴더: ${hardFolder(m)} · 단계 ${m.steps.length}개 · 힌트 없음`)
  void layOut(ws, m)
  return true
}

/** Lay the folder and data out again and start over from step one. */
export function restartHard(ws: Workspace): boolean {
  const m = activeHard.value
  if (!m) return false
  store.hard.done = m.steps.map(() => false)
  note(m.from, `${kind(m)} · ${m.title} 를 처음부터 다시 시작해요.`)
  void layOut(ws, m)
  return true
}

/** Put it back on the board (its folder stays until the next one is taken). */
export function quitHard() {
  const m = activeHard.value
  if (!m) return
  store.hard.active = null
  store.hard.done = []
  note(m.from, `${kind(m)} · ${m.title} 를 내려놓았어요. 언제든 다시 할 수 있어요.`)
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
    if (i < m.steps.length - 1) note(m.from, `${kind(m)} ${i + 1}/${m.steps.length} · ${step.label}`)
  }
  cleared(m)
}

function cleared(m: HardMission) {
  const h = store.hard
  h.active = null
  h.done = []
  h.cleared[m.id] = store.career.day
  earn(m.prize, `${kind(m)} · ${m.title}`)
  const gained = addMastery(m.stack, m.mastery)
  note(
    m.from,
    `${kind(m)} 완료 · ${m.title} · ${stackById[m.stack].name} +${gained.toFixed(1).replace(/\.0$/, '')} · +${won(m.prize)} · 칭호 「${m.badge}」`,
  )
  say(m.from, m.done)
  if (!h.badge) h.badge = m.badge
  // Clothes and the album count the board's missions only (a company's job is not one).
  if (!m.company) {
    for (const o of outfitsForHard(hardCleared()))
      note(m.from, `새 옷이 열렸어요 · ${o.name}. 집 거울 앞에서 갈아입을 수 있어요.`)
    recordHard(m.id, store.career.day)
  }
  emit('hard.cleared', { id: m.id })
}
