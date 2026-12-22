import type { StaffId } from '../staff'

/** 면접 연습 (game/interviewPractice.ts): questions a data engineer is often asked, with follow-ups. */

export type InterviewTopicId = 'project' | 'sql' | 'spark' | 'kafka' | 'pipeline' | 'cs' | 'design' | 'people'

export interface InterviewTopic {
  id: InterviewTopicId
  name: string
  desc: string
  /** Who asks. */
  from: StaffId
}

/** Something a good answer says. `words` finds it in what the player wrote (they can correct it). */
export interface AnswerPoint {
  label: string
  words: RegExp
}

/** One question and what a good answer to it has. */
export interface InterviewTurn {
  ask: string
  points: AnswerPoint[]
  /** An example answer: it says every point (the tests check). */
  answer: string
}

export interface FollowUp extends InterviewTurn {
  /** Asked only when this point (index) of the main answer was missing. */
  ifMissed?: number
}

export interface PracticeQuestion extends InterviewTurn {
  id: string
  topic: InterviewTopicId
  followUps: FollowUp[]
  /** Wiki chapters to read again. */
  chapters: string[]
}

/** Short form for the data files. */
export const say = (ask: string, points: [string, RegExp][], answer: string): InterviewTurn => ({
  ask,
  points: points.map(([label, words]) => ({ label, words })),
  answer,
})
