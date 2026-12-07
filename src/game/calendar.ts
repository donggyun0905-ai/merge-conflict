import { computed } from 'vue'
import { balance } from '../config/balance'
import {
  compareDates,
  companyEventById,
  companyEvents,
  dateOfDay,
  isMonday,
  seasonOf,
  weekendActivityById,
} from '../data/calendar'
import type { StatId } from '../data/home'
import { addBondAll } from './bond'
import { adjustCondition } from './condition'
import { on } from './events'
import { adjustAffinity, note, store } from './store'
import { onPath } from './path'
import { workEnd } from './black'
import { earn, spend } from './wallet'

/**
 * The calendar in play: today's date and season, the weekend before each Monday (two days to
 * spend, then back to work), and company events on their days (played as scenes when it is quiet).
 */

export const today = computed(() => dateOfDay(store.career.day))
export const season = computed(() => seasonOf(today.value))

/** Why a weekend activity can't be picked now, or null. */
export function weekendBlocked(id: string): string | null {
  const w = store.calendar.weekend
  const a = weekendActivityById[id]
  if (!w || !a) return '주말이 아니에요.'
  if (w.picks.length >= 2) return '주말이 끝났어요.'
  if (a.cost && store.wallet.cash < a.cost) return '잔액이 부족해요.'
  return null
}

/** Spend the next weekend day (Saturday, then Sunday) on an activity. */
export function pickWeekend(id: string): string | null {
  const blocked = weekendBlocked(id)
  if (blocked) return blocked
  const a = weekendActivityById[id]!
  if (a.cost && !spend(a.cost, a.label)) return '잔액이 부족해요.'
  if (a.condition) adjustCondition(a.condition)
  for (const [stat, n] of Object.entries(a.stats ?? {}) as [StatId, number][]) store.stats[stat] += n
  if (id === 'meetup') addBondAll(balance.bond.meetup)
  store.calendar.weekend!.picks.push(id)
  return null
}

/** Monday morning: the weekend is over (both days spent, or the rest skipped). */
export function finishWeekend() {
  if (!store.calendar.weekend) return
  store.calendar.weekend = null
  store.calendar.weekends += 1
}

/** The event due today, if any (the first not held whose day has come). */
export function dueEvent(day = store.career.day): string | null {
  const date = dateOfDay(day)
  const ev = companyEvents.find((e) => {
    if (store.calendar.events[e.id]) return false
    return 'day' in e.when ? day >= e.when.day : compareDates(date, e.when) >= 0
  })
  return ev?.id ?? null
}

/** After an event's scene: its gift, its mood. */
export function applyEvent(id: string) {
  const e = companyEventById[id]
  if (!e) return
  if (e.effect.condition) adjustCondition(e.effect.condition)
  if (e.effect.cash) earn(e.effect.cash, e.name)
  if (e.effect.angel) adjustAffinity('angel', e.effect.angel)
  if (e.effect.devil) adjustAffinity('devil', e.effect.devil)
  addBondAll(balance.bond.event)
}

export function installCalendarRules() {
  on('day.started', ({ day }) => {
    if (isMonday(day) && !store.calendar.weekend) store.calendar.weekend = { day, picks: [] }
    const id = onPath('founder') ? null : dueEvent(day)
    if (id) {
      store.calendar.events[id] = day
      store.discipline.queue.push({ type: 'event', id })
      note('angel', `오늘은 ${companyEventById[id]!.name}`)
    }
  })

  // Leaving on time (within half an hour of the end of the day) keeps the streak.
  on('day.ended', () => {
    store.calendar.onTimeStreak = store.clock <= workEnd() + 30 ? store.calendar.onTimeStreak + 1 : 0
  })
}
