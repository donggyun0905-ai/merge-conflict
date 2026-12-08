import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { achievementById, achievements } from '../data/achievements'
import { cutsceneById } from '../data/cutscenes'
import { bondPeople, bondStories } from '../data/cutscenes/bond'
import { deskItemById } from '../data/deskItems'
import { shopItemById } from '../data/shop'
import { COUPONS, achievementDesk, achievementTitles, titleById, titles } from '../data/titles'
import { emit } from '../game/events'
import { installRules } from '../game/rules'
import { buy, cannotBuy } from '../game/shop'
import { initialProgress, store } from '../game/store'
import { openCoupons, ownedTitles, priceWith, syncAwards, wearTitle, wornTitle } from '../game/titles'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { title: false, introSeen: true })
  store.wallet.cash = 50_000_000
  store.career.day = 30
})

/** Pretend the first `n` achievements were earned (quietly, then the awards are handed out). */
function earn(n: number) {
  for (const a of achievements.slice(0, n)) store.achievements[a.id] = 'Day 1'
}

describe('칭호 데이터', () => {
  it('업적 30개 안팎에 칭호, 인연 100 칭호 13개, 이름은 겹치지 않아요', () => {
    expect(achievementTitles.length).toBeGreaterThanOrEqual(28)
    expect(achievementTitles.length).toBeLessThanOrEqual(36)
    for (const t of achievementTitles) expect(achievementById[t.source], t.source).toBeTruthy()
    expect(titles.filter((t) => t.from === 'bond').map((t) => t.name)).toEqual(
      bondPeople.map((p) => bondStories[p].title),
    )
    expect(new Set(titles.map((t) => t.name)).size).toBe(titles.length)
    expect(new Set(titles.map((t) => t.id)).size).toBe(titles.length)
  })

  it('업적 물건은 책상 물건 목록에 있고 다티몰에서는 안 팔아요', () => {
    for (const [ach, item] of Object.entries(achievementDesk)) {
      expect(achievementById[ach], ach).toBeTruthy()
      expect(deskItemById[item]).toMatchObject({ from: 'achievement', price: null })
      expect(shopItemById[item]).toBeUndefined()
    }
  })

  it('숨은 업적마다 짧은 장면 (4줄 이하)', () => {
    for (const a of achievements.filter((x) => x.secret)) {
      const def = cutsceneById[`secret-${a.id}`]!()
      expect(def.steps.filter((s) => 'say' in s).length, a.id).toBeLessThanOrEqual(4)
    }
  })
})

describe('칭호', () => {
  it('업적 칭호는 업적이 있으면 생기고, 인연 칭호는 이름으로 남아요', () => {
    expect(ownedTitles()).toEqual([])
    store.achievements['incident-5'] = 'Day 3'
    store.titles.push(bondStories.park.title)
    expect(ownedTitles().map((t) => t.name)).toEqual(['불 끄는 사람', bondStories.park.title])
  })

  it('가진 칭호만 달 수 있고, 다시 없어지면 안 보여요', () => {
    expect(wearTitle('t-review-s')).toBe('아직 없는 칭호예요.')
    store.achievements['review-s'] = 'Day 9'
    expect(wearTitle('t-review-s')).toBeNull()
    expect(wornTitle()?.name).toBe('S 등급')
    delete store.achievements['review-s']
    expect(wornTitle()).toBeNull()
    expect(wearTitle(null)).toBeNull()
    expect(store.titleWorn).toBeNull()
  })

  it('아파트로 이사하면 칭호 「강이 보이는 집」 (한 번)', () => {
    emit('house.moved', { from: 'tworoom', to: 'apartment' })
    emit('house.moved', { from: 'studio', to: 'apartment' })
    expect(store.titles.filter((t) => t === titleById['t-house-apartment']!.name)).toHaveLength(1)
  })

  it('숨은 업적 장면은 다음 날 아침, 하루에 하나씩, 한 번만', () => {
    store.achievements['oops-db'] = 'Day 30'
    store.achievements['devil-0'] = 'Day 30'
    emit('achievement.unlocked', { id: 'oops-db' })
    expect(store.discipline.queue.filter((c) => c.type === 'cut' && c.id.startsWith('secret-'))).toEqual([])
    emit('day.started', { day: 31 })
    emit('day.started', { day: 32 })
    emit('day.started', { day: 33 })
    // Other morning rules may queue their own scenes; only the secret ones are looked at.
    const secrets = store.discipline.queue.filter((c) => c.type === 'cut' && c.id.startsWith('secret-'))
    expect(secrets).toEqual([
      { type: 'cut', id: 'secret-devil-0' },
      { type: 'cut', id: 'secret-oops-db' },
    ])
  })
})

describe('쿠폰', () => {
  it('업적 10 · 20 · 30 · 42개에 5 · 10 · 15 · 20%, 개수를 넘을 때 한 번씩', () => {
    earn(9)
    expect(syncAwards()).toEqual([])
    earn(10)
    expect(syncAwards()).toEqual([5])
    expect(syncAwards()).toEqual([])
    earn(42)
    expect(syncAwards()).toEqual([10, 15, 20])
    expect(store.coupons.map((c) => c.pct)).toEqual(COUPONS.map((c) => c.pct))
  })

  it('다티몰에서 한 번 쓰면 끝, 값은 100원 단위로 깎여요', () => {
    earn(10)
    syncAwards()
    const rug = shopItemById['decor-rug']!
    expect(priceWith(rug, 0)).toBe(Math.round((rug.price * 0.95) / 100) * 100)
    const cash = store.wallet.cash
    expect(buy('decor-rug', 0)).toBeNull()
    expect(store.wallet.cash).toBe(cash - priceWith(rug, null) * 0.95)
    expect(store.wallet.ledger[0]?.label).toBe('러그 (쿠폰 5%)')
    expect(openCoupons()).toEqual([])
    expect(buy('decor-plant', 0)).toBe('이미 쓴 쿠폰이에요.')
  })

  it('창업 자금에는 못 써요', () => {
    earn(10)
    syncAwards()
    store.career.rank = 'senior'
    const fund = shopItemById['startup-company']!
    expect(cannotBuy(fund, 0)).toBe('창업 자금에는 쿠폰을 못 써요.')
    expect(priceWith(fund, 0)).toBe(fund.price)
    expect(store.coupons[0]!.used).toBe(false)
  })

  it('업적 물건은 업적을 얻으면 책상으로 (불러온 세이브도 다음 아침에)', () => {
    store.achievements['contest-1'] = 'Day 5'
    emit('day.started', { day: 31 })
    expect(store.desk.owned).toContain('ach-trophy')
  })
})
