import { reactive } from 'vue'
import type { EventLevel } from './level'

/**
 * What is on screen of a 골든 타임 (game/golden.ts runs it). Kept apart and free of imports, so the clock,
 * the music and the quiet-moment check can look at it without importing the whole game. Not saved: a rush
 * cut short by closing the page is simply over.
 */
export interface GoldenItem {
  id: string
  seed: number
  /** The event's own problem, or one from the daily pool taken again. */
  review: boolean
  state: 'todo' | 'solved' | 'skipped'
  /** 이어달리기: the colleague's, solved for you to watch. */
  shown?: boolean
}

/** rush: alone · duel: against a colleague · relay: after a colleague. */
export type GoldenMode = 'rush' | 'duel' | 'relay'

export type GoldenGrade = 'S' | 'A' | 'B' | 'C'

export interface GoldenResult {
  grade: GoldenGrade
  solved: number
  base: number
  /** The sum is multiplied by 1 + speed + streak. */
  speed: number
  streak: number
  pay: number
  left: number
  /** Better than every one before. */
  record: boolean
  missed: string[]
  /** 지옥의 2분: what failing it cost (null: nothing). */
  cost: { won: number; condition: number; affinity: number } | null
  /** 대결: who was first (null when nobody raced). */
  won: boolean | null
  /** 영혼 내기 lost: the money that went. */
  stake: number
}

export const golden = reactive({
  /** offer: asked · ready: 3-2-1 · run: the seconds are falling · result: the card at the end. */
  phase: 'idle' as 'idle' | 'offer' | 'ready' | 'run' | 'result',
  mode: 'rush' as GoldenMode,
  /** 지옥의 2분: the hard one of 지옥회사 (balance.golden.hell). */
  hell: false,
  /** Picked on the card that asks: as usual, 어렵게, or with more time. */
  level: 'normal' as EventLevel,
  /** The colleague in it. */
  mate: '',
  /** 대결: the seconds after which the other one has each problem done. */
  rival: [] as number[],
  eventId: '',
  items: [] as GoldenItem[],
  at: 0,
  total: 0,
  left: 0,
  countdown: 0,
  /** Solved in a row without a hint, a wrong answer or a skip; and the longest so far. */
  streak: 0,
  bestStreak: 0,
  /** The falling number on the bar (0 ~ 100). */
  gauge: 100,
  hint: false,
  /** A wrong answer or a hint on the problem in hand: it will not count for the streak. */
  slipped: false,
  /** What the last seconds taken away were for (shown once beside the clock). */
  lost: { n: 0, seconds: 0 },
  result: null as GoldenResult | null,
})

/** The music runs faster in the last minute, and again in the last half. */
export const rushTempo = (left = golden.left) => (golden.phase !== 'run' || left > 60 ? 1 : left > 30 ? 1.12 : 1.26)
