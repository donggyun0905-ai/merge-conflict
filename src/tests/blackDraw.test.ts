import { beforeAll, beforeEach, expect, it } from 'vitest'
import { blackExtra, blackPool, blackTrack, blackTrackUpTo } from '../data/campaign'
import type { RankId } from '../data/ranks'
import { drawWork, onBlack, ownWork, startBlack, trackOf, undrawnWork } from '../game/black'
import { requirementStatus } from '../game/promotion'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { missionById } from '../missions'

/** 판마다 다른 업무: a new game at the subsidiary draws part of a rank's work (2026-12-24 사용자 결정). */
beforeAll(() => installRules())
beforeEach(() => {
  localStorage.clear()
  Object.assign(store, initialProgress())
})

const RANKS = Object.keys(blackExtra) as RankId[]

it('한 판에 나오는 개수는 예전과 같고, 겹치지 않으며, 모두 있는 업무다', () => {
  startBlack()
  for (const rank of RANKS) {
    const own = ownWork(rank)
    expect(own).toHaveLength(blackTrack[rank]!.length)
    expect(new Set(own).size).toBe(own.length)
    for (const id of own) {
      expect(blackPool(rank)).toContain(id)
      expect(missionById[id]?.path, id).toBe('black')
    }
  }
})

it('몇 판이면 모든 업무를 한 번씩은 만난다', () => {
  for (const rank of RANKS) {
    localStorage.clear()
    const seen = new Set<string>()
    const games = Math.ceil(blackPool(rank).length / blackTrack[rank]!.length)
    for (let i = 0; i < games; i++) {
      drawWork()
      ownWork(rank).forEach((id) => seen.add(id))
    }
    expect(seen.size, rank).toBe(blackPool(rank).length)
  }
})

it('진급 요건은 이번 판에 나온 업무로 재고, 안 나온 것은 기록실에서 고를 수 있다', () => {
  startBlack()
  expect(onBlack()).toBe(true)
  const left = blackPool('mid').filter((id) => !ownWork('mid').includes(id))
  expect(left.length).toBeGreaterThan(0)
  for (const id of left) expect(undrawnWork(id), id).toBe(true)
  for (const id of ownWork('mid')) expect(undrawnWork(id), id).toBe(false)
  // Not yet: a rank above.
  for (const id of blackPool('senior')) expect(undrawnWork(id), id).toBe(false)
  for (const id of trackOf('mid'))
    store.records[id] = { doneAt: '', runs: 0, stars: 0, bestSeconds: null, bestCommands: null }
  expect(requirementStatus().find((r) => r.label.includes('자회사 미들 업무'))!.met).toBe(true)
})

it('예전 세이브는 처음 목록 그대로다', () => {
  startBlack()
  delete (store.black as Partial<typeof store.black>).drawn
  for (const rank of RANKS) expect(ownWork(rank)).toEqual(blackTrack[rank])
  expect(blackTrackUpTo('mid', 'mid')).toEqual(blackTrack.mid)
})
