import type { StackId } from '../data/stacks'
import type { AccidentKind, Weight } from '../data/accidents'
import type { BossId } from '../data/messages'
import type { PathHow, PathId } from '../data/paths'

/**
 * Everything that happens in the game, as typed events.
 * Systems (story, archive, salary, incidents …) listen here instead of calling each other.
 */
export interface GameEvents {
  'day.started': { day: number }
  /** The player left the office (the evening at home begins). */
  'day.ended': { day: number; unfinished: string | null }
  /** The player went to bed at `bedtime` (in-game minutes; the next day starts right after). */
  'night.slept': { day: number; bedtime: number }
  'home.activity': { activityId: string }
  'mission.assigned': { missionId: string }
  'mission.step': { missionId: string; stepId: string }
  'mission.completed': { missionId: string }
  /** A try at work that did not move the step (game/help.ts). */
  'mission.tried': { missionId: string }
  /** 한결 gave a hint for a step of this mission (the first time for that step). */
  'mission.hinted': { missionId: string }
  /** 한결 explained why a step is not done yet (a step's `stuck`, game/naming.ts). */
  'mission.stuck': { missionId: string }
  /** 마도진 spelled out the solution. */
  'mission.revealed': { missionId: string }
  /** A daily mission (오늘의 문제) was solved. */
  'daily.solved': { templateId: string; stack: StackId }
  /** A daily mission was still unsolved the next morning. */
  'daily.missed': { templateId: string }
  /** A hard mission (하드 업무) was cleared. */
  'hard.cleared': { id: string }
  /** A company reached 51% and is the player's (game/companies.ts, 8-11). */
  'company.acquired': { id: string }
  /** Something was bought at the welfare mall (game/shop.ts). */
  'shop.bought': { itemId: string }
  /** The player moved house (game/house.ts, 8-7). */
  'house.moved': { from: string; to: string }
  'push.rejected': { branch: string }
  /** Something broke at work because of the player (game/accidents.ts); `count`: times this kind happened. */
  'accident.happened': { kind: AccidentKind; target: string; weight: Weight; count: number }
  'reply.sent': { room: BossId; promptId: string; index: number }
  /** An achievement was earned (data/achievements.ts). */
  'achievement.unlocked': { id: string }
  /** A merge stopped on a conflict in the work PC's terminal. */
  'git.conflict': Record<string, never>
  /** A boss's affinity changed by `delta` (after keeping it within 0 ~ 100 it may have moved less). */
  'affinity.changed': { boss: BossId; delta: number; before?: number }
  /** A colleague's 동료 호감도 moved from `before` to `after`. */
  'bond.changed': { id: string; before: number; after: number }
  /** One in-game minute passed (the clock runs while the game is open). */
  'clock.tick': { minute: number }
  'visit.started': { visitId: string }
  'visit.ended': { visitId: string; choice: number }
  'incident.started': { incidentId: string }
  'incident.resolved': { incidentId: string }
  'incident.failed': { incidentId: string; missionId?: string }
  /** 사건 수첩 (game/side.ts): a clue found, a wrong cause named, the case closed. */
  'side.clue': { id: string; title: string }
  'side.wrong': { id: string }
  'side.closed': { id: string; title: string }
  /** 인턴 가르치기 (game/teach.ts): a lesson over, and the intern grown a step. */
  'teach.done': { id: string; title: string; score: number }
  'teach.wrong': Record<string, never>
  'teach.grown': { level: number }
  /** 골든 타임 (game/golden.ts): offered, one problem solved, over. */
  'golden.offered': { id: string }
  'golden.solved': { problemId: string; streak: number }
  'golden.wrong': Record<string, never>
  'golden.finished': { id: string; grade: string }
  'review.finished': { grade: string; raise: number }
  'promotion.started': { to: string }
  'career.promoted': { from: string; to: string }
  'contest.finished': { day: number; score: number; rank: number }
  'capstone.finished': { round: number; rank: number; prize: number }
  'textbook.learned': { chapterId: string }
  /** The slot left the CTO path for another one, for good (game/path.ts). */
  'path.entered': { from: PathId; to: PathId; how: PathHow }
  /** Money came in (positive) or went out (negative). */
  'money.changed': { amount: number; label: string }
}

export type GameEvent = keyof GameEvents
type Handler<K extends GameEvent> = (payload: GameEvents[K]) => void

const handlers: { [K in GameEvent]?: Handler<K>[] } = {}

/** Listen for an event; returns a function that stops listening. */
export function on<K extends GameEvent>(type: K, handler: Handler<K>): () => void {
  const list = (handlers[type] ??= []) as Handler<K>[]
  list.push(handler)
  return () => list.splice(list.indexOf(handler), 1)
}

/** Tell every listener, in the order they subscribed. */
export function emit<K extends GameEvent>(type: K, payload: GameEvents[K]) {
  for (const handler of [...((handlers[type] ?? []) as Handler<K>[])]) handler(payload)
}
