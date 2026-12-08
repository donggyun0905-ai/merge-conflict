/**
 * Git diagrams (8-13b) are not drawn by hand: the commands run in the game's own Git engine
 * (src/tests/gitDiagrams.test.ts, `npm run diagrams`) and each step's state is saved in
 * git.gen.json. `fromGit` (gitDiagrams.ts) turns those states into a normal DiagramDef.
 */

export interface GitDiagramStep {
  /** Commands run at this step, in order, in the demo repository. */
  run: string[]
  /** The command line shown (default: the last of `run`). Empty string: show none. */
  show?: string
  say: string
  /** Extra things to light up: a commit id (c1), a branch tag (b:main), a file (f:dust.txt), an area (area:stage). */
  glow?: string[]
}

export interface GitDiagramSource {
  id: string
  title: string
  /** Show the three areas (작업 폴더 · 스테이징 · 저장소) above the commit line. */
  areas?: boolean
  /** Run before the first step and not shown (the starting picture comes after it). */
  setup: string[]
  /** The first step shows the state right after setup (its `run` is usually empty). */
  steps: GitDiagramStep[]
}

/** One file as `git status` sees it. */
export interface GitFile {
  file: string
  staged: string | null
  unstaged: string | null
  conflicted: boolean
}

/** The repository after a step, with commit ids made stable (c1, c2, … in the order they appeared). */
export interface GitSnapshot {
  commits: { id: string; title: string; parents: string[]; lane: number }[]
  branches: { name: string; at: string }[]
  /** The checked-out branch, or null when HEAD is detached. */
  branch: string | null
  head: string | null
  /** Files in the HEAD commit (for the 저장소 area). */
  tracked: string[]
  files: GitFile[]
  /** The last lines the commands printed (for checking; not drawn). */
  out: string[]
}

export type GitGen = Record<string, GitSnapshot[]>
