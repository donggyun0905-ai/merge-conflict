import { beforeEach, describe, expect, it } from 'vitest'
import { missions } from '../missions'
import { clearPlaytest, IDLE_MS, playLog, playtestFile, touch, useClock } from '../game/playtest'
import type { StepLog } from '../game/playtest'
import { ENOUGH, eventResults, runStuck, stepSize, stuckSpots } from '../game/stuckSpots'
import { initialProgress, store } from '../game/store'
import { installRules } from '../game/rules'
import { assign } from '../game/work'
import { plainText } from '../terminal/io'

const some = missions.filter((m) => m.steps.length > 1).slice(0, 5)
/** Everyone at the same pace: 200 ms for each point of size. */
const usual = (): StepLog[] =>
  some.flatMap((m) =>
    m.steps.map((s, index) => ({
      mission: m.id,
      step: s.id,
      index,
      label: s.label,
      day: 1,
      ms: stepSize(m, index) * 600,
      hints: 0,
      stuck: 0,
      fails: 0,
      done: true,
    })),
  )
beforeEach(() => void Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null }))

describe('막힌 곳', () => {
  it('업무가 커서 오래 걸린 것은 막힌 것이 아니다', () => {
    const { spots, pieces } = stuckSpots(usual())!
    expect(spots).toEqual([])
    expect(pieces.map((p) => p.id)).toEqual(some.map((m) => m.id))
    for (const p of pieces) expect(p.ratio).toBeCloseTo(1)
  })

  it('크기에 견줘 오래 걸리거나 도움을 많이 받은 단계를 심한 것부터 보여 준다', () => {
    const log = usual()
    log[2]!.ms *= 9
    log[2]!.ms += 200_000
    log[5]!.hints = 3
    const { spots } = stuckSpots(log)!
    expect(spots.map((s) => s.label)).toEqual([log[2]!.label, log[5]!.label])
    expect(spots[0]!.ratio).toBeGreaterThan(8)
    expect(spots[1]!.why).toEqual(['힌트 3번'])
  })

  it('다시 푼 기록은 세지 않는다: 두 번째에 빨라도 처음 막힌 것이 남는다', () => {
    const log = usual()
    log[2]!.fails = 9
    const twice = [...log, ...usual().map((s) => ({ ...s, ms: 1000 }))]
    const got = stuckSpots(twice)!
    expect(got.spots).toEqual(stuckSpots(log)!.spots)
    expect(got.again).toBe(log.length)
  })

  it('기록이 적거나 없어진 업무뿐이면 말하지 않는다', () => {
    expect(stuckSpots(usual().slice(0, ENOUGH - 1))).toBeNull()
    expect(stuckSpots(usual().map((s) => ({ ...s, mission: 'gone' })))).toBeNull()
  })

  it('자리를 비운 시간은 빼고 잰다', () => {
    let t = 0
    useClock(() => t)
    installRules()
    clearPlaytest()
    assign('bus-cache-timeout')
    touch()
    t = 60_000
    touch()
    t += 3_600_000
    touch()
    t += 30_000
    expect(playtestFile().steps[0]!.ms).toBe(60_000 + IDLE_MS + 30_000)
  })

  it('stuck 명령과 이벤트 결과', () => {
    const say = (...args: string[]) => {
      let out = ''
      const ok = runStuck(args, { write: (s: string) => void (out += s) } as never)
      return { ok, out: plainText(out) }
    }
    playLog.open = null
    playLog.steps = []
    expect(say().out).toContain('아직 기록이 적어요')
    playLog.steps = usual()
    expect(say().out).toContain('막힌 곳이 없어요')
    playLog.steps[1]!.hints = 4
    expect(say().out).toContain(playLog.steps[1]!.label)
    expect(say('x').ok).toBe(false)
    expect(eventResults()).toEqual([])
    Object.assign(store.hellRush, { count: 4, cleared: 1 })
    expect(eventResults()).toEqual([{ name: '지옥의 2분', good: 1, all: 4, word: '모두 풂' }])
  })
})
