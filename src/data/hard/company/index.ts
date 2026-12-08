import type { HardMission } from '../types'
import { brainSampling, brainTopics } from './brain'
import { commuteCache, commuteFiles } from './commute'
import { dativusRouter, dativusTrace } from './dativus'
import { jejariQueue, jejariSeat } from './jejari'
import { lifeFeedback, lifeSteps } from './lifecoach'
import { notesMongo, notesSort } from './notes'
import { sideDrones, sideEvolve } from './side'
import { specAlias, specMatch } from './spec'
import { warehouseFefo, warehouseTransfer } from './warehouse'

/** Every company's work (8-11), two each, in the order of data/companies.ts. */
export const companyMissions: HardMission[] = [
  jejariQueue,
  jejariSeat,
  specAlias,
  specMatch,
  warehouseFefo,
  warehouseTransfer,
  notesSort,
  notesMongo,
  dativusRouter,
  dativusTrace,
  lifeSteps,
  lifeFeedback,
  commuteFiles,
  commuteCache,
  sideEvolve,
  sideDrones,
  brainTopics,
  brainSampling,
]
