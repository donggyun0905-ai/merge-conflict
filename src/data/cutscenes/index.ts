import type { ActorId, Place, SceneDef } from '../../game/scene'
import { trialCutscenes } from '../hellTrials'
import { forkCutscenes } from '../ways'
import { bondCutscenes } from './bond'
import { companyCutscenes } from './company'
import { companyAcquireCutscenes } from './companies'
import { dailyCutscenes } from './daily'
import { eventCutscenes } from './events'
import { meetingCutscenes } from './meeting'
import { movingCutscenes } from './moving'
import { heirCutscenes } from './heir'
import { secretCutscenes } from './secrets'
import { demoCutscenes } from './demo'

/**
 * Every cutscene the game can queue (`{ type: 'cut', id, arg }` in game/discipline.ts) and the
 * album lists. Each file in this folder adds its own list (bond.ts, lunch.ts, events.ts …).
 */

/** The album's sections. */
export type CutsceneGroup = 'bond' | 'daily' | 'company' | 'fork' | 'big'
export const cutsceneGroups: { id: CutsceneGroup; name: string }[] = [
  { id: 'bond', name: '인연' },
  { id: 'daily', name: '일상' },
  { id: 'company', name: '회사' },
  { id: 'fork', name: '갈림길' },
  { id: 'big', name: '큰일' },
]

export interface CutsceneEntry {
  id: string
  group: CutsceneGroup
  title: string
  /** The album thumbnail: a picture id in src/assets/scenes (else `place` and `people` are drawn). */
  art?: string
  place?: Place
  people?: ActorId[]
  /** One of a pool's rare variants (marked in the album). */
  rare?: boolean
  /** Only for trying things (the debug panel): in the album once seen, never counted. */
  dev?: boolean
  /** Builds the scene; `arg` is whatever the queue carried (a person, a place …). */
  make: (arg?: string) => SceneDef
}

export const cutscenes: CutsceneEntry[] = [
  ...bondCutscenes,
  ...dailyCutscenes,
  ...meetingCutscenes,
  ...eventCutscenes,
  ...movingCutscenes,
  ...heirCutscenes,
  ...companyAcquireCutscenes,
  ...secretCutscenes,
  ...companyCutscenes,
  ...forkCutscenes,
  ...trialCutscenes,
  ...demoCutscenes,
]

export const cutsceneById: Record<string, (arg?: string) => SceneDef> = Object.fromEntries(
  cutscenes.map((c) => [c.id, c.make]),
)

/** What the album shows of each cutscene. */
export type CutsceneInfo = Omit<CutsceneEntry, 'make'>
export const cutsceneInfo: CutsceneInfo[] = cutscenes.map((c) => {
  const info: Partial<CutsceneEntry> = { ...c }
  delete info.make
  return info as CutsceneInfo
})
