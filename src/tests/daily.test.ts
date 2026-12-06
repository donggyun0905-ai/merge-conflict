import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { DAILY_DIR, Rand, dailyTemplates, stackMentor } from '../data/daily'
import type { DailyStep, DailyTemplate } from '../data/daily'
import { ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { stackById } from '../data/stacks'
import type { StackId } from '../data/stacks'
import {
  checkDaily,
  dailyDir,
  dailyStreak,
  layOut,
  levelFor,
  openStacks,
  pickDaily,
  problemOf,
  solutionOf,
  startDaily,
} from '../game/daily'
import { initialProgress, store } from '../game/store'
import { runSql } from '../sql/console'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

const D = balance.daily

beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
})

describe('오늘의 문제 템플릿', () => {
  it('30개가 넘고, id 와 폴더가 겹치지 않으며, 스택마다 보내 줄 동료가 있다', () => {
    expect(dailyTemplates.length).toBeGreaterThanOrEqual(30)
    expect(new Set(dailyTemplates.map((t) => t.id)).size).toBe(dailyTemplates.length)
    expect(new Set(dailyTemplates.map((t) => t.dir)).size).toBe(dailyTemplates.length)
    for (const t of dailyTemplates) expect(stackMentor[t.stack], t.id).toBeTruthy()
  })

  it('모든 템플릿이 시드 100개로 문제를 만들고, 같은 시드는 같은 문제다', () => {
    for (const t of dailyTemplates)
      for (let seed = 1; seed <= 100; seed++) {
        const a = t.make(new Rand(seed))
        const b = t.make(new Rand(seed))
        expect(a.text.length, t.id).toBeGreaterThan(10)
        expect(a.hint.length, t.id).toBeGreaterThan(10)
        expect(a.text).toBe(b.text)
        expect(a.files ?? {}).toEqual(b.files ?? {})
        expect(a.files || a.setup, t.id).toBeTruthy()
      }
  })
})

async function runStep(t: ReturnType<typeof testWorkspace>, step: DailyStep, dir: string) {
  if ('sh' in step) {
    const from = t.output.length
    await t.shell.run(step.sh)
    return plainText(t.output.slice(from).join(''))
  }
  if ('sql' in step) {
    const { error } = await runSql(t.ws, step.sql)
    return error ?? ''
  }
  const path = `${dir}/${step.edit.file}`
  const text = await t.ws.disk.readText(path)
  expect(text, path).toContain(step.edit.find)
  await t.ws.disk.writeText(path, text.replace(step.edit.find, step.edit.replace))
  return ''
}

/** Lay out a problem on a fresh PC, check it is not solved yet, solve it, and check again. */
async function solveOnce(tpl: DailyTemplate, seed: number) {
  const t = testWorkspace(freshDisk())
  const p = problemOf(tpl.id, seed)
  await layOut(t.ws, tpl, p)
  const c = { ws: t.ws, dir: dailyDir(tpl) }
  expect(await p.check(c), `${tpl.id}#${seed} 풀기 전`).toBe(false)
  t.ws.cwd = c.dir
  const steps = await solutionOf(t.ws, tpl.id, seed)
  const out: string[] = []
  for (const s of steps) out.push(await runStep(t, s, c.dir))
  expect(await p.check(c), `${tpl.id}#${seed} 풀이 뒤\n${out.join('\n')}`).toBe(true)
}

describe('오늘의 문제는 실제로 풀린다', () => {
  beforeAll(async () => {
    await (await import('../duck/backend')).duckBackend()
  })
  for (const tpl of dailyTemplates)
    it(
      tpl.id,
      async () => {
        for (const seed of [7, 4242]) await solveOnce(tpl, seed)
      },
      120_000,
    )
})

