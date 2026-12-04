import { commuteDust } from './commuteDust'
import type { MissionDef } from './types'

/** Every mission in the game, in the order they are met. */
export const missions: MissionDef[] = [commuteDust]

export const missionById = Object.fromEntries(missions.map((m) => [m.id, m])) as Record<string, MissionDef>

export type { MissionDef } from './types'
