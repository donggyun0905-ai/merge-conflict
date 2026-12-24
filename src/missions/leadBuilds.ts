import { blackMission } from './black/kit'
import { LEAD_PLACE, leadBuildSpecs1 } from './leadBuild1'
import { leadBuildSpecs2 } from './leadBuild2'

export const leadBuildSpecs = [...leadBuildSpecs1, ...leadBuildSpecs2]

/** 리드의 큰 개발 업무 열 개, handed out at 본사 (rankTrack.lead). */
export const leadBuilds = leadBuildSpecs.map((s) => blackMission(s, LEAD_PLACE))
