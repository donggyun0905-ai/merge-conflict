import { beforeEach, describe, expect, it } from 'vitest'
import { judgeSw, swBlocks } from '../contest/swJudge'
import { swMockPairs, swProblemById, swProblems, swTemplate } from '../data/swTest'
import { appsFor } from '../os/windows'
import { initialProgress, store } from '../game/store'
import {
  MOCK_MINUTES,
  SOLVE_MASTERY,
  countCases,
  finishMock,
  grade,
  leaveMock,
  mockScore,
  mockSecondsLeft,
  startMock,
  stateOf,
  sw,
} from '../game/swTest'

beforeEach(() => {
  Object.assign(store, initialProgress())
  Object.assign(sw, { mode: 'practice', current: swProblems[0]!.id, states: {}, mock: null })
})

describe('SW역량테스트 문제', () => {
  it.each(swProblems.map((p) => [p.id, p] as const))(
    '%s: 모범 답안은 예제와 숨은 입력을 모두 통과하고 템플릿은 못 한다',
    async (_, p) => {
      for (const file of [p.sample, ...p.hidden]) {
        const r = await judgeSw(p.reference, file, 20_000)
        expect(r.error).toBeNull()
        expect(r.cases.filter((c) => !c.ok)).toEqual([])
        expect(r.cases.length).toBeGreaterThan(0)
      }
      const empty = await judgeSw(swTemplate, p.hidden[0]!, 20_000)
      expect(empty.cases.some((c) => !c.ok)).toBe(true)
    },
    120_000,
  )

  it('모의고사 짝은 시뮬레이션 하나와 탐색 하나', () => {
    for (const [a, b] of swMockPairs) {
      expect(swProblemById[a]!.kind).toBe('sim')
      expect(['graph', 'backtrack']).toContain(swProblemById[b]!.kind)
    }
  })

  it('#번호 덩어리로 비교하고 빈 줄 · 여분 공백은 보지 않는다', () => {
    const b = swBlocks('#1 5\n\n#2\n1  2 \n3 4\n')
    expect(b.get(1)).toBe('5')
    expect(b.get(2)).toBe('1 2\n3 4')
  })

  it('오류를 알려 준다 (시간 초과는 브라우저 워커에서만)', async () => {
    const file = swProblemById['cable-maze']!.sample
    const boom = await judgeSw('x = int("a")', file)
    expect(boom.error).toContain('ValueError')
  }, 60_000)

  it('코딩테스트 연습 앱은 인턴부터 있다', () => {
    expect(appsFor('intern').map((a) => a.id)).toContain('swtest')
  })
})

describe('연습과 모의고사', () => {
  it('숨은 케이스를 모두 맞히면 통과로 남고 Python 숙련도가 조금 오른다', async () => {
    const p = swProblemById['rotate-rack']!
    const before = store.mastery.level.python ?? 0
    stateOf(p.id).code = swTemplate
    await grade(p.id)
    expect(store.swTest.solved).toEqual([])
    stateOf(p.id).code = p.reference
    await grade(p.id)
    expect(stateOf(p.id).passed).toBe(countCases(p.id))
    expect(store.swTest.solved).toEqual([p.id])
    expect(store.mastery.level.python).toBe(before + SOLVE_MASTERY)
    await grade(p.id)
    expect(store.mastery.level.python).toBe(before + SOLVE_MASTERY)
  }, 60_000)

  it(`모의고사: 2문제 · ${MOCK_MINUTES}분, 가장 좋은 채점이 남고 끝나면 기록된다`, async () => {
    const t0 = 1_000_000
    startMock(t0)
    expect(sw.mode).toBe('mock')
    const [a, b] = sw.mock!.problems as [string, string]
    expect([a, b]).toEqual(swMockPairs[0])
    expect(mockSecondsLeft(t0 + 60_000)).toBe(MOCK_MINUTES * 60 - 60)

    stateOf(a).code = swProblemById[a]!.reference
    await grade(a)
    stateOf(a).code = swTemplate
    await grade(a)
    expect(mockScore.value.full).toBe(1)
    expect(mockScore.value.total).toBe(countCases(a) + countCases(b))

    leaveMock()
    expect(sw.mode).toBe('mock') // can't walk out of a running exam
    finishMock(t0 + 90 * 60_000)
    expect(store.swTest.mocks).toEqual([
      {
        day: store.career.day,
        problems: [a, b],
        passed: countCases(a),
        total: countCases(a) + countCases(b),
        minutes: 90,
      },
    ])
    expect(mockSecondsLeft(t0 + 200 * 60_000)).toBe((MOCK_MINUTES - 90) * 60)
    leaveMock()
    expect(sw.mode).toBe('practice')

    startMock(t0)
    expect(sw.mock!.problems).toEqual(swMockPairs[1])
  }, 120_000)
})
