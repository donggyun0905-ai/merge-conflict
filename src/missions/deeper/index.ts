import type { MissionDef } from '../types'
import { adrPack, buyBuildPack, cloudPack, ismsPack, noticePack, roadmapPack, sloPack } from './cto'
import { deeper } from './kit'
import type { Pack } from './kit'
import { seniorPacks } from './senior'
import { dockerPack, hdfsPack, lineagePack, sparkPack } from './mid'
import {
  appraisalPack,
  debtPack,
  doraPack,
  hiringPack,
  incidentPack,
  okrPack,
  oneOnOnePack,
  onboardingPack,
  postmortemPack,
  realtimePack,
  sprintPack,
} from './lead'

/** The questions put into the later 미들 and earlier 시니어 jobs, and each 리드 · CTO document job, by mission id. */
export const PACKS: Record<string, Pack> = {
  ...seniorPacks,
  'mart-lineage-impact': lineagePack,
  'spark-broadcast-join': sparkPack,
  'docker-batch-image': dockerPack,
  'hdfs-small-files': hdfsPack,
  'lead-sprint-plan': sprintPack,
  'lead-incident-command': incidentPack,
  'lead-dora-metrics': doraPack,
  'lead-one-on-one': oneOnOnePack,
  'lead-hiring': hiringPack,
  'lead-postmortem': postmortemPack,
  'lead-okr': okrPack,
  'lead-appraisal': appraisalPack,
  'lead-onboarding-plan': onboardingPack,
  'lead-tech-debt': debtPack,
  'lead-realtime-dashboard': realtimePack,
  'cto-build-vs-buy': adrPack,
  'cto-error-budget': sloPack,
  'cto-isms-audit': ismsPack,
  'cto-outage-notice': noticePack,
  'cto-build-or-buy': buyBuildPack,
  'cto-cloud-cost': cloudPack,
  'cto-roadmap': roadmapPack,
}

export const withQuestions = (m: MissionDef): MissionDef => (PACKS[m.id] ? deeper(m, PACKS[m.id]!) : m)
