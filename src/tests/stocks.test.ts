import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { achievementById } from '../data/achievements'
import { cutsceneById } from '../data/cutscenes'
import { HISTORY_DAYS, MARKET, STOCK_FEE, STOCK_TAX, stocks } from '../data/stocks'
import { emit } from '../game/events'
import { installRules } from '../game/rules'
import {
  buyStock,
  ensureMarket,
  fee,
  marketBlocker,
  nextClose,
  openDay,
  pastCloses,
  priceAt,
  priceNow,
  sellStock,
  tax,
  toTick,
} from '../game/stocks'
import { initialProgress, store } from '../game/store'
import { appsFor } from '../os/windows'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { title: false, introSeen: true })
  store.career.day = 30
  store.career.rank = 'junior'
  store.wallet.cash = 10_000_000
  store.clock = 10 * 60
})

describe('시장 데이터', () => {
  it('지어낸 회사 6개, 다티부스 · 자회사 포함', () => {
    expect(stocks).toHaveLength(6)
    expect(stocks.map((s) => s.name)).toContain('다티부스')
    expect(stocks.map((s) => s.name)).toContain('다티부스솔루션즈')
  })

  it('증권 앱은 주니어부터', () => {
    expect(appsFor('intern').some((a) => a.id === 'stock')).toBe(false)
    expect(appsFor('junior').some((a) => a.id === 'stock')).toBe(true)
  })
})

describe('값', () => {
  it('같은 씨앗 (종목 · 날) 이면 같은 값, 호가 단위로', () => {
    expect(nextClose(42_000, 'dativus', 12)).toBe(nextClose(42_000, 'dativus', 12))
    expect(pastCloses('chip', 30)).toEqual(pastCloses('chip', 30))
    expect(pastCloses('chip', 30)).toHaveLength(HISTORY_DAYS)
    const p = nextClose(42_000, 'dativus', 12)
    expect(p % 50).toBe(0)
    expect(toTick(1_234)).toBe(1_234)
    expect(toTick(123_456)).toBe(123_500)
  })

  it('하루 동안은 어제 종가에서 오늘 종가로 (장 전 · 장 뒤는 그 값)', () => {
    expect(priceAt('pixel', 20_000, 21_000, 5, 8 * 60)).toBe(20_000)
    expect(priceAt('pixel', 20_000, 21_000, 5, 16 * 60)).toBe(21_000)
    const mid = priceAt('pixel', 20_000, 21_000, 5, 12 * 60)
    expect(mid).toBeGreaterThan(19_000)
    expect(mid).toBeLessThan(22_000)
  })

  it('새 날: 종가가 차트에 들어가고 (60일까지), 사건 충격이 다음 시가에', () => {
    ensureMarket()
    const close = store.stocks.close.dativus!
    emit('incident.failed', { incidentId: 'x' })
    expect(store.stocks.shock.dativus).toBeCloseTo(-0.04)
    openDay(31)
    expect(store.stocks.history.dativus!.at(-1)).toBe(close)
    expect(store.stocks.history.dativus).toHaveLength(HISTORY_DAYS)
    expect(store.stocks.prev.dativus).toBe(close)
    expect(store.stocks.close.dativus).toBe(nextClose(close, 'dativus', 31, -0.04))
    expect(store.stocks.shock.dativus).toBe(0)
    openDay(31) // the same day twice changes nothing
    expect(store.stocks.history.dativus).toHaveLength(HISTORY_DAYS)
  })
})

describe('주문', () => {
  it('장 시간 (09:00 ~ 15:30) 밖, 주말에는 못 사고팔아요', () => {
    store.clock = MARKET.open - 1
    expect(buyStock('dativus', 1)).toBe('장 시작 전이에요 (09:00).')
    store.clock = MARKET.close
    expect(buyStock('dativus', 1)).toBe('장이 끝났어요 (15:30).')
    store.clock = 10 * 60
    store.calendar.weekend = { day: 31, picks: [] }
    expect(marketBlocker()).toBe('주말이라 장이 쉬어요.')
  })

  it('살 때 수수료 0.015%, 팔 때 수수료 + 세금 0.2%', () => {
    const price = priceNow('gureum')
    const cash = store.wallet.cash
    expect(buyStock('gureum', 10)).toBeNull()
    const amount = price * 10
    expect(fee(amount)).toBe(Math.round(amount * STOCK_FEE))
    expect(store.wallet.cash).toBe(cash - amount - fee(amount))
    expect(store.stocks.held.gureum).toEqual({ qty: 10, avg: price })
    const before = store.wallet.cash
    expect(sellStock('gureum', 4)).toBeNull()
    const gross = priceNow('gureum') * 4
    expect(tax(gross)).toBe(Math.round(gross * STOCK_TAX))
    expect(store.wallet.cash).toBe(before + gross - fee(gross) - tax(gross))
    expect(store.stocks.held.gureum!.qty).toBe(6)
    expect(sellStock('gureum', 6)).toBeNull()
    expect(store.stocks.held.gureum).toBeUndefined()
  })

  it('돈이 모자라면 못 사고 (빚 없음), 없는 주식은 못 팔아요', () => {
    store.wallet.cash = 1_000
    expect(buyStock('chip', 1)).toBe('잔액이 모자라요.')
    expect(store.wallet.cash).toBe(1_000)
    expect(sellStock('chip', 1)).toBe('가진 주식보다 많이 팔 수 없어요.')
    expect(buyStock('chip', 0)).toBe('1주 이상 사요.')
    expect(buyStock('chip', 1.5)).toBe('1주 이상 사요.')
  })
})

describe('내부자 거래 (농담)', () => {
  it('장애 중에 다티부스를 팔면 숨은 업적, 장면은 강보라', () => {
    buyStock('dativus', 3)
    sellStock('dativus', 1)
    expect(store.stocks.insider).toBe(false)
    store.incident = { id: 'x' } as never
    sellStock('dativus', 1)
    expect(store.stocks.insider).toBe(true)
    expect(achievementById['oops-insider']!.check(store)).toBe(true)
    const def = cutsceneById['secret-oops-insider']!()
    expect(def.steps.some((s) => 'say' in s && s.say === 'bora')).toBe(true)
  })
})
