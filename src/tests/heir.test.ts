import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { cast } from '../data/blackCast'
import { cutsceneById } from '../data/cutscenes'
import { defaultLook } from '../data/looks'
import { staffById } from '../data/staff'
import { titleById } from '../data/titles'
import { emit } from '../game/events'
import {
  applyHeir,
  familyTip,
  generation,
  heirArg,
  heirBlocker,
  heirCash,
  inherit,
  legacy,
  parent,
  prepareHeir,
  takePendingHeir,
  tipBlocker,
  wordOn,
} from '../game/heir'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import type { Progress } from '../game/store'

const COST = balance.heir.cost
const snapshot = () =>
  JSON.parse(
    JSON.stringify(Object.fromEntries(Object.keys(initialProgress()).map((k) => [k, store[k as keyof Progress]]))),
  ) as Progress

/** A first-generation player who reached the CTO ending with things worth keeping. */
function veteran() {
  Object.assign(store, initialProgress(), { title: false, introSeen: true })
  store.profile.name = '김선배'
  store.career = { day: 160, rank: 'cto' }
  store.ending.seen = true
  store.ending.day = 150
  store.wallet.cash = COST + 40_000_000
  store.look = { ...defaultLook, hairColor: '#5a6672' }
  store.house = {
    place: 'apartment',
    deposit: 70_000_000,
    movedDay: 120,
    lived: ['studio', 'apartment'],
    invitedDay: 130,
  }
  store.desk.owned = ['mug-sky']
  store.desk.plants = { cactus: { day: 140, streak: 9 } }
  store.pc.wallpaper = 'wp-night'
  store.shop.owned = { 'look-cardigan': 40, 'dinner-team': 90 }
  store.shop.used = { 'dinner-team': 90 }
  store.titles = ['데이터의 친구']
  store.achievements = { 'first-mission': 'Day 1', 'incident-5': 'Day 90' }
  store.coupons = [{ at: 10, pct: 5, used: true }]
  store.stocks.day = 160
  store.stocks.held = { dativus: { qty: 10, avg: 40_000 } }
  store.stocks.shock = { dativus: -0.04 }
  store.affinity = { angel: 95, devil: 80 }
  store.records = { 'git-1': { finishedDay: 2 } } as never
  store.notes.items = [{ id: 'n1', title: '메모', body: 'x', template: 'blank', created: 1, updated: 1 }] as never
}

beforeAll(() => installRules())
beforeEach(() => {
  localStorage.clear()
  veteran()
})

describe('다음 세대가 열리는 때', () => {
  it('엔딩을 봐야, 5,000만 원이 있어야, 장애가 없어야', () => {
    expect(heirBlocker()).toBeNull()
    store.ending.seen = false
    expect(heirBlocker()).toBe('엔딩을 본 뒤에 열려요.')
    store.ending.seen = true
    store.wallet.cash = COST - 1
    expect(heirBlocker()).toMatch(/5,000만 원이 있어야 해요/)
    store.wallet.cash = COST
    store.incident = { id: 'db-delete', startedAt: 600, deadline: 840, done: [false] }
    expect(heirBlocker()).toBe('장애가 끝난 뒤에 해요.')
  })

  it('아이 돈: 값을 낸 뒤 남은 돈의 절반 (천 원 단위)', () => {
    expect(heirCash(COST + 40_000_000)).toBe(20_000_000)
    expect(heirCash(COST + 1_234_567)).toBe(617_000)
    expect(heirCash(COST - 5)).toBe(0)
  })
})

describe('물려받는 것 · 처음부터인 것 (inherit)', () => {
  it('물려받아요: 돈 절반 · 집과 보증금 · 책상 · PC · 산 옷 · 칭호 · 업적 · 쿠폰 · 주식', () => {
    const c = inherit(snapshot(), '김아이')
    expect(c.profile.name).toBe('김아이')
    expect(c.wallet.cash).toBe(20_000_000)
    expect(c.house).toMatchObject({ place: 'apartment', deposit: 70_000_000, lived: ['studio', 'apartment'] })
    expect(c.desk.owned).toEqual(['mug-sky'])
    expect(c.pc.wallpaper).toBe('wp-night')
    expect(Object.keys(c.shop.owned)).toEqual(['look-cardigan', 'dinner-team'])
    expect(c.titles).toContain('데이터의 친구')
    expect(c.achievements).toEqual({ 'first-mission': 'Day 1', 'incident-5': 'Day 90' })
    expect(c.coupons).toEqual([{ at: 10, pct: 5, used: true }])
    expect(c.stocks.held).toEqual({ dativus: { qty: 10, avg: 40_000 } })
  })

  it('처음부터예요: 직급 · 날짜 · 업무 · 호감도 · 노트 · 얼굴, 그리고 날짜를 기억하는 칸', () => {
    const c = inherit(snapshot(), '김아이')
    const fresh = initialProgress()
    expect(c.career).toEqual(fresh.career)
    expect(c.path).toEqual(fresh.path)
    expect(c.ending).toEqual(fresh.ending)
    expect(c.affinity).toEqual(fresh.affinity)
    expect(c.records).toEqual({})
    expect(c.notes.items).toEqual([])
    expect(c.look).toEqual(defaultLook)
    expect(c.wallet.ledger).toEqual([])
    // Days start over: nothing waits for Day 160.
    expect(c.house.movedDay).toBeNull()
    expect(c.house.invitedDay).toBeNull()
    expect(c.desk.plants).toEqual({})
    expect(c.shop.owned['dinner-team']).toBe(1)
    expect(c.shop.used).toEqual({})
    expect(c.stocks.day).toBe(0)
    expect(c.stocks.shock).toEqual({})
    expect(c.introSeen).toBe(true)
  })

  it('세대 · 부모 기록 · 세대 칭호 (2대째 → 3대째)', () => {
    const c2 = inherit(snapshot(), '김아이')
    expect(c2.legacy.generation).toBe(2)
    expect(c2.legacy.parents).toEqual([{ name: '김선배', look: store.look, path: 'cto', rank: 'cto', day: 160 }])
    expect(c2.titles).toContain(titleById['t-heir-2']!.name)
    expect(c2.titleWorn).toBe('t-heir-2')
    Object.assign(store, c2, { career: { day: 200, rank: 'lead' }, ending: { seen: true, day: 190, epilogue: false } })
    const c3 = inherit(snapshot(), '김손주')
    expect(c3.legacy.generation).toBe(3)
    expect(c3.legacy.parents.map((p) => p.name)).toEqual(['김선배', '김아이'])
    expect(c3.titles).toEqual(expect.arrayContaining(['2대째 개발자', '3대째 개발자']))
  })

  it('8-10 전 세이브 (legacy 없음) 는 1대예요', () => {
    const old = snapshot() as Partial<Progress>
    delete old.legacy
    delete (store as Partial<Progress>).legacy
    expect(generation()).toBe(1)
    expect(parent()).toBeNull()
    expect(legacy().parents).toEqual([])
    expect(inherit(old as Progress, '김아이').legacy.generation).toBe(2)
  })
})

