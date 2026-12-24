import { describe } from 'vitest'
import { DEALS } from '../missions/black/deal'
import { blackMission } from '../missions/black/kit'
import { LEAD_PLACE, leadDir } from '../missions/leadBuild1'
import { leadBuildSpecs } from '../missions/leadBuilds'
import { playJobs } from './blackPlay'

describe.each(Array.from({ length: DEALS }, (_, i) => i))('리드의 큰 개발 업무, %i번째 판', (n) => {
  playJobs(
    leadBuildSpecs.map((s) => s.at(n)),
    (spec) => ({ def: blackMission(spec, LEAD_PLACE), dir: leadDir(spec.id) }),
  )
})
