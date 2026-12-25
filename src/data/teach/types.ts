import type { StackId } from '../stacks'

/**
 * 인턴 가르치기: something 이서준 wrote that goes wrong. The player finds the line, puts it right (the
 * file is really run or read), and says why with the sentences that explain it. Days later he does a
 * similar one alone, as well as he understood, and the player looks at it once more.
 */
export interface Card {
  text: string
  /** Part of a good explanation; the others have what he says back to them. */
  ok: boolean
  back?: string
}

export interface Lesson {
  id: string
  title: string
  stack: StackId
  /** The wiki chapter, where there is one. */
  chapter?: string
  file: string
  /** What he says went wrong. */
  ask: string
  code: string[]
  /** The line that is wrong (from 0), and that line put right. */
  bad: number
  fixed: string
  hint: string
  /** How the file is judged: SQL is run next to the right one, the rest is read. */
  check: { sql: { setup: string; probe?: string } } | { must: RegExp[]; not?: RegExp[] }
  /** The question he asks once it is fixed. */
  why: string
  cards: Card[]
  /** What he writes alone later: the good one if he understood, the bad one if not. */
  again: { ask: string; good: string; bad: string; because: string }
}

export const yes = (text: string): Card => ({ text, ok: true })
export const no = (text: string, back: string): Card => ({ text, ok: false, back })
