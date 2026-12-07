import { departure } from './topics/departure'
import { memoSearch } from './topics/memoSearch'
import { studyAttendance } from './topics/studyAttendance'
import { supportFlow } from './topics/supportFlow'
import type { FounderTopic } from './types'

/**
 * 창업자 루트의 프로젝트 주제 (1차 4개, docs/FOUNDER.md 3장). Not in the game yet: the founder
 * path (and the office that hands these out) comes with the next PR.
 */
export const founderTopics: FounderTopic[] = [departure, memoSearch, supportFlow, studyAttendance]

export const founderTopicById = Object.fromEntries(founderTopics.map((t) => [t.id, t])) as Record<string, FounderTopic>

export type { FounderTopic } from './types'
