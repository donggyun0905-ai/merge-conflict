import type { Dealt } from './deal'
import { moreMid1 } from './moreMid1'
import { moreMid2 } from './moreMid2'
import { moreMid3 } from './moreMid3'

/** 하드 100 (docs/HELL100_PLAN.md): every job added to the subsidiary's own work (`blackExtra` in data/campaign.ts). */
export const moreSpecs: Dealt[] = [...moreMid1, ...moreMid2, ...moreMid3]
