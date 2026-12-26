import { beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { campaign } from '../data/campaign'
import { blackRequirements, promotionFrom } from '../data/promotions'
import type { PromotionContext } from '../data/promotions'
import type { RankId } from '../data/ranks'
import { heldBack, onBlack, startBlack } from '../game/black'
import { nextTrackMission, quietMorning } from '../game/rules'
import { chapterById } from '../data/textbook'
import { missionById } from '../missions'
import { roundOn } from '../game/capstone'
import { initialProgress, store } from '../game/store'

/**
 * How fast a career goes when the player does each morning's job that day and keeps up with the rest
 * (affinity, wiki, emergencies): the mornings with nothing handed out, by rank.
 */
function career(): Record<string, number> {
  const empty: Record<string, number> = {}
  let capstones = 0
  for (let day = store.career.day; day < 400 && store.career.rank !== 'cto'; day++) {
    store.career.day = day
    const rank = store.career.rank
    const def = promotionFrom[rank]!
    const c: PromotionContext = {
      day,
      own: () => [],
      held: heldBack,
      done: (id) => !!store.records[id],
      stars: 99,
      affinity: { angel: 100, devil: 100 },
      lastGrade: 'S',
      incidentsResolved: 99,
      learned: 99,
      reviews: Math.floor((day - 1) / balance.review.everyDays),
      capstones,
    }
    if (roundOn(day) === day) capstones++
    if (((onBlack() && blackRequirements[rank]) || def.requirements).every((r) => r.met(c))) {
      store.career.rank = def.to
      continue
    }
    const planned = onBlack() ? [] : (campaign.find((d) => d.day === day)?.missions ?? [])
    const todo = planned.length ? planned : [nextTrackMission()].filter((id) => id !== null)
    for (const id of todo) store.records[id] = { doneAt: '', runs: 0, stars: 0, bestSeconds: null, bestCommands: null }
    if (!todo.length) empty[rank] = (empty[rank] ?? 0) + 1
  }
  if (process.env.SHOW) console.log(store.career.day, JSON.stringify(empty))
  return empty
}

beforeEach(() => void Object.assign(store, initialProgress()))

describe('빈 아침', () => {
  const few = (empty: Record<string, number>, most: Partial<Record<RankId, number>>) => {
    for (const [rank, n] of Object.entries(most)) expect(empty[rank] ?? 0, rank).toBeLessThanOrEqual(n)
  }

  it('일반 루트: 새 업무가 없는 아침이 직급마다 2주를 넘지 않고, 리드까지 모두 끝난다', () => {
    few(career(), { junior: 7, mid: 14, senior: 14, lead: 14 })
    expect(store.career.rank).toBe('cto')
  })

  it('빈 아침에는 약한 곳 · 하드 업무 · 별이 적은 업무를 하나씩 권한다', () => {
    store.career.rank = 'mid'
    store.career.day = 58
    const job = 'vip-upgrade-reporters'
    store.records[job] = { doneAt: '', runs: 0, stars: 1, bestSeconds: null, bestCommands: null }
    store.weak = { 'redis-cache': { points: 4, why: { exam: 2 }, day: 50 } }
    for (const s of ['python', 'sql', 'linux', 'git', 'duck'] as const) store.mastery.level[s] = 100
    const text = quietMorning()![0]!.text
    expect(text).toContain(chapterById['redis-cache']!.title)
    expect(text).toContain('하드 업무: 「')
    expect(text).toContain(missionById[job]!.title)
  })

  it('블랙기업 경력직도 마찬가지', () => {
    startBlack()
    few(career(), { mid: 5, senior: 7, lead: 7 })
    expect(store.career.rank).toBe('cto')
    expect(store.career.day).toBeLessThanOrEqual(46)
  })
})
