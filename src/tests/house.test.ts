import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { cutsceneById } from '../data/cutscenes'
import { HOUSE_MORNING_BONUS, homeById, homes } from '../data/homes'
import { shopItemById } from '../data/shop'
import { leaveOffice, startDay } from '../game/career'
import { availableActivities, blockedReason, doActivity, sleepRecovery } from '../game/home'
import { commuteMinutes, currentHome, depositToFund, invite, moveBlocker, moveTo, rentDue } from '../game/house'
import { installRules } from '../game/rules'
import { artUrl } from '../game/sceneArt'
import { buy, cannotBuy } from '../game/shop'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'
import { weeklyPay } from '../game/wallet'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'home', banner: null, title: false, introSeen: true })
  setRandom(() => 0.99)
  store.career.day = 10
  store.career.rank = 'lead'
  store.wallet.cash = 100_000_000
  store.home.at = true
  store.clock = 19 * 60
})

const cuts = () => store.discipline.queue.flatMap((c) => (c.type === 'cut' ? [c] : []))

describe('집 데이터', () => {
  it('원룸 · 오피스텔 · 투룸 · 아파트, 클수록 보증금이 크고 출근이 짧아요', () => {
    expect(homes.map((h) => h.id)).toEqual(['studio', 'officetel', 'tworoom', 'apartment'])
    for (let i = 1; i < homes.length; i++) {
      expect(homes[i]!.deposit).toBeGreaterThan(homes[i - 1]!.deposit)
      expect(homes[i]!.commute).toBeLessThan(homes[i - 1]!.commute)
    }
    expect(homeById.studio.commute).toBe(balance.commuteMinutes)
    expect(homes.filter((h) => h.rent).map((h) => h.id)).toEqual(['officetel'])
  })

  it('예전 세이브 (house 없음) 는 원룸', () => {
    delete (store as Partial<typeof store>).house
    expect(currentHome().id).toBe('studio')
    expect(commuteMinutes()).toBe(balance.commuteMinutes)
    store.house = initialProgress().house
  })

  it('이사 장면 3개 · 집들이가 있고, 그림도 있어요', () => {
    for (const id of ['move-officetel', 'move-tworoom', 'move-apartment', 'housewarming']) {
      const def = cutsceneById[id]!()
      expect(def.steps.length, id).toBeLessThanOrEqual(8)
      for (const s of def.steps) if ('art' in s) expect(artUrl(s.art), s.art).toBeTruthy()
    }
    const def = cutsceneById.housewarming!('who=yuna,haneul')
    expect(def.steps.flatMap((s) => ('say' in s ? [s.say] : []))).toEqual(['player', 'yuna', 'haneul', 'player'])
  })
})

describe('이사', () => {
  it('직급 · 집에 있는지 · 돈 · 시간을 봐요', () => {
    store.career.rank = 'intern'
    expect(moveBlocker('officetel')).toBe('주니어부터')
    store.career.rank = 'mid'
    expect(moveBlocker('apartment')).toBe('리드부터')
    expect(moveBlocker('studio')).toBe('지금 사는 집이에요.')
    store.home.at = false
    expect(moveBlocker('tworoom')).toBe('이사는 퇴근하고 집에서 해요.')
    store.home.at = true
    store.wallet.cash = 29_000_000
    expect(moveBlocker('tworoom')).toBe('1,000,000원 모자라요')
    store.wallet.cash = 30_000_000
    store.clock = 23 * 60
    expect(moveBlocker('tworoom')).toBe('오늘은 너무 늦었어요.')
    store.clock = 19 * 60
    expect(moveBlocker('tworoom')).toBeNull()
  })

  it('보증금은 내고, 작은 집으로 가면 돌아와요 (차액만 오가요)', () => {
    expect(moveTo('apartment')).toBeNull()
    expect(store.wallet.cash).toBe(30_000_000)
    expect(store.house).toMatchObject({ place: 'apartment', deposit: 70_000_000, movedDay: 10 })
    expect(store.clock).toBe(21 * 60)
    store.career.day = 15
    store.clock = 19 * 60
    expect(moveTo('officetel')).toBeNull()
    expect(store.wallet.cash).toBe(90_000_000)
    expect(store.house.deposit).toBe(10_000_000)
    store.career.day = 20
    store.clock = 19 * 60
    expect(moveTo('studio')).toBeNull()
    expect(store.wallet.cash).toBe(100_000_000)
    expect(store.house.deposit).toBe(0)
    expect(store.wallet.ledger[0]?.label).toBe('보증금 돌려받음 (오피스텔)')
  })

  it('한 번 옮기면 5일 뒤에 다시', () => {
    moveTo('officetel')
    store.career.day = 14
    store.clock = 19 * 60
    expect(moveBlocker('studio')).toBe('이사한 지 얼마 안 됐어요 (Day 15부터)')
    store.career.day = 15
    expect(moveBlocker('studio')).toBeNull()
  })

  it('이사 장면은 집마다 처음 한 번, 저녁에 집에서', () => {
    moveTo('officetel')
    expect(cuts()).toEqual([{ type: 'cut', id: 'move-officetel', home: true }])
    store.career.day = 15
    moveTo('studio')
    store.career.day = 20
    moveTo('officetel')
    expect(cuts()).toHaveLength(1)
    expect(store.house.lived).toEqual(['studio', 'officetel'])
  })
})

