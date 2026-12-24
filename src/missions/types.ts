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
  /** How to go about it, said without the expressions the hint spells out (난이도 기본, hintTiers.ts). */
  how?: string
  /**
   * The same step done in the desktop apps (GUI), shown under `hint`: which app, which tab, which
   * button. Trainings have one on every step (`training.test.ts`), so a player can find the way either way.
   */
  gui?: string
  /** Judged from the real state of the workspace, so any valid approach passes. */
  check(ws: Workspace): Promise<boolean>
  /**
   * When the step is not passing, a reason the player could not see on their own (e.g. a branch cut
   * from the wrong place). Said once by the mission's boss at work.
   */
  stuck?(ws: Workspace): Promise<string | null>
}

export interface SolutionStep {
  title: string
  commands?: string[]
  /** SQL run in the console (after `commands`). */
  sql?: string[]
  /** A file change the player makes in the editor (applied after `commands`). Used by tests to auto-solve. */
  edit?: { file: string; find: string; replace: string }
  /** Game minutes to let pass before the commands (cron jobs run meanwhile, G-7c). Tests advance cron by it. */
  waitMinutes?: number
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
  /**
   * Names the player must use exactly: things that already exist (a release branch) or that
   * someone else will look for (a report file, a view). Told when the work is handed out and kept
   * on the ticket. Anything else the player names (a new work branch, a commit's wording) is free.
   */
  names?: string[]
  /** Targets for ★★★ in practice. */
  parSeconds: number
  parCommands: number
  /** Where the work happens: the terminal and editor (default) or the SQL console. */
  tool?: 'terminal' | 'sql'
  /** Work handed out only on this path (블랙기업 전용 업무); unset: every path. */
  path?: 'black'
  /** What changed at the company once it was done (the black ending's 바꾼 문화). */
  culture?: string
  /**
   * 두 상사의 길 (G-9f, missions/fork.ts): 한결's way adds a test step before `before`; 마도진's way
   * skips it, and the work may come back as `followUp` a few days later.
   */
  fork?: ForkSpec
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

/** 한결 길 (tests first, one more step) or 마도진 길 (ship today, quicker). See missions/fork.ts. */
export interface ForkSpec {
  /** The extra step on 한결's way, put in before the step with this id (unset: at the end). */
  before?: string
  test: MissionStep
  /** Its model answer, put in before the walkthrough step at this index (unset: at the end). */
  testSolution: SolutionStep
  solutionBefore?: number
  /** The mission that comes back when the untested change breaks (마도진's way only). */
  followUp: string
  /** How likely that is, 0..1 (rolled from the save, not at random each load). */
  chance: number
  /** 지옥회사's own question (야근희's words) instead of the usual one about the test. */
  ask?: string
}
