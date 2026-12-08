import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { achievementById } from '../data/achievements'
import { cast } from '../data/blackCast'
import { dateOfDay } from '../data/calendar'
import {
  blackFloorPeople,
  blackIslands,
  floorPeople,
  LATE_LOOK_MINUTE,
  MEETINGS_FOR_ACHIEVEMENT,
  mySeatName,
  mySeatX,
} from '../data/officeLife'
import { ranks } from '../data/ranks'
import { emit } from '../game/events'
import {
  changeTimes,
  dayPlan,
  floorContext,
  floorKind,
  lookedUp,
  passesOn,
  peopleOn,
  pendingSeatMove,
  seatSeen,
  talkTo,
  whereIs,
} from '../game/officeLife'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'

const DAY_END = 24 * 60
const days = Array.from({ length: 60 }, (_, i) => i + 1)
const black = { event: false, incidentExpert: null, kind: 'black' as const }

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { title: false, introSeen: true })
  cast.black = false
})

function onBlackPath() {
  store.path = { id: 'black', since: 1, how: 'start' }
  cast.black = true
}

describe('자회사 층 (7-4)', () => {
  it('루트마다 층: 본사 · 자회사, 창업은 층 없음', () => {
    expect(floorKind()).toBe('head')
    onBlackPath()
    expect(floorKind()).toBe('black')
    expect(floorContext().kind).toBe('black')
    store.path = { id: 'founder', since: 1, how: 'resign' } as never
    expect(floorKind()).toBeNull()
  })

  it('구태호 팀장 + 동료 4명, 같은 배치 (책상 섬 3개, 하나는 빈자리)', () => {
    expect(blackFloorPeople).toHaveLength(5)
    expect(peopleOn('black')).toEqual(blackFloorPeople)
    expect(peopleOn('head')).toEqual(floorPeople)
    expect(blackIslands).toHaveLength(3)
    expect(blackIslands.flatMap((i) => i.seats.map((s) => s.person)).sort()).toEqual([...blackFloorPeople].sort())
    expect(blackIslands.some((i) => !i.seats.length && i.empty?.length)).toBe(true)
  })

  it('자회사 하루: 빈틈 없이, 9시 전 출근, 밤 9시 넘어 퇴근, 외근 없음', () => {
    for (const day of days)
      for (const id of [...blackFloorPeople, 'devil' as const]) {
        const plan = dayPlan(id, day, false, 'black')
        expect(plan[0]!.from).toBe(0)
        expect(plan.at(-1)!.to).toBe(DAY_END)
        plan.forEach((s, i) => i && expect(s.from).toBe(plan[i - 1]!.to))
        expect(plan.some((s) => s.state === 'away')).toBe(false)
        const seat = plan.find((s) => s.state !== 'before')!
        expect(seat.from, `${id} ${day}`).toBeLessThan(9 * 60)
        expect(plan.find((s) => s.state === 'gone')!.from).toBeGreaterThanOrEqual(LATE_LOOK_MINUTE)
      }
  })

  it('같은 날은 같은 일정, 월요일 9시 실적 점검, 자회사에 없는 사람은 다른 층', () => {
    expect(dayPlan('park', 12, false, 'black')).toEqual(dayPlan('park', 12, false, 'black'))
    const monday = days.find((d) => dateOfDay(d).weekday === 0)!
    expect(whereIs('park', monday, 9 * 60 + 10, black)).toMatchObject({ state: 'meeting', note: '실적 점검' })
    expect(whereIs('haneul', monday, 12 * 60, black).state).toBe('elsewhere')
    expect(whereIs('park', monday, 21 * 60 + 5, black).state).toBe('seat')
    expect(changeTimes(monday, false, 'black').length).toBeGreaterThan(0)
  })

  it('다른 층 사람은 자회사 층을 지나가지 않아요', () => {
    for (const day of days) expect(passesOn(day, false, 'black')).toEqual([])
  })

  it('자회사 사람의 말은 그 사람 잡담 (blackCast), 본사 말투가 아니에요', () => {
    onBlackPath()
    const { text } = talkTo('park', 'seat')
    expect([
      '그거 제 담당 아닌데요? 전임자가 짠 거예요.',
      '점심이요? 저는 자리에서 먹어요. 실장님 보시라고.',
      '커밋 메시지? "fix" 면 됐죠. 누가 읽어요.',
    ]).toContain(text)
    expect(talkTo('park', 'incident').gained).toBe(0)
  })
})

