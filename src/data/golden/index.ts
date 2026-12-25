import { lateBatch } from './batch'
import { boardNumbers } from './board'
import { eventCrowd } from './crowd'
import { keyLeak } from './leak'
import { payErrors } from './pay'
import type { GoldenEvent } from './types'

export type { GoldenEvent, RushPart, RushProblem, RushTemplate } from './types'

/** In the order they come, over and over. */
export const goldenEvents: GoldenEvent[] = [payErrors, eventCrowd, lateBatch, boardNumbers, keyLeak]
export const goldenById: Record<string, GoldenEvent> = Object.fromEntries(goldenEvents.map((e) => [e.id, e]))
