import { incidents } from '../data/incidents'
import { ranks } from '../data/ranks'
import { adjustCondition } from './condition'
import { on } from './events'
import { eligible, failIncident, startIncident } from './incidents'
import { onPath } from './path'
import { note, say, store } from './store'
import { earn, won } from './wallet'

/**
 * 온콜 주간 (docs/GAPS_PLAN.md G-5c-3): from 시니어 on, every fourth week of five working days is the
 * player's on-call week. 오태식 says so on its first morning. On its 2nd and 4th nights, at 22:30 at
 * home, Alertmanager pages: an emergency that monitoring catches (one with an `alert`) starts, the
 * laptop opens, and it has to be fixed before midnight like at work. Falling asleep on a page counts as
 * not fixing it. The week ends with the on-call allowance.
 */

export const WEEK = 5
/** Every fourth week. */
export const ROTATION = 4
export const PAGE_AT = 22 * 60 + 30
/** The working days of the week (0-based) that a page can come at night. */
export const PAGE_DAYS = [1, 3]
export const ONCALL_PAY = 150_000
const PAGE_CONDITION = -8

const isSenior = () => ranks.findIndex((r) => r.id === store.career.rank) >= ranks.findIndex((r) => r.id === 'senior')

/** Is the week of this working day the player's on-call week? (ignores the rank) */
export const onCallWeek = (day: number) => Math.floor((day - 1) / WEEK) % ROTATION === ROTATION - 1
/** 0 for the week's first day … 4 for its last. */
export const dayOfWeek = (day: number) => (day - 1) % WEEK

/** On call today (a senior or above, in the rotation, at the company). */
export const onCallToday = () => isSenior() && onCallWeek(store.career.day) && !onPath('founder')

let paged = false
/** A night page is being (or was just) handled. */
export const pagedTonight = () => paged

/** The emergency a page brings tonight, or null for a quiet night. */
export function nightIncident(): string | null {
  return incidents.find((i) => !!i.alert && eligible(i))?.id ?? null
}

export async function page(): Promise<boolean> {
  const id = nightIncident()
  if (!id) return false
  if (!(await startIncident(id))) return false
  paged = true
  adjustCondition(PAGE_CONDITION)
  store.banner = { kicker: '온콜 호출 · 밤 10시 30분', title: store.banner?.title ?? '장애' }
  store.view = 'computer'
  return true
}

export function installOnCallRules() {
  on('day.started', ({ day }) => {
    paged = false
    if (!onCallToday() || dayOfWeek(day) !== 0) return
    say(
      'taesik',
      `이번 주 (Day ${day} ~ ${day + WEEK - 1}) 온콜은 당신이에요. 밤에 Alertmanager 가 호출할 수 있어요. 노트북은 집에 챙겨 가요. 호출이 오면 자정 전에 막아요.`,
    )
  })

  on('clock.tick', ({ minute }) => {
    if (!store.home.at || store.incident || store.visit || paged) return
    if (minute < PAGE_AT || !onCallToday() || !PAGE_DAYS.includes(dayOfWeek(store.career.day))) return
    if (store.lastIncidentDay === store.career.day) return
    paged = true
    void page().then((ok) => {
      if (!ok) paged = false
    })
  })

  // Asleep on a page: someone else gets woken up.
  on('night.slept', () => {
    if (store.incident) void failIncident()
  })

  on('day.ended', ({ day }) => {
    if (!onCallToday() || dayOfWeek(day) !== WEEK - 1) return
    earn(ONCALL_PAY, '온콜 수당')
    note('taesik', `온콜 주간 끝. 수고했어요. 온콜 수당 +${won(ONCALL_PAY)}`)
  })
}
