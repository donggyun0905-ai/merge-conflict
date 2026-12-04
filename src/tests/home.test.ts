import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { homeActivities, homeActivityById } from '../data/home'
import { clockOut } from '../game/career'
import { tickMinute } from '../game/clock'
import { emit } from '../game/events'
import { availableActivities, doActivity, sleepRecovery } from '../game/home'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'
import { startDay } from '../game/career'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null })
  setRandom(() => 0.99)
})

/** Day 1, work done, clocked out at 18:00. */
function eveningAfterWork(done = true) {
  startDay(1)
  store.work.completed = done
  store.clock = balance.workEnd
  clockOut()
}

describe('퇴근 후 집', () => {
  it('퇴근하면 통근 시간 뒤 집에 도착한다 (아직 같은 날)', () => {
    eveningAfterWork()
    expect(store.view).toBe('home')
    expect(store.home.at).toBe(true)
    expect(store.career.day).toBe(1)
    expect(store.clock).toBeGreaterThanOrEqual(balance.workEnd + balance.commuteMinutes)
  })

  it('활동: 시간이 흐르고 효과가 생기며, 하룻밤에 한 번만', () => {
    eveningAfterWork()
    const before = store.clock
    expect(doActivity('study')).toBeNull()
    expect(store.stats.study).toBe(1)
    expect(store.clock).toBe(before + homeActivityById.study!.minutes)
    expect(doActivity('study')).toBe('오늘 밤엔 이미 했어요.')
    expect(store.stats.study).toBe(1)
  })

  it('돈이 드는 활동은 잔액이 모자라면 못 한다', () => {
    eveningAfterWork()
    store.wallet.cash = 1000
    expect(doActivity('delivery')).toBe('잔액이 부족해요.')
    expect(store.home.did).toEqual([])
  })

  it('자정을 넘기는 활동은 못 한다', () => {
    eveningAfterWork()
    store.clock = balance.lastMinute - 30
    expect(doActivity('side-project')).toBe('자정이 넘어가요.')
  })

  it('잠들면 다음 날 사무실에서 시작하고, 늦게 잘수록 덜 회복한다', () => {
    eveningAfterWork()
    expect(sleepRecovery(balance.bedtime)).toBe(balance.overnightRecovery)
    expect(sleepRecovery(balance.bedtime + 120)).toBe(balance.overnightRecovery - 2 * balance.lateNightPenaltyPerHour)
    store.clock = balance.lastMinute - 1
    tickMinute() // midnight: falls asleep
    expect(store.home.at).toBe(false)
    expect(store.view).toBe('office')
    expect(store.career.day).toBe(2)
  })

  it('집에선 회사 방문이 없다', () => {
    eveningAfterWork(false)
    setRandom(() => 0)
    for (let i = 0; i < balance.awayMinutesBeforeVisit + 5; i++) tickMinute()
    expect(store.visit).toBeNull()
  })

  it('재택 야근은 업무가 남았을 때만, 끝내면 실장 호감도 +', () => {
    eveningAfterWork(true)
    expect(availableActivities().some((a) => a.remoteWork)).toBe(false)

    Object.assign(store, initialProgress(), { view: 'office' })
    eveningAfterWork(false)
    expect(availableActivities().some((a) => a.remoteWork)).toBe(true)
    expect(doActivity('remote-work')).toBeNull()
    expect(store.view).toBe('computer')
    const devil = store.affinity.devil
    emit('mission.completed', { missionId: store.work.current! })
    expect(store.affinity.devil).toBe(devil + balance.remoteWorkBonus)
  })
})

describe('집 콘텐츠', () => {
  it('id가 겹치지 않고, 시간은 0 이상, 효과가 하나 이상 있다', () => {
    const ids = homeActivities.map((a) => a.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const a of homeActivities) {
      expect(a.minutes, a.id).toBeGreaterThanOrEqual(0)
      expect(!!(a.condition || a.stats || a.remoteWork), `${a.id}: 효과 없음`).toBe(true)
    }
  })
})
