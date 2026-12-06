import { dataTemplates } from './data'
import { gitTemplates } from './git'
import { linuxTemplates } from './linux'
import { pythonTemplates } from './python'
import { sqlTemplates } from './sql'
import type { DailyTemplate } from './types'

export * from './types'

/** Every daily-mission template; the day's problems are picked from those of open stacks. */
export const dailyTemplates: DailyTemplate[] = [
  ...linuxTemplates,
  ...gitTemplates,
  ...sqlTemplates,
  ...pythonTemplates,
  ...dataTemplates,
]

export const dailyById = Object.fromEntries(dailyTemplates.map((t) => [t.id, t])) as Record<string, DailyTemplate>
