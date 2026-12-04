import { describe, expect, it } from 'vitest'
import { desktopReactions, homeReactions, officeReactions, pickLine, timeOfDay } from '../data/reactions'
import type { ReactionContext } from '../data/reactions'

const base: ReactionContext = {
  clock: 10 * 60,
  day: 3,
  condition: 80,
  coffeeToday: 0,
  cash: 50_000,
  rank: '인턴',
  incident: false,
  unread: 0,
  hasWork: true,
  affinity: { angel: 50, devil: 50 },
  payIn: 2,
}
const situations: ReactionContext[] = [
  base,
  { ...base, clock: 23 * 60, condition: 10, coffeeToday: 3, incident: true, unread: 4, payIn: 0 },
  { ...base, clock: 6 * 60, cash: 1000, affinity: { angel: 90, devil: 10 }, hasWork: false, day: 30 },
]

describe('사물 반응', () => {
  it('모든 사물이 어떤 상황에서도 한 줄 이상 말한다', () => {
    for (const table of [officeReactions, homeReactions, desktopReactions]) {
      for (const [id, lines] of Object.entries(table)) {
        for (const ctx of situations) {
          const said = lines(ctx).filter(Boolean)
          expect(said.length, id).toBeGreaterThan(0)
          for (const line of said) expect(typeof line === 'string' && line.trim().length > 0, id).toBe(true)
        }
      }
    }
  })

  it('다시 누르면 다음 대사로 넘어간다', () => {
    const first = pickLine(officeReactions.books!, base, 'test:books')
    const second = pickLine(officeReactions.books!, base, 'test:books')
    expect(second).not.toBe(first)
  })

  it('시간대에 따라 창밖이 바뀐다', () => {
    expect(timeOfDay(8 * 60)).toBe('morning')
    expect(timeOfDay(18 * 60)).toBe('evening')
    expect(timeOfDay(23 * 60)).toBe('night')
    expect(pickLine(officeReactions.window!, { ...base, clock: 23 * 60 }, 'test:window')).toContain('깜깜')
  })

  it('커피를 안 마셨으면 머그는 비어 있다', () => {
    expect(pickLine(officeReactions.mug!, base, 'test:mug')).toContain('비어')
  })
})

describe('침대', () => {
  it('밤늦게 누르면 늦었다고 한다', () => {
    expect(pickLine(homeReactions.bed!, { ...base, clock: 23 * 60 + 59 }, 'test:bed')).toContain('늦었다')
  })
})
