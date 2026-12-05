/**
 * The reference books on the bookshelf: a command dictionary per stack, next to the story-style
 * company wiki. Every runnable example is run by the tests on the sandbox disk (sandbox.ts) and
 * must print exactly what the book shows, so a wrong example cannot reach the book.
 */

export type RefBookId = 'linux' | 'git' | 'sql' | 'python'

export interface RefStep {
  /** What is typed at the prompt. */
  cmd: string
  /** What it prints (empty when it prints nothing). Commit hashes and dates may differ when run. */
  out: string
}

export interface RefExample {
  title: string
  steps: RefStep[]
  /**
   * Only read here, not run: the browser Git cannot do it (rebase, bisect…), or it would change
   * things outside the sandbox. The output is what real Git prints.
   */
  readOnly?: boolean
  /** Typed before the example runs and not shown (to set the scene, e.g. make a change). */
  setup?: string[]
  /** The folder the example starts in (default: the sandbox home). */
  cwd?: 'home' | 'repo'
}

export interface RefEntry {
  id: string
  /** As typed: `grep`, `git commit`. */
  name: string
  /** One line in the list. */
  summary: string
  syntax: string[]
  /** A few sentences on what it is for. */
  body: string
  options: [string, string][]
  examples: RefExample[]
  cautions: string[]
  /** Company wiki chapters that teach it. */
  chapters: string[]
  /** Other entries worth reading next (ids). */
  seeAlso: string[]
}

export interface RefBook {
  id: RefBookId
  title: string
  subtitle: string
  /** Spine colour on the shelf. */
  color: string
  ink: string
  entries: RefEntry[]
  /** Still being written (shown on the shelf, cannot be opened yet). */
  soon?: boolean
}
