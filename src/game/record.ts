import { computed } from 'vue'
import { readCareer } from '../cloud/score'
import { balance } from '../config/balance'
import { missionById } from '../missions'
import { on } from './events'
import { store } from './store'

/**
 * 내 커리어 기록: the numbers of a whole career. Most are read from what the save already keeps;
 * commands, commits and late days are counted here as they happen (saves from before start at 0).
 */

/** Left later than this after the end of the day: a late day (야근). Same line as the on-time streak. */
export const LATE_AFTER = 30

const COMMIT = /(^|[;&|]\s*)git\s+commit\b/

/** A command was run on the work PC (any console). */
export function countCommand(input: string, kind: string) {
  store.log.commands += 1
  if (kind === 'shell' && COMMIT.test(input.trim())) store.log.commits += 1
}

export interface Longest {
  id: string
  title: string
  days: number
}

/** The mission that took the most working days from being handed out to being finished. */
export function longestMission(): Longest | null {
  let best: Longest | null = null
  for (const [id, r] of Object.entries(store.records)) {
    const done = Number(/^Day (\d+)/.exec(r.doneAt)?.[1])
    const given = store.accidents.assignedDay[id]
    if (!done || given === undefined || !missionById[id]) continue
    const days = done - given + 1
    if (!best || days > best.days) best = { id, title: missionById[id]!.title, days }
  }
  return best
}

export const careerRecord = computed(() => {
  const c = readCareer(store)
  return {
    career: c,
    commands: store.log.commands,
    commits: store.log.commits,
    conflicts: store.achievementsData.conflicts,
    lateDays: store.log.lateDays,
    accidents: store.accidents.log.length,
    scolds: store.discipline.scolds,
    letters: store.discipline.letters.length,
    incidents: Object.values(store.incidentLog).filter((v) => v === 'resolved').length,
    missions: Object.keys(store.records).length,
    longest: longestMission(),
  }
})

export function installRecordRules() {
  on('day.ended', () => {
    if (store.clock > balance.workEnd + LATE_AFTER) store.log.lateDays += 1
  })
}
