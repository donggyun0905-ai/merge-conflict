import { blackMission } from '../black/kit'
import type { Dealt } from '../black/deal'
import { clockBoss } from './clock'
import { contractBoss } from './contract'
import { emberBoss } from './ember'
import { frostBoss } from './frost'
import { gateBoss } from './gate'
import { graveBoss } from './grave'

/**
 * 보스전 (docs/HELL_PLAN.md): the promotion tasks of the hell company, then the 중간 보스 met half way through a
 * rank's work. The fight around them is game/boss.ts.
 */
export const bossSpecs: Dealt[] = [graveBoss, gateBoss, clockBoss, frostBoss, emberBoss, contractBoss]

export const bossMissions = bossSpecs.map((s) => blackMission(s))
