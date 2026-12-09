import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { ACQUIRE_PCT, SELL_BACK, companies, companyById } from '../data/companies'
import { cutsceneById } from '../data/cutscenes'
import { companyMissions, hardById, hardMissions } from '../data/hard'
import {
  buyStake,
  dividendOf,
  investBlocker,
  maxBuy,
  ownedMissions,
  owns,
  payDividends,
  pctPrice,
  sellStake,
  stakeOf,
} from '../game/companies'
import { companyBoard, hardBoard, hardState, startHard } from '../game/hard'
import { inherit } from '../game/heir'
import { hardCleared } from '../game/look'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import type { Progress } from '../game/store'
import { freshDisk, testWorkspace } from './helpers'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { title: false, introSeen: true })
  store.career.day = 30
  store.career.rank = 'lead'
  store.wallet.cash = 1_000_000_000
})

const brain = companyById.brain

describe('회사 데이터 (8-11)', () => {
  it('사용자 프로젝트 9곳, 1억 ~ 5억, 회사마다 일 둘', () => {
    expect(companies).toHaveLength(9)
    expect(new Set(companies.map((c) => c.repo)).size).toBe(9)
    for (const c of companies) {
      expect(c.price, c.id).toBeGreaterThanOrEqual(100_000_000)
      expect(c.price, c.id).toBeLessThanOrEqual(500_000_000)
      expect(c.price % 100, c.id).toBe(0)
      expect(c.missions, c.id).toHaveLength(2)
      for (const id of c.missions) expect(hardById[id]?.company, id).toBe(c.id)
    }
    expect(companyMissions).toHaveLength(18)
  })

  it('게임 글에 이메일 · 이모지가 없다', () => {
    const text = JSON.stringify([companies, companyMissions])
    expect(text).not.toMatch(/[\w.+-]+@[\w-]+\.[\w.]+/)
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u)
  })

  it('회사 일은 하드 업무 게시판에 섞이지 않는다', () => {
    expect(hardMissions.some((m) => m.company)).toBe(false)
    expect(hardBoard.value).toHaveLength(hardMissions.length)
  })
})

