import { Rand } from '../daily/rand'
import type { StackId } from '../stacks'
import type { BankCheck, BankProblem, BankSetup, BankStep } from './types'

/**
 * Small helpers for writing bank problems by hand. They only build plain objects: what ends up in
 * the bank (and in D1) is data. Expected answers are worked out here from the same data the
 * player gets, so they are always right.
 */
export const ANSWER = 'answer.txt'

export interface Spec {
  level: 1 | 2 | 3
  title: string
  text: string
  hint: string
  chapter?: string
  files?: Record<string, string>
  setup?: BankSetup[]
  check: BankCheck[]
  solve: BankStep[]
}

/** Number the problems of one stack: bank-<stack>-001, 002 … */
export function numbered(stack: StackId, specs: Spec[]): BankProblem[] {
  return specs.map((s, i) => ({ id: `bank-${stack}-${String(i + 1).padStart(3, '0')}`, stack, ...s }))
}

/** A question answered in answer.txt by one command line. */
export function ask(
  level: 1 | 2 | 3,
  title: string,
  text: string,
  hint: string,
  files: Record<string, string>,
  command: string,
  answer: string | number,
): Spec {
  return {
    level,
    title,
    text: `${text} 답은 ${ANSWER} 에 적어 주세요.`,
    hint,
    files,
    check: [{ answer: String(answer) }],
    solve: [{ sh: `${command} > ${ANSWER}` }],
  }
}

/** The one value that is strictly the most frequent / largest (a tie would make two right answers). */
export function top<T>(items: T[], score: (t: T) => number): T {
  const sorted = [...items].sort((a, b) => score(b) - score(a))
  if (sorted.length > 1 && score(sorted[0]!) === score(sorted[1]!))
    throw new Error(`문제 은행: 1등이 둘이에요 (${String(sorted[0])}, ${String(sorted[1])})`)
  return sorted[0]!
}

export function counts(values: string[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const v of values) m.set(v, (m.get(v) ?? 0) + 1)
  return m
}

/** The value seen most often (no ties). */
export const mostCommon = (values: string[]) => {
  const m = counts(values)
  return top([...m.keys()], (k) => m.get(k)!)
}

export const lines = (text: string) => text.split('\n').filter((l) => l !== '')
export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
export const rand = (seed: number) => new Rand(seed)
export const pad = (n: number) => String(n).padStart(2, '0')
