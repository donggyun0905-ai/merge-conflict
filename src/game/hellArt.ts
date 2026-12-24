import { cast } from '../data/blackCast'
import type { Mood } from '../data/looks'
import type { StaffId } from '../data/staff'

/**
 * 지옥회사 사람들의 그림 (docs/HELL_PLAN.md): a round face (`face-<id>.webp`) and a standing picture per
 * mood (`<id>-<mood>.webp`) for each role. Only the hell company's people have them; everywhere else
 * these return undefined and the drawn faces and figures show.
 */
const files = import.meta.glob<string>('../assets/hell/*.webp', { eager: true, query: '?url', import: 'default' })
const urls: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.webp'.length), url]),
)

export const hellFace = (id: string): string | undefined => (cast.black ? urls[`face-${id as StaffId}`] : undefined)

/** Three moods are drawn; a sigh or a surprise shows the usual face. */
export const hellSprite = (id: string, mood: Mood = 'neutral'): string | undefined =>
  cast.black ? (urls[`${id}-${mood}`] ?? urls[`${id}-neutral`]) : undefined

/** A boss's standing picture, wherever the fight is (a rematch may be in the title screen's gallery). */
export const bossSprite = (id: StaffId, mood: Mood): string | undefined => urls[`${id}-${mood}`]

/** The small standing picture for the office floor. */
export const hellMiniUrl = (id: string): string | undefined => (cast.black ? urls[`mini-${id}`] : undefined)
