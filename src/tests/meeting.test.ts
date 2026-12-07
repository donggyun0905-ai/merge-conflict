import { beforeEach, describe, expect, it } from 'vitest'
import { helpRequests } from '../data/bond'
import { cutsceneById, cutsceneInfo } from '../data/cutscenes'
import { encodeMeeting, parseMeeting } from '../data/cutscenes/meeting'
import { companyEvents, isMonday } from '../data/calendar'
import { AWAY_FROM_DAY, floorPeople } from '../data/officeLife'
import { maybeAskForHelp } from '../game/bond'
import { ask, questionsFor } from '../game/colleagues'
import { emit } from '../game/events'
import {
  LATE_REPLY_MAX,
  MEETING_CALL,
  MEETING_END,
  attendMeeting,
  awayFromDesk,
  eventsThisWeek,
  meetingOpen,
  meetingState,
  installMeetingRules,
  weekSchedule,
} from '../game/meeting'
import { awayAllDay, dayPlan, whereIs } from '../game/officeLife'
import { initialProgress, store } from '../game/store'

installMeetingRules()

const tick = (minute: number) => {
  store.clock = minute
  emit('clock.tick', { minute })
}

/** The first Monday from `from` with no company event (all of them already held). */
function quietMonday(from = 6): number {
  let day = from
  while (!isMonday(day)) day++
  return day
}

beforeEach(() => {
  Object.assign(store, initialProgress(), { title: false, introSeen: true, view: 'office' })
  // Every company event already held, so Mondays are plain.
  for (const e of companyEvents) store.calendar.events[e.id] = 1
  store.career.day = quietMonday()
  store.calendar.weekend = null
})

describe('월요일 주간회의', () => {
  it('9:50 ~ 10:30 에만 들어갈 수 있고, 가면 30분 · 장면 · 노트', () => {
    store.clock = MEETING_CALL - 1
    expect(meetingOpen()).toBe(false)
    store.clock = MEETING_CALL
    expect(meetingOpen()).toBe(true)
    const affinity = store.affinity.devil
    expect(attendMeeting()).toBe(true)
    expect(meetingState()).toBe('attended')
    expect(store.clock).toBe(MEETING_END)
    const [call] = store.discipline.queue as { id: string; arg: string }[]
    expect(call!.id).toBe('weekly-meeting')
    const arg = parseMeeting(call!.arg)
    expect(arg.day).toBe(store.career.day)
    expect(arg.week).toEqual(weekSchedule(store.career.day))
    expect(arg.short).toBe(false)
    const note = store.notes.items[0]!
    expect(note.title).toContain('주간회의')
    expect(note.body).toContain('주급')
    expect(note.body).toContain('서비스개발팀 회의')
    // Once.
    store.clock = MEETING_CALL + 5
    expect(meetingOpen()).toBe(false)
    expect(attendMeeting()).toBe(false)
    tick(MEETING_END + 5)
    expect(store.affinity.devil).toBe(affinity)
  })

  it('한결이 9:50 에 한 번 부르고, 10:30 까지 안 가면 마도진 −1 (한 번만)', () => {
    const affinity = store.affinity.devil
    tick(MEETING_CALL)
    tick(MEETING_CALL + 1)
    expect(store.messages.filter((m) => m.from === 'angel' && m.text.includes('주간회의'))).toHaveLength(1)
    tick(MEETING_END)
    expect(meetingState()).toBe('missed')
    expect(store.affinity.devil).toBe(affinity - 1)
    tick(MEETING_END + 1)
    expect(store.affinity.devil).toBe(affinity - 1)
    expect(store.messages.some((m) => m.from === 'devil')).toBe(true)
  })

  it('월요일이 아니거나, 행사 날이거나, 본사가 아니면 없어요', () => {
    const monday = store.career.day
    store.career.day = monday + 1
    tick(MEETING_END)
    expect(meetingState()).toBe('none')
    store.career.day = monday
    store.calendar.events.someParty = monday
    store.clock = MEETING_CALL
    expect(meetingOpen()).toBe(false)
    delete store.calendar.events.someParty
    store.path = { id: 'black', since: 1, how: 'transfer' as never }
    expect(meetingOpen()).toBe(false)
    tick(MEETING_END)
    expect(meetingState()).toBe('none')
  })

  it('이번 주 일정: 행사 (calendar 와 같은 규칙), 팀 회의, 주급, 지금 업무', () => {
    store.calendar.events = {}
    // Day 1's Monday: the welcome dinner on day 3.
    expect(eventsThisWeek(1)).toEqual([{ day: 3, name: '입사 환영 회식' }])
    const lines = weekSchedule(1)
    expect(lines[0]).toBe('수 · 입사 환영 회식')
    expect(lines).toContain('금 · 주급 (퇴근할 때 들어와요)')
  })

  it('장면: 긴 판 · 짧은 판, 일정 줄, 같이 온 팀원, 앨범은 회사 그룹', () => {
    const week = ['수 · 입사 환영 회식', '금 · 주급 (퇴근할 때 들어와요)']
    const arg = encodeMeeting({ day: 6, week, mate: 'seojun' })
    expect(parseMeeting(arg)).toEqual({ day: 6, week, mate: 'seojun', short: false })
    const long = cutsceneById['weekly-meeting']!(arg)
    const said = long.steps.flatMap((s) => ('say' in s ? [s.text] : []))
    for (const line of week) expect(said).toContain(`일정: ${line}`)
    expect(long.steps.some((s) => 'enter' in s && s.enter === 'seojun')).toBe(true)
    expect(long.steps.some((s) => 'choose' in s)).toBe(true)
    const short = cutsceneById['weekly-meeting']!(encodeMeeting({ day: 6, week, short: true }))
    expect(short.steps.length).toBeLessThan(long.steps.length)
    expect(short.steps.some((s) => 'enter' in s && (s.enter === 'park' || s.enter === 'seojun'))).toBe(false)
    expect(cutsceneInfo.find((c) => c.id === 'weekly-meeting')?.group).toBe('company')
    // The album plays it without an arg.
    expect(cutsceneById['weekly-meeting']!().steps.length).toBeGreaterThan(3)
  })
})

