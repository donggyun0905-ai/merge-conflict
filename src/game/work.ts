import { computed } from 'vue'
import { missionById } from '../missions'
import type { MissionDef } from '../missions'
import { emit } from './events'
import { mainWorkspace } from './workspaces'
import { store } from './store'

/** The mission currently assigned at work, if any. */
export const currentMission = computed<MissionDef | null>(() =>
  store.work.current ? (missionById[store.work.current] ?? null) : null,
)

/** Today's ticket as the portal shows it. */
export const ticket = computed(() => {
  const def = currentMission.value
  if (!def) return null
  return {
    id: def.id,
    title: def.title,
    from: def.from,
    steps: def.steps.map(({ id, label }, i) => ({ id, label, done: !!store.work.done[i] })),
    completed: store.work.completed,
  }
})

/** The current mission is still open. */
export const hasOpenWork = () => !!store.work.current && !store.work.completed

/** Hand a mission to the player: queue it if one is already open. */
export function assign(missionId: string) {
  if (!missionById[missionId]) return
  if (hasOpenWork()) {
    store.work.queue.push(missionId)
    return
  }
  store.work.current = missionId
  store.work.done = missionById[missionId].steps.map(() => false)
  store.work.completed = false
  emit('mission.assigned', { missionId })
}

/** Mark step `i` of the current mission done (and tell everyone). */
export function markStep(i: number) {
  const def = currentMission.value
  if (!def || store.work.done[i]) return
  store.work.done[i] = true
  emit('mission.step', { missionId: def.id, stepId: def.steps[i].id })
}

/** If every step is done, close the mission and move on to the next queued one. */
export function finishIfDone() {
  const def = currentMission.value
  if (!def || store.work.completed || !store.work.done.every(Boolean)) return
  store.work.completed = true
  emit('mission.completed', { missionId: def.id })
  const next = store.work.queue.shift()
  if (next) assign(next)
}

let running: Promise<void> = Promise.resolve()

/** Re-evaluate the current mission against the real state of the work PC; steps complete in order. */
export function checkWork(): Promise<void> {
  running = running.then(async () => {
    const def = currentMission.value
    if (!def || store.work.completed) return
    for (const [i, step] of def.steps.entries()) {
      if (store.work.done[i]) continue
      if (!(await step.check(mainWorkspace))) break
      markStep(i)
    }
    finishIfDone()
  })
  return running
}
