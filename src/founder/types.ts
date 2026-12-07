/**
 * 창업자 루트의 프로젝트 주제 (docs/FOUNDER.md 3~5장). A topic is plain data: the kit the player
 * starts from, the contract in SPEC.md, the hidden scenarios that judge it, and what keeps those
 * scenarios honest (a reference that scores full marks, mutants that each fail at least one).
 */

export type ScenarioGroup = 'basic' | 'edge' | 'failure'

/** Points for each group of hidden scenarios (동작 30). */
export const GROUP_POINTS: Record<ScenarioGroup, number> = { basic: 15, edge: 10, failure: 5 }

/** A Python function call and what it must give back (as JSON), or the exception it must raise. */
export interface PyScenario {
  id: string
  group: ScenarioGroup
  fn: string
  args: unknown[]
  expected?: unknown
  /** Name of the exception class (or a base class of it). */
  raises?: string
}

/**
 * SQL run on the player's schema. `setup` statements run in order; then `query` must give `rows`
 * (every value as text, null as null, in order). With `fails`, every setup statement but the last
 * must succeed and the last must be refused (a constraint doing its job).
 */
export interface SqlScenario {
  id: string
  group: ScenarioGroup
  setup: string[]
  query?: string
  rows?: (string | null)[][]
  fails?: true
}

/** A common mistake, made by one edit to the reference. Each must fail at least one scenario. */
export interface Mutant {
  id: string
  /** What is wrong, for the player once the project is judged. */
  desc: string
  find: string
  replace: string
}

interface TopicBase {
  id: string
  title: string
  /** One line for the topic picker. */
  summary: string
  /** The past project it is like (for the picker). */
  like: string
  /** The notes tag that marks a note as this project's (개발 노트, without #). */
  tag: string
  /** SPEC.md: the contract and the public examples. */
  spec: string
  /** README.md as the kit has it (a title only). */
  readme: string
  /** The code file the player fills in, and its starting text. */
  codeFile: string
  kitCode: string
  /** The tests file and its starting text. */
  testsFile: string
  kitTests: string
  /** A correct solution: full marks on behaviour. */
  reference: string
  /** Tests that pass on the reference and catch every mutant: full marks on tests. */
  referenceTests: string
  mutants: Mutant[]
}

export interface PyTopic extends TopicBase {
  lang: 'python'
  /** Module name (the code file without .py). */
  module: string
  scenarios: PyScenario[]
}

export interface SqlTopic extends TopicBase {
  lang: 'sql'
  /** Views the contract names (checked by name in code quality). */
  views: string[]
  scenarios: SqlScenario[]
}

export type FounderTopic = PyTopic | SqlTopic

/** The reference with one mistake put in. */
export const applyMutant = (code: string, m: Mutant) => code.replace(m.find, m.replace)
