import type { BossId, Line } from '../data/messages'
import type { ReplyOption } from '../data/replies'
import type { Disk } from '../terminal/fs'
import type { Db } from '../sql/db'
import type { Workspace } from '../terminal/workspace'

export interface MissionStep {
  id: string
  label: string
  /** Shown when the player asks for a hint in practice. */
  hint: string
  /** Judged from the real state of the workspace, so any valid approach passes. */
  check(ws: Workspace): Promise<boolean>
}

export interface SolutionStep {
  title: string
  commands?: string[]
  /** SQL run in the console (after `commands`). */
  sql?: string[]
  /** A file change the player makes in the editor (applied after `commands`). Used by tests to auto-solve. */
  edit?: { file: string; find: string; replace: string }
  text: string
}

/** What the bosses say around a mission at work (not in practice). */
export interface MissionStory {
  /** When the mission is handed out. */
  assign: Line[]
  /** After a step is done, by step id. */
  steps?: Record<string, Line[]>
  /** When the whole mission is done. */
  complete: Line[]
  /** Reply choices the lines above refer to, by prompt id. */
  prompts?: Record<string, ReplyOption[]>
}

export interface MissionDef {
  id: string
  title: string
  summary: string
  rank: string
  skill: string
  service: string
  from: BossId
  /** Textbook chapter (data/textbook.ts) that teaches it; learning it opens step hints at work. */
  chapter: string
  /** Targets for ★★★ in practice. */
  parSeconds: number
  parCommands: number
  /** Where the work happens: the terminal and editor (default) or the SQL console. */
  tool?: 'terminal' | 'sql'
  /** Put a fresh copy of the starting files on a practice disk. */
  setup(disk: Disk): Promise<void>
  /**
   * Bring the work PC to the mission's start when it is handed out (a coworker's branch,
   * a stray file …) without undoing the player's own work. Must be safe to run twice.
   */
  prepareWork?(disk: Disk): Promise<void>
  /** Bring a database (with the company data) to the mission's starting state. */
  setupDb?(db: Db): Promise<void>
  steps: MissionStep[]
  solution: SolutionStep[]
  story: MissionStory
}
