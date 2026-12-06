import { bankProblems } from '../bank'
import { bankTemplate } from '../bank/run'
import type { BankProblem } from '../bank/types'
import { dataTemplates } from './data'
import { gitTemplates } from './git'
import { linuxTemplates } from './linux'
import { pythonTemplates } from './python'
import { sqlTemplates } from './sql'
import type { DailyTemplate } from './types'

export * from './types'

/** Every daily-mission template (made from a seed); the day's problems are picked from these and the bank. */
export const dailyTemplates: DailyTemplate[] = [
  ...linuxTemplates,
  ...gitTemplates,
  ...sqlTemplates,
  ...pythonTemplates,
  ...dataTemplates,
]

/** Templates and bank problems together: what a morning can pick from. */
export const dailyPool: DailyTemplate[] = [...dailyTemplates, ...bankProblems.map(bankTemplate)]
export const dailyById: Record<string, DailyTemplate> = Object.fromEntries(dailyPool.map((t) => [t.id, t]))

/** Problems that arrived later (D1: bank updates, AI problems). Known ids are left as they are. */
export function addToPool(problems: BankProblem[]): number {
  let added = 0
  for (const p of problems) {
    if (dailyById[p.id]) continue
    const t = bankTemplate(p)
    dailyPool.push(t)
    dailyById[t.id] = t
    added++
  }
  return added
}
