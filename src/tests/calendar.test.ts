import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { achievements } from '../data/achievements'
import { companyEvents, dateLabel, dateOfDay, isMonday, seasonOf, weekendBefore } from '../data/calendar'
import { checkAchievements } from '../game/achievements'
import { dueEvent, finishWeekend, pickWeekend, weekendBlocked } from '../game/calendar'
import { startDay } from '../game/career'
import { clockRunning } from '../game/clock'
import { playNextCall } from '../game/discipline'
import { emit, on } from '../game/events'
import { collect, gallery, resetGallery } from '../game/gallery'
import { installRules } from '../game/rules'
import { advance, choose, stage } from '../game/scene'
import { initialProgress, store } from '../game/store'

const instant = () => Promise.resolve()
const tick = () => new Promise((r) => setTimeout(r, 0))
async function drive<T>(run: Promise<T>): Promise<T> {
  let done = false
  void run.then(() => (done = true))
  for (let i = 0; i < 1000 && !done; i++) {
    await tick()
    if (stage.choices) choose(0)
    else if (stage.line) advance()
  }
  expect(done).toBe(true)
  return run
}

const unlocked: string[] = []
beforeAll(() => {
  installRules()
  on('achievement.unlocked', ({ id }) => unlocked.push(id))
})
beforeEach(() => {
  Object.assign(store, initialProgress(), {
    title: false,
    introSeen: true,
    visit: null,
    banner: null,
    incident: null,
    view: 'office',
    paused: false,
  })
  unlocked.length = 0
})

describe('달력', () => {
  it('근무일은 월~금: Day 1 은 3월 2일 월요일, Day 6 은 다음 주 월요일', () => {
    expect(dateLabel(dateOfDay(1))).toBe('3월 2일 (월)')
    expect(dateLabel(dateOfDay(5))).toBe('3월 6일 (금)')
    expect(dateLabel(dateOfDay(6))).toBe('3월 9일 (월)')
    expect(weekendBefore(6).map(dateLabel)).toEqual(['3월 7일 (토)', '3월 8일 (일)'])
    expect([1, 5, 6, 11].map(isMonday)).toEqual([false, false, true, true])
    // A year of working days later it is the next March.
    expect(dateOfDay(261)).toMatchObject({ year: 2027, month: 3 })
  })

  it('계절', () => {
    expect(seasonOf(dateOfDay(1))).toBe('spring')
    expect(seasonOf({ year: 2026, month: 7, date: 1, weekday: 2 })).toBe('summer')
    expect(seasonOf({ year: 2026, month: 10, date: 1, weekday: 3 })).toBe('autumn')
    expect(seasonOf({ year: 2027, month: 1, date: 4, weekday: 0 })).toBe('winter')
  })
})

describe('주말', () => {
  it('월요일 아침 전에 주말: 하루에 하나씩, 시계는 멈추고, 끝나면 출근', () => {
    startDay(6)
    expect(store.calendar.weekend).toEqual({ day: 6, picks: [] })
    expect(clockRunning()).toBe(false)
    const cond = store.condition.value
    store.condition.value = 50
    expect(pickWeekend('rest')).toBeNull()
    expect(store.condition.value).toBe(75)
    const study = store.stats.study
    expect(pickWeekend('study')).toBeNull()
    expect(store.stats.study).toBe(study + 2)
    expect(weekendBlocked('side')).toBe('주말이 끝났어요.')
    finishWeekend()
    expect(store.calendar.weekend).toBeNull()
    expect(store.calendar.weekends).toBe(1)
    expect(clockRunning()).toBe(true)
    void cond
  })

  it('돈이 모자라면 약속은 못 잡는다', () => {
    startDay(6)
    store.wallet.cash = 1000
    expect(weekendBlocked('meetup')).toBe('잔액이 부족해요.')
    expect(pickWeekend('meetup')).toBe('잔액이 부족해요.')
  })

  it('평일 아침에는 주말이 없다', () => {
    startDay(2)
    expect(store.calendar.weekend).toBeNull()
  })
})

describe('회사 행사', () => {
  it('입사 3일째 환영 회식: 장면 뒤 컨디션 · 호감도', async () => {
    startDay(3)
    expect(store.calendar.events.welcome).toBe(3)
    expect(store.discipline.queue).toContainEqual({ type: 'event', id: 'welcome' })
    store.discipline.queue = [{ type: 'event', id: 'welcome' }]
    store.condition.value = 50
    const angel = store.affinity.angel
    await drive(playNextCall({ delay: instant }))
    expect(store.condition.value).toBe(60)
    expect(store.affinity.angel).toBe(angel + 2)
    // Held once.
    expect(dueEvent(4)).not.toBe('welcome')
  })

  it('날짜로 정한 행사는 그날(또는 그 뒤 첫 근무일)에', () => {
    store.calendar.events.welcome = 3
    // 4월 15일 (수) is working day 33.
    expect(dateLabel(dateOfDay(33))).toBe('4월 15일 (수)')
    expect(dueEvent(32)).toBeNull()
    expect(dueEvent(33)).toBe('founding')
  })

  it('모든 행사 장면은 끝까지 재생되고 선물을 준다', async () => {
    for (const e of companyEvents) {
      Object.assign(store, initialProgress(), { title: false, introSeen: true, view: 'office', incident: null })
      store.discipline.queue = [{ type: 'event', id: e.id }]
      const cash = store.wallet.cash
      await drive(playNextCall({ delay: instant }))
      expect(store.wallet.cash, e.id).toBe(cash + (e.effect.cash ?? 0))
    }
  })

  it('제시간 퇴근이 이어지면 센다, 야근하면 처음부터', () => {
    store.clock = 18 * 60
    emit('day.ended', { day: 1, unfinished: null })
    emit('day.ended', { day: 2, unfinished: null })
    expect(store.calendar.onTimeStreak).toBe(2)
    store.clock = 21 * 60
    emit('day.ended', { day: 3, unfinished: null })
    expect(store.calendar.onTimeStreak).toBe(0)
  })
})

describe('업적', () => {
  it('40개 넘게, 이름이 겹치지 않고, 새 게임에서는 하나도 없다', () => {
    expect(achievements.length).toBeGreaterThanOrEqual(40)
    expect(new Set(achievements.map((a) => a.id)).size).toBe(achievements.length)
    expect(checkAchievements()).toEqual([])
  })

  it('저장 내용으로 판단하고, 얻으면 알린다 (불러올 때는 조용히)', () => {
    store.records['commute-dust'] = { doneAt: 'Day 1 10:00', runs: 0, stars: 3, bestSeconds: null, bestCommands: null }
    store.pushes.push({} as never)
    expect(checkAchievements(true).sort()).toEqual(['first-mission', 'first-push', 'three-stars'])
    expect(unlocked).toEqual([])
    store.affinity.devil = 0
    emit('affinity.changed', { boss: 'devil', delta: -1 })
    expect(unlocked).toEqual(['devil-0'])
    expect(store.achievements['devil-0']).toBe(`Day ${store.career.day}`)
  })

  it('터미널 머지 충돌을 세서 "Merge Conflict" 업적', () => {
    emit('git.conflict', {})
    expect(store.achievementsData.conflicts).toBe(1)
    expect(unlocked).toContain('first-conflict')
  })

  it('갤러리는 어느 슬롯에서든 얻은 업적을 모은다', () => {
    resetGallery()
    store.achievements = { 'first-mission': 'Day 2' }
    collect(store)
    expect(gallery.achievements).toEqual({ 'first-mission': 'Day 2' })
  })
})
