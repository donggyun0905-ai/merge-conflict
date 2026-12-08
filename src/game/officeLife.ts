import { ref } from 'vue'
import { dateOfDay } from '../data/calendar'
import { incidentById } from '../data/incidents'
import {
  AWAY_EVERY,
  AWAY_FROM_DAY,
  blackBusyLines,
  blackFloorPeople,
  blackPantry,
  blackRoutines,
  blackWeeklyMeeting,
  closenessOf,
  floorLines,
  floorPeople,
  isFloorPerson,
  otherFloorPeople,
  pantry,
  passes,
  routines,
  weeklyMeeting,
  weeklyMeetingPeople,
  LATE_LOOK_MINUTE as LATE_LOOK,
} from '../data/officeLife'
import type { FloorPerson, Meeting } from '../data/officeLife'
import type { StaffId } from '../data/staff'
import { staffById } from '../data/staff'
import { isCoworker } from '../data/bond'
import { chatted, expertOfMission } from './bond'
import { closeness } from './bondScenes'
import { on } from './events'
import { onPath } from './path'
import { store } from './store'

/**
 * Where people are on the development floor (OFFICE_LIFE.md 2-2). `whereIs` is a pure function of
 * the day, the minute and a little context (a company event today, who is fixing an emergency):
 * nothing is saved, and the same day always plays the same.
 *
 * Each person's day is worked out once (`dayPlan`, kept for the day) as a list of segments, so the
 * floor only changes at the minutes a segment starts.
 */

export type FloorState =
  | 'before' // not in yet
  | 'seat' // at their desk
  | 'meeting' // in the meeting room
  | 'pantry' // at the pantry
  | 'away' // 외근 or 휴가 all day
  | 'incident' // standing at their desk, on an emergency in their field
  | 'gone' // left for the day
  | 'elsewhere' // works on another floor

export const stateLabel: Record<FloorState, string> = {
  before: '출근 전',
  seat: '자리',
  meeting: '회의 중',
  pantry: '탕비실',
  away: '자리 비움',
  incident: '장애 대응 중',
  gone: '퇴근',
  elsewhere: '다른 층',
}

export interface Segment {
  from: number
  /** Exclusive. */
  to: number
  state: FloorState
  /** What the tag says when it is more than the state: 외근, 휴가, 주간회의 … */
  note?: string
}

/** Which floor: the head office's development floor, or the subsidiary's (7-4). */
export type FloorKind = 'head' | 'black'

/** The floor this slot works on, or null for the founder (who works alone). */
export function floorKind(): FloorKind | null {
  // (path.ts rather than black.ts / founder.ts, which import a lot: no import cycle)
  if (onPath('founder')) return null
  return onPath('black') ? 'black' : 'head'
}

/** The people with a desk on that floor. */
export const peopleOn = (kind: FloorKind): readonly FloorPerson[] => (kind === 'black' ? blackFloorPeople : floorPeople)

export interface FloorContext {
  /** A company event is held today: everyone is in, no meetings, they leave together. */
  event: boolean
  /** The colleague an emergency in progress belongs to (they stand at their desk). */
  incidentExpert: StaffId | null
  /** Which floor (the head office when left out). */
  kind?: FloorKind
}

const DAY_END = 24 * 60

