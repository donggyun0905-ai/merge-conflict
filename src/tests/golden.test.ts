import { beforeEach, describe, expect, it, vi } from 'vitest'
import { balance } from '../config/balance'
import { DAILY_DIR, Rand, dailyById, dailyPool } from '../data/daily'
import type { DailyStep } from '../data/daily'
import { goldenEvents, hellEvents } from '../data/golden'
import { chapterById } from '../data/textbook'
import { dailyDir, layOut, problemOf } from '../game/daily'
import {
  answerGolden,
  checkGolden,
  closeGolden,
  golden,
  goldenDue,
  goldenMinute,
  goldenMost,
  goldenNow,
  goldenResult,
  hellDue,
  hintGolden,
  offerFriend,
  offerGolden,
  offerHell,
  passGolden,
  passSeconds,
  pickLevel,
  extraOffered,
  goldenSeconds,
  pickRush,
  rivalDone,
  rushTempo,
  shortEnough,
  skipGolden,
  startGolden,
  friendDue,
  finishGolden,
  useGoldenClock,
  watchNext,
} from '../game/golden'
import { clockRunning } from '../game/clock'
import { musicFor } from '../game/music'
import { quietMoment } from '../game/discipline'
import { initialProgress, store } from '../game/store'
import { mainWorkspace } from '../game/workspaces'
import { runSql } from '../sql/console'
import { createShell } from '../terminal/shell'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

const G = balance.golden
const event = goldenEvents[0]!

const output: string[] = []
const shell = createShell({ write: (s) => output.push(s), clear: () => {} }, mainWorkspace)

/** The solution of the problem in hand, typed into the work terminal. */
async function solveNow() {
  const now = goldenNow.value!
  store.cwd = now.dir
  const from = output.length
  for (const s of now.problem.solve as DailyStep[])
    if ('sh' in s) await shell.run(s.sh)
    else if ('sql' in s) await runSql(mainWorkspace, s.sql)
  await checkGolden()
  expect(now.item.state, `${now.item.id}\n${plainText(output.slice(from).join(''))}`).toBe('solved')
}

beforeEach(() => {
  useGoldenClock(
    () => Promise.resolve(),
    () => {},
  )
  golden.phase = 'idle'
  golden.hell = false
  Object.assign(store, initialProgress(), { visit: null, view: 'computer', banner: null, examOpen: false })
  Object.assign(store, { title: false, introSeen: true, paused: false })
  store.flags.dbAccess = true
  store.career.rank = 'mid'
  store.career.day = 22
  store.work.current = null as never
})

