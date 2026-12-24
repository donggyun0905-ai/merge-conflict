import { blackMission } from '../black/kit'
import type { Dealt } from '../black/deal'
import { clockBoss } from './clock'
import { gateBoss } from './gate'
import { graveBoss } from './grave'

/** 보스전 (docs/HELL_PLAN.md): the promotion tasks of the hell company. The fight around them is game/boss.ts. */
export const bossSpecs: Dealt[] = [graveBoss, gateBoss, clockBoss]

export const bossMissions = bossSpecs.map((s) => blackMission(s))
