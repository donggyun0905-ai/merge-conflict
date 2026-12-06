import type { RankId } from './ranks'

/**
 * The stacks the player grows in. Each has a mastery of 0 ~ 100; their sum is the player's
 * 지능 (intelligence). `opens`: the rank from which the stack is part of daily work (daily missions
 * follow it); mastery itself can grow earlier.
 */
export type StackId =
  'linux' | 'git' | 'sql' | 'python' | 'kafka' | 'redis' | 'mongo' | 'duck' | 'security' | 'leadership'

export interface Stack {
  id: StackId
  name: string
  opens: RankId
  /** Words in a mission's skill line that mean this stack. */
  words: RegExp
}

export const stacks: Stack[] = [
  { id: 'linux', name: 'Linux', opens: 'intern', words: /Linux|셸|장애 대응/ },
  { id: 'git', name: 'Git', opens: 'intern', words: /Git/ },
  { id: 'sql', name: 'SQL', opens: 'junior', words: /SQL(?! ·? ?분석)|PostgreSQL/ },
  { id: 'python', name: 'Python', opens: 'mid', words: /Python|LangGraph/ },
  { id: 'kafka', name: 'Kafka', opens: 'senior', words: /Kafka/ },
  { id: 'redis', name: 'Redis', opens: 'senior', words: /Redis/ },
  { id: 'mongo', name: 'MongoDB', opens: 'senior', words: /MongoDB|Mongo/ },
  { id: 'duck', name: '분석 SQL', opens: 'senior', words: /DuckDB|분석 SQL/ },
  { id: 'security', name: '보안', opens: 'mid', words: /보안/ },
  {
    id: 'leadership',
    name: '리더십',
    opens: 'lead',
    words: /리뷰|팀 |팀$|전략|일정|지휘|의사결정|설계|기술 부채|비용|SRE|지표/,
  },
]

export const stackById = Object.fromEntries(stacks.map((s) => [s.id, s])) as Record<StackId, Stack>
export const stackIds = stacks.map((s) => s.id)

/** The reference book each stack is practised with (examples run from the shelf). */
export const bookStack: Record<string, StackId> = {
  linux: 'linux',
  git: 'git',
  sql: 'sql',
  python: 'python',
  redis: 'redis',
  mongo: 'mongo',
  kafka: 'kafka',
  duck: 'duck',
  pipeline: 'duck',
}
