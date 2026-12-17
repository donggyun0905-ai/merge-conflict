import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { campaign } from '../data/campaign'
import { dateOfDay, dayOfDate, isoOf } from '../data/calendar'
import { startDay } from '../game/career'
import { leaveProblem, syncLeave, usedInQuarter, workingNow } from '../game/leave'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'
import { readGroupware, requestLeave } from '../groupware/groupware'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

beforeAll(() => installRules())

function ready() {
  const t = testWorkspace(freshDisk())
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).replace(/\r/g, '')
  }
  return { ...t, run }
}

const iso = (day: number) => isoOf(dateOfDay(day))

beforeEach(() => {
  Object.assign(store, initialProgress())
  setRandom(() => 0.99)
})

describe('날짜 ↔ 일차', () => {
  it('dayOfDate 는 dateOfDay 를 되돌리고, 주말은 null', () => {
    for (const day of [1, 2, 5, 6, 40, 123]) expect(dayOfDate(iso(day))).toBe(day)
    expect(iso(1)).toBe('2026-03-02')
    expect(dayOfDate('2026-03-07')).toBeNull() // 토요일
    expect(dayOfDate('2026-02-20')).toBeNull()
  })
})

describe('연차 · 반차 (G-2e)', () => {
  it('팀장 규칙: 내일부터 · 정해진 업무 날 · 평가 날 · 분기 개수', () => {
    store.career.day = 30
    expect(leaveProblem(30, null)).toContain('하루 전까지')
    expect(leaveProblem(null, null)).toContain('주말')
    expect(leaveProblem(40, null)).toContain('분기 평가')
    expect(leaveProblem(5, null, 4)).toContain('정해진 업무')
    expect(leaveProblem(31, null)).toBeNull()
    store.leave.days = { 31: 'full', 32: 'full', 33: 'am', 34: 'pm' }
    expect(usedInQuarter(35)).toBe(3)
    expect(leaveProblem(35, 'am')).toContain('다 썼어요')
  })

  it('터미널로 신청하면 대기, 게임이 보면 결재. 반려도 이유와 함께', async () => {
    const t = ready()
    store.career.day = 30
    expect(await t.run(`gw leave request ${iso(31)} --reason '병원'`)).toContain('결재를 기다려요')
    expect(await t.run(`gw leave request ${iso(31)}`)).toContain('이미 신청')
    expect(await t.run(`gw leave request ${iso(40)} --half am`)).toContain('신청을 올렸어요')
    expect(await t.run(`gw leave request ${iso(41)} --half xx`)).toContain('am (오전)')
    expect(await t.run('gw leave')).toContain('대기')
    await syncLeave(t.ws)
    const s = await readGroupware(t.ws.disk)
    expect(s.leave.map((l) => l.status)).toEqual(['approved', 'rejected'])
    expect(s.leave[1]!.note).toContain('분기 평가')
    expect(store.leave.days[31]).toBe('full')
    expect(store.messages.some((m) => m.text.includes('연차 결재했어요'))).toBe(true)
    expect(await t.run(`gw leave cancel ${iso(31)}`)).toContain('취소했어요')
    await syncLeave(t.ws)
    expect(store.leave.days[31]).toBeUndefined()
  })

  it('연차 날에는 새 업무가 오지 않고 컨디션이 오른다, 반차는 그 반나절만 긴급 없음', async () => {
    const t = ready()
    store.career.rank = 'junior'
    store.career.day = 30
    for (const p of campaign)
      for (const id of p.missions)
        store.records[id] = { doneAt: 'Day 1 10:00', runs: 0, stars: 0, bestSeconds: null, bestCommands: null }
    await requestLeave(t.ws.disk, iso(31), null, '')
    await syncLeave(t.ws)
    store.condition.value = 40
    startDay(31)
    expect(store.work.current).toBeNull()
    expect(store.condition.value).toBeGreaterThanOrEqual(70)
    expect(workingNow(10 * 60, 31)).toBe(false)
    startDay(32)
    expect(store.work.current).toBe('edu-ticket-basics')
    store.leave.days[33] = 'am'
    expect(workingNow(10 * 60, 33)).toBe(false)
    expect(workingNow(14 * 60, 33)).toBe(true)
  })
})