describe('있는 사람만', () => {
  it('아침 질문은 그날 외근 · 휴가가 아닌 사람만 보내요', () => {
    let asked = 0
    for (let day = AWAY_FROM_DAY; day < 400; day++) {
      Object.assign(store, initialProgress())
      store.career.day = day
      maybeAskForHelp(day)
      const ask = store.bond.ask
      if (!ask) continue
      asked++
      const from = helpRequests.find((r) => r.id === ask.id)!.from
      expect(awayAllDay(from, day), `${from} ${day}`).toBe(false)
    }
    expect(asked).toBeGreaterThan(50)
  })

  it('자리에 없는 동료는 돌아올 즈음 (30분 안) 답해요', async () => {
    // Someone in a meeting or out today, after the first days.
    let found: { id: string; day: number; minute: number } | null = null
    for (let day = AWAY_FROM_DAY + 2; day < 100 && !found; day++)
      for (const id of floorPeople)
        if (id !== 'angel' && dayPlan(id, day).some((s) => s.state === 'pantry')) {
          const seg = dayPlan(id, day).find((s) => s.state === 'pantry')!
          found = { id, day, minute: seg.from + 1 }
          break
        }
    const { id, day, minute } = found!
    store.career.day = day
    store.clock = minute
    expect(whereIs(id as never, day, minute).state).toBe('pantry')
    const away = awayFromDesk(id)!
    expect(away.label).toBe('탕비실')
    expect(away.minutes).toBeLessThanOrEqual(LATE_REPLY_MAX)
    await ask(id as never, 'role')
    const theirs = () => store.messages.filter((m) => m.from === id && !m.mine && !m.system)
    expect(theirs()).toHaveLength(0)
    expect(store.messages.some((m) => m.from === id && m.system && m.text.includes('분쯤 뒤에'))).toBe(true)
    expect(questionsFor(id as never)).toEqual([]) // waiting for the answer
    // Asking takes a few minutes of reading first; the wait counts from then.
    const due = store.floor.later[0]!.at
    expect(due - store.clock).toBeLessThanOrEqual(LATE_REPLY_MAX)
    tick(due - 1)
    expect(theirs()).toHaveLength(0)
    tick(due)
    expect(theirs()).toHaveLength(1)
    expect(questionsFor(id as never).length).toBeGreaterThan(0)
  })

  it('첫 며칠 · 자리에 있는 사람 · 팀장 · 다른 층 사람은 바로 답해요', () => {
    store.career.day = 2
    store.clock = 7 * 60 // nobody is in yet
    expect(awayFromDesk('park')).toBeNull()
    store.career.day = 20
    expect(awayFromDesk('park')).not.toBeNull() // 출근 전
    expect(awayFromDesk('angel')).toBeNull()
    expect(awayFromDesk('taesik')).toBeNull()
  })

  it('어제 못 받은 답은 다음 날 아침에 와요', () => {
    store.career.day = 20
    store.floor.later.push({ id: 'park', text: '늦었어요', at: 23 * 60, day: 19 })
    emit('day.started', { day: 20 })
    expect(store.messages.at(-1)?.from).toBe('park')
    expect(store.floor.later).toEqual([])
  })
})
