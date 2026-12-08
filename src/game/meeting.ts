import { companyEvents, compareDates, dateLabel, dateOfDay, isMonday } from '../data/calendar'
import type { RoomId } from '../data/messages'
import { AWAY_FROM_DAY, isFloorPerson, routines, weeklyMeeting } from '../data/officeLife'
import { adjustAffinity, note, stamp, store, voiced } from './store'
import { atHeadOffice } from './breaks'
import { shortScenes } from './cutscene'
import { on } from './events'
import { createNote, updateNote } from './notes'
import { awayAllDay, floorContext, stateLabel, whereIs } from './officeLife'
import { encodeMeeting } from '../data/cutscenes/meeting'
import { sceneSeen } from './scene'
import { ticket } from './work'

/**
 * 7단계 PR 3 (OFFICE_LIFE.md 2-4, 3장, 4장 결정 1 · 2):
 *
 * - **월요일 주간회의** (10:00, 30분): 9:50 에 한결이 부르고, 사무실 화면 `주간회의 들어가기` 로
 *   가면 짧은 장면과 이번 주 일정이 개발 노트에 남아요. 10:30 까지 안 가면 마도진 호감도 −1.
 *   본사에서만, 행사 날은 없어요.
 * - **자리에 없는 동료**: 메신저로 물으면 바로 답하지 않고, 자리에 돌아올 즈음 (최대 30분 뒤) 답해요.
 */

export const MEETING_CALL = weeklyMeeting.at - 10
export const MEETING_END = weeklyMeeting.at + weeklyMeeting.minutes
/** The longest a colleague away from their desk takes to answer (결정 1). */
export const LATE_REPLY_MAX = 30
/** 마도진, when the weekly meeting is missed (결정 2). */
export const MISSED_MEETING_DEVIL = -1

const f = () => store.floor

/** Today has a weekly meeting for the player: Monday (not the first day), the head office, no company event. */
export function meetingToday(day = store.career.day): boolean {
  return isMonday(day) && atHeadOffice() && !floorContext().event
}

/** How today's meeting went for the player. */
export const meetingState = (day = store.career.day) => (f().meetingDay === day ? f().meeting : 'none')

/** The `주간회의 들어가기` button shows: 9:50 ~ 10:30 on a meeting day, not gone yet. */
export function meetingOpen(): boolean {
  return (
    meetingToday() &&
    !store.calendar.weekend &&
    meetingState() === 'none' &&
    store.clock >= MEETING_CALL &&
    store.clock < MEETING_END
  )
}

const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
const WEEKDAYS = ['월', '화', '수', '목', '금']

/** Company events coming in the week from `monday` (the same rule as calendar.ts `dueEvent`, one a day). */
export function eventsThisWeek(monday: number): { day: number; name: string }[] {
  const held = new Set(Object.keys(store.calendar.events))
  const out: { day: number; name: string }[] = []
  for (let day = monday; day < monday + 5; day++) {
    const date = dateOfDay(day)
    const ev = companyEvents.find(
      (e) => !held.has(e.id) && ('day' in e.when ? day >= e.when.day : compareDates(date, e.when) >= 0),
    )
    if (ev) {
      held.add(ev.id)
      out.push({ day, name: ev.name })
    }
  }
  return out
}

/** What 한결 goes over: this week's events, the team meeting, payday, the work at hand. */
export function weekSchedule(monday = store.career.day): string[] {
  const team = routines.angel.team!
  const lines = [
    ...eventsThisWeek(monday).map((e) => `${WEEKDAYS[dateOfDay(e.day).weekday]} · ${e.name}`),
    `${WEEKDAYS[team.weekday]} ${hm(team.at)} · 서비스개발팀 회의 (${team.minutes}분)`,
    `금 · 주급 (퇴근할 때 들어와요)`,
  ]
  const work = ticket.value
  if (work && !work.completed) lines.push(`지금 업무 · ${work.title}`)
  return lines
}

