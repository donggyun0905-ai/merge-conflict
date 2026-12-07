import type { StaffId } from './staff'

/**
 * 사무실 생활 (OFFICE_LIFE.md, 7단계): who sits where on the development floor, and the shape of
 * each person's day. game/officeLife.ts turns this into where someone is at a given minute.
 *
 * The floor (결정 4): the four development teams sit here. 인프라 · 보안 · 인사 · 경영진 work on
 * other floors and only pass by (7-2). 한결 sits at the head of 서비스개발팀; 마도진 has his room.
 */

/** People with a desk on the development floor. */
export const floorPeople = ['angel', 'park', 'seojun', 'yuna', 'sungho', 'haneul', 'jaehyun', 'jiyoon'] as const
export type FloorPerson = (typeof floorPeople)[number]
export const isFloorPerson = (id: string): id is FloorPerson => (floorPeople as readonly string[]).includes(id)

/** On other floors: seen only in passing. */
export const otherFloorPeople: StaffId[] = ['cto', 'taesik', 'bora', 'eunbi']

/** A team's island of desks on the floor view (x in the 1200-wide drawing). */
export interface Island {
  id: 'service' | 'platformData' | 'dataplatform'
  label: string
  from: number
  to: number
  seats: { person: FloorPerson; x: number }[]
}

export const islands: Island[] = [
  {
    id: 'service',
    label: '서비스개발팀',
    from: 60,
    to: 420,
    seats: [
      { person: 'angel', x: 120 },
      { person: 'park', x: 240 },
      { person: 'seojun', x: 360 },
    ],
  },
  {
    id: 'platformData',
    label: '플랫폼팀 · 데이터팀',
    from: 450,
    to: 810,
    seats: [
      { person: 'yuna', x: 510 },
      { person: 'sungho', x: 630 },
      { person: 'haneul', x: 750 },
    ],
  },
  {
    id: 'dataplatform',
    label: '데이터플랫폼팀',
    from: 840,
    to: 1140,
    seats: [
      { person: 'jaehyun', x: 920 },
      { person: 'jiyoon', x: 1060 },
    ],
  },
]

/** A weekly meeting: weekday 0 = Monday … 4 = Friday, start minute, length in minutes. */
export interface Meeting {
  weekday: number
  at: number
  minutes: number
}

/** How someone's day usually goes (the day's seed adds a little to it). */
export interface Routine {
  /** Earliest arrival (minute of the day); the day adds 0 ~ 15 minutes. */
  arrive: number
  /** Earliest leaving; the day adds 0, 10, 20 or 30 minutes. */
  leave: number
  /** Their team's weekly meeting (in the meeting room). */
  team?: Meeting
  /** No pantry breaks (마도진 has his own coffee). */
  noPantry?: boolean
}

const h = (hour: number, minute = 0) => hour * 60 + minute

/** The whole floor in the meeting room: 한결's weekly meeting on Monday morning (2-4). */
export const weeklyMeeting: Meeting = { weekday: 0, at: h(10), minutes: 30 }

/** The people at the weekly meeting (마도진 has his own meeting upstairs then). */
export const weeklyMeetingPeople: readonly FloorPerson[] = floorPeople

const serviceMeeting: Meeting = { weekday: 2, at: h(14), minutes: 60 }
const platformMeeting: Meeting = { weekday: 3, at: h(11), minutes: 30 }
const dataMeeting: Meeting = { weekday: 1, at: h(15), minutes: 45 }
const dataPlatformMeeting: Meeting = { weekday: 3, at: h(15), minutes: 45 }

/** Each person's day, after their persona (voices.ts): 하늘 comes early, 재현 takes his time … */
export const routines: Record<FloorPerson | 'devil', Routine> = {
  angel: { arrive: h(8, 40), leave: h(18, 30), team: serviceMeeting },
  park: { arrive: h(8, 55), leave: h(18, 10), team: serviceMeeting },
  seojun: { arrive: h(8, 45), leave: h(18), team: serviceMeeting },
  yuna: { arrive: h(8, 50), leave: h(18), team: platformMeeting },
  sungho: { arrive: h(8, 30), leave: h(18), team: dataMeeting },
  haneul: { arrive: h(8, 15), leave: h(17, 50), team: dataMeeting },
  jaehyun: { arrive: h(9), leave: h(18, 20), team: dataPlatformMeeting },
  jiyoon: { arrive: h(8, 55), leave: h(18, 20), team: dataPlatformMeeting },
  // 마도진: in his room early to late, at the executives' meeting on Tuesday morning.
  devil: { arrive: h(8), leave: h(20), team: { weekday: 1, at: h(10), minutes: 60 }, noPantry: true },
}

/** Pantry breaks: how long, and the two windows they can fall in. */
export const pantry = {
  minMinutes: 10,
  maxMinutes: 15,
  morning: [h(10), h(11, 30)] as const,
  afternoon: [h(14), h(16, 30)] as const,
}

/** About one working day in this many, a person is out (외근 or 휴가), from day 4 on. */
export const AWAY_EVERY = 20
export const AWAY_FROM_DAY = 4
