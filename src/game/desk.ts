import { reactive } from 'vue'
import { deskItemById, STICKER_MAX, stickerArea, stickerById } from '../data/deskItems'
import type { DeskItem, DeskSlot } from '../data/deskItems'
import { checkAchievements } from './achievements'
import { onBlack, workEnd } from './black'
import { on } from './events'
import { store } from './store'

/**
 * 책상 꾸미기 (STAGE8_PLAN.md 8-5): what is on the player's desk and what it does.
 *
 * - Things come from 다티몰 (`desk-*`, category `desk`) or as 인연 100 gifts (`gift-*`). Getting one
 *   puts it on the desk if its slot is free; 책상 꾸미기 in the office moves things around.
 * - One thing per slot. `left` and `right` are both the desk top, so desk things fit either.
 * - The subsidiary's desk (블랙기업) is narrow: only `left`, `right` and `monitor`, no stickers.
 * - Things only react when clicked. Two small exceptions: the plant (water it every day, seven
 *   days in a row and it blooms: an achievement) and the mood lamp (on, it takes a little off the
 *   wear of working after hours).
 */

export type PlaceSlot = Exclude<DeskSlot, 'sticker'>
const ALL_SLOTS: PlaceSlot[] = ['left', 'right', 'monitor', 'wall', 'shelf']
const BLACK_SLOTS: PlaceSlot[] = ['left', 'right', 'monitor']

/** Days of watering in a row before the plant blooms. */
export const BLOOM_DAYS = 7
/** The mood lamp, on: this share of the after-hours wear is taken away (2× becomes 1.9×, about 1 point less over three hours). */
export const MOOD_LAMP_CUT = 0.05

const desk = () => store.desk

/** The slots this desk has. */
export const deskSlots = (): PlaceSlot[] => (onBlack() ? BLACK_SLOTS : ALL_SLOTS)
export const stickersAllowed = () => !onBlack()

export const ownsDesk = (id: string) => desk().owned.includes(id)

/** Can `item` go in `slot`? (Its own slot, or the other side of the desk top.) */
export function fits(item: DeskItem, slot: PlaceSlot): boolean {
  if (item.slot === slot) return true
  const top = (s: string) => s === 'left' || s === 'right'
  return top(item.slot) && top(slot)
}

/** The slot `id` is in, if it is placed. */
export function slotOf(id: string): PlaceSlot | null {
  for (const s of ALL_SLOTS) if (desk().placed[s] === id) return s
  return null
}

/** Put a thing in a slot (it leaves the slot it was in; what was in the slot goes back in the drawer). */
export function placeDesk(id: string, slot: PlaceSlot): string | null {
  const item = deskItemById[id]
  if (!item) return '없는 물건이에요.'
  if (!ownsDesk(id)) return '아직 없는 물건이에요.'
  if (item.slot === 'color' || item.slot === 'sticker') return '놓는 물건이 아니에요.'
  if (!deskSlots().includes(slot)) return '이 책상에는 그 자리가 없어요.'
  if (!fits(item, slot)) return '거기에는 안 맞아요.'
  const from = slotOf(id)
  if (from) delete desk().placed[from]
  desk().placed[slot] = id
  return null
}

/** Clear a slot (the thing goes back in the drawer, still owned). */
export function clearSlot(slot: PlaceSlot) {
  delete desk().placed[slot]
}

/** The first free slot the thing fits, or its own slot if all are taken (null: none on this desk). */
export function slotFor(item: DeskItem): PlaceSlot | null {
  const fitting = deskSlots().filter((s) => fits(item, s))
  if (!fitting.length) return null
  const own = fitting.find((s) => s === item.slot)
  const free = [own, ...fitting].find((s) => s && !desk().placed[s])
  return free ?? own ?? fitting[0]!
}

/** Desk top color: a color item owned, or null for the plain black desk. */
export function setDeskColor(id: string | null): string | null {
  if (id === null) {
    desk().color = null
    return null
  }
  const item = deskItemById[id]
  if (!item || item.slot !== 'color') return '색이 아니에요.'
  if (!ownsDesk(id)) return '아직 없는 색이에요.'
  desk().color = id
  return null
}

export const deskColor = (): string | null => {
  const id = desk().color
  return id ? (deskItemById[id]?.color ?? null) : null
}

/** A thing comes to the desk (bought or given): owned, and placed if its slot is free. */
export function receiveDesk(id: string) {
  const item = deskItemById[id]
  if (!item) return
  if (!ownsDesk(id)) desk().owned.push(id)
  if (item.slot === 'color') {
    desk().color = id
    return
  }
  if (item.slot === 'sticker') return
  const slot = slotFor(item)
  if (slot && !desk().placed[slot] && !slotOf(id)) desk().placed[slot] = id
}

