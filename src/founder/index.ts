import { budgetReport } from './topics/budgetReport'
import { departure } from './topics/departure'
import { docSummary } from './topics/docSummary'
import { habitTracker } from './topics/habitTracker'
import { logAnomaly } from './topics/logAnomaly'
import { memoSearch } from './topics/memoSearch'
import { studyAttendance } from './topics/studyAttendance'
import { supportFlow } from './topics/supportFlow'
import type { FounderTopic } from './types'

/**
 * 창업자 루트의 프로젝트 주제 (8개, docs/FOUNDER.md 3장): the founder's project board hands
 * these out (src/game/founder.ts).
 */
export const founderTopics: FounderTopic[] = [
  departure,
  memoSearch,
  supportFlow,
  studyAttendance,
  docSummary,
  habitTracker,
  budgetReport,
  logAnomaly,
]

export const founderTopicById = Object.fromEntries(founderTopics.map((t) => [t.id, t])) as Record<string, FounderTopic>

export type { FounderTopic } from './types'
