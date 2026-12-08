import { rankById } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { defaultLook, validLook } from '../data/looks'
import type { Look } from '../data/looks'
import type { SlotSummary } from './slots'
import { isPathId, paths } from '../data/paths'

/**
 * What the title screen writes about a save slot. Kept apart from the screen so it can be tested
 * without starting the game.
 */

/** "방금 전", "12분 전", "3시간 전", "어제", "5일 전", then the date. */
export function sinceText(savedAt: number, now = Date.now()): string {
  const min = Math.floor((now - savedAt) / 60_000)
  if (min < 1) return '방금 전'
  if (min < 60) return `${min}분 전`
  const hours = Math.floor(min / 60)
  if (hours < 24) return `${hours}시간 전`
  const days = Math.floor(hours / 24)
  if (days === 1) return '어제'
  if (days < 30) return `${days}일 전`
  const d = new Date(savedAt)
  return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`
}

const isRank = (rank: string | null): rank is RankId => !!rank && rank in rankById

/** "주니어 · Day 37" */
export function careerText(s: SlotSummary): string {
  const rank = isRank(s.rank) ? rankById[s.rank].name : '인턴'
  return `${rank} · Day ${s.day ?? 1}`
}

/** "CTO 루트": the path a slot is on (older saves: the CTO path). */
export const slotPath = (s: SlotSummary) => paths[isPathId(s.path) ? s.path : 'cto'].name

/** The face on a slot card, with only the clothes that rank has opened. */
export function slotLook(s: SlotSummary): Look {
  return validLook(s.look ?? defaultLook, isRank(s.rank) ? s.rank : 'intern', s.hard ?? 0, s.bought ?? [])
}

/** The name shown on a card; older saves made before names were asked have none. */
export const slotName = (s: SlotSummary) => s.name ?? '이름 없는 개발자'
