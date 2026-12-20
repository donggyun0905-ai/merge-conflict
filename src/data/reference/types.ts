/**
 * The reference books on the bookshelf: a command dictionary per stack, next to the story-style
 * company wiki. Every runnable example is run by the tests on the sandbox disk (sandbox.ts) and
 * must print exactly what the book shows, so a wrong example cannot reach the book.
 */

export type RefBookId =
  'linux' | 'git' | 'sql' | 'python' | 'redis' | 'mongo' | 'kafka' | 'duck' | 'pipeline' | 'docs' | 'infra'

export interface RefStep {
  /** What is typed at the prompt (in the SQL book: one statement run in the SQL console). */
  cmd: string
  /**
   * What it prints (empty when it prints nothing). Commit hashes and dates may differ when run.
   * SQL: the console's result as `formatSql` writes it (`col | col`, rows, `(N행)`).
   */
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
  /**
   * Typed before the example runs (to set the scene, e.g. make a change); shown as "미리 해 둔 것".
   * SQL: statements run on the practice database first.
   */
  setup?: string[]
  /** Files made in the sandbox home folder before it runs, shown above the example (Python programs). */
  files?: Record<string, string>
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
  /** What breaks at work when it goes wrong (shown as a warning at the top of the page). */
  danger?: string
  /** Company wiki chapters that teach it. */
  chapters: string[]
  /** Other entries worth reading next (ids). */
  seeAlso: string[]
  /** A wiki diagram (8-13) that shows what it does, drawn under the description. */
  anim?: string
  /**
   * How to spot it in mission walkthroughs when it is not a command word (SQL keywords, Python
   * syntax): matched against their SQL, commands and code edits.
   */
  pattern?: RegExp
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
