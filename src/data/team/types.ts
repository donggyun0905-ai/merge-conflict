import type { BankCheck, BankStep } from '../bank/types'
import type { RankId } from '../ranks'
import type { StaffId } from '../staff'
import type { Workspace } from '../../terminal/workspace'

/**
 * 팀 프로젝트 (docs/TEAM_PROJECT_PLAN.md): the player and three or four coworkers build one
 * project in one repository (~/team/<repo>). Cards on the team board say who does what; the
 * coworkers' branches are laid out at the start and merged into main as the player's steps get
 * done, so the player meets a real team's flow: take a card, branch, PR, catch up with main,
 * resolve the conflict, merge, integration test, staging, production, demo.
 */
export type CardState = 'todo' | 'doing' | 'review' | 'done'

export const CARD_STATES: { id: CardState; name: string }[] = [
  { id: 'todo', name: '할 일' },
  { id: 'doing', name: '진행' },
  { id: 'review', name: '리뷰' },
  { id: 'done', name: '완료' },
]

export interface TeamCard {
  /** Jira-style key, e.g. T-2. */
  id: string
  title: string
  role: string
  /** Who has it at the start (null: nobody yet, the player's to take). */
  owner: StaffId | null
  state: CardState
  /** Branch name the team rule gives it: feature/<card>-<name>. */
  branch: string
  /** The pull request number when its PR is opened. */
  pr: number
  /** PM projects: who is good at it (assigning anyone else is slow, and the step waits). */
  fit?: StaffId[]
}

/** A coworker's branch: commits laid out at the start, on top of main. */
export interface TeamBranch {
  card: string
  by: StaffId
  commits: { message: string; files: Record<string, string> }[]
  /** Its line in the shared change log (put in under the heading when it is merged). */
  log?: string
  /**
   * PM projects: its CI is red until the PM asks for changes (`board request`); then the coworker
   * pushes `fix` (files) and says `says`. `test` is the failing test file.
   */
  ci?: { test: string; fix: Record<string, string>; says: string }
}

/** A role the player may pick (TP-2): their card, their steps, and the coworkers' branches. */
export interface TeamRole {
  /** The player's card. */
  card: string
  /** What the role is called (DB · 백엔드 · …). */
  name: string
  /** The coworker whose card it was (they help elsewhere). */
  helper: StaffId
  steps: TeamStep[]
  branches: TeamBranch[]
  cards: TeamCard[]
}

export type TeamCheck =
  | BankCheck
  /** A card on the board: its owner ('me' = the player, or one of `ownerIn`) and state. */
  | { card: { id: string; owner?: 'me'; ownerIn?: StaffId[]; state?: CardState } }
  /** PM: the card was taken out of this sprint (`board cut`). */
  | { cut: { card: string } }
  /** A company document (문서 작업실 template) that passes `doccheck`, of this kind, holding `contains`. */
  | { doc: { file: string; kind: 'plan' | 'design' | 'minutes' | 'weekly'; contains?: string[] } }
  /** A file in a commit holds all of `contains` and none of `lacks`. */
  | { gitHas: { ref: string; file: string; contains?: string[]; lacks?: string[] } }
  /** The branch's head is what was pushed last for it. */
  | { pushed: { branch: string } }
  /** The branch has main's head in its history (it caught up with main). */
  | { upToDate: { branch: string } }
  /** A file anywhere on the PC (absolute path) contains this. */
  | { path: { file: string; contains: string } }
  /** The demo in front of the CEO is over. */
  | { demo: true }
  /** A Kafka topic: its partitions, at least `min` messages, and (with `group`) the group has read them all. */
  | { stream: { topic: string; partitions: number; min: number; group?: string } }
  /** A folder Spark wrote (CSV with a header): in `files` part files, each `key` → `value` exactly as given. */
  | { sparkOut: { dir: string; key: string; value: string; equals: Record<string, string>; files?: number } }
  /** A DAG in ~/airflow/dags that imports, with each [up, down] task edge. */
  | { dag: { id: string; edges: [string, string][] } }
  /** A DAG run for this logical date that succeeded. */
  | { dagRun: { id: string; date: string } }
  /** An ERD (DBML) file with no errors in `erd check`, holding these tables and at least `refs` relations. */
  | { erd: { file: string; tables: string[]; refs: number } }
  /** A Mermaid flowchart where each pair [a, b] has a path a → b (labels, as in the 문서 작업실 checks). */
  | { flow: { file: string; reaches: [string, string][] } }
  /** I said my part at the morning standup (`board standup "…"`), naming these words (the card). */
  | { standup: { mentions: string[] } }
  /** The reviewer's change request on the card is open (true) or answered (false). */
  | { review: { card: string; open: boolean } }
  /**
   * A card the player added during the sprint (`board add` · `board bug`): a backlog card for
   * the next sprint, or a bug card of mine, whose title holds `title`; with `state`, where it is;
   * with `branched`, its branch exists.
   */
  | { added: { kind: 'backlog' | 'bug'; title: string; state?: CardState; branched?: boolean } }
  /** 창업 팀 (TP-6c): someone of these is hired (`board hire`). */
  | { hired: { anyOf: StaffId[] } }

