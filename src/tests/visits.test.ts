import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { shieldLine, visits } from '../data/visits'
import { startDay } from '../game/career'
import { tickMinute } from '../game/clock'
import { on } from '../game/events'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { completeWork } from '../game/debug'
import { chooseVisit, closeVisit, counters, requestClockOut, setRandom, startVisit, visitLines } from '../game/visits'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null })
  setRandom(() => 0) // every chance roll succeeds
})

/** A morning with real work open (Day 1 starts with the 입사 교육, which nobody chases). */
function workDay() {
  startDay(1)
  while (store.work.current?.match(/^(onboard|edu)-/)) completeWork()
  // Each message read takes 4–9 random minutes (say), so the morning can run up to noon and the
  // 12:00 lunch visit would come first. Start the real work at a fixed hour.
  store.clock = 10 * 60
}

/** Let in-game minutes pass, closing any visit that pops up with its first choice. */
function passMinutes(n: number) {
  for (let i = 0; i < n; i++) tickMinute()
}

describe('퇴근길 방문', () => {
  it('업무가 남았는데 퇴근하면 실장이 찾아오고, 남으면 퇴근하지 않는다', () => {
    workDay()
    requestClockOut()
    expect(store.visit?.id).toBe('devil-leave-unfinished')
    expect(store.career.day).toBe(1)
    chooseVisit(0)
    expect(store.affinity.devil).toBe(53)
    closeVisit()
    expect(store.visit).toBeNull()
    expect(store.career.day).toBe(1)
  })

  it('그래도 퇴근하면 호감도가 깎이고 집으로 간다', () => {
    workDay()
    requestClockOut()
    chooseVisit(1)
    closeVisit()
    expect(store.affinity.devil).toBe(50 - balance.leaveUnfinishedPenalty)
    expect(store.view).toBe('home')
    expect(store.home.at).toBe(true)
  })

  it('입사 교육 중에 퇴근해도 실장은 막지 않는다 (교육은 그대로 남는다)', () => {
    startDay(1)
    requestClockOut()
    expect(store.visit?.id).not.toBe('devil-leave-unfinished')
    expect(store.work.current).toBe('onboard-branch')
  })

  it('0일차 오리엔테이션에는 아무도 자리로 찾아오지 않는다', () => {
    startDay(0)
    store.clock = 12 * 60
    passMinutes(120)
    requestClockOut()
    expect(store.visit).toBeNull()
    expect(store.work.current).toBe('edu-first-day')
  })

  it('업무를 끝냈으면 아무도 막지 않고 바로 퇴근한다', () => {
    startDay(1)
    store.work.completed = true
    requestClockOut()
    expect(store.visit).toBeNull()
    expect(store.view).toBe('home')
  })

  it('팀장 호감도가 높으면 팀장이 감싸 주고, 손해는 절반이 된다', () => {
    workDay()
    store.affinity.angel = balance.shieldAffinity
    requestClockOut()
    expect(store.visit?.shielded).toBe(true)
    expect(visitLines().map((l) => l.text)).toContain(shieldLine)
    chooseVisit(1)
    closeVisit()
    expect(store.affinity.devil).toBe(50 - balance.leaveUnfinishedPenalty / 2)
  })
})

describe('근무 중 방문', () => {
  it('자리를 오래 비우면 실장이 찾아온다', () => {
    workDay()
    store.view = 'computer'
    passMinutes(1)
    store.view = 'office'
    passMinutes(balance.awayMinutesBeforeVisit)
    expect(store.visit?.id).toBe('devil-away')
  })

  it('출근하고 아직 자리에 안 앉았으면 자리 비움으로 치지 않는다', () => {
    startDay(1)
    passMinutes(balance.awayMinutesBeforeVisit + 5)
    expect(store.visit).toBeNull()
  })

  it('12시에 팀장이 점심을 권하고, 같이 가면 1시간이 지난다', () => {
    startDay(1)
    store.work.completed = true // no devil visits in the way
    store.clock = 12 * 60 - 1
    tickMinute()
    expect(store.visit?.id).toBe('angel-lunch')
    chooseVisit(0)
    closeVisit()
    expect(store.clock).toBe(13 * 60)
    expect(store.affinity.angel).toBe(55)
  })

  it('확률이 빗나가면 방문은 없다', () => {
    setRandom(() => 0.99)
    startDay(1)
    store.work.completed = true
    store.clock = 12 * 60 - 1
    tickMinute()
    expect(store.visit).toBeNull()
  })

  it('오래 일하면 팀장이 휴식을 권한다', () => {
    startDay(1)
    store.work.completed = true
    store.view = 'computer'
    passMinutes(balance.workMinutesBeforeBreak)
    expect(store.visit?.id).toBe('angel-break')
    chooseVisit(0)
    closeVisit()
    expect(counters.work).toBe(0)
  })

  it('같은 방문은 하루에 한 번, 다음 날엔 다시 가능', () => {
    startDay(1)
    expect(startVisit('angel-lunch')).toBe(true)
    closeVisit()
    expect(startVisit('angel-lunch')).toBe(false)
    expect(startVisit('angel-lunch', true)).toBe(true) // the dev panel can force it
    closeVisit()
    startDay(2)
    expect(startVisit('angel-lunch')).toBe(true)
  })

  it('방문 시작·종료 이벤트가 나간다', () => {
    const seen: string[] = []
    const offs = [
      on('visit.started', ({ visitId }) => seen.push(`start ${visitId}`)),
      on('visit.ended', ({ visitId, choice }) => seen.push(`end ${visitId} ${choice}`)),
    ]
    startDay(1)
    startVisit('angel-break')
    chooseVisit(1)
    closeVisit()
    offs.forEach((off) => off())
    expect(seen).toEqual(['start angel-break', 'end angel-break 1'])
  })
})

describe('방문 콘텐츠', () => {
  it('id가 겹치지 않고, 선택지는 2개 이상이며 모두 답이 있다', () => {
    const ids = visits.map((v) => v.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const v of visits) {
      expect(v.lines.length, v.id).toBeGreaterThan(0)
      expect(v.choices.length, v.id).toBeGreaterThanOrEqual(2)
      for (const c of v.choices) expect(c.reply.trim(), v.id).not.toBe('')
      if (v.shieldable) expect(v.boss, `${v.id}: 감싸기는 실장 방문만`).toBe('devil')
    }
  })
})
