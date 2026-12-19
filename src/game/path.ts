import { isPathId, paths } from '../data/paths'
import type { PathHow, PathId, PathInfo } from '../data/paths'
import { emit } from './events'
import { store } from './store'

/**
 * 세 갈래 엔딩: which path the slot in play is on. Systems that play differently on a path ask
 * here (`onPath`) instead of reading the save, so a later path only has to answer these.
 */

/** The path of the slot in play (an unknown value in a save counts as the CTO path). */
export const pathId = (): PathId => (isPathId(store.path?.id) ? store.path.id : 'cto')

export const pathInfo = (): PathInfo => paths[pathId()]

export const onPath = (id: PathId) => pathId() === id

/** Why the slot cannot go onto `to`, or null if it can. */
export function cannotEnter(to: PathId): string | null {
  if (!paths[to].playable) return '아직 열리지 않은 루트예요.'
  if (pathId() === to) return '이미 이 루트예요.'
  if (to === 'black' && store.path.how === 'return') return '본사로 돌아온 슬롯은 다시 자회사로 가지 않아요.'
  if (pathId() !== 'cto') return '이 슬롯은 이미 다른 루트로 갈라졌어요.'
  return null
}

/**
 * Put the slot on another path, for good: from the CTO path only, once. Returns false (and changes
 * nothing) when `cannotEnter` says no.
 */
export function enterPath(to: PathId, how: PathHow): boolean {
  if (cannotEnter(to)) return false
  const from = pathId()
  store.path = { id: to, since: store.career.day, how }
  emit('path.entered', { from, to, how })
  return true
}

/**
 * The one way back (G-9e): a 블랙기업 slot returns to the CTO path, for good. Returns false (and
 * changes nothing) on any other path.
 */
export function returnToCto(): boolean {
  if (pathId() !== 'black') return false
  store.path = { id: 'cto', since: store.career.day, how: 'return' }
  emit('path.entered', { from: 'black', to: 'cto', how: 'return' })
  return true
}

/** "CTO 루트", or "블랙기업 루트 · Day 40부터" once the slot has left the CTO path. */
export function pathLabel(): string {
  const info = pathInfo()
  return info.id === 'cto' ? info.name : `${info.name} · Day ${store.path.since}부터`
}
