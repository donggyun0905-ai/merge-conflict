import { describe, expect, it } from 'vitest'
import { appsFor } from '../os/windows'
import { missions } from '../missions'
import { isTraining } from '../missions/onboarding'

/** Every training can be found in the apps too (STATUS: 사용자는 GUI 와 CLI 를 둘 다 원해요). */
describe('기초 교육의 앱 힌트', () => {
  const trainings = missions.filter((m) => isTraining(m.id))

  it('교육의 모든 단계에 앱으로 하는 길 (gui) 이 있어요', () => {
    expect(trainings.length).toBeGreaterThanOrEqual(17)
    const missing = trainings.flatMap((m) => m.steps.filter((s) => !s.gui?.trim()).map((s) => `${m.id}/${s.id}`))
    expect(missing).toEqual([])
  })

  it('앱 힌트는 터미널 힌트와 달라요 (같은 말을 두 번 하지 않아요)', () => {
    for (const m of trainings) for (const s of m.steps) expect(s.gui, `${m.id}/${s.id}`).not.toBe(s.hint)
  })

  it('입사 교육 (인턴) 이 쓰는 앱은 인턴 PC 에 있어요: 소스 제어 · 코드', () => {
    const ids = appsFor('intern').map((a) => a.id)
    expect(ids).toContain('git')
    expect(ids).toContain('editor')
  })
})
