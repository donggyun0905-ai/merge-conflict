import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { initialProgress, store } from '../game/store'
import { assign, checkWork, CHECK_LIMIT_MS, recheckWork } from '../game/work'
import { missionById } from '../missions'
import { commuteDust } from '../missions/commuteDust'
import type { MissionDef } from '../missions/types'

/** A made-up mission whose first check misbehaves the way `step1` says. */
function fakeMission(step1: () => Promise<boolean>): MissionDef {
  return {
    ...commuteDust,
    id: 'test-recheck',
    steps: [
      { id: 'one', label: '첫 단계', hint: '', check: step1 },
      { id: 'two', label: '둘째 단계', hint: '', check: async () => true },
    ],
  }
}

beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
})
afterEach(() => {
  delete missionById['test-recheck']
  vi.useRealTimers()
})

describe('업무 단계 확인이 멈추지 않아요', () => {
  it('확인 중 오류가 나도 다음 확인은 그대로 돌아요', async () => {
    let calls = 0
    missionById['test-recheck'] = fakeMission(async () => {
      calls++
      if (calls === 1) throw new Error('깨진 확인')
      return true
    })
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    assign('test-recheck')
    await checkWork()
    expect(store.work.done).toEqual([false, false])
    await checkWork()
    expect(store.work.done).toEqual([true, true])
    expect(store.work.completed).toBe(true)
    quiet.mockRestore()
  })

  it('답이 오지 않는 확인은 시간이 지나면 "아직" 으로 보고, 새로고침으로 다시 확인해요', async () => {
    vi.useFakeTimers()
    let hang = true
    missionById['test-recheck'] = fakeMission(() => (hang ? new Promise<boolean>(() => {}) : Promise.resolve(true)))
    assign('test-recheck')
    const first = checkWork()
    await vi.advanceTimersByTimeAsync(CHECK_LIMIT_MS + 10)
    await first
    expect(store.work.done).toEqual([false, false])

    hang = false
    await recheckWork()
    expect(store.work.done).toEqual([true, true])
  })
})