describe('골든 타임 문제', () => {
  it('폴더와 id 가 매일 문제와 겹치지 않고, 있는 위키 장을 가리킨다', () => {
    const dirs = new Set(dailyPool.map((t) => t.dir))
    for (const e of [...goldenEvents, ...hellEvents])
      for (const p of e.problems) {
        expect(dailyById[p.id]).toBeUndefined()
        expect(dirs.has(p.dir), p.dir).toBe(false)
        expect(chapterById[p.chapter], p.chapter).toBeTruthy()
      }
  })

  /** One PC for them all: starting a database takes longer than the problems. */
  let pc: ReturnType<typeof testWorkspace> | undefined
  for (const t of [...goldenEvents, ...hellEvents].flatMap((e) => e.problems))
    it(`${t.title} (${t.id}): 풀기 전엔 아니고, 힌트의 명령으로 풀린다`, async () => {
      const w = (pc ??= testWorkspace(freshDisk()))
      for (const seed of [1, 2, 3, 4]) {
        const p = t.make(new Rand(seed))
        await layOut(w.ws, t, p)
        const c = { ws: w.ws, dir: dailyDir(t) }
        expect(await p.check(c)).toBe(false)
        w.ws.cwd = c.dir
        for (const s of p.solve as { sh: string }[]) await w.shell.run(s.sh)
        expect(await p.check(c), `${t.id}#${seed}\n${plainText(w.output.join(''))}`).toBe(true)
        if (p.ask) {
          // The hint alone shows the answer.
          const from = w.output.length
          await w.shell.run(p.hint.match(/`([^`]+)`/)![1]!)
          const answer = (await w.ws.disk.readText(`${c.dir}/answer.txt`)).trim()
          expect(plainText(w.output.slice(from).join(''))).toContain(answer)
        }
        if (p.setup) {
          const { dropDailyTables } = await import('../data/daily/sql')
          await dropDailyTables(w.ws.db, 'rush')
        }
      }
    }, 60_000)

  it('사건마다 칸이 두 가지 넘게 있고, 주니어도 다섯 문제를 받는다', () => {
    store.career.rank = 'junior'
    for (const e of goldenEvents) {
      for (const part of ['find', 'damage', 'act'] as const) {
        const own = e.problems.filter((p) => p.part === part)
        expect(own.length, `${e.id} ${part}`).toBeGreaterThanOrEqual(3)
        expect(own.filter((p) => ['linux', 'git', 'sql'].includes(p.stack)).length).toBeGreaterThanOrEqual(2)
      }
      for (let seed = 1; seed <= 10; seed++) expect(pickRush(e, seed)).toHaveLength(5)
    }
  })

  it('한 사건의 문제끼리는 한 PC 에 같이 깔려도 부딪히지 않는다', async () => {
    const w = testWorkspace(freshDisk())
    for (const e of [...goldenEvents, ...hellEvents]) {
      for (const t of e.problems) await layOut(w.ws, t, t.make(new Rand(9)))
      for (const t of e.problems) {
        const p = t.make(new Rand(9))
        const c = { ws: w.ws, dir: dailyDir(t) }
        w.ws.cwd = c.dir
        for (const s of p.solve as { sh: string }[]) await w.shell.run(s.sh)
        expect(await p.check(c), `${t.id}\n${plainText(w.output.slice(-3).join(''))}`).toBe(true)
      }
    }
  }, 60_000)

  it('가장 많은 것을 묻는 문제는 여러 시드에서 답이 하나다', () => {
    const top = (id: string, file: string, column: number) => {
      const t = goldenEvents.flatMap((e) => e.problems).find((p) => p.id === id)!
      for (let seed = 1; seed <= 200; seed++) {
        const p = t.make(new Rand(seed))
        const counts: Record<string, number> = {}
        for (const l of p.files![file]!.trim().split('\n')) {
          const v = l.split(' ')[column]!
          counts[v] = (counts[v] ?? 0) + 1
        }
        const [a, b] = Object.entries(counts).sort((x, y) => y[1] - x[1])
        expect(a![1], `${id} seed ${seed}`).toBeGreaterThan(b![1])
      }
    }
    top('rush-crowd-bot', 'access.log', 1)
    top('rush-crowd-page', 'access.log', 2)
  })

  it('로그의 답은 여러 시드에서 하나로 정해진다', () => {
    const card = event.problems.find((p) => p.id === 'rush-pay-card')!
    for (let seed = 1; seed <= 200; seed++) {
      const counts: Record<string, number> = {}
      for (const l of card.make(new Rand(seed)).files!['pay.log']!.trim().split('\n')) {
        const [, state, name] = l.split(' ')
        if (state === 'FAIL') counts[name!] = (counts[name!] ?? 0) + 1
      }
      const [a, b = 0] = Object.values(counts).sort((x, y) => y - x)
      expect(a, `seed ${seed}`).toBeGreaterThan(b)
    }
  })

  it('복습은 만난 적 있는 짧은 문제가 먼저고, 오늘 안 푼 문제의 DB 는 건드리지 않는다', () => {
    const met = dailyPool.filter((t) => t.stack === 'git' && t.level === 1 && shortEnough(t))[0]!
    store.daily.last[met.id] = 3
    const sql = dailyPool.find((t) => t.stack === 'sql')!
    store.daily.day = store.career.day
    store.daily.items = [{ id: sql.id, seed: 1, done: false }]
    for (let seed = 1; seed <= 20; seed++) {
      const items = pickRush(event, seed)
      expect(items).toHaveLength(5)
      expect(new Set(items.map((i) => i.id)).size).toBe(5)
      const reviews = items.filter((i) => i.review).map((i) => dailyById[i.id]!)
      expect(reviews.map((t) => t.id)).toContain(met.id)
      for (const t of reviews) {
        expect(t.stack).not.toBe('sql')
        expect(shortEnough(t)).toBe(true)
        expect(t.level).toBe(1)
      }
      // Redis opens at 시니어.
      expect(items.some((i) => i.id === 'rush-pay-lock')).toBe(false)
    }
  })

  it('짧은 복습 문제가 넉넉하다', () => {
    const short = dailyPool.filter(shortEnough)
    expect(short.length).toBeGreaterThan(60)
    for (const t of short) expect(Array.isArray(problemOf(t.id, 1).solve)).toBe(true)
  })
})

describe('골든 타임 진행', () => {
  it('다섯 개를 쉬지 않고 풀면 S 등급과 최대에 가까운 수당', async () => {
    const cash = store.wallet.cash
    const cwd = store.cwd
    offerGolden()
    expect(musicFor()).toBe('rush')
    expect(clockRunning()).toBe(false)
    expect(quietMoment()).toBe(false)
    await startGolden(5)
    expect(golden.phase).toBe('run')
    for (let i = 0; i < 5; i++) {
      expect(goldenNow.value!.dir.startsWith(`${DAILY_DIR}/`)).toBe(true)
      expect(await mainWorkspace.disk.exists(goldenNow.value!.dir)).toBe(true)
      passSeconds(10)
      await solveNow()
    }
    expect(golden.phase).toBe('result')
    expect(golden.result).toMatchObject({ grade: 'S', solved: 5, record: true, pay: goldenMost(), missed: [] })
    expect(store.wallet.cash - cash).toBe(goldenMost())
    expect(store.golden).toMatchObject({ count: 1, cleared: 1, lastDay: 22, best: { grade: 'S' } })
    await new Promise((r) => setTimeout(r, 300))
    expect(store.cwd).toBe(cwd)
    for (const p of event.problems) expect(await mainWorkspace.disk.exists(dailyDir(p))).toBe(false)
    closeGolden()
    expect(golden.phase).toBe('idle')
  }, 60_000)

  it('시간이 다 되면 푼 만큼만 받고, 못 푼 것은 약한 곳으로 간다. 잃는 것은 없다', async () => {
    const cash = store.wallet.cash
    const affinity = { ...store.affinity }
    offerGolden()
    await startGolden(5)
    await solveNow()
    skipGolden()
    passSeconds(1000)
    expect(golden.result).toMatchObject({ grade: 'C', solved: 1, speed: 0, streak: 0, pay: G.cash })
    expect(golden.result!.missed).toHaveLength(4)
    expect(store.wallet.cash - cash).toBe(G.cash)
    expect(store.affinity).toEqual(affinity)
    expect(Object.values(store.weak).some((w) => w.why.golden)).toBe(true)
  }, 60_000)

  it('답 칸: 틀리면 5초, 힌트는 10초가 줄고 연속이 끊긴다', async () => {
    offerGolden()
    await startGolden(5)
    const now = goldenNow.value!
    expect(now.problem.ask).toBeTruthy()
    golden.streak = 1
    expect(await answerGolden('몰라요')).toBe(false)
    expect(golden.left).toBeCloseTo(G.seconds - G.wrongSeconds)
    expect(golden.streak).toBe(0)
    hintGolden()
    hintGolden()
    expect(golden.left).toBeCloseTo(G.seconds - G.wrongSeconds - G.hintSeconds)
    await solveNow()
    expect(golden.at).toBe(1)
    expect(golden.streak).toBe(0)
    await solveNow()
    expect(golden.streak).toBe(1)
    expect(golden.hint).toBe(false)
    passSeconds(1000)
  }, 60_000)

  it('수당과 등급', () => {
    expect(goldenResult(5, 5, 0.6, 5)).toMatchObject({ grade: 'S', pay: 450_000 })
    expect(goldenResult(5, 5, 0, 1)).toMatchObject({ grade: 'A', pay: 150_000 })
    expect(goldenResult(3, 5, 0, 3)).toMatchObject({ grade: 'B', pay: 90_000 })
    expect(goldenResult(0, 5, 0, 0)).toMatchObject({ grade: 'C', pay: 0 })
  })

  it('어렵게는 본인이 고르고, 시간이 짧은 만큼 더 받는다', async () => {
    offerGolden(event.id)
    const most = goldenMost()
    pickLevel('extra')
    expect(golden.level).toBe('normal')
    pickLevel('hard')
    expect(goldenMost()).toBe(most * balance.level.hard.pay)
    await startGolden(1)
    expect(golden.total).toBe(130)
    expect(goldenResult(5, 5, 0.6, 5).pay).toBe(675_000)
    // Failing at 어렵게 is not a reason to ask.
    passSeconds(999)
    await vi.waitFor(() => expect(golden.phase).toBe('result'))
    expect(store.slump.rush).toBe(0)
    closeGolden()
    offerGolden(event.id)
    expect(golden.level).toBe('normal')
  }, 30_000)

  it('두 번 연속 실패하면 시간을 더 줄지 묻고, 받아도 돈은 보통과 같다', async () => {
    for (let i = 0; i < 2; i++) {
      offerGolden(event.id)
      expect(extraOffered.value).toBe(false)
      await startGolden(1)
      passSeconds(999)
      await vi.waitFor(() => expect(golden.phase).toBe('result'))
      closeGolden()
    }
    offerGolden(event.id)
    expect(extraOffered.value).toBe(true)
    // Only asked: nothing changes until it is taken.
    expect(goldenSeconds()).toBe(G.seconds)
    pickLevel('extra')
    await startGolden(1)
    expect(golden.total).toBe(250)
    for (const i of golden.items) i.state = 'solved'
    passSeconds(G.seconds)
    await finishGolden()
    expect(golden.result).toMatchObject({ solved: 5, speed: 0 })
    expect(store.slump.rush).toBe(0)
    closeGolden()
  }, 30_000)

  it('음악은 1분, 30초가 남을 때 빨라진다', () => {
    golden.phase = 'run'
    expect(rushTempo(100)).toBe(1)
    expect(rushTempo(50)).toBeGreaterThan(1)
    expect(rushTempo(20)).toBeGreaterThan(rushTempo(50))
  })
})

describe('골든 타임이 오는 날', () => {
  it('주니어부터, 5일에 한 번, 긴급 상황이 없던 날', () => {
    expect(goldenDue()).toBe(true)
    store.career.rank = 'intern'
    expect(goldenDue()).toBe(false)
    store.career.rank = 'junior'
    expect(goldenDue()).toBe(true)
    store.lastIncidentDay = store.career.day
    expect(goldenDue()).toBe(false)
    store.lastIncidentDay = 0
    store.golden.lastDay = store.career.day - G.everyDays + 1
    expect(goldenDue()).toBe(false)
    store.golden.lastDay--
    expect(goldenDue()).toBe(true)
  })

  it('넘기면 그날은 다시 오지 않고, 오는 시각은 근무 시간 안이다', () => {
    offerGolden()
    passGolden()
    expect(golden.phase).toBe('idle')
    expect(store.golden.count).toBe(0)
    expect(goldenDue()).toBe(false)
    for (let d = 1; d < 60; d++) {
      expect(goldenMinute(d)).toBeGreaterThanOrEqual(G.from)
      expect(goldenMinute(d)).toBeLessThanOrEqual(G.to)
    }
  })
})

describe('동료와 함께', () => {
  it('대결: 세 문제를 먼저 끝내면 이긴다', async () => {
    expect(offerFriend('duel')).toBe(true)
    await startGolden(3)
    expect(golden.items).toHaveLength(3)
    expect(golden.rival).toHaveLength(3)
    expect(rivalDone.value).toBe(0)
    passSeconds(5)
    while (golden.phase === 'run') await solveNow()
    expect(golden.result).toMatchObject({ won: true, solved: 3, pay: 3 * G.cash + G.duelCash })
    expect(store.duels.wins).toBe(1)
    // A race is not a 골든 타임 of your own.
    expect(store.golden.count).toBe(0)
    expect(store.golden.best.pay).toBe(0)
  }, 60_000)

  it('대결: 상대가 먼저 끝내도 끝까지 풀 수 있고, 푼 만큼은 받는다', async () => {
    offerFriend('duel')
    await startGolden(3)
    passSeconds(golden.rival[2]! + 1)
    expect(rivalDone.value).toBe(3)
    expect(golden.phase).toBe('run')
    while (golden.phase === 'run') await solveNow()
    expect(golden.result).toMatchObject({ won: false, solved: 3, pay: 3 * G.cash })
  }, 60_000)

  it('이어달리기: 앞의 둘은 동료가 보여 주고 (시간이 멈추고), 나머지 셋이 내 몫이다', async () => {
    offerFriend('relay')
    await startGolden(4)
    expect(golden.items.map((i) => !!i.shown)).toEqual([true, true, false, false, false])
    const left = golden.left
    passSeconds(20)
    expect(golden.left).toBe(left)
    expect(await answerGolden('1')).toBe(false)
    watchNext()
    watchNext()
    passSeconds(10)
    expect(golden.left).toBe(left - 10)
    while (golden.phase === 'run') await solveNow()
    expect(golden.result).toMatchObject({ grade: 'S', solved: 3, won: null, missed: [] })
  }, 60_000)

  it('영혼 내기 (지옥회사): 이기면 더 받고, 지면 판돈을 잃는다', async () => {
    store.path.id = 'black'
    store.career.day = 30
    expect(friendDue()).toBe(false)
    Object.assign(store.hellRush, { count: 1, lastDay: 30 })
    expect(friendDue()).toBe(false)
    store.hellRush.lastDay = 29
    expect(friendDue()).toBe(true)
    expect(goldenDue()).toBe(false)
    offerFriend()
    await startGolden(3)
    passSeconds(5)
    while (golden.phase === 'run') await solveNow()
    expect(golden.result).toMatchObject({ won: true, pay: 3 * G.cash + G.hell.betCash, stake: 0 })
    golden.phase = 'idle'
    offerFriend()
    expect(golden.mode).toBe('duel')
    await startGolden(4)
    const cash = store.wallet.cash
    passSeconds(1000)
    await new Promise((r) => setTimeout(r, 50))
    expect(golden.result).toMatchObject({ won: false, solved: 0, stake: G.hell.bet })
    expect(store.wallet.cash).toBe(cash - G.hell.bet)
  }, 60_000)

  it('골든 타임을 한 번 겪은 뒤, 서로 떨어진 날에 번갈아 온다', () => {
    store.career.day = 30
    expect(friendDue()).toBe(false)
    Object.assign(store.golden, { count: 1, lastDay: 29 })
    expect(friendDue()).toBe(false)
    store.golden.lastDay = 28
    expect(friendDue()).toBe(true)
    offerFriend()
    expect(golden.mode).toBe('duel')
    expect(friendDue()).toBe(false)
    golden.phase = 'idle'
    offerFriend()
    expect(golden.mode).toBe('relay')
  })
})

describe('지옥의 2분', () => {
  const H = G.hell
  beforeEach(() => {
    store.path.id = 'black'
    store.wallet.cash = 1_000_000
    Object.assign(store.mastery.level, { linux: 60, git: 60, sql: 60 })
  })

  it('지옥회사에만 오고, 그날 긴급 상황이 있었어도 온다. 본사의 골든 타임은 거기 오지 않는다', () => {
    store.lastIncidentDay = store.career.day
    expect(hellDue()).toBe(true)
    expect(goldenDue()).toBe(false)
    store.hellRush.lastDay = store.career.day - H.everyDays + 1
    expect(hellDue()).toBe(false)
    store.hellRush.lastDay--
    expect(hellDue()).toBe(true)
    store.path.id = 'cto'
    expect(hellDue()).toBe(false)
  })

  it('사건마다 찾기 · 피해 · 조치가 둘씩이고, 모두 두 번 생각할 난이도다', () => {
    for (const e of hellEvents) {
      for (const part of ['find', 'damage', 'act'] as const)
        expect(e.problems.filter((p) => p.part === part)).toHaveLength(2)
      expect(e.problems.every((p) => p.level >= 2)).toBe(true)
      golden.hell = true
      for (let seed = 1; seed <= 10; seed++) expect(pickRush(e, seed)).toHaveLength(5)
    }
  })

  it('다 풀면 더 많이 받고 마도진이 조금 좋아한다', async () => {
    const devil = store.affinity.devil
    offerHell()
    await startGolden(5)
    expect(golden.total).toBe(H.seconds)
    while (golden.phase === 'run') await solveNow()
    expect(golden.result).toMatchObject({ grade: 'S', pay: 5 * H.cash * 3, cost: null })
    expect(store.hellRush).toMatchObject({ count: 1, cleared: 1, failed: 0, best: { grade: 'S' } })
    expect(store.golden.count).toBe(0)
    expect(store.affinity.devil).toBeGreaterThan(devil)
  }, 60_000)

  it('세 문제를 못 풀면 돈 · 컨디션 · 호감도를 잃고, 가진 돈보다 더 잃지는 않는다', async () => {
    store.wallet.cash = 30_000
    store.affinity.devil = 40
    const condition = store.condition.value
    offerHell()
    await startGolden(5)
    hintGolden()
    expect(golden.left).toBeCloseTo(H.seconds - H.hintSeconds)
    passSeconds(1000)
    expect(golden.result!.cost).toEqual({ ...H.fail, won: 30_000 })
    expect(store.wallet.cash).toBe(0)
    expect(store.condition.value).toBe(condition - H.fail.condition)
    expect(store.affinity.devil).toBe(40 - H.fail.affinity)
    expect(store.hellRush.failed).toBe(1)
  }, 60_000)

  it('거절하면 호감도만 조금 잃는다', () => {
    store.affinity.devil = 40
    offerHell()
    passGolden()
    expect(store.affinity.devil).toBe(40 - H.refuse)
    expect(store.wallet.cash).toBe(1_000_000)
    expect(hellDue()).toBe(false)
  })
})
