import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cast } from '../data/blackCast'
import { companyEvents } from '../data/calendar'
import { cutsceneById, cutsceneInfo } from '../data/cutscenes'
import { dinnerVariants, promoRanks, promoSceneId } from '../data/cutscenes/events'
import { leaveOffice } from '../game/career'
import { afterCut } from '../game/cutscene'
import { playNextCall, quietAtHome, quietMoment } from '../game/discipline'
import { emit } from '../game/events'
import { installEventCutRules } from '../game/eventCuts'
import { awayAllDay } from '../game/officeLife'
import { advance, choose, stage } from '../game/scene'
import type { SceneDef } from '../game/scene'
import { sceneArt } from '../game/sceneArt'
import { buy } from '../game/shop'
import { initialProgress, store } from '../game/store'

beforeAll(() => installEventCutRules())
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
  cast.black = false
  store.career.day = 12
  store.wallet.cash = 10_000_000
})

const cuts = () =>
  store.discipline.queue.filter((q) => q.type === 'cut') as { id: string; arg?: string; home?: boolean }[]
const lines = (def: SceneDef) => def.steps.filter((s) => 'say' in s).length
const tick = () => new Promise((r) => setTimeout(r, 0))

async function playAll() {
  let done = false
  const run = (async () => {
    while (await playNextCall({ delay: () => Promise.resolve() }));
  })().then(() => (done = true))
  for (let i = 0; i < 2000 && !done; i++) {
    await tick()
    if (stage.choices) choose(0)
    else if (stage.line) advance()
  }
  await run
}

describe('진급', () => {
  it('진급하면 그 직급 장면이 큐에 (인턴은 없음)', () => {
    for (const rank of promoRanks) emit('career.promoted', { from: 'intern', to: rank })
    emit('career.promoted', { from: 'x', to: 'intern' })
    expect(cuts().map((c) => c.id)).toEqual(promoRanks.map(promoSceneId))
  })

  it('축하는 짧게: 그림 + 3~6줄, 블랙기업은 그림 없이', () => {
    for (const rank of promoRanks) {
      const def = cutsceneById[promoSceneId(rank)]!()
      expect(def.steps.some((s) => 'art' in s && s.art === `promo-${rank}`)).toBe(true)
      expect(lines(def)).toBeGreaterThanOrEqual(3)
      expect(lines(def)).toBeLessThanOrEqual(6)
    }
    cast.black = true
    for (const rank of promoRanks) expect(cutsceneById[promoSceneId(rank)]!().steps.some((s) => 'art' in s)).toBe(false)
  })
})

describe('대회 · 캡스톤', () => {
  it('사내 대회: 1등은 그림 장면, 2 · 3등은 짧은 판, 4등부터는 없음', () => {
    emit('contest.finished', { day: 12, score: 90, rank: 1 })
    emit('contest.finished', { day: 12, score: 70, rank: 3 })
    emit('contest.finished', { day: 12, score: 40, rank: 4 })
    expect(cuts()).toEqual([
      { type: 'cut', id: 'contest-first' },
      { type: 'cut', id: 'contest-podium', arg: 'rank=3' },
    ])
    expect(cutsceneById['contest-first']!().steps.some((s) => 'art' in s)).toBe(true)
    const podium = cutsceneById['contest-podium']!('rank=3')
    expect(podium.steps.some((s) => 'say' in s && s.text.includes('3등'))).toBe(true)
    expect(podium.steps.some((s) => 'art' in s)).toBe(false)
  })

  it('캡스톤: 입상하면 그림, 아니면 짧은 위로', () => {
    emit('capstone.finished', { round: 1, rank: 2, prize: 2_000_000 })
    emit('capstone.finished', { round: 2, rank: 5, prize: 0 })
    expect(cuts().map((c) => c.id)).toEqual(['capstone-award', 'capstone-result'])
    const award = cutsceneById['capstone-award']!('rank=2')
    expect(award.steps.some((s) => 'say' in s && s.text.includes('우수상'))).toBe(true)
    expect(award.steps.some((s) => 'art' in s && s.art === 'capstone-win')).toBe(true)
  })
})

