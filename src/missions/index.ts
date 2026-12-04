import { commuteDust } from './commuteDust'
import { dbDeleteAccident } from './dbDeleteAccident'
import type { MissionDef } from './types'

/** Every mission in the game, in the order they are met. */
export const missions: MissionDef[] = [commuteDust, dbDeleteAccident]

export const missionById = Object.fromEntries(missions.map((m) => [m.id, m])) as Record<string, MissionDef>

export type { MissionDef } from './types'