describe('사는 곳에 따라', () => {
  it('출근이 짧으면 집에 일찍 와요', () => {
    store.work.completed = true
    startDay(11)
    store.clock = balance.workEnd
    leaveOffice()
    // Other evening rules can add a few minutes on the way; the commute is the floor.
    expect(store.clock).toBeGreaterThanOrEqual(balance.workEnd + 60)
    store.house.place = 'apartment'
    startDay(12)
    store.clock = balance.workEnd
    leaveOffice()
    expect(store.clock).toBeGreaterThanOrEqual(balance.workEnd + 25)
    expect(store.clock).toBeLessThan(balance.workEnd + 60)
  })

  it('오피스텔부터 아침 컨디션 +3', () => {
    const before = sleepRecovery(22 * 60)
    store.house.place = 'officetel'
    expect(sleepRecovery(22 * 60)).toBe(before + HOUSE_MORNING_BONUS)
  })

  it('오피스텔 월세는 주급날 주급 다음에, 통장이 비면 보증금에서', () => {
    store.career.rank = 'junior'
    moveTo('officetel')
    const due = rentDue()
    expect(due).toBe(Math.round((weeklyPay() * 0.08) / 100) * 100)
    expect(due).toBeGreaterThan(0)
    const cash = store.wallet.cash
    store.home.at = false
    startDay(15)
    store.work.completed = true
    leaveOffice()
    expect(store.wallet.cash).toBe(cash + weeklyPay() - due)
    expect(store.wallet.ledger[0]?.label).toBe('월세 (오피스텔)')
    // Day 16 ~ 19: no rent.
    for (let d = 16; d < 20; d++) {
      startDay(d)
      leaveOffice()
    }
    expect(store.wallet.ledger.filter((l) => l.label.startsWith('월세'))).toHaveLength(1)
    // Short of cash on day 20: the pay only brings the account back to 0.
    const deposit = store.house.deposit
    startDay(20)
    store.wallet.cash = -weeklyPay()
    const due20 = rentDue()
    leaveOffice()
    expect(store.house.deposit).toBe(deposit - due20)
  })

  it('건물 헬스장은 오피스텔부터, 작업방은 사이드 프로젝트 +1', () => {
    expect(availableActivities().some((a) => a.id === 'gym')).toBe(false)
    store.house.place = 'officetel'
    expect(availableActivities().some((a) => a.id === 'gym')).toBe(true)
    expect(doActivity('side-project')).toBeNull()
    expect(store.stats.portfolio).toBe(1)
    store.house.place = 'tworoom'
    store.home.did = []
    store.clock = 19 * 60
    expect(doActivity('side-project')).toBeNull()
    expect(store.stats.portfolio).toBe(3)
  })

  it('벽걸이 TV · 스피커는 투룸부터 다티몰에서', () => {
    const tv = shopItemById['decor-tv']!
    expect(cannotBuy(tv)).toBe('투룸 전세부터')
    store.house.place = 'tworoom'
    expect(buy('decor-tv')).toBeNull()
    expect(cannotBuy(shopItemById['decor-speaker']!)).toBeNull()
  })
})

describe('손님 초대 (아파트)', () => {
  it('아파트 · 인연 80 이상 동료 · 일주일에 한 번, 집들이 장면에 가까운 순서로 셋까지', () => {
    const a = availableActivities()
    expect(a.some((x) => x.id === 'invite')).toBe(false)
    store.house.place = 'apartment'
    const act = availableActivities().find((x) => x.id === 'invite')!
    expect(blockedReason(act)).toBe('인연 80 이상인 동료가 없어요.')
    store.bond.level = { yuna: 85, park: 92, haneul: 80, seojun: 81, jiyoon: 79 }
    expect(doActivity('invite')).toBeNull()
    expect(cuts().at(-1)).toEqual({ type: 'cut', id: 'housewarming', arg: 'who=park,yuna,seojun', home: true })
    store.career.day = 16
    store.home.did = []
    expect(invite()).toBe('Day 17부터 다시')
    store.career.day = 17
    expect(invite()).toBeNull()
  })
})

describe('창업 자금', () => {
  it('창업한 뒤에만 보증금을 창업 자금으로, 원룸으로 돌아가요', () => {
    moveTo('tworoom')
    store.career.day = 20
    expect(depositToFund()).toBe('창업한 뒤에만 할 수 있어요.')
    store.path.id = 'founder'
    store.founder.fund = 5_000_000
    const cash = store.wallet.cash
    expect(depositToFund()).toBeNull()
    expect(store.founder.fund).toBe(35_000_000)
    expect(store.wallet.cash).toBe(cash)
    expect(store.house).toMatchObject({ place: 'studio', deposit: 0 })
  })
})
