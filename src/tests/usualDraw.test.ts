import { beforeEach, describe, expect, it } from 'vitest'
import { allTraining, campaign, rankTrack, swapPairs, trainingBefore, trainingFor } from '../data/campaign'
import { incidents } from '../data/incidents'
import { promotionFrom } from '../data/promotions'
import type { RankId } from '../data/ranks'
import { missionById } from '../missions'
import { effort } from '../missions/effort'
import { heldBack, holdUsual, neverGiven, trackOf, undrawnWork } from '../game/black'
import { promotionContext } from '../game/promotion'
import { quietIdeas } from '../game/rules'
import { store } from '../game/store'

const pairs = Object.values(swapPairs).flat()
const kept: Record<string, string> = {}
const ranks: RankId[] = ['junior', 'mid', 'senior', 'lead']
const done = () => ({ doneAt: '', runs: 0, stars: 0, bestSeconds: null, bestCommands: null })

beforeEach(() => {
  for (const k of Object.keys(kept)) delete kept[k]
  globalThis.localStorage = {
    getItem: (k: string) => kept[k] ?? null,
    setItem: (k: string, v: string) => void (kept[k] = v),
  } as unknown as Storage
  store.black.held = []
  store.records = {}
  store.career.rank = 'junior'
})

describe('짝', () => {
  it('같은 직급의 업무 둘이고, 한 업무는 한 짝에만 있다', () => {
    for (const [rank, list] of Object.entries(swapPairs))
      for (const id of list!.flat()) expect(rankTrack[rank as RankId], id).toContain(id)
    expect(new Set(pairs.flat()).size).toBe(pairs.length * 2)
  })

  it('기초 교육과, 긴급 장애가 기다리는 업무는 없다', () => {
    const waited = incidents.map((i) => i.after)
    for (const id of pairs.flat()) {
      expect(allTraining).not.toContain(id)
      expect(waited).not.toContain(id)
    }
  })

  it('둘의 크기가 두 배 넘게 다르지 않다', () => {
    for (const [a, b] of pairs) {
      const [x, y] = [effort(missionById[a]!), effort(missionById[b]!)]
      expect(Math.max(x, y) / Math.min(x, y), `${a} ${x} · ${b} ${y}`).toBeLessThan(2)
    }
  })
})

describe('판마다 섞기', () => {
  it('짝마다 하나만 빠지고, 다음 판에는 다른 쪽이 빠진다', () => {
    holdUsual()
    const first = [...store.black.held]
    expect(first).toHaveLength(pairs.length)
    for (const p of pairs) expect(p.filter((id) => first.includes(id))).toHaveLength(1)
    holdUsual()
    for (const id of store.black.held) expect(first).not.toContain(id)
  })

  it('어느 쪽이 빠져도 기초 교육은 모두 나온다', () => {
    for (const side of [0, 1]) {
      store.black.held = pairs.map((p) => p[side]!)
      const given = ranks.flatMap((r) => trackOf(r)).flatMap((id) => [...trainingFor(id, heldBack), id])
      for (const id of store.black.held) expect(given).not.toContain(id)
      const all = new Set([...campaign.flatMap((d) => d.missions), ...given])
      for (const id of allTraining) expect(all, id).toContain(id)
    }
  })

  it('빠진 업무가 없는 예전 세이브는 순서도 교육도 그대로다', () => {
    expect(trackOf('junior')).toEqual(rankTrack.junior)
    expect(trainingFor('cache-ttl-stale', heldBack)).toEqual(trainingBefore['cache-ttl-stale'])
  })

  it('진급은 이번 판에 나온 업무만 센다', () => {
    holdUsual()
    const all = promotionFrom.junior!.requirements.find((r) => r.label === '주니어 업무 모두 완료')!
    const track = trackOf('junior')
    for (const id of track.slice(1)) store.records[id] = done()
    expect(all.met(promotionContext())).toBe(false)
    store.records[track[0]!] = done()
    expect(all.met(promotionContext())).toBe(true)
  })

  it('안 나온 업무는 그 직급부터 기록실에서 풀 수 있고, 업무 없는 아침에 권한다', () => {
    holdUsual()
    const held = (r: RankId) => store.black.held.filter((id) => rankTrack[r]!.includes(id))
    expect(held('junior').every(undrawnWork)).toBe(true)
    expect(held('senior').some(undrawnWork)).toBe(false)
    expect(store.black.held.every(neverGiven)).toBe(true)
    expect(quietIdeas().join('\n')).toContain('이번 판에 안 나온 업무')
    store.career.rank = 'senior'
    expect(held('senior').every(undrawnWork)).toBe(true)
  })
})
