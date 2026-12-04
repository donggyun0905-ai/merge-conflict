import { carryOverMorning, planFor } from '../data/campaign'
import type { BossId } from '../data/messages'
import { missionById } from '../missions'
import { on } from './events'
import { adjustAffinity, note, post, say, stamp, store } from './store'
import { assign, hasOpenWork } from './work'

const rooms: BossId[] = ['devil', 'angel']

/**
 * How the game reacts to what happens. Each rule only listens to events,
 * so new systems (salary, incidents, contests) are added here without touching the others.
 */
export function installRules() {
  // ── Campaign: a new day brings its messages and missions ──
  on('day.started', ({ day }) => {
    for (const room of rooms) {
      note(room, `Day ${day}`)
      store.pending[room] = null // yesterday's questions are no longer waiting
    }
    if (store.work.completed) {
      store.work.current = null
      store.work.completed = false
      store.work.done = []
    }
    const plan = planFor(day)
    const morning = !plan.missions.length && hasOpenWork() ? carryOverMorning : plan.morning
    morning.forEach(post)
    plan.missions.forEach(assign)
  })

  on('day.ended', ({ unfinished }) => {
    if (unfinished) {
      say('devil', '벌써 퇴근이야? 내일 아침까지 끝내 놔.')
      adjustAffinity('devil', -5)
    } else {
      say('angel', '오늘 수고 많았어요! 내일 봐요 👋')
    }
  })

  // ── Story: bosses talk around each mission ──
  on('mission.assigned', ({ missionId }) => missionById[missionId]?.story.assign.forEach(post))
  on('mission.step', ({ missionId, stepId }) => missionById[missionId]?.story.steps?.[stepId]?.forEach(post))
  on('mission.completed', ({ missionId }) => missionById[missionId]?.story.complete.forEach(post))

  on('push.rejected', () => {
    if (store.flags.warnedMain) return
    store.flags.warnedMain = true
    say('devil', 'main에 직접 push? 여기 회사야. 브랜치 따서 올려.', 'd-mainpush')
  })

  // ── Archive: finished work can be replayed ──
  on('mission.completed', ({ missionId }) => {
    if (store.records[missionId]) return
    store.records[missionId] = {
      doneAt: `Day ${store.career.day} ${stamp()}`,
      runs: 0,
      stars: 0,
      bestSeconds: null,
      bestCommands: null,
    }
  })
}
