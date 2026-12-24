import { computed, reactive } from 'vue'
import { balance } from '../config/balance'
import { bossByMission } from '../data/bosses'
import type { BossDef } from '../data/bosses'
import type { Workspace } from '../terminal/workspace'
import { fightNow, newBossScene, trapSprung } from './boss'

/**
 * 보스 재도전: a boss's work replayed on the practice PC as the fight it was: his orders, traps and 정신력
 * (game/boss.ts), without anything at stake. A lost one can be fought again at once. game/practice.ts runs it.
 */
export const rematch = reactive({
  boss: null as BossDef | null,
  mind: 0,
  traps: [] as string[],
  lost: false,
  /** The steps done, kept by the practice run. */
  done: [] as boolean[],
})
export const rematchScene = newBossScene()

export const rematchFight = computed(() =>
  rematch.boss ? fightNow(rematch.boss, rematch.done, rematch.mind, rematch.traps, rematch.lost) : null,
)

export function beginRematch(missionId: string) {
  const boss = bossByMission[missionId]
  if (!boss) return
  Object.assign(rematch, { boss, mind: balance.boss.mind, traps: [], lost: false, done: [] })
  Object.assign(rematchScene, { kind: 'intro', boss, trap: null })
}

export function endRematch() {
  rematch.boss = null
  rematchScene.kind = null
}

/** Did the player just do what the boss said? True when a trap sprang (it may have ended the fight). */
export async function springRematch(ws: Workspace): Promise<boolean> {
  const boss = rematch.boss
  const trap = boss && (await trapSprung(ws, boss))
  // Left in the meantime.
  if (!trap || rematch.boss !== boss) return false
  rematch.traps.push(trap.id)
  rematch.mind -= 1
  rematch.lost = rematch.mind <= 0
  rematchScene.hurts++
  Object.assign(rematchScene, { kind: 'trap', trap })
  return true
}

export function rematchHit(done: boolean[]) {
  if (!rematch.boss) return
  rematch.done = done
  rematchScene.hits++
}

/** Every step is done. */
export function rematchWon() {
  if (rematch.boss) rematchScene.kind = 'win'
}

export function closeRematchScene() {
  rematchScene.kind = rematchScene.kind === 'trap' && rematch.lost ? 'lose' : null
}