describe('회식', () => {
  it('낮에 사면 그날 퇴근해서 집에서, 묶음 dinner 에서 하나', async () => {
    expect(buy('dinner-team')).toBeNull()
    expect(cuts()).toHaveLength(0)
    expect(store.eventCuts.dinner).toEqual({ day: 12, kind: 'team' })
    leaveOffice()
    store.view = 'home'
    const [call] = cuts()
    expect(call!.home).toBe(true)
    expect(dinnerVariants.filter((v) => v.id !== 'dinner-black').map((v) => v.id)).toContain(call!.id)
    expect(call!.arg).toContain('kind=team')
    expect(store.eventCuts.dinner).toBeNull()
    // Home: the evening scene can play; at work it waits.
    expect(quietAtHome()).toBe(true)
    await playAll()
    expect(store.discipline.queue).toHaveLength(0)
  })

  it('집에서 기다리는 회식 장면은 출근해서 나오지 않아요 (다른 장면은 그대로)', async () => {
    store.discipline.queue.push({ type: 'cut', id: 'dinner-toast', arg: 'kind=team', home: true })
    store.discipline.queue.push({ type: 'cut', id: 'contest-podium', arg: 'rank=2' })
    expect(quietMoment()).toBe(true)
    await playAll()
    expect(cuts().map((c) => c.id)).toEqual(['dinner-toast'])
  })

  it('같은 날 산 회식이 아니면 버려요, 집에서 사면 바로', () => {
    store.eventCuts.dinner = { day: 11, kind: 'team' }
    leaveOffice()
    expect(cuts()).toHaveLength(0)
    store.home.at = true
    store.career.day = 13
    store.shop.used = {}
    buy('dinner-team')
    expect(cuts()[0]!.home).toBe(true)
  })

  it('전체 회식 그림 · 블랙기업은 2차 변형 (가면 컨디션 −, 빠지면 마도진 −)', () => {
    const all = cutsceneById['dinner-toast']!('kind=all')
    expect(all.steps.some((s) => 'art' in s && s.art === 'dinner-all')).toBe(true)
    cast.black = true
    store.eventCuts.dinner = { day: 12, kind: 'team' }
    leaveOffice()
    expect(cuts()[0]!.id).toBe('dinner-black')
    const condition = store.condition.value
    const devil = store.affinity.devil
    afterCut['dinner-black']!({ id: 'dinner-black', picked: ['go'], skipped: false })
    expect(store.condition.value).toBe(condition - 8)
    expect(store.affinity.devil).toBe(devil + 1)
    afterCut['dinner-black']!({ id: 'dinner-black', picked: ['excuse'], skipped: false })
    expect(store.affinity.devil).toBe(devil)
  })
})

describe('휴가', () => {
  it('호캉스 · 제주: 다음 날 아침, 출근한 동료가 물어봐요', () => {
    store.shop.used = {}
    expect(buy('hotel')).toBeNull()
    emit('day.started', { day: 12 })
    expect(cuts()).toHaveLength(0)
    store.career.day = 13
    emit('day.started', { day: 13 })
    const [call] = cuts()
    expect(call!.id).toBe('vacation-hotel')
    const who = /who=(\w+)/.exec(call!.arg!)![1]!
    expect(awayAllDay(who as never, 13)).toBe(false)
    const def = cutsceneById['vacation-hotel']!(call!.arg)
    expect(def.steps.some((s) => 'art' in s && s.art === 'vacation-hotel')).toBe(true)
    expect(def.steps.some((s) => 'enter' in s && s.enter === who)).toBe(true)
    expect(cutsceneById['vacation-trip']!('who=none').steps.some((s) => 'enter' in s)).toBe(false)
  })
})

describe('앨범', () => {
  it('이벤트 · 회사 장면이 앨범에 있고, 그림 id 가 모두 있는 그림', () => {
    const ids = ['promo-junior', 'contest-first', 'capstone-award', 'dinner-toast', 'vacation-trip', 'black-transfer']
    for (const id of ids)
      expect(
        cutsceneInfo.some((c) => c.id === id),
        id,
      ).toBe(true)
    for (const e of companyEvents) expect(cutsceneInfo.find((c) => c.id === e.scene.id)?.group).toBe('company')
    for (const c of cutsceneInfo) if (c.art) expect(sceneArt[c.art], c.id).toBeTruthy()
  })

  it('회사 행사는 재생하면 앨범에 기록돼요', async () => {
    const { gallery, resetGallery } = await import('../game/gallery')
    resetGallery()
    store.discipline.queue.push({ type: 'event', id: 'welcome' })
    await playAll()
    expect(gallery.scenes['event-welcome']).toBeTruthy()
  })
})
