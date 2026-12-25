import { startContest } from './contest'
import { roomOrder } from '../data/staff'
import type { BossId } from '../data/messages'
import { startDay } from './career'
import { adjustAffinity, store } from './store'
import { addBond } from './bond'
import { closeness } from './bondScenes'
import { BOND_LEVELS } from '../data/cutscenes/bond'
import type { BondPerson } from '../data/cutscenes/bond'
import { earn } from './wallet'
import { endFork, startFork } from './ways'
import { onPath } from './path'
import { offerFriend, offerGolden, offerHell } from './golden'
import { startCase } from './side'
import { startLesson } from './teach'
import { mainWorkspace } from './workspaces'
import { failIncident, startIncident } from './incidents'
import { beginPromotion } from './promotion'
import { assign, finishIfDone, markStep } from './work'

/**
 * Shortcuts for testing the game without playing through it.
 * The dev panel shows in `npm run dev`, or anywhere with `?debug=1` in the address.
 */
export const debugEnabled =
  import.meta.env.DEV || (typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug'))

/** Finish the next open step of the current mission, as if the player did it. */
export function completeNextStep() {
  const i = store.work.done.indexOf(false)
  if (i >= 0) markStep(i)
  finishIfDone()
}

/** Finish every remaining step of the current mission. */
export function completeWork() {
  store.work.done.forEach((done, i) => !done && markStep(i))
  finishIfDone()
}

/** Replace the current mission with another one, from its first step (the queue is kept). */
export function forceAssign(missionId: string) {
  store.work.current = null
  store.work.completed = false
  store.work.done = []
  assign(missionId)
}

/** Start the morning of any day, without the end-of-day reactions. */
export function jumpToDay(day: number) {
  store.home.at = false
  store.view = 'office'
  startDay(Math.max(1, Math.floor(day)))
}

export function addMinutes(minutes: number) {
  store.clock = Math.min(23 * 60 + 59, store.clock + minutes)
}

export function setAffinity(boss: BossId, value: number) {
  store.affinity[boss] = Math.min(100, Math.max(0, Math.round(value)))
}

/** Make a boss wait for the player's answer to a prompt. */
export function offerPrompt(boss: BossId, promptId: string) {
  store.pending[boss] = promptId
}

export function markAllRead() {
  for (const room of roomOrder) {
    store.seenByRoom[room] = store.messages.filter((m) => m.from === room).length
  }
}

export function setCondition(value: number) {
  store.condition.value = Math.min(100, Math.max(0, Math.round(value)))
}

export function addCash(amount: number) {
  earn(amount, '개발자 패널')
}

/** Pay this week's salary now. */
export { payday as runPayday } from './wallet'

/** Start an emergency now, even if it already happened. */
/** 골든 타임 now, whatever the day. */
export function forceGolden() {
  if (onPath('black')) offerHell()
  else offerGolden()
}

/** The next lesson for the intern now. */
export const forceTeach = () => void startLesson(mainWorkspace)

/** The next case of the case book now. */
export const forceCase = () => void startCase(mainWorkspace)

/** The next 갈림길 now, or how the open one went. */
export const forceFork = () => void (endFork() || startFork())

/** 대결 and 이어달리기 in turns. */
export const forceFriend = () => void offerFriend()

export async function forceIncident(id: string) {
  delete store.incidentLog[id]
  await startIncident(id)
}

export { failIncident }

/** Open the promotion review now, skipping the requirements and the waiting period. */
export function startPromotionNow() {
  store.promotion.nextTryDay = 1
  beginPromotion()
}

/** Start a contest right now, whatever the day. */
export { openEnding } from './ending'

export function startContestNow() {
  startContest(true)
}

/** Make today a review day (the exam can be started from the portal). */
export function makeReviewDue() {
  store.review.due = true
}

/**
 * Take someone to their next 인연 level (50 · 80 · 100) the way the game does, so its scene is queued.
 * Returns the level reached, or null at 100.
 */
export function nextBondLevel(person: BondPerson): number | null {
  const now = closeness(person)
  const target = BOND_LEVELS.find((l) => l > now)
  if (!target) return null
  if (person === 'angel' || person === 'devil') {
    store.affinity[person] = target - 1
    adjustAffinity(person, 1)
  } else {
    store.bond.level[person] = target - 1
    addBond(person, 1)
  }
  return target
}
