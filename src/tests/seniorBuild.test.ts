import { describe } from 'vitest'
import { DEALS } from '../missions/black/deal'
import { blackMission } from '../missions/black/kit'
import { SENIOR_PLACE, seniorBuildSpecs, seniorDir } from '../missions/seniorBuilds'
import { playJobs } from './blackPlay'

describe.each(Array.from({ length: DEALS }, (_, i) => i))('시니어의 다리 업무, %i번째 판', (n) => {
  playJobs(
    seniorBuildSpecs.map((s) => s.at(n)),
    (spec) => ({ def: blackMission(spec, SENIOR_PLACE), dir: seniorDir(spec.id) }),
  )
})
