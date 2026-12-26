import { missionById } from '../missions'
import { effort } from '../missions/effort'
import type { MissionDef } from '../missions/types'
import type { RankId } from '../data/ranks'
import { color, println } from '../terminal/io'
import type { TermIO } from '../terminal/io'
import { playLog } from './playtest'
import type { StepLog } from './playtest'
import { store } from './store'

/**
 * 막힌 곳: where the player slowed down, from the 플레이 기록 (playtest.ts). Only the first time a step
 * was met counts: the second time round it is quick because it is known, which says nothing about how
 * hard it is. A step is measured against its own size and against this player's usual pace, so neither
 * a long task nor a careful player looks stuck. The 막힌 곳 app and the `stuck` command read the same.
 */

/** From here on a step (or a whole piece of work) took unusually long for its size. */
export const SLOW = 2.5
/** Shorter than this is never "long", whatever its size. */
const LEAST_MS = 3 * 60_000
/** Fewer finished steps than this say nothing about the usual pace. */
export const ENOUGH = 8

/** How much one step asks for: its part of the mission's own walkthrough when they line up. */
export function stepSize(m: MissionDef, index: number): number {
  if (m.solution.length !== m.steps.length || !m.solution[index]) return effort(m) / Math.max(1, m.steps.length)
  return effort({ ...m, steps: [m.steps[index]!], solution: [m.solution[index]!] })
}

const median = (xs: number[]) => {
  const a = [...xs].sort((x, y) => x - y)
  const mid = Math.floor(a.length / 2)
  return a.length % 2 ? a[mid]! : (a[mid - 1]! + a[mid]!) / 2
}

export interface FirstTry extends StepLog {
  def: MissionDef
  size: number
}

/** The first record of each step still in the game, in the order they were met. */
export function firstTries(log: readonly StepLog[]): FirstTry[] {
  const seen = new Set<string>()
  const out: FirstTry[] = []
  for (const s of log) {
    const key = `${s.mission}#${s.step}`
    if (seen.has(key)) continue
    seen.add(key)
    const def = missionById[s.mission]
    // A variant's own steps (블랙 인수인계 …) are not in the definition: sized as an average one.
    if (!def) continue
    const index = def.steps.findIndex((x) => x.id === s.step)
    out.push({ ...s, def, size: index < 0 ? effort(def) / Math.max(1, def.steps.length) : stepSize(def, index) })
  }
  return out
}

export interface Spot {
  missionId: string
  mission: string
  label: string
  rank: RankId | string
  ms: number
  /** What it would take at this player's usual pace. */
  usual: number
  /** ms / usual. */
  ratio: number
  hints: number
  fails: number
  stuck: number
  done: boolean
  /** Why it is here, in words. */
  why: string[]
}
export interface Piece {
  id: string
  title: string
  rank: string
  ms: number
  usual: number
  ratio: number
  spots: number
}

export const minutes = (ms: number) => (ms < 60_000 ? `${Math.round(ms / 1000)}초` : `${Math.round(ms / 60_000)}분`)

/** The stuck places (worst first) and the work in the order it was met; null while there is too little to tell. */
export function stuckSpots(log: readonly StepLog[]): { spots: Spot[]; pieces: Piece[]; again: number } | null {
  const tries = firstTries(log)
  const done = tries.filter((s) => s.done && s.ms > 0)
  if (done.length < ENOUGH) return null
  const pace = median(done.map((s) => s.ms / s.size))
  const spots: Spot[] = []
  const pieces = new Map<string, Piece>()
  for (const s of tries) {
    const usual = s.size * pace
    const ratio = usual ? s.ms / usual : 0
    const why: string[] = []
    if (ratio >= SLOW && s.ms >= LEAST_MS) why.push(`평소라면 ${minutes(usual)}쯤`)
    if (s.hints >= 2) why.push(`힌트 ${s.hints}번`)
    if (s.fails >= 5) why.push(`틀린 시도 ${s.fails}번`)
    if (s.stuck >= 2) why.push(`막힘 안내 ${s.stuck}번`)
    const p = pieces.get(s.mission) ?? {
      id: s.mission,
      title: s.def.title,
      rank: s.def.rank,
      ms: 0,
      usual: 0,
      ratio: 0,
      spots: 0,
    }
    // Work only opened and left says nothing yet.
    if (s.done || why.length) {
      p.ms += s.ms
      p.usual += usual
      p.ratio = p.usual ? p.ms / p.usual : 0
      if (why.length) p.spots++
      pieces.set(s.mission, p)
    }
    if (why.length)
      spots.push({
        missionId: s.mission,
        mission: s.def.title,
        label: s.label,
        rank: s.def.rank,
        ms: s.ms,
        usual,
        ratio,
        hints: s.hints,
        fails: s.fails,
        stuck: s.stuck,
        done: s.done,
        why,
      })
  }
  const weight = (s: Spot) => Math.min(s.ratio, 10) + s.hints * 0.7 + s.stuck + s.fails * 0.2
  spots.sort((a, b) => weight(b) - weight(a))
  return { spots, pieces: [...pieces.values()], again: log.length - tries.length }
}

/** How the short events went in this save: done well out of all that came. */
export function eventResults(): { name: string; good: number; all: number; word: string }[] {
  const { golden, hellRush, trials, side } = store
  const judged = Object.values(trials.seen)
  return [
    { name: '골든 타임', good: golden.cleared, all: golden.count, word: '모두 풂' },
    { name: '지옥의 2분', good: hellRush.cleared, all: hellRush.count, word: '모두 풂' },
    { name: '염라현의 재판', good: judged.filter((x) => x.right).length, all: judged.length, word: '옳은 판결' },
    {
      name: '사건 수첩',
      good: side.closed.filter((x) => x.clean).length,
      all: side.closed.length,
      word: '한 번에 맞힘',
    },
  ].filter((e) => e.all)
}

/** `stuck` in the work terminal. */
export function runStuck(args: string[], io: TermIO): boolean {
  if (args[0] && args[0] !== 'all') {
    println(io, '사용법: stuck [all]\n  stuck        가장 오래 막힌 곳 5개\n  stuck all    모두')
    return ['help', '-h', '--help'].includes(args[0])
  }
  const found = stuckSpots(playLog.steps)
  if (!found) println(io, `아직 기록이 적어요. 업무 단계를 ${ENOUGH}개 넘게 끝내면 알려 드려요.`)
  else if (!found.spots.length) println(io, '유난히 막힌 곳이 없어요.')
  else
    found.spots.slice(0, args[0] ? undefined : 5).forEach((s, i) => {
      println(io, `${i + 1}. ${color.bold(s.label)}`)
      println(io, `   ${s.mission} · ${minutes(s.ms)} 걸림 (${s.why.join(', ')})`)
    })
  return true
}
