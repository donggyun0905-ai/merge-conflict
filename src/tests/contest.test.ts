import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { contestProblems } from '../data/contest'
import { judge } from '../contest/judge'
import { startDay } from '../game/career'
import {
  closeContest,
  contest,
  finishContest,
  isContestDay,
  myScore,
  nextContestDay,
  problemsFor,
  rivalScores,
  startContest,
  submitProblem,
} from '../game/contest'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'

const C = balance.contest
const texts = () => store.messages.filter((m) => !m.system).map((m) => m.text)

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  contest.phase = 'idle'
  setRandom(() => 0.99)
})

describe('대회 문제', () => {
  it.each(contestProblems.map((p) => [p.id, p] as const))('%s: 모범 답안은 모든 케이스를 통과한다', async (_, p) => {
    const r = await judge(p.reference, [...p.samples, ...p.hidden])
    expect(r.compileError).toBeFalsy()
    expect(r.cases.filter((c) => !c.ok)).toEqual([])
  })

  it.each(contestProblems.map((p) => [p.id, p] as const))('%s: 빈 템플릿은 통과하지 못한다', async (_, p) => {
    const r = await judge(p.template, [...p.samples, ...p.hidden])
    expect(r.cases.some((c) => !c.ok)).toBe(true)
  })

  it('문법 오류와 solution 누락을 알려준다', async () => {
    const cases = contestProblems[0]!.samples
    expect((await judge('function solution( {', cases)).compileError).toBeTruthy()
    expect((await judge('const x = 1', cases)).compileError).toContain('solution')
  })

  it('예외를 던져도 케이스별 오류로 기록된다', async () => {
    const r = await judge('function solution() { throw new Error("펑") }', contestProblems[0]!.samples)
    expect(r.cases.every((c) => !c.ok && c.error?.includes('펑'))).toBe(true)
  })
})

describe('대회 일정과 출제', () => {
  it(`Day ${C.firstDay}부터 ${C.everyDays}일마다 열린다`, () => {
    expect(isContestDay(C.firstDay)).toBe(true)
    expect(isContestDay(C.firstDay + C.everyDays)).toBe(true)
    expect(isContestDay(C.firstDay + 1)).toBe(false)
    expect(nextContestDay(1)).toBe(C.firstDay)
    expect(nextContestDay(C.firstDay + 1)).toBe(C.firstDay + C.everyDays)
  })

  it('난이도별로 한 문제씩, 같은 날은 항상 같은 문제와 라이벌 점수', () => {
    for (const day of [15, 45, 75, 105]) {
      expect(problemsFor(day).map((p) => p.level)).toEqual(['easy', 'medium', 'hard'])
      expect(problemsFor(day)).toEqual(problemsFor(day))
      expect(rivalScores(day)).toEqual(rivalScores(day))
    }
  })

  it(`${C.announceDaysBefore}일 전에 공지하고, 당일 아침에 알려준다`, () => {
    startDay(C.firstDay - C.announceDaysBefore)
    expect(texts().some((t) => t.includes('사내 코딩 대회가 있어요'))).toBe(true)
    startDay(C.firstDay)
    expect(texts().some((t) => t.startsWith('오늘 사내 코딩 대회 날'))).toBe(true)
  })
})

describe('대회 진행', { timeout: 30_000 }, () => {
  it('대회일이 아니면 참가할 수 없다', () => {
    store.career.day = C.firstDay + 1
    startContest()
    expect(contest.phase).toBe('idle')
  })

  it('전부 맞히면 1위, 상금과 호감도를 받고 하루에 한 번만 참가한다', async () => {
    store.career.day = C.firstDay
    const cash = store.wallet.cash
    const affinity = { ...store.affinity }
    startContest()
    expect(contest.phase).toBe('coding')
    expect(store.examOpen).toBe(true)
    for (const p of problemsFor(C.firstDay)) {
      contest.states[p.id]!.code = p.reference
      await submitProblem(p.id)
    }
    expect(myScore.value).toBe(C.points.easy + C.points.medium + C.points.hard)
    finishContest()
    expect(contest.rank).toBe(1)
    expect(store.wallet.cash).toBe(cash + C.prizes[0]!)
    expect(store.affinity.devil).toBe(affinity.devil + C.podiumAffinity.devil)
    expect(store.contest.history).toHaveLength(1)

    const clock = store.clock
    closeContest()
    expect(store.examOpen).toBe(false)
    expect(store.clock).toBeGreaterThanOrEqual(Math.min(balance.lastMinute, clock + C.gameMinutes))
    startContest()
    expect(contest.phase).toBe('idle')
  })

  it('아무것도 안 내면 꼴찌, 상금은 없다', () => {
    store.career.day = C.firstDay
    const cash = store.wallet.cash
    startContest()
    finishContest()
    expect(contest.rank).toBe(rivalScores(C.firstDay).length + 1)
    expect(store.wallet.cash).toBe(cash)
  })

  it('가장 좋은 제출이 남는다', async () => {
    store.career.day = C.firstDay
    startContest()
    const easy = problemsFor(C.firstDay)[0]!
    contest.states[easy.id]!.code = easy.reference
    await submitProblem(easy.id)
    contest.states[easy.id]!.code = easy.template
    await submitProblem(easy.id)
    expect(myScore.value).toBe(C.points.easy)
  })
})
