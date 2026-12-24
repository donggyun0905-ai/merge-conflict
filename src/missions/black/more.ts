import type { Dealt } from './deal'
import { moreMid1 } from './moreMid1'
import { moreMid2 } from './moreMid2'
import { moreMid3 } from './moreMid3'
import { moreSenior1 } from './moreSenior1'
import { moreSenior2 } from './moreSenior2'
import { moreSenior3 } from './moreSenior3'
import { moreSenior4 } from './moreSenior4'

/** 하드 100 (docs/HELL100_PLAN.md): every job added to the subsidiary's own work (`blackExtra` in data/campaign.ts). */
export const moreSpecs: Dealt[] = [
  ...moreMid1,
  ...moreMid2,
  ...moreMid3,
  ...moreSenior1,
  ...moreSenior2,
  ...moreSenior3,
  ...moreSenior4,
]
