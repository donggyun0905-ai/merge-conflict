import { describe, expect, it } from 'vitest'
import { rankTrack } from '../data/campaign'
import { parseRules } from '../metrics/rules'
import {
  FILE,
  KEEP,
  NOISY,
  REPORT,
  SLO_RULE,
  STARTER,
  alertNoise,
  keptRules,
  quietRules,
  report,
  sloRule,
} from '../missions/alertNoise'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

const rules = (text: string) => parseRules(text, FILE)
const CLEAN = STARTER.replace(NOISY, SLO_RULE)

describe('알림 줄이기 (G-5c)', () => {
  it('시니어 순번에서 CD 다음', () => {
    const s = rankTrack.senior!
    expect(s.indexOf('alert-noise')).toBe(s.indexOf('cd-staging-first') + 1)
  })

  it('어제 기록: 수백 개, 대부분 5분마다 튀는 부하', () => {
    const text = report(rules(STARTER))
    const total = Number(/알림: (\d+)개/.exec(text)![1])
    expect(total).toBeGreaterThan(300)
    // 12 or 13 blinks in the hour, depending on where the hour starts in the 5-minute cycle.
    expect(Number(/BatchBusy\s+(\d+)/.exec(text)![1])).toBeGreaterThanOrEqual(288)
    expect(text).toMatch(/ApiDown\s+0/)
  })

  it('시작 파일은 시끄럽고, 정리한 파일은 조용하면서 필요한 건 울린다', () => {
    expect(quietRules(rules(STARTER))).toBe(false)
    expect(keptRules(rules(STARTER))).toBe(true)
    expect(sloRule(rules(STARTER))).toBe(false)
    expect(quietRules(rules(CLEAN))).toBe(true)
    expect(keptRules(rules(CLEAN))).toBe(true)
    expect(sloRule(rules(CLEAN))).toBe(true)
  })

  it('다 지우면 조용하지만 남길 것이 없다, 비율 기준이 너무 낮으면 평소에도 울린다', () => {
    const empty = STARTER.replace(NOISY, '').replace(KEEP, SLO_RULE)
    expect(quietRules(rules(empty))).toBe(true)
    expect(keptRules(rules(empty))).toBe(false)
    expect(sloRule(rules(CLEAN.replace('> 0.05', '> 0.01')))).toBe(false)
  })

  it('파일을 고치고 검사 · 다시 읽기까지 하면 네 단계', async () => {
    const t = testWorkspace(freshDisk())
    await alertNoise.setup(t.ws.disk)
    await t.shell.run(`cat ${REPORT}`)
    await t.shell.run(`cat ${FILE}`)
    expect(await passedSteps(alertNoise, t.ws)).toBe(1)
    await t.ws.disk.writeText(FILE, CLEAN)
    expect(await passedSteps(alertNoise, t.ws)).toBe(1)
    expect(await alertNoise.steps[1]!.stuck!(t.ws)).toContain('reload')
    await t.shell.run(`promtool check rules ${FILE}`)
    await t.shell.run('curl -X POST http://prometheus:9090/-/reload')
    expect(await passedSteps(alertNoise, t.ws)).toBe(4)
  })
})
