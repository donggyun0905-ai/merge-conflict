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
  from: BossId
  text: string
  /** Offer the player these reply choices afterwards (a prompt id). */
  prompt?: string
  /** Fixed time, e.g. "09:05", for messages already waiting when the day starts. */
  at?: string
}

export const bosses: Record<BossId, Boss> = {
  angel: { id: 'angel', name: '한결', title: '팀장' },
  devil: { id: 'devil', name: '마도진', title: '실장' },
}
