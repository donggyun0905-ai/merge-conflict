import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { icons } from '../data/icons'
import { rankById } from '../data/ranks'
import { shopItemById, shopItems } from '../data/shop'
import { endDay, startDay } from '../game/career'
import { tickMinute } from '../game/clock'
import { DECOR_SLEEP, fatigueCut } from '../game/condition'
import { performance } from '../game/review'
import { installRules } from '../game/rules'
import { buy, cannotBuy, certPoints, CERT_CAP, decor, hasSideBySide, startupSaved } from '../game/shop'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'
import { desktop, openApp, sideBySide } from '../os/windows'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null })
  setRandom(() => 0.99)
  startDay(1)
})

const rich = () => (store.wallet.cash = 500_000_000)

describe('다티몰 상품', () => {
  it('아이디는 겹치지 않고, 아이콘은 모두 있는 것', () => {
    expect(new Set(shopItems.map((i) => i.id)).size).toBe(shopItems.length)
    for (const i of shopItems) expect(Object.keys(icons), i.id).toContain(i.icon)
  })

  it('잔액이 모자라면 못 사고 돈도 그대로', () => {
    store.wallet.cash = 100_000
    expect(buy('keyboard')).toBe('잔액 부족')
    expect(store.wallet.cash).toBe(100_000)
    expect(store.shop.owned.keyboard).toBeUndefined()
  })

  it('한 번 사는 물건은 다시 못 산다', () => {
    rich()
    expect(buy('keyboard')).toBeNull()
    expect(store.wallet.cash).toBe(500_000_000 - 300_000)
    expect(buy('keyboard')).toBe('보유 중')
  })

  it('직급과 스택이 열려야 살 수 있다', () => {
    rich()
    expect(cannotBuy(shopItemById['cert-data']!)).toBe('미들부터')
    expect(cannotBuy(shopItemById['course-kafka']!)).toMatch(/부터$/)
    expect(cannotBuy(shopItemById['course-linux']!)).toBeNull()
    store.career.rank = 'senior'
    expect(cannotBuy(shopItemById['course-kafka']!)).toBeNull()
    expect(cannotBuy(shopItemById['cert-data']!)).toBeNull()
  })
})

describe('효과', () => {
  it('장비: PC 앞 피로가 줄어든다 (최대 35%)', () => {
    rich()
    store.view = 'computer'
    const wear = (minutes: number) => {
      store.condition.value = 80
      for (let i = 0; i < minutes; i++) tickMinute()
      return 80 - store.condition.value
    }
    const n = balance.fatigueMinutesPerPoint * 20
    const plain = wear(n)
    buy('keyboard')
    buy('chair')
    expect(fatigueCut()).toBeCloseTo(0.35)
    store.clock = balance.workStart
    expect(wear(n)).toBeLessThan(plain)
    expect(wear(n)).toBeGreaterThanOrEqual(Math.floor(plain * 0.65) - 1)
  })

  it('강의: 그 스택 숙련도 +6', () => {
    rich()
    const before = store.mastery.level.linux ?? 0
    buy('course-linux')
    expect(store.mastery.level.linux).toBe(before + 6)
  })

  it('자격증: 분기 실적에 더해지고 12점에서 멈춘다', () => {
    rich()
    store.career.rank = 'lead'
    const base = performance().total
    buy('cert-engineer')
    expect(certPoints()).toBe(4)
    expect(performance().certs).toBe(4)
    expect(performance().total).toBe(Math.min(100, base + 4))
    buy('cert-data')
    buy('cert-cloud')
    expect(certPoints()).toBe(CERT_CAP)
  })

  it('휴가: 컨디션 회복, 쿨다운이 지나면 다시', () => {
    rich()
    store.condition.value = 30
    expect(buy('hotel')).toBeNull()
    expect(store.condition.value).toBe(65)
    expect(buy('hotel')).toMatch(/^Day \d+부터 다시$/)
    store.career.day += shopItemById.hotel!.cooldownDays!
    expect(buy('hotel')).toBeNull()
    expect(store.shop.count.hotel).toBe(2)

    store.condition.value = 10
    buy('trip')
    expect(store.condition.value).toBe(100)
  })

  it('회식: 호감도가 오른다', () => {
    rich()
    const angel = store.affinity.angel
    buy('dinner-team')
    expect(store.affinity.angel).toBe(Math.min(100, angel + 3))
  })

  it('집 꾸미기: 방에 그려지고 밤잠 회복이 는다', () => {
    rich()
    buy('decor-plant')
    buy('decor-rug')
    expect([...decor.value].sort()).toEqual(['plant', 'rug'])
    store.condition.value = 20
    store.work.completed = true
    store.clock = balance.workEnd
    endDay()
    expect(store.condition.value).toBe(20 + balance.overnightRecovery + 2 * DECOR_SLEEP)
  })

  it('듀얼 모니터: 맨 앞 창 두 개를 반씩', () => {
    rich()
    expect(hasSideBySide.value).toBe(false)
    buy('dual-monitor')
    expect(hasSideBySide.value).toBe(true)
    desktop.windows = []
    openApp('terminal')
    expect(sideBySide()).toBe(false)
    openApp('sql')
    openApp('wiki')
    expect(sideBySide()).toBe(true)
    const [, sql, wiki] = desktop.windows
    expect(wiki!.x).toBeLessThan(sql!.x)
    expect(wiki!.w).toBe(sql!.w)
    expect(wiki!.x + wiki!.w).toBeLessThanOrEqual(sql!.x)
    expect(sql!.x + sql!.w).toBeLessThanOrEqual(desktop.bounds.w)
  })

  it('창업 자금은 모아 둔다', () => {
    rich()
    store.career.rank = 'lead'
    buy('startup-company')
    buy('startup-team')
    expect(startupSaved.value).toBe(40_000_000)
  })
})

describe('경제', () => {
  const once = shopItems.filter((i) => !i.cooldownDays).reduce((s, i) => s + i.price, 0)

  it('한 번 사는 상품을 다 사려면 시니어 연봉으론 모자라고 리드 연봉이면 된다', () => {
    expect(once).toBeGreaterThan(rankById.senior.salary)
    expect(once).toBeLessThan(rankById.lead.salary)
  })

  it('인턴도 첫 주급으로 살 만한 것이 있다', () => {
    const firstPay = rankById.intern.salary / balance.payPeriodsPerYear + balance.startingCash
    const open = shopItems.filter((i) => !i.from && cannotBuy(i) !== '보유 중' && i.price <= firstPay)
    expect(open.map((i) => i.id)).toContain('keyboard')
  })

  it('잔액이 300만 원을 넘긴 날 한결이 다티몰을 알려 준다 (한 번만)', () => {
    store.wallet.cash = 3_000_000
    store.work.completed = true
    store.clock = balance.workEnd
    endDay()
    expect(store.shop.hinted).toBe(true)
    expect(store.messages.some((m) => m.text.includes('다티몰'))).toBe(true)
  })
})
