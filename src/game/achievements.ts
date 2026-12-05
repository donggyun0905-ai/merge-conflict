import { achievements } from '../data/achievements'
import { emit, on } from './events'
import type { GameEvent } from './events'
import { store } from './store'

/**
 * Achievements are read from the save whenever something happens. `quiet` (after loading a save)
 * records the ones already deserved without making a fuss about each.
 */
export function checkAchievements(quiet = false): string[] {
  const got: string[] = []
  for (const a of achievements) {
    if (store.achievements[a.id]) continue
    let ok: boolean
    try {
      ok = a.check(store)
    } catch {
      ok = false // an older save without some part of the progress
    }
    if (!ok) continue
    store.achievements[a.id] = `Day ${store.career.day}`
    got.push(a.id)
    if (!quiet) emit('achievement.unlocked', { id: a.id })
  }
  return got
}

/** Events after which something may have been earned. */
const WATCHED: GameEvent[] = [
  'mission.completed',
  'incident.resolved',
  'incident.failed',
  'career.promoted',
  'money.changed',
  'affinity.changed',
  'review.finished',
  'contest.finished',
  'textbook.learned',
  'accident.happened',
  'day.started',
  'day.ended',
  'home.activity',
  'git.conflict',
]

export function installAchievementRules() {
  on('git.conflict', () => (store.achievementsData.conflicts += 1))
  on('mission.completed', () => {
    if (store.home.at) store.achievementsData.remoteDone = true
  })
  for (const type of WATCHED) on(type, () => void checkAchievements())
  // Things that change without an event of their own (coffee, a 시말서): look now and then.
  on('clock.tick', ({ minute }) => {
    if (minute % 10 === 0) checkAchievements()
  })
}