describe('새로고침을 넘어서 (prepare → take → apply)', () => {
  it('막혀 있으면 아무것도 남기지 않고, 이름이 있어야 해요', () => {
    store.ending.seen = false
    expect(prepareHeir('김아이')).toBe(false)
    store.ending.seen = true
    expect(prepareHeir('   ')).toBe(false)
    expect(takePendingHeir()).toBeNull()
  })

  it('남긴 시작은 한 번만 꺼내지고, 넣으면 아이의 첫날', () => {
    expect(prepareHeir('  김아이  ')).toBe(true)
    const p = takePendingHeir()!
    expect(takePendingHeir()).toBeNull()
    applyHeir(p)
    expect(store.profile.name).toBe('김아이')
    expect(store.career).toEqual({ day: 1, rank: 'intern' })
    expect(generation()).toBe(2)
    expect(parent()!.name).toBe('김선배')
    expect(heirArg()).toBe('parent=%EA%B9%80%EC%84%A0%EB%B0%B0&gen=2&path=cto&rank=cto')
  })
})

describe('고문 (부모)', () => {
  beforeEach(() => applyHeir(inherit(snapshot(), '김아이')))

  it('이서준은 몇 년 뒤라 선임 (2세부터, 직함만)', () => {
    expect(cast.later).toBe(true)
    expect(staffById.seojun.title).toBe('선임')
    expect(staffById.seojun.name).toBe('이서준')
    Object.assign(store, initialProgress())
    expect(cast.later).toBe(false)
    expect(staffById.seojun.title).toBe('인턴')
  })

  it('가끔 한마디: 같은 날은 같은 말, 사흘에 하루쯤, 1대에는 없음', () => {
    const days = Array.from({ length: 300 }, (_, i) => i + 2)
    const said = days.filter((d) => wordOn(d))
    expect(said.length).toBeGreaterThan(60)
    expect(said.length).toBeLessThan(140)
    expect(wordOn(said[0]!)).toBe(wordOn(said[0]!))
    expect(wordOn(said[0]!, null)).toBeNull()
    emit('day.started', { day: said[0]! })
    expect(store.legacy.word).toBe(wordOn(said[0]!))
  })

  it('집안 비법: 하는 단계가 있을 때 주 1회, 그 부분 명령 순서', () => {
    expect(tipBlocker()).toBe('지금 하는 업무 단계가 없어요.')
    store.incident = { id: 'db-delete', startedAt: 600, deadline: 840, done: [false, false, false] }
    expect(tipBlocker()).toBeNull()
    expect(familyTip()).toMatch(/^집안 비법/)
    expect(tipBlocker()).toBe('이번 주 비법은 이미 들었어요.')
    expect(familyTip()).toBeNull()
    store.career.day += balance.heir.tipEveryDays
    expect(tipBlocker()).toBeNull()
  })

  it('1대에는 고문이 없어요', () => {
    Object.assign(store, initialProgress())
    expect(tipBlocker()).toBe('고문이 없어요.')
  })
})

describe('첫 출근 장면', () => {
  it('부모 이름 · 세대 · 그림, 마도진은 부모 루트에 맞는 말', () => {
    const def = cutsceneById['heir-first-day']!('parent=%EA%B9%80%EC%84%A0%EB%B0%B0&gen=3&path=founder&rank=cto')
    const text = def.steps.map((s) => ('text' in s ? s.text : '')).join('\n')
    expect(text).toContain('김선배 님이')
    expect(text).toContain('3번째')
    expect(text).toContain('창업')
    expect(def.steps.some((s) => 'art' in s && s.art === 'heir-first-day')).toBe(true)
    expect(def.steps.some((s) => 'say' in s && s.say === 'seojun' && s.text.includes('선임'))).toBe(true)
  })
})
