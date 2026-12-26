import { dataLessons } from './data'
import { hellLessons } from './hell'
import { pythonLessons } from './python'
import { sqlLessons } from './sql'
import { toolLessons } from './tools'
import type { Lesson } from './types'

export type { Card, Lesson } from './types'

const [where, isNull, leftCount, having, integer] = sqlLessons as [Lesson, Lesson, Lesson, Lesson, Lesson]
const [gitEnv, gitForce, sameFile, cronStar, rmVar] = toolLessons as [Lesson, Lesson, Lesson, Lesson, Lesson]
const [defaultList, exceptPass, injection] = pythonLessons as [Lesson, Lesson, Lesson]

/** In the order he runs into them: tools and SQL mixed. */
export const lessons: Lesson[] = [
  where,
  gitEnv,
  isNull,
  sameFile,
  exceptPass,
  leftCount,
  cronStar,
  having,
  gitForce,
  defaultList,
  integer,
  rmVar,
  injection,
  ...dataLessons,
]
export { hellLessons }
export const lessonById: Record<string, Lesson> = Object.fromEntries([...lessons, ...hellLessons].map((l) => [l.id, l]))
