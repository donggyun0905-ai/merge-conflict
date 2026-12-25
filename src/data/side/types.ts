import type { RankId } from '../ranks'
import type { CoworkerId } from '../bond'
import type { Rand } from '../daily/rand'
import type { DailyCtx } from '../daily/types'
import type { StackId } from '../stacks'
import { runSetup } from '../bank/run'
import { createTable, shape } from '../golden/types'
import type { Table } from '../golden/types'

/**
 * 사건 수첩 (서브 미션): a mystery over several days beside the day's job. One short clue a day, each
 * a value found with a command or a query; after the last one the player says what the cause was.
 * Everything of a case is made from one seed, so its clues fit each other. Tables are `case_*`.
 */
export interface Clue {
  title: string
  /** What whoever asked says when this clue comes. */
  say: string
  text: string
  ask: string
  hint: string
  answer: string | number
  /** What it proves: written down in the case book. */
  found: string
  stack: StackId
  chapter: string
  files?: Record<string, string>
  setup?(c: DailyCtx): Promise<void>
  /** Shell lines that write the answer (tests). */
  solve: string[]
}

export interface Suspect {
  label: string
  /** Why it was not this one; the real cause has none. */
  no?: string
}

export interface CaseWorld {
  clues: Clue[]
  /** In the order shown. */
  suspects: Suspect[]
}

export interface SideCase {
  id: string
  title: string
  from: CoworkerId
  /** From this rank on. */
  rank: RankId
  /** What is strange, in the words of whoever asks. */
  intro: string
  make(r: Rand): CaseWorld
  /** What really happened, and what to do so that it does not come back. */
  truth: string
  habit: string
}

type About = Pick<Clue, 'title' | 'say' | 'text' | 'ask' | 'answer' | 'found'> & { chapter?: string }

/** A clue read out of files. */
export const fileClue = (c: About & { cmd: string; files: Record<string, string> }): Clue => ({
  ...c,
  stack: 'linux',
  chapter: c.chapter ?? 'linux-logs',
  hint: `\`${c.cmd}\``,
  solve: [c.cmd, `echo '${c.answer}' > answer.txt`],
})

/** A clue asked of a table. */
export const sqlClue = (c: About & { sql: string; table: Table }): Clue => ({
  ...c,
  text: `${c.text} 표: ${shape(c.table)}`,
  stack: 'sql',
  chapter: c.chapter ?? 'sql-select',
  hint: `\`psql -c "${c.sql}"\``,
  setup: (ctx) => runSetup(ctx, { sql: `DROP TABLE IF EXISTS ${c.table.name}; ${createTable(c.table)}` }),
  solve: [`psql -At -c "${c.sql}" > answer.txt`],
})

export const lines = (all: string[]) => all.join('\n') + '\n'