/** Go to the meeting: the scene, half an hour, this week's plan in the notes. */
export function attendMeeting(): boolean {
  if (!meetingOpen()) return false
  const day = store.career.day
  Object.assign(f(), { meetingDay: day, meeting: 'attended' })
  f().meetings = (f().meetings ?? 0) + 1
  store.clock = Math.max(store.clock, MEETING_END)
  const short = shortScenes() && sceneSeen('weekly-meeting')
  // Someone from the team who came in today says their goal (both out: 한결 alone).
  const mate = (['park', 'seojun'] as const).find((id) => !awayAllDay(id, day))
  const arg = encodeMeeting({ day, week: weekSchedule(day), mate, short })
  store.discipline.queue.push({ type: 'cut', id: 'weekly-meeting', arg })
  const made = createNote('blank')
  if (typeof made !== 'string') {
    const title = `주간회의 · ${dateLabel(dateOfDay(day))}`
    updateNote(made.id, {
      title,
      body: ['## 이번 주 일정', '', ...weekSchedule(day).map((l) => `- ${l}`), '', '#주간회의'].join('\n'),
    })
    note('angel', `개발 노트에 저장했어요 · ${title}`)
  }
  return true
}

function missMeeting() {
  Object.assign(f(), { meetingDay: store.career.day, meeting: 'missed' })
  store.messages.push({
    from: 'devil',
    time: stamp(),
    text: voiced('devil', '주간회의에 안 보이던데. 일정은 알아서 챙기는 거죠?'),
  })
  adjustAffinity('devil', MISSED_MEETING_DEVIL)
}

// ── 자리에 없는 동료 ──

/**
 * Why `id` cannot answer right now and in how many minutes they will, or null when they are at
 * their desk (or work on another floor, or this is not the head office).
 */
export function awayFromDesk(id: string): { label: string; minutes: number } | null {
  // The first days are onboarding: everyone answers at once (the same days nobody is out, 7-1).
  if (store.career.day < AWAY_FROM_DAY || !atHeadOffice() || !isFloorPerson(id) || id === 'angel') return null
  const w = whereIs(id, store.career.day, store.clock, floorContext())
  if (w.state === 'seat' || w.state === 'incident' || w.state === 'elsewhere') return null
  const soon = w.state === 'meeting' || w.state === 'pantry' || w.state === 'before'
  const minutes = soon ? Math.min(LATE_REPLY_MAX, Math.max(5, w.until - store.clock)) : LATE_REPLY_MAX
  return { label: w.note ?? stateLabel[w.state], minutes }
}

/** A reply is on its way from `id` (do not ask them again until it comes). */
export const replyPending = (id: string) => f().later.some((l) => l.id === id)

/** Keep a reply for later (`awayFromDesk` said how long). */
export function replyLater(id: RoomId, text: string, minutes: number) {
  f().later.push({ id, text, at: store.clock + minutes, day: store.career.day })
}

/** Deliver the replies that are due (all of an earlier day's at once). */
export function deliverLater() {
  const due = f().later.filter((l) => l.day < store.career.day || l.at <= store.clock)
  if (!due.length) return
  f().later = f().later.filter((l) => !due.includes(l))
  for (const l of due)
    store.messages.push({ from: l.id as RoomId, time: stamp(), text: voiced(l.id as RoomId, l.text) })
}

export function installMeetingRules() {
  on('clock.tick', ({ minute }) => {
    deliverLater()
    if (!meetingToday() || store.calendar.weekend) return
    const day = store.career.day
    if (minute >= MEETING_CALL && minute < MEETING_END && f().remindedDay !== day && meetingState() === 'none') {
      f().remindedDay = day
      store.messages.push({
        from: 'angel',
        time: stamp(),
        text: voiced('angel', '10시에 주간회의예요. 자리에서 일어나 회의실로 와요 (사무실 화면 `주간회의 들어가기`).'),
      })
    }
    if (minute >= MEETING_END && meetingState() === 'none') missMeeting()
  })
  on('day.started', () => deliverLater())
}
