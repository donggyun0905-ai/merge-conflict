import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { LEGAL_PASS, legalCourses } from '../data/legalTraining'
import { readGroupware, takeLegal } from '../groupware/groupware'
import { legalDone, syncLegal } from '../game/legal'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { endDay, startDay } from '../game/career'
import { balance } from '../config/balance'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

const right = (id: string) => legalCourses.find((c) => c.id === id)!.questions.map((q) => q.answer)

async function ready() {
  const t = testWorkspace(freshDisk())
  await t.ws.disk.mkdirp(HOME)
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).replace(/\r/g, '')
  }
  return { ...t, run }
}

beforeAll(() => installRules())
beforeEach(() => Object.assign(store, initialProgress()))

describe('법정 의무교육 (G-2c)', () => {
  it('네 과목, 과목마다 5문제, 정답은 보기 안에 있고 자리가 고루 섞여 있다', () => {
    expect(legalCourses.map((c) => c.id)).toEqual(['privacy', 'security', 'harassment', 'disability'])
    const spots = new Set<number>()
    for (const c of legalCourses) {
      expect(c.questions.length, c.id).toBe(5)
      for (const q of c.questions) {
        expect(q.answer).toBeGreaterThanOrEqual(0)
        expect(q.answer).toBeLessThan(q.choices.length)
        expect(q.why.length).toBeGreaterThan(10)
        spots.add(q.answer)
      }
    }
    expect(spots.size).toBeGreaterThanOrEqual(3)
  })

  it(`${LEGAL_PASS}개 이상 맞히면 이수, 아니면 틀린 문제와 이유를 보여 주고 다시 볼 수 있다`, async () => {
    const { ws } = await ready()
    const answers = right('privacy')
    const bad = answers.map((a, i) => (i < 2 ? (a + 1) % 3 : a))
    const r1 = (await takeLegal(ws.disk, 'privacy', bad))!
    expect(r1).toMatchObject({ score: 3, passed: false })
    expect(r1.wrong).toHaveLength(2)
    expect((await takeLegal(ws.disk, 'privacy', answers))!.passed).toBe(true)
    expect((await readGroupware(ws.disk)).legal.map((a) => a.passed)).toEqual([false, true])
  })

  it('터미널 gw edu: 문제 보기, 답 제출 (1부터 세요), 틀리면 종료 코드 1', async () => {
    const { run } = await ready()
    expect(await run('gw edu')).toContain('[ ] privacy')
    expect(await run('gw edu security')).toContain('1) ')
    const ok = right('security')
      .map((a) => a + 1)
      .join(',')
    expect(await run(`gw edu security --answers ${ok}`)).toContain('5/5 · 이수')
    expect(await run('gw edu')).toContain('[x] security')
    expect(await run('gw edu security --answers 1,1,1,1,1 || echo 다시')).toMatch(/다시/)
    expect(await run('gw edu security --answers 1,2')).toMatch(/5개/)
  })

  it('게임이 답을 그해 날짜로 찍고, 네 과목을 다 하면 올해 이수', async () => {
    const { ws } = await ready()
    startDay(3)
    for (const c of legalCourses.slice(0, 3)) await takeLegal(ws.disk, c.id, right(c.id))
    await syncLegal(ws)
    expect(legalDone()).toBe(false)
    await takeLegal(ws.disk, 'disability', right('disability'))
    await syncLegal(ws)
    expect(legalDone()).toBe(true)
    expect((await readGroupware(ws.disk)).legal.every((a) => a.year === 2026)).toBe(true)
  })

  it('분기 평가 5일 전에 알려 주고, 안 했으면 평가 기록에 미이수 (돈은 그대로)', () => {
    const day = balance.review.everyDays
    startDay(day - 5)
    expect(store.messages.some((m) => m.text.includes('법정 의무교육'))).toBe(true)
    startDay(day)
    const salary = store.wallet.salary
    endDay() // left without taking the exam: graded on performance alone
    const rec = store.review.history.at(-1)!
    expect(rec.legal).toBe(false)
    expect(store.messages.some((m) => m.text.includes('미이수'))).toBe(true)
    expect(rec.salaryAfter).toBe(Math.round((salary * (1 + rec.raise / 100)) / 10_000) * 10_000)
  })

  it('이수했으면 알림도 미이수 표시도 없다', () => {
    store.legal.done['2026'] = legalCourses.map((c) => c.id)
    const day = balance.review.everyDays
    startDay(day - 5)
    expect(store.messages.some((m) => m.text.includes('법정 의무교육'))).toBe(false)
    startDay(day)
    endDay()
    expect(store.review.history.at(-1)!.legal).toBe(true)
  })
})
