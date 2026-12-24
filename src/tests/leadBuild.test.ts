import { describe } from 'vitest'
import { blackMission } from '../missions/black/kit'
import { LEAD_PLACE, leadDir } from '../missions/leadBuild1'
import { leadBuildSpecs } from '../missions/leadBuilds'
import { playJobs } from './blackPlay'

describe('리드의 큰 개발 업무', () => {
  playJobs(leadBuildSpecs, (spec) => ({ def: blackMission(spec, LEAD_PLACE), dir: leadDir(spec.id) }))
})
