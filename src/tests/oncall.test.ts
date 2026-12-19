import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { leaveOffice, sleep, startDay } from '../game/career'
import { tickMinute } from '../game/clock'
import { checkIncident, useIncidentWorkspace } from '../game/incidents'
import { ONCALL_PAY, PAGE_AT, dayOfWeek, onCallWeek } from '../game/oncall'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'
import { won } from '../game/wallet'
import { freshDisk, testWorkspace } from './helpers'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null })
  setRandom(() => 0.99)
  const ws = testWorkspace(freshDisk()).ws
  ws.afterChange = checkIncident
  useIncidentWorkspace(ws)
})

/** Day 16 is the first day of the fourth week (days 16–20). */
const FIRST = 16

function seniorEvening(day: number) {
  store.career.rank = 'senior'
  startDay(day)
  store.work.completed = true
  leaveOffice()
  store.clock = PAGE_AT - 1
}

describe('온콜 주간 (G-5c-3)', { timeout: 30_000 }, () => {
  it('넷째 주마다, 다섯 날씩', () => {
    expect([1, 6, 11, 15].map(onCallWeek)).toEqual([false, false, false, false])
    expect([16, 18, 20].map(onCallWeek)).toEqual([true, true, true])
    expect(onCallWeek(21)).toBe(false)
    expect(onCallWeek(36)).toBe(true)
    expect(dayOfWeek(FIRST)).toBe(0)
  })

  it('첫 아침에 오태식이 알린다 (시니어부터)', () => {
    store.career.rank = 'senior'
    startDay(FIRST)
    expect(JSON.stringify(store.messages)).toContain('온콜은 당신이에요')
  })

  it('둘째 날 밤 10시 30분에 호출: 장애가 시작되고 노트북이 열린다', async () => {
    seniorEvening(FIRST + 1)
    tickMinute()
    await vi.waitFor(() => expect(store.incident).not.toBeNull(), { timeout: 20_000 })
    expect(store.view).toBe('computer')
    expect(store.banner?.kicker).toContain('온콜 호출')
  })

  it('온콜이 아닌 날 · 주니어 · 셋째 날에는 오지 않는다', () => {
    seniorEvening(FIRST + 2)
    tickMinute()
    expect(store.incident).toBeNull()
    seniorEvening(FIRST + 1 - 5)
    tickMinute()
    expect(store.incident).toBeNull()
    seniorEvening(FIRST + 1)
    store.career.rank = 'junior'
    tickMinute()
    expect(store.incident).toBeNull()
  })

  it('호출을 두고 자면 실패, 주말 전에 온콜 수당', async () => {
    seniorEvening(FIRST + 1)
    tickMinute()
    await vi.waitFor(() => expect(store.incident).not.toBeNull(), { timeout: 20_000 })
    const id = store.incident!.id
    sleep()
    await vi.waitFor(() => expect(store.incidentLog[id]).toBe('failed'))
    store.career.rank = 'senior'
    startDay(FIRST + 4)
    leaveOffice()
    expect(JSON.stringify(store.messages)).toContain(`온콜 수당 +${won(ONCALL_PAY)}`)
  })
})
