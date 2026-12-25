import type { Dealt } from './deal'
import { moreMid1 } from './moreMid1'
import { moreMid2 } from './moreMid2'
import { moreMid3 } from './moreMid3'
import { moreSenior1 } from './moreSenior1'
import { moreSenior2 } from './moreSenior2'
import { moreSenior3 } from './moreSenior3'
import { moreSenior4 } from './moreSenior4'
import { moreLead1 } from './moreLead1'
import { moreLead2 } from './moreLead2'
import { moreLead3 } from './moreLead3'
import { toolsLead1 } from './toolsLead1'
import { toolsLead2 } from './toolsLead2'
import { toolsMid1 } from './toolsMid1'
import { toolsMid2 } from './toolsMid2'
import { toolsNight } from './toolsNight'
import { toolsSenior1 } from './toolsSenior1'
import { toolsSenior2 } from './toolsSenior2'
import { toolsTerraform } from './toolsTerraform'

/** 하드 100 (docs/HELL100_PLAN.md): every job added to the subsidiary's own work (`blackExtra` in data/campaign.ts). */
export const moreSpecs: Dealt[] = [
  ...moreMid1,
  ...moreMid2,
  ...moreMid3,
  ...moreSenior1,
  ...moreSenior2,
  ...moreSenior3,
  ...moreSenior4,
  ...moreLead1,
  ...moreLead2,
  ...moreLead3,
  // 도구를 진짜로 만지는 일 (docs/HELL_PLAN.md H-14)
  ...toolsMid1,
  ...toolsMid2,
  ...toolsSenior1,
  ...toolsSenior2,
  ...toolsLead1,
  ...toolsLead2,
  ...toolsTerraform,
  ...toolsNight,
]
