/**
 * 판마다 다른 답: the same job written out for each of the four deals (missions/black/deal.ts). The first
 * is written in full, and the others only where they differ from it.
 */
import { DEALS, deal } from '../missions/black/deal'
import type { MissionDef } from '../missions'
import type { MissionStep, SolutionStep } from '../missions/types'

export interface Told {
  summary: string
  names: string[]
  steps: { label: string; hint: string; gui?: string }[]
  solution: SolutionStep[]
}

/** Runs `read` with a deal in play, and puts back the one that was. */
export function inDeal<T>(n: number, read: () => T): T {
  const was = deal.now
  deal.now = n
  try {
    return read()
  } finally {
    deal.now = was
  }
}

export interface Difference {
  /** 0 for the first. */
  deal: number
  /** An earlier deal that is just the same. */
  same?: number
  /** Sentences of the job that read differently: how the player tells which one is theirs. */
  sentences: string[]
  /** By their number (from 0). */
  labels: [number, string][]
  hints: [number, string][]
  solution: [number, SolutionStep][]
}

const sentencesOf = (s: string) =>
  s
    .split(/(?<=[.?!])\s+|\n/)
    .map((x) => x.trim())
    .filter(Boolean)

/** The items of `now` that are not the same in `first`. */
const changed = <T>(first: T[], now: T[]): [number, T][] =>
  now.flatMap((x, i): [number, T][] => (JSON.stringify(x) === JSON.stringify(first[i]) ? [] : [[i, x]]))

export function toldOf(m: MissionDef, read: (m: MissionDef) => { steps: MissionStep[]; solution: SolutionStep[] }) {
  const all: Told[] = []
  for (let n = 0; n < DEALS; n++)
    all.push(
      inDeal(n, () => {
        const { steps, solution } = read(m)
        return {
          summary: m.summary,
          names: [...(m.names ?? [])],
          steps: steps.map((s) => ({ label: s.label, hint: s.hint, gui: s.gui })),
          solution: solution.map((s) => ({ ...s })),
        }
      }),
    )
  return all
}

/** What the later deals change; empty for a job that is always the same. */
export function differences(all: Told[]): Difference[] {
  const key = all.map((t) => JSON.stringify(t))
  if (new Set(key).size === 1) return []
  const first = all[0]!
  return all.slice(1).map((t, i): Difference => {
    const n = i + 1
    const same = key.indexOf(key[n]!)
    const usual = new Set(sentencesOf(first.summary))
    return {
      deal: n,
      ...(same < n ? { same } : {}),
      sentences: sentencesOf(t.summary).filter((s) => !usual.has(s)),
      labels: changed(
        first.steps.map((s) => s.label),
        t.steps.map((s) => s.label),
      ),
      hints: changed(
        first.steps.map((s) => s.hint),
        t.steps.map((s) => s.hint),
      ),
      solution: changed(first.solution, t.solution),
    }
  })
}
