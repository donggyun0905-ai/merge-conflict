import { balance } from '../config/balance'
import { isCoworker } from '../data/bond'
import type { CoworkerId } from '../data/bond'
import { dailyPools, encodeArg, homeMonologues, menuIds } from '../data/cutscenes/daily'
import type { DailyArg, DailyPool, MenuId } from '../data/cutscenes/daily'
import { floorPeople, otherFloorPeople } from '../data/officeLife'
import { onBlack, workEnd } from './black'
import { addCasualBond, breaksToday } from './bond'
import { adjustCondition, buyCoffee } from './condition'
import { cutCtx, pickVariant, rememberVariant, shortScenes, takeVariant } from './cutscene'
import { onFounder } from './founder'
import { floorContext, randomFrom, whereIs } from './officeLife'
import { sceneSeen } from './scene'
import { store } from './store'
import { spend } from './wallet'

/**
 * 점심 · 카페 · 탕비실 (STAGE8_PLAN.md 8-3): what they cost and give, who comes along, and the short
 * scene each queues (data/cutscenes/daily.ts). 호감도 from all of them, and from small talk, is
 * capped together for the day (`addCasualBond`, 학습 원칙 1-1).
 */

/** What the office screen shows after a break. */
export interface BreakResult {
  ok: boolean
  text: string
}

const fail = (text: string): BreakResult => ({ ok: false, text })

/** Colleagues and the floor are only at the head office (the subsidiary and the founder eat alone). */
export const atHeadOffice = () => !onBlack() && !onFounder()

/** A number in [0, 1) for the day (mulberry32: evenly spread over day after day, unlike a plain hash). */
const roll = (seed: string) => randomFrom(seed)()

const passTime = (minutes: number) => {
  store.clock = Math.min(balance.lastMinute, store.clock + minutes)
}

/**
 * Queue a scene from `pool` for what happened (who, what). False when the pool already played
 * today or nothing fits: then the caller shows only the numbers.
 */
export function queueDaily(pool: DailyPool, arg: Omit<DailyArg, 'short'> = {}): boolean {
  const list = dailyPools[pool]
  const c = cutCtx({ with: arg.with, also: arg.also, menu: arg.menu })
  const v = pickVariant(pool, list, c)
  if (!v) return false
  rememberVariant(pool, v.id, list.length, c.day)
  const short = !!v.short && shortScenes() && sceneSeen(v.id)
  store.discipline.queue.push({ type: 'cut', id: v.id, arg: encodeArg({ ...arg, short }) })
  return true
}

const bondText = (gained: number) => (gained > 0 ? ` · 호감도 +${gained}` : '')

/** The development floor's colleagues (not the team lead: 한결 keeps her own affinity). */
const coworkersOnFloor = (): CoworkerId[] => (floorPeople as readonly string[]).filter(isCoworker)

// ── 점심 ──

/** The lunch button shows: lunch hour on a work day, not eaten yet. */
export function lunchOpen(): boolean {
  const l = balance.lunch
  return !store.calendar.weekend && store.clock >= l.from && store.clock < l.to && !breaksToday().lunch
}

/** Colleagues at their desks right now who could come along (head office only). */
export function lunchCompany(): CoworkerId[] {
  if (!atHeadOffice()) return []
  const ctx = floorContext()
  return coworkersOnFloor().filter((id) => whereIs(id, store.career.day, store.clock, ctx).state === 'seat')
}

/** Go to lunch: pay, rest, and the first one who came gets the day's casual 호감도 (if still free). */
export function goLunch(menu: MenuId, company: CoworkerId[] = []): BreakResult {
  if (!lunchOpen()) return fail('지금은 점심시간이 아니에요.')
  const m = balance.lunch.menus[menu]
  if (!m || !menuIds.includes(menu)) return fail('없는 메뉴예요.')
  const here = lunchCompany()
  const people = [...new Set(company)].filter((id) => here.includes(id)).slice(0, balance.lunch.maxCompany)
  if (!spend(m.price, `점심 · ${m.name}`)) return fail('잔액이 부족해요.')
  breaksToday().lunch = true
  adjustCondition(m.condition)
  passTime(m.minutes)
  const gained = people[0] ? addCasualBond(people[0]) : 0
  queueDaily('lunch', { with: people[0], also: people[1], menu })
  return { ok: true, text: `${m.name} · 컨디션 +${m.condition}${bondText(gained)}` }
}

// ── 카페 ──

/** Who might be in line at the café: colleagues in the building today, by the day's seed. */
function cafeMeets(): CoworkerId | undefined {
  if (!atHeadOffice()) return undefined
  const day = store.career.day
  if (roll(`cafe-meet:${day}`) >= balance.cafeMeetChance) return undefined
  const ctx = floorContext()
  const inBuilding = coworkersOnFloor().filter((id) => {
    const s = whereIs(id, day, store.clock, ctx).state
    return s === 'seat' || s === 'pantry'
  })
  const people = [...inBuilding, ...(otherFloorPeople as readonly string[]).filter(isCoworker)]
  return people[Math.floor(roll(`cafe-who:${day}`) * people.length)]
}

/** Buy a coffee downstairs; the day's first cup plays a café scene (someone may be in line). */
export function coffeeBreak(): BreakResult {
  const error = buyCoffee()
  if (error) return fail(error)
  const text = `컨디션 +${balance.coffee.condition}`
  if (store.condition.coffeeToday !== 1) return { ok: true, text }
  const met = cafeMeets()
  const gained = met ? addCasualBond(met) : 0
  queueDaily('cafe', { with: met })
  return { ok: true, text: text + bondText(gained) }
}

// ── 탕비실 ──

/** The pantry button shows: at the head office, in work hours, a few times a day. */
export function pantryOpen(): boolean {
  return (
    atHeadOffice() &&
    !store.calendar.weekend &&
    store.clock >= balance.workStart &&
    store.clock < workEnd() &&
    breaksToday().pantry < balance.pantryBreak.maxPerDay
  )
}

/** Colleagues at the pantry right now (whereIs). */
export function atPantry(): CoworkerId[] {
  const ctx = floorContext()
  return coworkersOnFloor().filter((id) => whereIs(id, store.career.day, store.clock, ctx).state === 'pantry')
}

/** A short break at the pantry: free, a little condition; running into someone once a day. */
export function goPantry(): BreakResult {
  if (!pantryOpen()) return fail(atHeadOffice() ? '지금은 탕비실에 갈 수 없어요.' : '이 사무실엔 탕비실이 없어요.')
  const today = breaksToday()
  const p = balance.pantryBreak
  const there = atPantry()
  today.pantry += 1
  adjustCondition(p.condition)
  passTime(p.minutes)
  const text = `컨디션 +${p.condition}`
  const met = !today.met ? there[Math.floor(roll(`pantry-who:${store.career.day}`) * there.length)] : undefined
  if (met && queueDaily('pantry-meet', { with: met })) {
    today.met = true
    return { ok: true, text: text + bondText(addCasualBond(met)) }
  }
  queueDaily('pantry')
  return { ok: true, text }
}

// ── 집 활동 혼잣말 ──

/** The lines the player thinks while doing a home activity (once a night each, no repeats), or none. */
export function homeThought(activityId: string): string[] {
  const list = homeMonologues[activityId]
  if (!list) return []
  const def = takeVariant(`home-${activityId}`, list)
  if (!def) return []
  return def.steps.flatMap((s) => ('say' in s ? [s.text] : []))
}