describe('투자 탭', () => {
  it('리드부터, 창업 루트는 창업하면 바로', () => {
    store.career.rank = 'senior'
    expect(investBlocker()).toContain('리드')
    expect(buyStake('brain', 1)).toContain('리드')
    store.path.id = 'founder'
    expect(investBlocker()).toBeNull()
    store.path.id = 'cto'
    store.career.rank = 'cto'
    expect(investBlocker()).toBeNull()
  })

  it('1% 씩 고정 값, 돈이 모자라면 안 사진다', () => {
    const cash = store.wallet.cash
    expect(buyStake('brain', 10)).toBeNull()
    expect(stakeOf('brain')).toBe(10)
    expect(store.wallet.cash).toBe(cash - pctPrice(brain) * 10)
    store.wallet.cash = pctPrice(brain) - 1
    expect(maxBuy(brain)).toBe(0)
    expect(buyStake('brain', 1)).toBe('잔액이 모자라요.')
    expect(buyStake('brain', 0)).not.toBeNull()
  })

  it('100% 를 넘게는 못 산다', () => {
    expect(buyStake('notes', 100)).toBeNull()
    expect(buyStake('notes', 1)).toContain('남은 지분')
  })

  it('51% 가 되면 인수: 컷신, 회사 일이 포털에, 동료 메시지', () => {
    expect(buyStake('brain', ACQUIRE_PCT - 1)).toBeNull()
    expect(owns('brain')).toBe(false)
    expect(companyBoard.value).toHaveLength(0)
    expect(hardState(hardById['co-brain-topics']!)).toBe('company')

    expect(buyStake('brain', 1)).toBeNull()
    expect(owns('brain')).toBe(true)
    expect(store.companies.owned.brain).toBe(30)
    expect(store.discipline.queue.at(-1)).toEqual({ type: 'cut', id: 'company-acquire', arg: 'id=brain' })
    expect(ownedMissions.value.map((m) => m.id)).toEqual(brain.missions)
    expect(companyBoard.value.map((r) => r.state)).toEqual(['open', 'open'])
    expect(store.messages.at(-1)!.text).toContain('데이터브레인')

    // More shares later do not buy it again.
    const queued = store.discipline.queue.length
    expect(buyStake('brain', 5)).toBeNull()
    expect(store.discipline.queue.length).toBe(queued)
  })

  it('인수 전에는 90% 로 돌려주고, 인수한 회사는 못 판다', () => {
    buyStake('side', 20)
    const cash = store.wallet.cash
    expect(sellStake('side', 5)).toBeNull()
    expect(stakeOf('side')).toBe(15)
    expect(store.wallet.cash).toBe(cash + Math.round(pctPrice(companyById.side) * 5 * SELL_BACK))
    expect(sellStake('side', 99)).not.toBeNull()
    buyStake('side', 40)
    expect(owns('side')).toBe(true)
    expect(sellStake('side', 1)).toContain('팔지 않아요')
  })

  it('회사 일은 직급 · 숙련도와 상관없이, 하드 업무와 한 번에 하나', () => {
    buyStake('commute', ACQUIRE_PCT)
    store.career.rank = 'intern'
    const t = testWorkspace(freshDisk())
    expect(startHard(t.ws, 'co-commute-files')).toBe(true)
    expect(store.messages.at(-1)!.text).toContain('맑은 출근길 업무 · ')
    expect(hardState(hardById['co-commute-cache']!)).toBe('busy')
    // Clearing a company's job does not count toward the hard-mission clothes.
    store.hard.cleared['co-commute-files'] = 30
    expect(hardCleared()).toBe(0)
  })
})

describe('분기 배당', () => {
  it('리뷰 주기마다 첫 아침, 한 번만', () => {
    buyStake('jejari', 60)
    buyStake('spec', 10)
    const every = balance.review.everyDays
    const expected = dividendOf(companyById.jejari, 60) + dividendOf(companyById.spec, 10)
    expect(expected).toBeGreaterThan(0)
    const cash = store.wallet.cash
    expect(payDividends(every)).toBe(0)
    expect(payDividends(every + 1)).toBe(expected)
    expect(payDividends(every + 1)).toBe(0)
    expect(store.wallet.cash).toBe(cash + expected)
    expect(store.messages.at(-1)!.text).toContain('분기 배당')
    // Small: well under a percent of the stake a quarter.
    expect(dividendOf(companyById.jejari, 60)).toBeLessThan(companyById.jejari.price * 0.6 * 0.01)
  })
})

describe('2세가 물려받기', () => {
  it('지분과 인수한 회사는 그대로, 인수 날은 1일로, 회사 일은 다시', () => {
    buyStake('lifecoach', 70)
    buyStake('spec', 12)
    store.hard.cleared['co-life-steps'] = 30
    store.companies.paidDay = 21
    const p = JSON.parse(JSON.stringify(store)) as Progress
    const child = inherit(p, '아이')
    expect(child.companies.stake).toEqual({ lifecoach: 70, spec: 12 })
    expect(child.companies.owned).toEqual({ lifecoach: 1 })
    expect(child.companies.paidDay).toBe(0)
    expect(child.hard.cleared).toEqual({})
  })
})

describe('인수 컷신', () => {
  it('그 회사 이름과 대표의 말, 사용자가 고른 악수 그림', () => {
    const def = cutsceneById['company-acquire']!('id=brain')
    expect(def.title).toContain('데이터브레인')
    expect(def.steps.some((s) => 'art' in s && s.art === 'acquire-generic')).toBe(true)
    expect(JSON.stringify(def.steps)).toContain(brain.ceoLine)
  })
})
