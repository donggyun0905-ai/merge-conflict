import { computed } from 'vue'
import { balance } from '../config/balance'
import { ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { bookStack, stackById, stackIds, stacks } from '../data/stacks'
import type { StackId } from '../data/stacks'
import { missionById } from '../missions'
import type { MissionDef } from '../missions'
import { on } from './events'
import { note, store } from './store'

const M = balance.mastery

/** The stacks a mission works in, main one first. Lead and CTO work always trains leadership. */
export function missionStacks(def: Pick<MissionDef, 'skill' | 'rank'>): StackId[] {
  const parts = def.skill.split('·').map((s) => s.trim())
  const out: StackId[] = []
  for (const part of parts) for (const s of stacks) if (s.words.test(part) && !out.includes(s.id)) out.push(s.id)
  if (/리드|CTO/.test(def.rank) && !out.includes('leadership')) out.push('leadership')
  return out
}

/** The rank a mission belongs to, from its label ("인턴 → 주니어" counts as 인턴). */
export function missionRank(def: Pick<MissionDef, 'rank'>): RankId {
  const first = def.rank.split('→')[0]!.trim()
  return ranks.find((r) => r.name === first)?.id ?? 'intern'
}

/** Add points to one stack, kept within 0 ~ 100. Returns what was really added. */
export function addMastery(stack: StackId, points: number): number {
  const before = store.mastery.level[stack] ?? 0
  const after = Math.min(100, before + points)
  store.mastery.level[stack] = after
  return after - before
}

/** What finishing `def` gives each of its stacks (and counts it as done once more). */
export function gainForMission(def: Pick<MissionDef, 'skill' | 'rank'>): Partial<Record<StackId, number>> {
  const rank = missionRank(def)
  const base = M.missionPoints[rank] ?? 6
  const gained: Partial<Record<StackId, number>> = {}
  for (const [i, stack] of missionStacks(def).entries()) {
    const key = `${stack}:${rank}`
    const seen = store.mastery.repeats[key] ?? 0
    store.mastery.repeats[key] = seen + 1
    const share = Math.max(M.repeatFloor, M.repeatFactor ** seen)
    const got = addMastery(stack, (i === 0 ? base : base / 2) * share)
    if (got > 0) gained[stack] = got
  }
  return gained
}

/** A reference example was run: a little practice, a few times a day. */
export function gainForReference(book: string): number {
  const stack = bookStack[book]
  if (!stack) return 0
  const today = store.career.day
  if (store.mastery.reference.day !== today) store.mastery.reference = { day: today, runs: 0 }
  if (store.mastery.reference.runs >= M.referencePerDay) return 0
  store.mastery.reference.runs++
  return addMastery(stack, M.referencePoints)
}

/** 지능: every stack's mastery added up (0 ~ 1000), shown on the status bar. */
export function intelligenceOf(level: Record<string, number>): number {
  return Math.round(stackIds.reduce((sum, id) => sum + (level[id] ?? 0), 0))
}
export const intelligence = computed(() => intelligenceOf(store.mastery.level))

export const masteryOf = (stack: StackId) => Math.round(store.mastery.level[stack] ?? 0)

/** "Kafka +9 · Python +4", the way gains are told to the player. */
export function describeGain(gained: Partial<Record<StackId, number>>): string {
  return Object.entries(gained)
    .map(([id, v]) => `${stackById[id as StackId].name} +${Math.max(1, Math.round(v!))}`)
    .join(' · ')
}

/** Saves from before mastery: count the missions already finished, oldest first. */
export function seedMastery() {
  if (store.mastery.seeded) return
  store.mastery.seeded = true
  const done = Object.entries(store.records)
    .filter(([id]) => missionById[id])
    .sort((a, b) => a[1].doneAt.localeCompare(b[1].doneAt, undefined, { numeric: true }))
  for (const [id] of done) gainForMission(missionById[id]!)
}

export function installMasteryRules() {
  on('mission.completed', ({ missionId }) => {
    const def = missionById[missionId]
    if (!def) return
    seedMastery()
    const gained = gainForMission(def)
    if (Object.keys(gained).length) note('angel', `숙련도 ${describeGain(gained)}`)
  })
}
