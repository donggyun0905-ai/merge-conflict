import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { emit } from '../game/events'
import { clearPlaytest, playLog, playtestFile, PLAYTEST_KEY, setVisible, useClock } from '../game/playtest'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { assign, markStep } from '../game/work'
// @ts-expect-error: a plain .mjs tool without types
import { criteria, report, slowestSteps } from '../../tools/playtest/report.mjs'

let t = 0
beforeAll(() => {
  useClock(() => t)
  installRules()
})
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  t = 0
  clearPlaytest()
})

const BUS = 'bus-cache-timeout'

describe('플레이 기록 (G-10a)', () => {
  it('단계마다 실제 시간과 힌트 · 막힘 · 헛손질을 센다', () => {
    assign(BUS)
    expect(playLog.steps).toHaveLength(1)
    t = 60_000
    emit('mission.tried', { missionId: BUS })
    emit('mission.hinted', { missionId: BUS })
    emit('mission.stuck', { missionId: BUS })
    emit('mission.tried', { missionId: 'other' }) // another mission: not counted
    t = 90_000
    markStep(0)
    const [first, second] = playLog.steps
    expect(first).toMatchObject({ mission: BUS, step: 'branch', index: 0, ms: 90_000, fails: 1, hints: 1, stuck: 1 })
    expect(first!.done).toBe(true)
    expect(second).toMatchObject({ step: 'fix', ms: 0, done: false })
  })

  it('화면이 가려진 동안은 시간을 세지 않는다', () => {
    assign(BUS)
    t = 10_000
    setVisible(false)
    t = 500_000
    setVisible(true)
    t = 520_000
    expect(playtestFile().steps[0]!.ms).toBe(30_000)
  })

  it('브라우저 저장소에 남고, 내보낸 파일에는 이름이 없다', () => {
    store.profile.name = '테스터'
    assign(BUS)
    t = 5_000
    const file = playtestFile()
    expect(file.format).toBe('merge-conflict-playtest')
    expect(JSON.stringify(file)).not.toContain('테스터')
    expect(JSON.parse(localStorage.getItem(PLAYTEST_KEY) ?? '[]')).toHaveLength(1)
  })

  it('보고서: 오래 걸린 단계를 중앙값 순으로, 성공 기준도', () => {
    const step = (mission: string, s: string, ms: number, extra = {}) => ({
      mission,
      step: s,
      index: 0,
      label: s,
      day: 1,
      ms,
      hints: 0,
      stuck: 0,
      fails: 0,
      done: true,
      ...extra,
    })
    const a = { format: 'merge-conflict-playtest', steps: [step('m', 'slow', 700_000), step('m', 'fast', 1_000)] }
    const b = {
      format: 'merge-conflict-playtest',
      steps: [step('m', 'slow', 300_000, { hints: 1 }), step('m', 'fast', 3_000)],
    }
    const rows = slowestSteps([a, b], 10)
    expect(rows.map((r: { step: string }) => r.step)).toEqual(['slow', 'fast'])
    expect(rows[0]).toMatchObject({ players: 2, medianMs: 500_000, maxMs: 700_000, hints: 1 })
    expect(criteria(a)).toMatchObject({ firstDaysOk: true, stuckLong: ['m#slow'] })
    expect(criteria(b).stuckLong).toEqual([])
    expect(report([a, b], 5)).toContain('| m | slow | 2 |')
  })
})
