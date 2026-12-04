import { beforeEach, describe, expect, it } from 'vitest'
import { clockRunning, togglePause } from '../game/clock'
import { initialProgress, store } from '../game/store'

beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, banner: null, examOpen: false, paused: false })
})

describe('Esc 일시정지', () => {
  it('누르면 시계가 멈추고, 다시 누르면 흐른다', () => {
    expect(clockRunning()).toBe(true)
    expect(togglePause()).toBe(true)
    expect(store.paused).toBe(true)
    expect(clockRunning()).toBe(false)
    expect(togglePause()).toBe(true)
    expect(clockRunning()).toBe(true)
  })

  it('시험 · 대회 중에는 멈출 수 없다 (따로 실제 시간으로 재니까)', () => {
    store.examOpen = true
    expect(togglePause()).toBe(false)
    expect(store.paused).toBe(false)
  })

  it('일시정지는 저장하지 않는다 — 불러오면 바로 이어서', () => {
    // The save holds exactly the keys of initialProgress().
    expect(initialProgress()).not.toHaveProperty('paused')
  })
})
