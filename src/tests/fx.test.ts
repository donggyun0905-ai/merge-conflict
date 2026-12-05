import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { commandSound } from '../audio/terminalSound'
import { emit } from '../game/events'
import { FX_MS, addFx, fx, installFxRules, removeFx, useFxTimer } from '../game/fx'
import { adjustAffinity, initialProgress, store } from '../game/store'
import { earn, spend } from '../game/wallet'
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
    expect(fx.items).toEqual([{ id: expect.any(Number), kind: 'stars', count: 3, title: m.title }])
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
    const id = addFx({ kind: 'stars', count: 3, title: 'x' })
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
