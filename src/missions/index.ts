import { commuteDust } from './commuteDust'
import { dbDeleteAccident } from './dbDeleteAccident'
import { juniorDailyReport } from './juniorDailyReport'
import { busCache } from './busCache'
import { strayChanges } from './strayChanges'
import { releaseMerge } from './releaseMerge'
import { revertTestServer } from './revertTestServer'
import { vipUpgrade } from './vipUpgrade'
import { signupDedupe } from './signupDedupe'
import { reportIndex } from './reportIndex'
import { brokenRelease } from './brokenRelease'
import { secretLeak } from './secretLeak'
import { gradeAccident } from './gradeAccident'
import { apiTimeoutLogs } from './apiTimeoutLogs'
import { serverDiskFull } from './serverDiskFull'
import { slowPostmortem } from './slowPostmortem'
import { batchCrash } from './batchCrash'
import { slowReport } from './slowReport'
import { loginAttack } from './loginAttack'
import { chatbotFallback } from './chatbotFallback'
import { chatbotRunbook } from './chatbotRunbook'
import { engramOutbox } from './engramOutbox'
import { consumerLag } from './consumerLag'
import { supportAgent } from './supportAgent'
import { leadReview } from './leadReview'
import { sprintPlan } from './sprintPlan'
import { incidentCommand } from './incidentCommand'
import { oneOnOne } from './oneOnOne'
import { ctoAdr } from './ctoAdr'
import { cherryPickHotfix } from './cherryPickHotfix'
import { orphanReports } from './orphanReports'
import type { MissionDef } from './types'

/** Every mission in the game, in the order they are met. */
export const missions: MissionDef[] = [
  commuteDust,
  busCache,
  strayChanges,
  releaseMerge,
  revertTestServer,
  dbDeleteAccident,
  brokenRelease,
  secretLeak,
  gradeAccident,
  juniorDailyReport,
  vipUpgrade,
  signupDedupe,
  reportIndex,
  apiTimeoutLogs,
  serverDiskFull,
  slowPostmortem,
  batchCrash,
  cherryPickHotfix,
  slowReport,
  orphanReports,
  loginAttack,
  chatbotFallback,
  chatbotRunbook,
  engramOutbox,
  consumerLag,
  supportAgent,
  leadReview,
  sprintPlan,
  incidentCommand,
  oneOnOne,
  ctoAdr,
]

export const missionById = Object.fromEntries(missions.map((m) => [m.id, m])) as Record<string, MissionDef>

export type { MissionDef } from './types'