export type TeamSolve = BankStep | { write: { file: string; text: string } } | { demo: true }

export type TeamEvent =
  /**
   * A coworker's PR is merged into main (merge commit, card done). With `bug`, they were late
   * and pushed a hurried commit first that changed `find` to `replace` in `file` (tests not run).
   */
  | { merge: { card: string; bug?: TeamBug } }
  | { say: { from: StaffId; text: string } }
  /** A reviewer asks for changes on a PR (Request changes): it cannot be merged until approved. */
  | { review: { card: string; from: StaffId; text: string } }
  /** The reviewer approves the PR after the changes (the change request is closed). */
  | { approve: { card: string } }
  /** PM projects: a coworker opens the PR of their card (it moves to 리뷰). */
  | { open: { card: string } }

/** A mistake in a coworker's hurried commit. */
export interface TeamBug {
  file: string
  find: string
  replace: string
}

export interface TeamStep {
  label: string
  /** How, in the terminal. */
  hint: string
  /** How, with the apps (팀 보드 · 소스 제어 · 코드 · 터미널 폴더 패널). */
  gui: string
  /** Said by the mentor when this step becomes the current one (the basics, as in training). */
  teach: string
  check: TeamCheck[]
  /** One way through, run from the project folder; the tests run it. */
  solve: TeamSolve[]
  /** What the team does once this step is done. */
  then?: TeamEvent[]
}

export interface DemoQuestion {
  q: string
  options: string[]
  answer: number
  /** Said after the answer, right or wrong. */
  why: string
}

export interface TeamProject {
  id: string
  title: string
  /** The first rank that may start it. */
  rank: RankId
  /** Who hands it over (and closes it). */
  from: StaffId
  /** Who teaches along the way. */
  mentor: StaffId
  /** The order, told at the start and kept on the card. */
  brief: string
  /** Folder name under ~/team. */
  repo: string
  /** main's first commit. */
  files: Record<string, string>
  cards: TeamCard[]
  branches: TeamBranch[]
  /** The player's card. */
  mine: string
  steps: TeamStep[]
  demo: DemoQuestion[]
  prize: number
  /** Said by `from` when it is done. */
  done: string
  /** The 교육 프로젝트 shows its hints open; the others keep them folded (default true). */
  edu?: boolean
  /** Roles to pick from; when there are some, cards · branches · mine · steps come from the role. */
  roles?: TeamRole[]
  /** Clears what the project left outside its folder (topics, DAGs, served files) before laying out. */
  reset?: (ws: Workspace) => Promise<void>
  /** SQL that removes the project's tables from the company database (laying out again). */
  dropSql?: string
  /**
   * PM mode (TP-5): the player has no card. They assign cards (`board assign`), cut one when the
   * scope changes (`board cut`), review coworkers' PRs (`board review` · `approve` · `request`).
   */
  pm?: boolean
  /**
   * 창업 루트 only (TP-6c): the founder hires the team out of the startup fund (`board hire`) and
   * may only assign cards to people hired. The prize goes into the fund (seed money).
   */
  founder?: { candidates: TeamHire[] }
  /** The change log every card writes a line in (a coworker's line goes under `after`). */
  changelog?: { file: string; after: string }
}

/** Someone the founder may hire (전 직장 동료), what it costs the fund, and what they say. */
export interface TeamHire {
  id: StaffId
  cost: number
  pitch: string
}
