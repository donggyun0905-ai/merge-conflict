import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { rankById } from '../data/ranks'
import { endDay, leaveOffice, sleep, startDay } from '../game/career'
import { buyCoffee } from '../game/condition'
import { tickMinute } from '../game/clock'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { chooseVisit, closeVisit, setRandom, startVisit } from '../game/visits'
import { nextPayday, spend, weeklyPay } from '../game/wallet'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null })
  setRandom(() => 0.99) // no random visits
})

/** Finish today's work so no devil gets in the way, then go home at `minute`. */
function leaveAt(minute: number) {
  store.work.completed = true
  store.clock = minute
  endDay()
}

describe('월급', () => {
  it('인턴 주급은 연봉 ÷ 48, 5일째 퇴근 때 들어온다', () => {
    expect(weeklyPay()).toBe(Math.round(rankById.intern.salary / 48 / 100) * 100)
    expect(nextPayday(1)).toBe(5)
    expect(nextPayday(5)).toBe(5)
    expect(nextPayday(6)).toBe(10)

    startDay(1)
    for (let d = 1; d < balance.payEveryDays; d++) leaveAt(balance.workEnd)
    expect(store.wallet.cash).toBe(balance.startingCash)
    leaveAt(balance.workEnd) // end of day 5
    expect(store.wallet.cash).toBe(balance.startingCash + weeklyPay())
    expect(store.wallet.ledger[0]?.label).toBe('주급 (Day 5)')
    expect(store.career.day).toBe(6)
  })

  it('잔액보다 비싼 건 살 수 없다', () => {
    expect(spend(balance.startingCash + 1, '모니터')).toBe(false)
    expect(store.wallet.cash).toBe(balance.startingCash)
    expect(spend(1000, '껌')).toBe(true)
    expect(store.wallet.cash).toBe(balance.startingCash - 1000)
  })
})

describe('컨디션', () => {
  it('PC 앞에서 일하면 줄고, 야근하면 더 빨리 준다', () => {
    startDay(1)
    store.view = 'computer'
    for (let i = 0; i < balance.fatigueMinutesPerPoint * 5; i++) tickMinute()
    expect(store.condition.value).toBe(balance.conditionStart - 5)

    store.condition.value = 80
    store.clock = balance.workEnd
    for (let i = 0; i < balance.fatigueMinutesPerPoint * 5; i++) tickMinute()
    expect(store.condition.value).toBe(70)
  })

  it('자리를 떠나 있으면 줄지 않는다', () => {
    startDay(1)
    for (let i = 0; i < 100; i++) tickMinute()
    expect(store.condition.value).toBe(balance.conditionStart)
  })

  it('늦게 잘수록 밤사이 덜 회복한다', () => {
    startDay(1)
    store.condition.value = 20
    leaveAt(balance.workEnd) // home at 19:00, straight to bed
    expect(store.condition.value).toBe(20 + balance.overnightRecovery)

    store.condition.value = 20
    store.work.completed = true
    leaveOffice()
    store.clock = balance.bedtime + 60 // an hour past bedtime
    sleep()
    expect(store.condition.value).toBe(20 + balance.overnightRecovery - balance.lateNightPenaltyPerHour)
  })

  it('피곤한 채로 출근하면 팀장이 알아챈다', () => {
    store.condition.value = balance.tiredBelow - 5
    startDay(2)
    expect(store.messages.some((m) => m.text.includes('피곤해 보여요'))).toBe(true)
  })

  it('커피: 돈과 시간을 쓰고 컨디션이 오른다, 하루 3잔까지', () => {
    startDay(1)
    store.condition.value = 50
    const c = balance.coffee
    const before = store.clock
    expect(buyCoffee()).toBeNull()
    expect(store.condition.value).toBe(50 + c.condition)
    expect(store.wallet.cash).toBe(balance.startingCash - c.price)
    expect(store.clock).toBe(before + c.minutes)
    buyCoffee()
    buyCoffee()
    expect(buyCoffee()).toContain('3잔')
    leaveAt(balance.workEnd)
    expect(store.condition.coffeeToday).toBe(0)
  })

  it('돈이 없으면 커피도 없다', () => {
    store.wallet.cash = 1000
    expect(buyCoffee()).toBe('잔액이 부족해요.')
    expect(store.condition.coffeeToday).toBe(0)
  })

  it('방문 선택도 컨디션에 반영된다: 점심 +, 남아서 야근 −', () => {
    startDay(1)
    store.condition.value = 50
    startVisit('angel-lunch')
    chooseVisit(0)
    closeVisit()
    expect(store.condition.value).toBe(65)
    store.work.completed = false
    startVisit('devil-leave-unfinished')
    chooseVisit(0)
    closeVisit()
    expect(store.condition.value).toBe(57)
  })

  it('지치면 2시간을 안 채워도 팀장이 휴식을 권한다', () => {
    setRandom(() => 0)
    startDay(1)
    store.work.completed = true
    store.condition.value = balance.tiredBelow - 1
    store.clock = 10 * 60
    store.view = 'computer'
    tickMinute()
    expect(store.visit?.id).toBe('angel-break')
  })
})