describe('직급별 자리 (7-4)', () => {
  it('직급마다 자리가 있고 인턴은 통로 끝 (오른쪽), 리드는 창가 (왼쪽)', () => {
    for (const r of ranks) {
      expect(mySeatX[r.id], r.id).toBeTypeOf('number')
      expect(mySeatName[r.id], r.id).toBeTruthy()
    }
    expect(mySeatX.intern).toBeGreaterThan(mySeatX.junior!)
    expect(mySeatX.junior).toBeGreaterThan(mySeatX.mid!)
    expect(mySeatX.mid).toBeGreaterThan(mySeatX.senior!)
    expect(mySeatX.senior).toBeGreaterThan(mySeatX.lead!)
    expect(mySeatName.lead).toBe('창가')
  })

  it('새 게임 첫 아침에 지금 자리를 기억하고, 진급하면 한 번 보여 줄 이동이 생겨요', () => {
    expect(pendingSeatMove()).toBeNull()
    emit('day.started', { day: 1 })
    expect(store.floor.seatRank).toBe('intern')
    expect(pendingSeatMove()).toBeNull()
    store.career.rank = 'junior'
    emit('career.promoted', { from: 'intern', to: 'junior' })
    expect(pendingSeatMove()).toEqual({ from: 'intern', to: 'junior' })
    seatSeen()
    expect(pendingSeatMove()).toBeNull()
  })

  it('7-4 전 세이브 (자리 기억 없음): 아침에 조용히 지금 자리, 아침 전에 진급하면 그 전 자리에서', () => {
    const f = store.floor as Partial<typeof store.floor>
    delete f.seatRank
    store.career.rank = 'mid'
    emit('day.started', { day: 30 })
    expect(pendingSeatMove()).toBeNull()
    delete f.seatRank
    store.career.rank = 'senior'
    emit('career.promoted', { from: 'mid', to: 'senior' })
    expect(pendingSeatMove()).toEqual({ from: 'mid', to: 'senior' })
  })
})

describe('업적 3개 (7-4)', () => {
  it('층 한 바퀴: 본사 층 8명 모두에게 말 걸기 (지나가는 사람 · 자회사는 안 셈)', () => {
    const a = achievementById['floor-hello']!
    for (const id of floorPeople.slice(0, -1)) talkTo(id, 'seat')
    talkTo('cto', 'passing')
    expect(a.check(store)).toBe(false)
    talkTo(floorPeople.at(-1)!, 'incident')
    expect(a.check(store)).toBe(true)
    // An old save without the list does not break the check.
    delete (store.floor as Partial<typeof store.floor>).talked
    expect(a.check(store)).toBe(false)
  })

  it('회의실 붙박이: 주간회의 10번', () => {
    const a = achievementById['floor-meetings']!
    store.floor.meetings = MEETINGS_FOR_ACHIEVEMENT - 1
    expect(a.check(store)).toBe(false)
    store.floor.meetings = MEETINGS_FOR_ACHIEVEMENT
    expect(a.check(store)).toBe(true)
  })

  it('꺼지지 않는 층: 자회사에서 밤 9시 넘어 고개 들기만 (본사 밤은 안 셈)', () => {
    const a = achievementById['black-floor-late']!
    store.clock = LATE_LOOK_MINUTE + 30
    lookedUp()
    expect(a.check(store)).toBe(false)
    onBlackPath()
    store.clock = LATE_LOOK_MINUTE - 1
    lookedUp()
    expect(a.check(store)).toBe(false)
    store.clock = LATE_LOOK_MINUTE
    lookedUp()
    expect(a.check(store)).toBe(true)
  })
})
