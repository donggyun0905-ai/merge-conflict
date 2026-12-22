import type { StackId } from '../stacks'
import type { StaffId } from '../staff'
import type { Workspace } from '../../terminal/workspace'
import { HOME } from '../../terminal/fs'

/**
 * Daily missions (오늘의 문제): small five-minute problems made fresh each morning from a
 * template and a seed. Each template lays out its files (and data in Git, SQL, Redis …) under
 * ~/daily/<dir>, and judges the result, not the commands typed.
 */
export const DAILY_DIR = `${HOME}/daily`

/** Where one template's problem lives today. */
export interface DailyCtx {
  ws: Workspace
  /** Absolute folder: ~/daily/<dir>. */
  dir: string
  /** The Mongo database the problem's data lives in (default: daily). */
  mongoDb?: string
}

/** One way to solve it, used by the tests (and the hint): a terminal line, SQL, or an editor change. */
export type DailyStep = { sh: string } | { sql: string } | { edit: { file: string; find: string; replace: string } }

export interface DailyProblem {
  /** What to do, in a sentence or two (portal card and the morning message). */
  text: string
  /** A nudge towards the commands, without the whole answer. */
  hint: string
  /** Files to write, relative to the problem's folder. */
  files?: Record<string, string>
  /** Anything beyond plain files: a Git repository, tables, keys, topics. */
  setup?(c: DailyCtx): Promise<void>
  /** The result is right. */
  check(c: DailyCtx): Promise<boolean>
  /** A solution, run from the problem's folder (tests prove every seed can be solved). */
  solve: DailyStep[] | ((c: DailyCtx) => Promise<DailyStep[]>)
}

export interface DailyTemplate {
  id: string
  stack: StackId
  /** 1 easy · 2 normal · 3 hard; picked to match the stack's mastery. */
  level: 1 | 2 | 3
  title: string
  /** Folder name under ~/daily. */
  dir: string
  make(rnd: Rand): DailyProblem
  /** A fixed problem from the problem bank (given once, not again while others are left). */
  bank?: boolean
  /** The wiki chapter that teaches it. */
  chapter?: string
}

/** The coworker who sends each stack's problem in the morning. */
export const stackMentor: Partial<Record<StackId, StaffId>> = {
  linux: 'taesik',
  git: 'yuna',
  sql: 'sungho',
  python: 'haneul',
  kafka: 'jiyoon',
  duck: 'jiyoon',
  redis: 'jaehyun',
  mongo: 'jaehyun',
}

import { Rand, hashSeed } from './rand'

export { Rand, hashSeed }

export const ANSWER = 'answer.txt'

/** The answer written to answer.txt: the whole text, or its last line (a header above is fine). */
export async function answerIs(c: DailyCtx, expected: string | number, file = ANSWER): Promise<boolean> {
  const text = await c.ws.disk.readText(`${c.dir}/${file}`).catch(() => null)
  if (text === null) return false
  const want = String(expected).trim()
  const lines = text
    .split('\n')
    .map((l) => l.trim().replace(/^"(.*)"$/, '$1'))
    .filter(Boolean)
  if (!lines.length || lines.length > 2) return false
  return lines.at(-1) === want || lines.at(-1)?.split(/\s+/).at(-1) === want
}

export const readOr = (c: DailyCtx, path: string) => c.ws.disk.readText(`${c.dir}/${path}`).catch(() => null)
export const exists = (c: DailyCtx, path: string) => c.ws.disk.exists(`${c.dir}/${path}`)
