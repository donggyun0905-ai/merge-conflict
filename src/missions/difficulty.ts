import { reactive, watch } from 'vue'
import type { MissionDef } from './types'

/**
 * 난이도 (2026-12-24 사용자 결정): how much the game tells the player. `normal` gives hints in parts, fewer
 * the higher the rank (hintTiers.ts), and says what is wrong rather than what to do from 시니어 on.
 * `easy` (매우 쉬움) spells everything out. The work and its checks are the same. Kept on this device,
 * like the sound settings, and can be changed any time.
 */
export type Difficulty = 'normal' | 'easy'

const KEY = 'merge-conflict:difficulty'

function kept(): Difficulty {
  try {
    return localStorage.getItem(KEY) === 'easy' ? 'easy' : 'normal'
  } catch {
    return 'normal'
  }
}

export const difficulty = reactive({ now: kept() })

watch(
  () => difficulty.now,
  (now) => {
    try {
      localStorage.setItem(KEY, now)
    } catch {
      // Not kept: this visit only.
    }
  },
)

/**
 * A text written for both: `⟦다 알려 주는 말¦증상만⟧` reads as its first half when everything is spelled out
 * and as its second otherwise; without `¦` the part is just left out.
 */
export const worded = (text: string, how: Difficulty = difficulty.now): string =>
  text.includes('⟦')
    ? text
        .replace(/⟦([^¦⟧]*)(?:¦([^⟧]*))?⟧/g, (_, easy: string, normal = '') => (how === 'easy' ? easy : normal))
        .replace(/ {2,}/g, ' ')
        .trim()
    : text

/** Makes a mission's title, summary and step labels read as the difficulty in play (its walkthrough: in full). */
export function graded(def: MissionDef): MissionDef {
  const live = <T extends object>(on: T, key: keyof T & string) => {
    const raw = on[key]
    if (typeof raw === 'string' && raw.includes('⟦'))
      Object.defineProperty(on, key, { enumerable: true, configurable: true, get: () => worded(raw) })
  }
  for (const part of def.solution) if (part.title.includes('⟦')) part.title = worded(part.title, 'easy')
  live(def, 'summary')
  for (const step of def.steps) {
    live(step, 'label')
    // The hint is told in full or in parts (hintTiers.ts); its second half is for the part that says how.
    if (step.hint.includes('⟦')) {
      step.how = worded(step.hint, 'normal')
      step.hint = worded(step.hint, 'easy')
    }
  }
  if (def.fork) live(def.fork.test, 'label')
  return def
}
