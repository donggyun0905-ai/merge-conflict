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

/** A small seeded random source (mulberry32): the same seed always makes the same problem. */
export class Rand {
  private s: number
  constructor(seed: number) {
    this.s = seed >>> 0 || 1
  }
  next(): number {
    this.s = (this.s + 0x6d2b79f5) >>> 0
    let t = this.s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  /** Whole number from `lo` to `hi`, both included. */
  int(lo: number, hi: number): number {
    return lo + Math.floor(this.next() * (hi - lo + 1))
  }
  pick<T>(xs: readonly T[]): T {
    return xs[Math.floor(this.next() * xs.length)]!
  }
  shuffle<T>(xs: readonly T[]): T[] {
    const out = [...xs]
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(this.next() * (i + 1))
      ;[out[i], out[j]] = [out[j]!, out[i]!]
    }
    return out
  }
  /** `n` different items. */
  sample<T>(xs: readonly T[], n: number): T[] {
    return this.shuffle(xs).slice(0, n)
  }
}

/** A string to a 32-bit seed (FNV-1a). */
export function hashSeed(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

export const ANSWER = 'answer.txt'

/** The answer written to answer.txt: the whole text, or its last line (a header above is fine). */
export async function answerIs(c: DailyCtx, expected: string | number): Promise<boolean> {
  const text = await c.ws.disk.readText(`${c.dir}/${ANSWER}`).catch(() => null)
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
