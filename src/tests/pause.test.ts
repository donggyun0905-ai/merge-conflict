import { beforeEach, describe, expect, it } from 'vitest'
import { clockRunning, togglePause } from '../game/clock'
import { initialProgress, store } from '../game/store'
import { migrate } from '../game/saveMigrations'
import { clockOut } from '../game/career'
import { balance } from '../config/balance'

beforeEach(() => {
  Object.assign(store, initialProgress(), {
    visit: null,
    banner: null,
    examOpen: false,
    paused: false,
    introSeen: true,
  })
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

describe('첫 방문 안내', () => {
  it('안내를 읽기 전에는 시계가 흐르지 않고 Esc 도 먹지 않는다', () => {
    Object.assign(store, initialProgress())
    expect(store.introSeen).toBe(false)
    expect(clockRunning()).toBe(false)
    expect(togglePause()).toBe(false)
    store.introSeen = true
    expect(clockRunning()).toBe(true)
  })

  it('예전 세이브는 안내를 이미 본 것으로 친다', () => {
    const v3 = { version: 3, diskId: 'd', savedAt: 1, progress: { messages: [] } }
    expect(migrate(v3)?.progress.introSeen).toBe(true)
  })
})

describe('일찍 퇴근', () => {
  it('업무를 끝내고 점심 전에 퇴근해도 오후 근무 시간은 지나간다', () => {
    Object.assign(store, initialProgress(), { introSeen: true })
    store.clock = 11 * 60 + 30
    clockOut()
    expect(store.clock).toBe(balance.workEnd + balance.commuteMinutes)
    expect(store.banner?.kicker).toContain('남은 오후')
  })

  it('야근하고 퇴근하면 그 시각에서 출발한다', () => {
    Object.assign(store, initialProgress(), { introSeen: true })
    store.clock = 20 * 60
    clockOut()
    expect(store.clock).toBe(20 * 60 + balance.commuteMinutes)
  })
})
