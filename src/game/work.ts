import { computed } from 'vue'
import { isTraining } from '../missions/onboarding'
import { missionById } from '../missions'
import type { MissionDef } from '../missions'
import { balance } from '../config/balance'
import { emit } from './events'
import { mainWorkspace } from './workspaces'
import type { MissionDef as Def } from '../missions'
import { store } from './store'
import { explainStuck } from './naming'
import { blackVariant } from '../missions/blackVariant'
import { dueText, onBlack, startDeadline } from './black'
import { forkVariant } from '../missions/fork'
import type { ForkWay } from '../missions/fork'

/**
 * The mission as it was handed out: the black variant when it came from the subsidiary, with the
 * test step when it is done 한결's way (두 상사의 길, game/fork.ts).
 */
export const asHandedOut = (def: MissionDef, black: boolean, way: ForkWay | undefined): MissionDef =>
  forkVariant(black && !ownReport(def) ? blackVariant(def) : def, way)

/** The subsidiary's own long work ends with its own record (a postmortem, a notice): no handover on top. */
const ownReport = (def: MissionDef) => def.path === 'black' && def.steps.length >= balance.black.longSteps

/** The mission currently assigned at work, if any. */
export const currentMission = computed<MissionDef | null>(() => {
  const def = store.work.current ? missionById[store.work.current] : null
  return def ? asHandedOut(def, !!store.work.black, store.fork.way[def.id]) : null
})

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
    due: dueText(),
  }
})

/** The current mission is still open. */
export const hasOpenWork = () => !!store.work.current && !store.work.completed

/** The 입사 교육 is open: practice, not work anyone is waiting on. */
export const inTraining = () => hasOpenWork() && isTraining(store.work.current!)

let running: Promise<void> = Promise.resolve()

/** Hand a mission to the player: queue it if one is already open. */
export function assign(missionId: string) {
  if (!missionById[missionId]) return
  if (hasOpenWork()) {
    store.work.queue.push(missionId)
    return
  }
  // 기초 교육 has no deadline and no handover, there either.
  const black = onBlack() && !isTraining(missionId)
  const def = asHandedOut(missionById[missionId], black, store.fork.way[missionId])
  store.work.current = missionId
  store.work.black = black
  store.work.done = def.steps.map(() => false)
  store.work.completed = false
  // A DB job (or the DB 기초 교육) comes with the DB client.
  if (def.tool === 'sql') store.flags.dbAccess = true
  startDeadline(missionById[missionId]!.steps.length)
  emit('mission.assigned', { missionId })
  void prepare(def)
}

/** Set up the work PC for a new mission; step checks wait for it. */
export function prepare(def: Def): Promise<void> {
  running = running.then(async () => {
    try {
      await def.prepareWork?.(mainWorkspace.disk)
      await def.setupDb?.(mainWorkspace.db)
    } catch (e) {
      console.error(`업무 준비 실패: ${def.id}`, e)
    }
  })
  return running
}

/** Resolves once the work PC is set up for the missions handed out so far (and pending checks are done). */
export const workPrepared = (): Promise<void> => running

/** Mark step `i` of the current mission done (and tell everyone). */
export function markStep(i: number) {
  const def = currentMission.value
  if (!def || !def.steps[i] || store.work.done[i]) return
  store.work.done[i] = true
  emit('mission.step', { missionId: def.id, stepId: def.steps[i].id })
}

/** If every step is done, close the mission and move on to the next queued one. */
export function finishIfDone() {
  const def = currentMission.value
  // By the mission's steps: a save from before a mission got more steps has a shorter list.
  if (!def || store.work.completed || !def.steps.every((_, i) => store.work.done[i])) return
  store.work.completed = true
  emit('mission.completed', { missionId: def.id })
  const next = store.work.queue.shift()
  if (next) assign(next)
}

/** How long one step check may take before it counts as not done (so one stuck check cannot hold up the rest). */
export const CHECK_LIMIT_MS = 20_000

/** A step check that throws or never answers counts as "not yet". */
async function stepHolds(check: () => Promise<boolean>): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<boolean>((done) => {
    timer = setTimeout(() => done(false), CHECK_LIMIT_MS)
  })
  try {
    return await Promise.race([check(), late])
  } catch (e) {
    console.error('업무 확인 실패', e)
    return false
  } finally {
    clearTimeout(timer)
  }
}

/** Re-evaluate the current mission against the real state of the work PC; steps complete in order. */
export function checkWork(): Promise<void> {
  running = running
    .then(async () => {
      const def = currentMission.value
      if (!def || store.work.completed) return
      // A boss fight lost today goes on tomorrow (game/boss.ts).
      if (store.boss.id === def.id && store.boss.lostDay !== null) return
      for (const [i, step] of def.steps.entries()) {
        if (store.work.done[i]) continue
        if (!(await stepHolds(() => step.check(mainWorkspace)))) {
          await explainStuck(def, i).catch(() => {})
          break
        }
        markStep(i)
      }
      finishIfDone()
    })
    // A failed check must not stop every later one (that left missions stuck until a reload).
    .catch((e) => console.error('업무 확인 실패', e))
  return running
}

/**
 * The portal's 새로고침 button: drop whatever check is still waiting and look at the work PC again,
 * so a mission that stopped moving picks up from the real state of the files.
 */
export function recheckWork(): Promise<void> {
  running = Promise.resolve()
  return checkWork()
}
