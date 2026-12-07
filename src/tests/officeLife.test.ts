import { beforeEach, describe, expect, it } from 'vitest'
import { dateOfDay } from '../data/calendar'
import {
  AWAY_EVERY,
  AWAY_FROM_DAY,
  floorPeople,
  islands,
  otherFloorPeople,
  pantry,
  weeklyMeeting,
} from '../data/officeLife'
import { changeTimes, dayPlan, floorContext, whereIs } from '../game/officeLife'
import { initialProgress, store } from '../game/store'

const DAY_END = 24 * 60
const everyone = [...floorPeople, 'devil' as const]
const days = Array.from({ length: 200 }, (_, i) => i + 1)
const mondays = days.filter((d) => dateOfDay(d).weekday === 0)

beforeEach(() => {
  Object.assign(store, initialProgress())
})

describe('하루 일정 (dayPlan)', () => {
  it('자정부터 자정까지 빈틈 · 겹침 없이 이어져요', () => {
    for (const day of days.slice(0, 60))
      for (const id of everyone) {
        const plan = dayPlan(id, day)
        expect(plan[0]!.from, `${id} ${day}`).toBe(0)
        expect(plan.at(-1)!.to).toBe(DAY_END)
        plan.forEach((s, i) => {
          expect(s.to).toBeGreaterThan(s.from)
          if (i) expect(s.from).toBe(plan[i - 1]!.to)
        })
      }
  })

  it('같은 날이면 같은 일정 (저장하지 않고 매번 계산)', () => {
    for (const id of everyone) expect(dayPlan(id, 17)).toEqual(dayPlan(id, 17))
    // Days differ.
    expect(floorPeople.some((id) => JSON.stringify(dayPlan(id, 17)) !== JSON.stringify(dayPlan(id, 18)))).toBe(true)
  })

  it('월요일 10시 주간회의에는 출근한 개발 층 사람이 모두 회의실에', () => {
    for (const day of mondays)
      for (const id of floorPeople) {
        const w = whereIs(id, day, weeklyMeeting.at + 5)
        if (w.state === 'away') continue
        expect(w, `${id} ${day}`).toMatchObject({ state: 'meeting', note: '주간회의' })
      }
  })

  it('탕비실은 하루 1~2번, 10~15분, 정해진 시간대 안에서', () => {
    let visits = 0
    for (const day of days)
      for (const id of floorPeople) {
        const breaks = dayPlan(id, day).filter((s) => s.state === 'pantry')
        expect(breaks.length).toBeLessThanOrEqual(2)
        for (const b of breaks) {
          visits++
          expect(b.to - b.from).toBeGreaterThanOrEqual(pantry.minMinutes)
          expect(b.to - b.from).toBeLessThanOrEqual(pantry.maxMinutes)
          const inWindow = [pantry.morning, pantry.afternoon].some(([a, z]) => b.from >= a && b.to <= z)
          expect(inWindow, `${id} ${day} ${b.from}`).toBe(true)
        }
      }
    expect(visits).toBeGreaterThan(days.length * floorPeople.length)
  })

  it('외근 · 휴가는 4일째부터, 한 달에 하루쯤, 한결 팀장은 빼고', () => {
    const away = (id: string, day: number) => dayPlan(id as never, day)[0]!.state === 'away'
    for (const id of everyone) for (let d = 1; d < AWAY_FROM_DAY; d++) expect(away(id, d)).toBe(false)
    expect(days.some((d) => away('angel', d) || away('devil', d))).toBe(false)
    const count = days.reduce((n, d) => n + floorPeople.filter((id) => away(id, d)).length, 0)
    const expected = (days.length * (floorPeople.length - 1)) / AWAY_EVERY
    expect(count).toBeGreaterThan(expected * 0.5)
    expect(count).toBeLessThan(expected * 1.6)
  })

  it('다른 층 사람 (CTO · 인프라 · 보안 · 인사) 은 층에 없어요', () => {
    for (const id of otherFloorPeople) expect(whereIs(id, 5, 11 * 60).state).toBe('elsewhere')
  })

  it('아침엔 출근 전, 근무 중엔 자리, 밤엔 퇴근', () => {
    const day = days.find((d) => floorPeople.every((id) => dayPlan(id, d)[0]!.state !== 'away'))!
    for (const id of floorPeople) {
      expect(whereIs(id, day, 7 * 60).state).toBe('before')
      expect(whereIs(id, day, 22 * 60).state).toBe('gone')
    }
    expect(whereIs('devil', day, 19 * 60 + 30).state).toBe('seat') // 실장실 불은 늦게까지
  })
})

describe('행사 · 장애가 일정을 이겨요', () => {
  it('행사 날: 모두 출근, 회의 없음, 같이 퇴근', () => {
    for (const day of mondays.slice(0, 10)) {
      const leaves = new Set<number>()
      for (const id of floorPeople) {
        const plan = dayPlan(id, day, true)
        expect(plan.some((s) => s.state === 'away' || s.state === 'meeting')).toBe(false)
        leaves.add(plan.find((s) => s.state === 'gone')!.from)
      }
      expect(leaves.size).toBe(1)
    }
  })

  it('장애가 그 사람 분야면 자리에서 서서 대응 (탕비실 · 회의 중이어도 돌아옴)', () => {
    const day = mondays[1]!
    const ctx = { event: false, incidentExpert: 'sungho' as const }
    const w = whereIs('sungho', day, weeklyMeeting.at + 5, ctx)
    if (dayPlan('sungho', day)[0]!.state !== 'away') expect(w.state).toBe('incident')
    expect(whereIs('sungho', day, 23 * 60, ctx).state).toBe('gone')
    expect(whereIs('park', day, weeklyMeeting.at + 5, ctx).state).not.toBe('incident')
  })

  it('게임 상태에서 읽기: 오늘 행사, 진행 중인 장애의 담당', () => {
    store.career.day = 9
    expect(floorContext()).toEqual({ event: false, incidentExpert: null })
    store.calendar.events.workshop = 9
    store.incident = { id: 'db-delete', startedAt: 600, deadline: 840, done: [false] }
    expect(floorContext()).toEqual({ event: true, incidentExpert: 'sungho' })
    store.incident.done = [true]
    expect(floorContext().incidentExpert).toBeNull()
  })
})

describe('층 배치', () => {
  it('개발 층 사람마다 자리 하나, 바뀌는 시각만 모아 다시 그려요', () => {
    const seated = islands.flatMap((i) => i.seats.map((s) => s.person))
    expect(seated.sort()).toEqual([...floorPeople].sort())
    const times = changeTimes(12)
    expect(times).toEqual([...times].sort((a, b) => a - b))
    expect(times.length).toBeGreaterThan(floorPeople.length) // arrivals, breaks, leaving …
    expect(times.length).toBeLessThan(80)
  })
})
