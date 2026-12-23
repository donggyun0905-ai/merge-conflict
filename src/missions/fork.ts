import type { MissionDef } from './types'

/**
 * 두 상사의 길 (G-9f): some work can be done 한결's way (write a test first: one more step) or
 * 마도진's way (ship it today). The choice is a reply to 마도진 when the work is handed out; the
 * mission as it is handed out is the variant for that way. Pure (no game state), so the tests can
 * play both variants with their model answers.
 */
export type ForkWay = 'angel' | 'devil'

/** The reply prompt that asks for the way (data/replies.ts); index 0 is 한결's way. */
export const FORK_PROMPT = 'fork-way'
/** The same choice at 지옥회사: do the last step too (index 0), or leave it for later. */
export const HELL_FORK_PROMPT = 'fork-way-hell'

/** The mission as handed out for `way`: 한결's way gets the test step (and its model answer). */
export function forkVariant(def: MissionDef, way: ForkWay | undefined): MissionDef {
  const f = def.fork
  if (!f || way !== 'angel') return def
  const at = f.before === undefined ? def.steps.length : def.steps.findIndex((s) => s.id === f.before)
  if (at < 0) return def
  const sol = f.solutionBefore ?? def.solution.length
  return {
    ...def,
    steps: [...def.steps.slice(0, at), f.test, ...def.steps.slice(at)],
    solution: [...def.solution.slice(0, sol), f.testSolution, ...def.solution.slice(sol)],
  }
}

/**
 * Done marks carried over to another variant of the same mission, by step id (a step that is new
 * there starts not done).
 */
export function carryDone(from: MissionDef, done: boolean[], to: MissionDef): boolean[] {
  const was = new Map(from.steps.map((s, i) => [s.id, !!done[i]]))
  return to.steps.map((s) => was.get(s.id) ?? false)
}
