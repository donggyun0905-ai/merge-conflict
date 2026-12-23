import { balance } from '../config/balance'
import { cast } from '../data/blackCast'
import { bosses } from '../data/messages'
import type { BossId } from '../data/messages'
import { blackShieldLine, shieldLine, visitById, visits } from '../data/visits'
import type { VisitContext, VisitTrigger } from '../data/visits'
import { clockOut } from './career'
import { adjustCondition } from './condition'
import { emit, on } from './events'
import { adjustAffinity, note, store } from './store'
import { onPath } from './path'
import { dueLater } from './black'
import { hasOpenWork, inTraining } from './work'
import { letterBlocksLeaving } from './discipline'

let random = Math.random
/** Replace the dice (tests). */
export function setRandom(fn: () => number) {
  random = fn
}

/** Minutes the player has spent away from / at the PC (runtime only, not saved). */
export const counters = { away: 0, work: 0, satDownToday: false }

function context(): VisitContext {
  return {
    minute: store.clock,
    // Nobody comes after you for leaving the 입사 교육 half done; it carries over like any work.
    openWork: (hasOpenWork() && !inTraining() && !dueLater()) || !!store.incident,
    workMinutes: counters.work,
    affinity: store.affinity,
    condition: store.condition.value,
  }
}

/** A boss walks over to the desk. `force` skips conditions (dev panel). */
export function startVisit(id: string, force = false): boolean {
  const def = visitById[id]
  if (!def || store.visit) return false
  if (!force && store.visitsToday.includes(id)) return false
  const shielded = !!def.shieldable && def.boss === 'devil' && store.affinity.angel >= balance.shieldAffinity
  store.visit = { id, shielded, reply: null, choice: null }
  store.visitsToday.push(id)
  const b = bosses[def.boss]
  note(def.boss, `${b.name} ${b.title}님이 자리로 찾아왔다`)
  emit('visit.started', { visitId: id })
  return true
}

/** Start the first visit this trigger allows right now. */
export function tryVisits(trigger: VisitTrigger): boolean {
  // 0일차 오리엔테이션 is a practice day: nobody walks over to the desk.
  if (store.visit || store.career.day < 1) return false
  // Nor does anyone invite the player to lunch or a coffee in the middle of an emergency: its clock
  // keeps running, and the hour away would lose it.
  if (trigger === 'tick' && store.incident) return false
  const ctx = context()
  for (const def of visits) {
    if (def.trigger !== trigger || store.visitsToday.includes(def.id)) continue
    if (def.when && !def.when(ctx)) continue
    if (random() >= (def.chance ?? 1)) continue
    return startVisit(def.id)
  }
  return false
}

/** Lines shown while the boss is at the desk (the angel's, if she stepped in). */
export function visitLines(): { from: BossId; text: string }[] {
  const v = store.visit
  const def = v && visitById[v.id]
  if (!v || !def) return []
  const black = cast.black ? def.black : undefined
  const lines = (black?.lines ?? def.lines).map((text) => ({ from: def.boss, text }))
  if (v.shielded) lines.push({ from: 'angel', text: cast.black ? blackShieldLine : shieldLine })
  if (v.reply) lines.push({ from: def.boss, text: v.reply })
  return lines
}

/** The player answers: affinity, time, and the boss's reply. */
export function chooseVisit(index: number) {
  const v = store.visit
  const def = v && visitById[v.id]
  const choice = def?.choices[index]
  if (!v || !def || !choice || v.reply) return
  for (const [boss, delta] of Object.entries(choice.effects ?? {}) as [BossId, number][]) {
    // With the angel's cover, losses are halved.
    adjustAffinity(boss, v.shielded && delta < 0 ? Math.trunc(delta / 2) : delta, def.boss)
  }
  if (choice.condition) adjustCondition(choice.condition)
  if (choice.minutes) {
    store.clock = Math.min(balance.lastMinute, store.clock + choice.minutes)
    counters.work = 0 // a real break
  }
  v.reply = (cast.black && def.black?.replies[index]) || choice.reply
  v.choice = index
}

/** The boss leaves. */
export function closeVisit() {
  const v = store.visit
  if (!v) return
  const def = visitById[v.id]
  const choice = v.choice ?? -1
  store.visit = null
  emit('visit.ended', { visitId: v.id, choice })
  if (def?.choices[choice]?.thenClockOut) clockOut()
}

/** The player wants to go home: someone may stop them on the way out. */
export function requestClockOut() {
  if (letterBlocksLeaving()) return
  if (!tryVisits('leave')) clockOut()
}

/** Keep track of time at and away from the PC, and let visits happen. */
export function installVisitRules() {
  on('day.started', () => {
    store.visitsToday = []
    counters.away = 0
    counters.work = 0
    counters.satDownToday = false
  })

  on('clock.tick', () => {
    if (store.home.at || onPath('founder')) return // nobody from the office comes to your home (or your own office)
    if (store.view === 'computer') {
      counters.satDownToday = true
      counters.away = 0
      counters.work += 1
    } else if (counters.satDownToday) {
      counters.away += 1
      if (counters.away >= 10) counters.work = 0 // away long enough to count as a rest
    }
    if (counters.away >= balance.awayMinutesBeforeVisit && tryVisits('away')) return
    tryVisits('tick')
  })
}