describe('고르기', () => {
  it('숙련도로 난이도가 정해진다', () => {
    expect(levelFor(0)).toBe(1)
    expect(levelFor(D.levelAt[0]!)).toBe(2)
    expect(levelFor(D.levelAt[1]!)).toBe(3)
  })

  it('직급마다 열린 스택만 나온다', () => {
    expect(openStacks('intern').sort()).toEqual(['git', 'linux'])
    expect(openStacks('junior')).toContain('sql')
    expect(openStacks('junior')).not.toContain('python')
    expect(openStacks('senior')).toEqual(expect.arrayContaining(['kafka', 'redis', 'mongo', 'duck', 'python']))
  })

  it('240일 동안 7일 안에 같은 문제가 다시 나오지 않는다 (인턴부터 CTO 까지)', () => {
    const order: RankId[] = ranks.map((r) => r.id)
    const last: Record<string, number> = {}
    const mastery: Partial<Record<StackId, number>> = {}
    for (let day = 2; day < 242; day++) {
      const rank = order[Math.min(order.length - 1, Math.floor((day - 2) / 40))]!
      const picked = pickDaily({ day, rank, last, mastery, seed: day * 7919 })
      expect(picked.length, `Day ${day}`).toBe(D.perDay[rank])
      expect(new Set(picked.map((t) => t.id)).size).toBe(picked.length)
      const open = openStacks(rank)
      for (const t of picked) {
        expect(open, `${t.id} Day ${day}`).toContain(t.stack)
        if (last[t.id] !== undefined)
          expect(day - last[t.id]!, `${t.id} Day ${day}`).toBeGreaterThanOrEqual(D.noRepeatDays)
        last[t.id] = day
        mastery[t.stack] = Math.min(100, (mastery[t.stack] ?? 0) + 2)
      }
    }
  })

  it('하루에 서로 다른 스택을 먼저 고르고, 숙련도가 높으면 어려운 문제가 나온다', () => {
    const easy = pickDaily({ day: 10, rank: 'junior', last: {}, mastery: {}, seed: 1 })
    expect(new Set(easy.map((t) => t.stack)).size).toBe(3)
    expect(easy.every((t) => t.level === 1)).toBe(true)
    const hard = pickDaily({ day: 10, rank: 'intern', last: {}, mastery: { linux: 90, git: 90 }, seed: 1 })
    expect(hard.map((t) => t.level)).toEqual([3, 3])
    expect(stackById.linux.opens).toBe('intern')
  })
})

describe('하루 흐름', () => {
  it('아침에 문제를 깔고 동료가 보내며, 풀면 보상, 다음 날 아침엔 지난 문제가 사라진다', async () => {
    const t = testWorkspace(freshDisk())
    store.career.day = 1
    await startDaily(1, t.ws)
    expect(store.daily.items).toHaveLength(0) // Day 1 is the first day at the office
    store.career.day = 3
    await startDaily(3, t.ws)
    expect(store.daily.items).toHaveLength(D.perDay.intern!)
    const mentors = store.messages.filter((m) => m.text.startsWith('오늘의 문제 · '))
    expect(mentors).toHaveLength(store.daily.items.length)
    for (const item of store.daily.items) {
      const tpl = dailyTemplates.find((x) => x.id === item.id)!
      expect(await t.ws.disk.exists(dailyDir(tpl))).toBe(true)
    }
    // Solve the first one only.
    const first = store.daily.items[0]!
    const tpl = dailyTemplates.find((x) => x.id === first.id)!
    t.ws.cwd = dailyDir(tpl)
    for (const s of await solutionOf(t.ws, first.id, first.seed)) await runStep(t, s, dailyDir(tpl))
    const cash = store.wallet.cash
    await checkDaily(t.ws)
    expect(first.done).toBe(true)
    expect(store.wallet.cash).toBe(cash + D.cash[tpl.level]!)
    expect(store.mastery.level[tpl.stack]).toBeGreaterThan(0)
    expect(store.messages.at(-1)!.text).toContain('오늘의 문제 통과')
    expect(dailyStreak.value).toBe(0)

    store.career.day = 4
    await startDaily(4, t.ws)
    expect(await t.ws.disk.exists(dailyDir(tpl))).toBe(store.daily.items.some((i) => i.id === tpl.id))
    expect(store.daily.items.every((i) => !i.done)).toBe(true)
    expect(await t.ws.disk.exists(DAILY_DIR)).toBe(true)
  }, 120_000)

  it('모두 푼 날이 이어지면 연속 기록이 늘고, 7일째 보너스가 나온다', async () => {
    const t = testWorkspace(freshDisk())
    for (let day = 2; day <= 8; day++) {
      store.career.day = day
      await startDaily(day, t.ws)
      for (const item of store.daily.items) {
        const tpl = dailyTemplates.find((x) => x.id === item.id)!
        t.ws.cwd = dailyDir(tpl)
        for (const s of await solutionOf(t.ws, item.id, item.seed)) await runStep(t, s, dailyDir(tpl))
      }
      await checkDaily(t.ws)
      expect(
        store.daily.items.every((i) => i.done),
        `Day ${day}`,
      ).toBe(true)
      expect(dailyStreak.value).toBe(day - 1)
    }
    expect(store.wallet.ledger.some((e) => e.label === '오늘의 문제 7일 연속')).toBe(true)
    // A day left unsolved ends the run.
    store.career.day = 9
    await startDaily(9, t.ws)
    expect(dailyStreak.value).toBe(7)
    store.career.day = 10
    await startDaily(10, t.ws)
    expect(dailyStreak.value).toBe(0)
    expect(store.daily.best).toBe(7)
  }, 300_000)
})