// ── Stickers ──

/** Sticker designs the player has (the pack gives six, two gifts are one each). */
export function ownedStickers(): string[] {
  return Object.values(stickerById)
    .filter((s) => ownsDesk(s.from))
    .map((s) => s.id)
}

export function addSticker(id: string, x: number, y: number): string | null {
  if (!stickersAllowed()) return '이 책상에는 스티커를 붙일 데가 없어요.'
  if (!ownedStickers().includes(id)) return '없는 스티커예요.'
  if (desk().stickers.length >= STICKER_MAX) return `스티커는 ${STICKER_MAX}장까지예요.`
  const a = stickerArea
  const clamp = (v: number, lo: number, hi: number) => Math.round(Math.min(hi, Math.max(lo, v)))
  desk().stickers.push({ id, x: clamp(x, a.x + 12, a.x + a.w - 12), y: clamp(y, a.y + 12, a.y + a.h - 12) })
  return null
}

export function removeSticker(index = desk().stickers.length - 1) {
  if (index >= 0) desk().stickers.splice(index, 1)
}

// ── What things do when clicked ──

/** Switched off (lamp, fan). Things are on until switched off. */
export const isOn = (id: string) => !desk().off.includes(id)

export function toggleDesk(id: string): boolean {
  const i = desk().off.indexOf(id)
  if (i >= 0) desk().off.splice(i, 1)
  else desk().off.push(id)
  return isOn(id)
}

/** The mood lamp is on the desk and on. */
export const moodLampOn = () => slotOf('desk-mood-lamp') !== null && isOn('desk-mood-lamp')

export const bloomed = (id: string) => desk().bloomed.includes(id)

/** Water a plant: once a day; `BLOOM_DAYS` days in a row and it blooms. */
export function waterPlant(id: string): string {
  const day = store.career.day
  const p = desk().plants[id]
  if (p?.day === day) return '오늘은 이미 물을 줬다. 흙이 촉촉하다.'
  const streak = p && p.day === day - 1 ? p.streak + 1 : 1
  desk().plants[id] = { day, streak }
  if (streak >= BLOOM_DAYS && !bloomed(id)) {
    desk().bloomed.push(id)
    checkAchievements()
    return id === 'gift-jaehyun-monstera'
      ? '물을 줬다. 새 잎이 돋았다! 재현 님한테 사진 보내야지.'
      : '물을 줬다. 꽃이 폈다! 매일 챙긴 보람이 있다.'
  }
  if (bloomed(id)) return '물을 줬다. 오늘도 싱싱하다.'
  return streak === 1 ? '물을 줬다. 매일 주면 언젠가 꽃이 필까?' : `물을 줬다. ${streak}일째 거르지 않았다.`
}

/** The desk clock: how long until the end of the working day. */
export function clockLine(): string {
  const left = workEnd() - store.clock
  const hm = (m: number) => (m >= 60 ? `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}` : `${m}분`)
  if (left > 0) return `퇴근까지 ${hm(left)}. 째깍째깍.`
  if (left === 0) return '딱 퇴근 시간이다!'
  return `퇴근 시간이 ${hm(-left)} 지났다. 시계가 조용히 쳐다본다.`
}

/** The newest 개발 노트 title on the whiteboard, in two short lines. */
export function boardLines(): [string, string] {
  const title = store.notes.items[0]?.title?.trim()
  if (!title) return ['(비어 있음)', '']
  const n = 8
  if (title.length <= n) return [title, '']
  const rest = title.slice(n)
  return [title.slice(0, n), rest.length > n ? `${rest.slice(0, n - 1)}…` : rest]
}

export function boardLine(): string {
  const title = store.notes.items[0]?.title?.trim()
  return title
    ? `화이트보드: 「${title}」. 개발 노트 최신 메모다.`
    : '화이트보드가 비어 있다. 개발 노트에 메모를 쓰면 여기 적어 둬야지.'
}

const turns: Record<string, number> = {}
/** The next of the thing's own lines, in turn. */
export function nextLine(item: DeskItem): string {
  const i = turns[item.id] ?? 0
  turns[item.id] = i + 1
  return item.lines[i % item.lines.length] ?? item.name
}

/**
 * What the office shows while sticking stickers: the design picked in 책상 꾸미기 (null when not
 * sticking). Not saved.
 */
export const deskUi = reactive({ sticking: null as string | null })

export function installDeskRules() {
  on('shop.bought', ({ itemId }) => {
    if (deskItemById[itemId]) receiveDesk(itemId)
  })
}
