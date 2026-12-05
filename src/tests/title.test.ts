import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { clockRunning, togglePause } from '../game/clock'
import { requestEnter, setPendingName, slotStorage, slotSummary, takeEnter, takePendingName } from '../game/slots'
import type { SlotSummary } from '../game/slots'
import { initialProgress, store } from '../game/store'
import { careerText, sinceText, slotLook, slotName } from '../game/titleText'
import { defaultLook } from '../data/looks'
import { PLAYER, author, setPlayerName } from '../terminal/account'

const summary = (over: Partial<SlotSummary>): SlotSummary => ({
  slot: 1,
  empty: false,
  name: '하늘',
  rank: 'junior',
  day: 37,
  savedAt: 0,
  look: null,
  ...over,
})

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
})

describe('타이틀 화면과 게임 시계', () => {
  beforeEach(() => Object.assign(store, initialProgress(), { introSeen: true, paused: false, title: false }))
  afterEach(() => Object.assign(store, { title: false, paused: false }))

  it('타이틀이 떠 있는 동안에는 회사 시계가 흐르지 않고 Esc 일시정지도 안 된다', () => {
    expect(clockRunning()).toBe(true)
    store.title = true
    expect(clockRunning()).toBe(false)
    expect(togglePause()).toBe(false)
    expect(store.paused).toBe(false)
    store.title = false
    expect(clockRunning()).toBe(true)
  })
})

describe('새로고침 한 번을 건너는 표시', () => {
  it('바로 게임으로 들어가기: 한 번 읽으면 사라진다', () => {
    expect(takeEnter()).toBe(false)
    requestEnter()
    expect(takeEnter()).toBe(true)
    expect(takeEnter()).toBe(false)
  })

  it('타이틀에서 입력한 이름도 한 번만 쓰인다', () => {
    expect(takePendingName()).toBeNull()
    setPendingName('바다')
    expect(takePendingName()).toBe('바다')
    expect(takePendingName()).toBeNull()
  })
})

describe('슬롯 카드 글', () => {
  const now = Date.UTC(2026, 11, 5, 12, 0)

  it('저장 시각은 얼마나 전인지로', () => {
    expect(sinceText(now - 20_000, now)).toBe('방금 전')
    expect(sinceText(now - 12 * 60_000, now)).toBe('12분 전')
    expect(sinceText(now - 3 * 3_600_000, now)).toBe('3시간 전')
    expect(sinceText(now - 26 * 3_600_000, now)).toBe('어제')
    expect(sinceText(now - 5 * 86_400_000, now)).toBe('5일 전')
    expect(sinceText(Date.UTC(2026, 0, 15, 12), now)).toBe('2026. 1. 15.')
  })

  it('직급은 한글 이름으로, 이름이 없는 옛 세이브도 카드가 비지 않는다', () => {
    expect(careerText(summary({}))).toBe('주니어 · Day 37')
    expect(careerText(summary({ rank: 'cto', day: 240 }))).toBe('CTO · Day 240')
    expect(careerText(summary({ rank: '알 수 없음' }))).toBe('인턴 · Day 37')
    expect(slotName(summary({ name: null }))).toBe('이름 없는 개발자')
  })

  it('카드 얼굴은 그 슬롯의 모습 그대로, 모습이 없으면 기본 모습', () => {
    expect(slotLook(summary({ look: null }))).toEqual(defaultLook)
    const mine = { ...defaultLook, hairColor: '#7a4a2a' }
    expect(slotLook(summary({ look: mine })).hairColor).toBe('#7a4a2a')
  })

  it('세이브에 저장된 모습을 카드가 읽는다', () => {
    const look = { ...defaultLook, hairColor: '#7a4a2a' }
    const save = { version: 5, diskId: 'd', savedAt: 1, progress: { ...initialProgress(), look } }
    localStorage.setItem(slotStorage(2).save, JSON.stringify(save))
    expect(slotSummary(2).look?.hairColor).toBe('#7a4a2a')
  })
})

describe('플레이어 이름', () => {
  afterEach(() => setPlayerName(null))

  it('커밋 작성자는 이 슬롯의 이름, 주소는 회사 계정 그대로', () => {
    expect(author()).toEqual({ name: PLAYER.name, email: PLAYER.email })
    setPlayerName('하늘')
    expect(author()).toEqual({ name: '하늘', email: PLAYER.email })
  })
})
