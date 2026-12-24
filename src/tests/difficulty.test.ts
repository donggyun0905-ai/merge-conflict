import { afterEach, describe, expect, it } from 'vitest'
import { ranks } from '../data/ranks'
import { drawWork } from '../game/black'
import { store } from '../game/store'
import { missionById, missions } from '../missions'
import { difficulty, worded } from '../missions/difficulty'
import { effort } from '../missions/effort'
import { hintTiers } from '../missions/hintTiers'

afterEach(() => (difficulty.now = 'normal'))

const of = (rank: string) => missions.filter((m) => m.rank === rank && !m.id.startsWith('edu-'))
const steps = (rank: string) => of(rank).flatMap((m) => m.steps.map((s) => ({ m, s, parts: hintTiers(m, s) })))

describe('난이도', () => {
  it('글 하나에 두 말: 매우 쉬움은 앞의 것, 기본은 뒤의 것 (없으면 뺀다)', () => {
    expect(worded('고치기: ⟦캐시를 비운다¦자꾸 자란다⟧ (a.py)', 'easy')).toBe('고치기: 캐시를 비운다 (a.py)')
    expect(worded('고치기: ⟦캐시를 비운다¦자꾸 자란다⟧ (a.py)', 'normal')).toBe('고치기: 자꾸 자란다 (a.py)')
    expect(worded('주문만 ⟦(취소는 빼고)⟧ 세기', 'normal')).toBe('주문만 세기')
  })

  it('표시 글자는 어느 난이도에서도 화면에 나오지 않는다', () => {
    for (const how of ['easy', 'normal'] as const) {
      difficulty.now = how
      for (const m of missions) {
        const all = [m.title, m.summary, ...m.steps.map((s) => s.label), ...m.solution.map((s) => s.title)]
        for (const s of m.steps) all.push(s.hint, s.gui ?? '', ...hintTiers(m, s))
        expect(all.join('\n'), m.id).not.toMatch(/[⟦⟧¦]/)
      }
    }
  })

  it('하던 업무의 말도 바로 바뀐다', () => {
    const step = missionById['black-memory-truth']!.steps[3]!
    expect(step.label).toContain('요청이 올 때마다 자라고')
    difficulty.now = 'easy'
    expect(step.label).toContain('가장 오래 안 쓴 것부터 버리기')
  })

  it('두 난이도의 말은 고칠 파일과 테스트 이름이 같다', () => {
    const names = (label: string) => [...new Set(label.match(/\b[\w./-]+\.(py|sh|ya?ml|txt|md)\b/g) ?? [])].sort()
    for (const m of missions) {
      const now = m.steps.map((s) => names(s.label))
      difficulty.now = 'easy'
      m.steps.forEach((s, i) => expect(now[i], `${m.id} ${i + 1}`).toEqual(expect.arrayContaining(names(s.label))))
      difficulty.now = 'normal'
    }
  })
})

describe('나눠 주는 힌트', () => {
  it('매우 쉬움은 힌트를 한 번에 다 준다', () => {
    difficulty.now = 'easy'
    for (const m of missions) for (const s of m.steps) expect(hintTiers(m, s)).toEqual([s.hint])
  })

  it('모든 단계에 힌트가 하나는 있고, 셋을 넘지 않는다', () => {
    for (const m of missions)
      for (const s of m.steps) {
        const parts = hintTiers(m, s)
        expect(parts.length, m.id).toBeGreaterThan(0)
        expect(parts.length, m.id).toBeLessThanOrEqual(3)
      }
  })

  it('주니어는 끝까지 물으면 명령까지 나온다', () => {
    for (const { m, s, parts } of steps('주니어'))
      for (const code of s.hint.match(/`[^`]+`/g) ?? []) expect(parts.join(' '), m.id).toContain(code)
  })

  it('시니어 · 리드 · CTO 힌트에는 값까지 든 조회 명령이 없다', () => {
    for (const rank of ['시니어', '리드', 'CTO'])
      for (const { m, parts } of steps(rank))
        for (const code of parts.join(' ').match(/`[^`]+`/g) ?? [])
          expect(code, m.id).not.toMatch(/\bSELECT\b.*\bFROM [a-z_]+|\bawk .*'\{|\bgrep .*\w+ \S+\.log/)
  })

  it('리드 · CTO 는 둘까지만', () => {
    for (const rank of ['리드', 'CTO'])
      for (const { m, parts } of steps(rank)) expect(parts.length, m.id).toBeLessThan(3)
  })
})

it('하드에서 뽑은 업무는 직급마다 쉬운 것부터 온다', () => {
  drawWork()
  for (const { id } of ranks) {
    const works = (store.black.drawn?.[id] ?? []).map((x) => effort(missionById[x]!))
    expect(works, id).toEqual([...works].sort((a, b) => a - b))
  }
  expect(Object.keys(store.black.drawn ?? {}).length).toBeGreaterThan(2)
})