/** The same numbers for the same seed (mulberry32 on a string hash). */
export function randomFrom(seed: string): () => number {
  let a = 0
  for (let i = 0; i < seed.length; i++) a = (Math.imul(a ^ seed.charCodeAt(i), 2654435761) + i) | 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Put `state` over [from, to), but only where the person is at their desk. */
function overlay(plan: Segment[], from: number, to: number, state: FloorState, note?: string): Segment[] {
  const out: Segment[] = []
  for (const s of plan) {
    if (s.state !== 'seat' || s.to <= from || s.from >= to) {
      out.push(s)
      continue
    }
    if (s.from < from) out.push({ ...s, to: from })
    out.push({ from: Math.max(s.from, from), to: Math.min(s.to, to), state, note })
    if (s.to > to) out.push({ ...s, from: to })
  }
  return out
}

/** Is the whole of [from, to) still at the desk (no meeting in the way)? */
const free = (plan: Segment[], from: number, to: number) =>
  plan.some((s) => s.state === 'seat' && s.from <= from && s.to >= to)

const meetingOn = (m: Meeting | undefined, weekday: number) => (m && m.weekday === weekday ? m : null)

/**
 * A day at the subsidiary (7-4): in early, out late, one short coffee, 실적 점검 on Monday morning.
 * No company events, nobody out (nobody dares).
 */
function blackDayPlan(id: StaffId, day: number): Segment[] {
  const routine = blackRoutines[id as FloorPerson | 'devil']
  if (!routine) return [{ from: 0, to: DAY_END, state: 'elsewhere' }]
  const random = randomFrom(`${day}:black:${id}`)
  const arrive = routine.arrive + Math.floor(random() * 11)
  const leave = routine.leave + Math.floor(random() * 4) * 10
  const roll = [random(), random()]
  let plan: Segment[] = [
    { from: 0, to: arrive, state: 'before' },
    { from: arrive, to: leave, state: 'seat' },
    { from: leave, to: DAY_END, state: 'gone' },
  ]
  const m = blackWeeklyMeeting
  if (dateOfDay(day).weekday === m.weekday)
    plan = id === 'devil' ? plan : overlay(plan, m.at, m.at + m.minutes, 'meeting', '실적 점검')
  if (!routine.noPantry) {
    const [start, end] = blackPantry.afternoon
    const length = blackPantry.minMinutes + Math.floor(roll[0]! * (blackPantry.maxMinutes - blackPantry.minMinutes + 1))
    const at = start + Math.floor((roll[1]! * Math.max(0, end - start - length)) / 5) * 5
    if (free(plan, at, at + length)) plan = overlay(plan, at, at + length, 'pantry')
  }
  return plan.filter((s) => s.to > s.from)
}

/** Someone's whole day, from midnight to midnight. */
export function dayPlan(id: StaffId, day: number, event = false, kind: FloorKind = 'head'): Segment[] {
  if (kind === 'black') return blackDayPlan(id, day)
  if (!isFloorPerson(id) && id !== 'devil') return [{ from: 0, to: DAY_END, state: 'elsewhere' }]
  const routine = routines[id]
  const random = randomFrom(`${day}:${id}`)
  const weekday = dateOfDay(day).weekday
  // Draw every number every day, so one rule changing does not move the others.
  const arrive = routine.arrive + Math.floor(random() * 16)
  const lateBy = Math.floor(random() * 4) * 10
  const awayRoll = random()
  const awayKind = random() < 0.5 ? '외근' : '휴가'
  const breaks = random() < 0.5 ? 2 : 1
  const rolls = [random(), random(), random(), random()]
  // On an event day they all go together, at the latest usual time.
  const leave = event ? Math.max(...Object.values(routines).map((r) => r.leave)) : routine.leave + lateBy

  if (!event && day >= AWAY_FROM_DAY && id !== 'angel' && id !== 'devil' && awayRoll < 1 / AWAY_EVERY)
    return [{ from: 0, to: DAY_END, state: 'away', note: awayKind }]

  let plan: Segment[] = [
    { from: 0, to: arrive, state: 'before' },
    { from: arrive, to: leave, state: 'seat' },
    { from: leave, to: DAY_END, state: 'gone' },
  ]
  if (!event) {
    const weekly = meetingOn(weeklyMeeting, weekday)
    if (weekly && isFloorPerson(id) && weeklyMeetingPeople.includes(id))
      plan = overlay(plan, weekly.at, weekly.at + weekly.minutes, 'meeting', '주간회의')
    const team = meetingOn(routine.team, weekday)
    if (team)
      plan =
        id === 'devil'
          ? overlay(plan, team.at, team.at + team.minutes, 'elsewhere', '임원 회의')
          : overlay(plan, team.at, team.at + team.minutes, 'meeting', '팀 회의')
  }
  if (!routine.noPantry) {
    const windows = [pantry.morning, pantry.afternoon].slice(0, breaks)
    windows.forEach(([start, end], i) => {
      const length = pantry.minMinutes + Math.floor(rolls[i * 2]! * (pantry.maxMinutes - pantry.minMinutes + 1))
      const span = Math.max(0, end - start - length)
      const at = start + Math.floor((rolls[i * 2 + 1]! * span) / 5) * 5
      if (free(plan, at, at + length)) plan = overlay(plan, at, at + length, 'pantry')
    })
  }
  return plan.filter((s) => s.to > s.from)
}

/** Out all day (외근 · 휴가): they send no morning question (OFFICE_LIFE.md 3장). */
export const awayAllDay = (id: StaffId, day: number) => dayPlan(id, day)[0]!.state === 'away'

/** Plans of the day kept while the day lasts (the floor reads them every game minute). */
const kept = new Map<string, Segment[]>()

function planFor(id: StaffId, day: number, event: boolean, kind: FloorKind = 'head'): Segment[] {
  const key = `${kind}|${day}|${event ? 1 : 0}|${id}`
  let plan = kept.get(key)
  if (!plan) {
    if (kept.size > 200) kept.clear()
    plan = dayPlan(id, day, event, kind)
    kept.set(key, plan)
  }
  return plan
}

/** Today's event and emergency, from the game. */
export function floorContext(): FloorContext {
  const day = store.career.day
  const kind = floorKind() ?? 'head'
  // The subsidiary holds no company events.
  const event = kind === 'head' && Object.values(store.calendar.events).includes(day)
  const inc = store.incident
  const def = inc && !inc.done.every(Boolean) ? incidentById[inc.id] : undefined
  return { event, incidentExpert: def ? expertOfMission(def.missionId) : null, kind }
}

export interface Whereabouts {
  state: FloorState
  note?: string
  /** The minute this changes (end of the segment). */
  until: number
}

/** Where `id` is on `day` at `minute`. */
export function whereIs(
  id: StaffId,
  day: number,
  minute: number,
  ctx: FloorContext = { event: false, incidentExpert: null },
): Whereabouts {
  const plan = planFor(id, day, ctx.event, ctx.kind)
  const seg = plan.find((s) => s.from <= minute && minute < s.to) ?? plan.at(-1)!
  // An emergency in their field brings them back to their desk, standing.
  if (ctx.incidentExpert === id && (seg.state === 'seat' || seg.state === 'pantry' || seg.state === 'meeting'))
    return { state: 'incident', until: seg.to }
  return { state: seg.state, note: seg.note, until: seg.to }
}

/** Every minute of `day` at which someone on the floor moves (for drawing only then). */
export function changeTimes(day: number, event = false, kind: FloorKind = 'head'): number[] {
  const at = new Set<number>()
  for (const id of [...peopleOn(kind), 'devil' as const])
    for (const s of planFor(id, day, event, kind)) if (s.from > 0) at.add(s.from)
  return [...at].sort((a, b) => a - b)
}

/** Who is where right now, for everyone with a place on the floor. */
/** Everyone with a desk on the head office floor (those not on the subsidiary's are `elsewhere` there). */
export function floorNow(day = store.career.day, minute = store.clock, ctx = floorContext()) {
  return Object.fromEntries(
    [...floorPeople, 'devil' as const].map((id) => [id, whereIs(id, day, minute, ctx)]),
  ) as Record<FloorPerson | 'devil', Whereabouts>
}

/** The floor view is open (the player looked up from the desk). Not saved. */
export const floorOpen = ref(false)

// ── 7-2: people from other floors passing by, a word at the desk ──

export interface Pass {
  id: StaffId
  /** Minute they start crossing. */
  at: number
  /** Which way they walk. */
  dir: 'left' | 'right'
}

/** Who crosses the floor today and when (the same every time for the same day). */
export function passesOn(day: number, event = false, kind: FloorKind = 'head'): Pass[] {
  // Nobody from another floor comes down to the subsidiary's.
  if (event || kind === 'black') return []
  const out: Pass[] = []
  for (const id of otherFloorPeople) {
    const random = randomFrom(`${day}:pass:${id}`)
    const count = Math.floor(random() * (passes.max + 1))
    for (let i = 0; i < count; i++) {
      const at = passes.from + Math.floor((random() * (passes.to - passes.from)) / 5) * 5
      out.push({ id, at, dir: random() < 0.5 ? 'left' : 'right' })
    }
  }
  return out.sort((a, b) => a.at - b.at)
}

/** Lines said today, to go round them instead of repeating one (not saved). */
const said = new Map<string, number>()

export interface Talk {
  text: string
  /** 호감도 the word gave (the day's one chat with them, shared with the messenger). */
  gained: number
}

/**
 * The player clicks someone on the floor: at their desk (`seat`), fixing an emergency (`incident`,
 * a short busy line and nothing else), or crossing the floor (`passing`).
 */
export function talkTo(id: keyof typeof floorLines, state: 'seat' | 'incident' | 'passing'): Talk {
  const black = floorKind() === 'black'
  const kind = state === 'incident' ? 'busy' : closenessOf(closeness(id))
  // At the subsidiary: their own small talk (blackCast.ts), and no warmth however close.
  const pool = black
    ? state === 'incident'
      ? blackBusyLines
      : (staffById[id].talk ?? blackBusyLines)
    : floorLines[id][kind]
  const key = `${black ? 'black:' : ''}${store.career.day}:${id}:${black && state !== 'incident' ? 'talk' : kind}`
  const n = said.get(key) ?? 0
  said.set(key, n + 1)
  const start = Math.floor(randomFrom(key)() * pool.length)
  const text = pool[(start + n) % pool.length]!
  if (!black && isFloorPerson(id)) {
    const f = store.floor
    if (!(f.talked ??= []).includes(id)) f.talked.push(id)
  }
  if (state === 'incident' || !isCoworker(id)) return { text, gained: 0 }
  const before = closeness(id)
  chatted(id, false)
  return { text, gained: closeness(id) - before }
}

// ── 7-4: my seat moves with my rank ──

/** Remember the seat now in the save, quietly (a new game, or a save from before 7-4). */
export function knowSeat() {
  store.floor.seatRank ??= store.career.rank
}

/**
 * After a promotion the floor opens once to show the new seat (OFFICE_LIFE.md 2-1). The move waits
 * in `seatMove` until the floor has been seen; null when there is nothing to show.
 */
export function pendingSeatMove(): { from: string; to: string } | null {
  const f = store.floor
  if (!f.seatRank || f.seatRank === store.career.rank) return null
  return { from: f.seatRank, to: store.career.rank }
}

/** The floor has shown the new seat. */
export function seatSeen() {
  store.floor.seatRank = store.career.rank
}

export function installFloorRules() {
  on('day.started', knowSeat)
  // A save from before 7-4 promoted before its first morning here: the seat it had is `from`.
  on('career.promoted', ({ from }) => {
    store.floor.seatRank ??= from
  })
}

/** The subsidiary's floor looked at late at night (7-4 achievement). */
export function lookedUp() {
  if (floorKind() === 'black' && store.clock >= LATE_LOOK) store.floor.lateLook = true
}
