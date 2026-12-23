import { blackCast, cast } from './blackCast'
import type { StaffId } from './staff'

export type BossId = 'angel' | 'devil'
/** A messenger room: the two bosses and every colleague in the directory. */
export type RoomId = StaffId

export interface Boss {
  id: BossId
  name: string
  title: string
}

export interface Message {
  /** The chat room this message belongs to. */
  from: RoomId
  time: string
  text: string
  /** Sent by the player. */
  mine?: boolean
  /** A small system note, e.g. an affinity change. */
  system?: boolean
}

/** A line a boss says, written in content files (campaign, missions). */
export interface Line {
  /** A boss, or a colleague (a 기초 교육's teacher, TRAINING2_PLAN T2-1). Only a boss's line offers replies. */
  from: RoomId
  text: string
  /** Offer the player these reply choices afterwards (a prompt id). */
  prompt?: string
  /** Fixed time, e.g. "09:05", for messages already waiting when the day starts. */
  at?: string
}

export const bosses: Record<BossId, Boss> = {
  // On the 블랙기업 path the 팀장 is the hell company's 한백야, and the 실장 야근희 (blackCast.ts).
  angel: {
    id: 'angel',
    get name() {
      return cast.black ? (blackCast.angel?.name ?? '한결') : '한결'
    },
    title: '팀장',
  },
  devil: {
    id: 'devil',
    get name() {
      return cast.black ? (blackCast.devil?.name ?? '마도진') : '마도진'
    },
    title: '실장',
  },
}
