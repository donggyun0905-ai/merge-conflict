import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { commandSound } from '../audio/terminalSound'
import { emit } from '../game/events'
import { FX_MS, addFx, fx, installFxRules, removeFx, useFxTimer } from '../game/fx'
import { adjustAffinity, initialProgress, store } from '../game/store'
import { earn, spend } from '../game/wallet'
import { finishIfDone, markStep } from '../game/work'
import { comboMark, comboStep, loadFxSettings, nextCombo, sparkCount } from '../game/typeFx'
import { missions } from '../missions'

/** Timers that never fire: effects stay on screen to be looked at. */
const held: { fn: () => void; ms: number }[] = []

beforeAll(() => installFxRules())
beforeEach(() => {
  Object.assign(store, initialProgress())
  fx.items.splice(0)
  fx.shake = 0
  held.length = 0
  useFxTimer((fn, ms) => held.push({ fn, ms }))
})

const kinds = () => fx.items.map((i) => i.kind)

describe('화면 효과', () => {
  it('업무를 끝내면 별 세 개와 업무 이름', () => {
    const m = missions[0]!
    emit('mission.completed', { missionId: m.id })
    expect(fx.items).toEqual([
      {
        id: expect.any(Number),
        kind: 'stars',
        count: 3,
        kicker: '업무 완료',
        title: m.title,
        note: `${m.steps.length}단계 모두 완료`,
      },
    ])
  })

  it('단계를 끝내면 몇 번째인지와 다음 단계를 보여 주고, 마지막 단계는 업무 완료 카드가 대신한다', () => {
    const m = missions.find((x) => x.steps.length >= 3)!
    store.work.current = m.id
    store.work.done = m.steps.map(() => false)
    markStep(0)
    markStep(1)
    // Two steps found done in one check: one card, not two.
    expect(fx.items).toMatchObject([
      { kind: 'step', done: 2, total: m.steps.length, label: m.steps[1]!.label, next: m.steps[2]!.label },
    ])
    m.steps.forEach((_, i) => markStep(i))
    finishIfDone()
    expect(kinds()).toEqual(['stars'])
  })

  it('돈과 호감도가 바뀌면 숫자가 떠오른다 (오르면 위, 내리면 아래 색)', () => {
    earn(30000, '긴급 대응 수당')
    adjustAffinity('devil', -2)
    const floats = fx.items.filter((i) => i.kind === 'float')
    expect(floats.map((f) => [f.text, f.tone])).toEqual([
      ['+30,000원', 'up'],
      ['마도진 실장 호감도 −2', 'down'],
    ])
  })

  it('돈이 나가도 숫자가 뜬다', () => {
    store.wallet.cash = 100000
    spend(4500, '커피')
    expect(fx.items.at(-1)).toMatchObject({ kind: 'float', text: '−4,500원', tone: 'down' })
  })

  it('숫자는 한꺼번에 많아도 넷까지만 남는다', () => {
    for (let i = 1; i <= 7; i++) adjustAffinity('angel', 1)
    expect(kinds().filter((k) => k === 'float')).toHaveLength(4)
  })

  it('장애가 터지면 화면이 한 번 흔들리고, 진급하면 사원증이 뒤집힌다', () => {
    emit('incident.started', { incidentId: 'db-delete' })
    expect(fx.shake).toBe(1)
    emit('career.promoted', { from: 'intern', to: 'junior' })
    expect(fx.items.at(-1)).toMatchObject({ kind: 'promotion', from: '인턴', to: '주니어' })
  })

  it('효과는 제 시간이 지나면 사라진다', () => {
    const id = addFx({ kind: 'stars', count: 3, kicker: '업무 완료', title: 'x', note: '' })
    expect(held.at(-1)!.ms).toBe(FX_MS.stars)
    held.at(-1)!.fn()
    expect(fx.items.find((i) => i.id === id)).toBeUndefined()
    // Removing twice is harmless.
    removeFx(id)
  })

  it('머지 충돌이 나면 터미널이 번쩍일 소리 이름을 준다', () => {
    expect(commandSound('git merge feature', 'CONFLICT (content): Merge conflict in a.txt')).toBe('conflict')
  })
})

describe('타자 효과', () => {
  it('쉬지 않고 치면 세고, 오래 쉬면 처음부터', () => {
    let c = { n: 0, at: 0 }
    for (let i = 1; i <= 50; i++) c = nextCombo(c, i * 200)
    expect(c.n).toBe(50)
    expect([comboStep(49), comboStep(50), comboStep(200)]).toEqual([0, 1, 3])
    expect([comboMark(20), comboMark(21), comboMark(50)]).toEqual([true, false, true])
    expect(nextCombo(c, c.at + 5000).n).toBe(1)
  })

  it('끄면 아무것도 안 튀고, 화려하게는 이어 칠수록 많이 튄다', () => {
    expect(sparkCount('off', 300, true)).toBe(0)
    expect(sparkCount('calm', 300)).toBe(sparkCount('calm', 1))
    expect(sparkCount('full', 200)).toBeGreaterThan(sparkCount('full', 1))
    expect(loadFxSettings()).toEqual({ typing: 'full', moveAnyway: false })
  })
})
