import { beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { Rand } from '../data/daily'
import { hellCases, sideCases } from '../data/side'
import { chapterById } from '../data/textbook'
import {
  accuse,
  casesHere,
  nextCase,
  answerSide,
  checkSide,
  clueNow,
  readyToName,
  runCase,
  sideCase,
  sideMorning,
  sideWorld,
  startCase,
} from '../game/side'
import { initialProgress, store } from '../game/store'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

// In memory: the rules take whichever PC they are given.
const { ws, shell, output } = testWorkspace(freshDisk())
ws.case = (args, io) => runCase(ws, args, io)
const run = async (line: string) => {
  output.length = 0
  await shell.run(line)
  return plainText(output.join(''))
}

beforeEach(() => {
  Object.assign(store, initialProgress())
  store.flags.dbAccess = true
  store.career.rank = 'junior'
  store.career.day = 12
  store.daily.salt = 7
  // No job in hand: only the case is looked at after each command.
  store.work.current = null as never
})
const cause = () => sideWorld.value!.suspects.findIndex((s) => !s.no)
/** Answer every clue, a morning apart. */
async function solveAll() {
  while (!readyToName.value) {
    await sideMorning(++store.career.day, ws)
    expect(await answerSide(ws, String(clueNow.value!.clue.answer))).toBe(true)
  }
}

describe('사건 수첩의 사건', () => {
  it('원인은 하나이고, 나머지에는 아닌 까닭이 있고, 위키 장이 있다', () => {
    const tables = new Set<string>()
    for (const c of [...sideCases, ...hellCases])
      for (let seed = 1; seed <= 20; seed++) {
        const w = c.make(new Rand(seed))
        expect(
          w.suspects.filter((s) => !s.no),
          c.id,
        ).toHaveLength(1)
        expect(w.clues.length).toBeGreaterThanOrEqual(3)
        for (const k of w.clues) {
          expect(chapterById[k.chapter], k.chapter).toBeTruthy()
          const t = /표: (\w+)\(/.exec(k.text)?.[1]
          if (!t) continue
          expect(t).toMatch(/^case_/)
          if (seed === 1) expect(tables.has(t), t).toBe(false)
          tables.add(t)
        }
      }
  })

  it.each([...sideCases, ...hellCases].map((c) => [c.title, c] as const))(
    '%s: 힌트의 명령으로 모든 단서가 풀린다',
    async (_, c) => {
      for (const salt of [3, 11, 29]) {
        Object.assign(store.side, initialProgress().side)
        store.daily.salt = salt
        store.career.rank = c.rank
        store.path.id = hellCases.includes(c) ? 'black' : 'cto'
        store.side.closed = casesHere()
          .filter((x) => x !== c)
          .map((x) => ({ id: x.id, day: 1, clean: true }))
        await startCase(ws)
        expect(sideCase.value).toBe(c)
        while (!readyToName.value) {
          await sideMorning(++store.career.day, ws)
          const { clue, at, dir } = clueNow.value!
          expect(await checkSide(ws)).toBe(false)
          ws.cwd = dir
          // What the hint's command prints holds the answer.
          const shown = await run(clue.hint.replace(/`/g, ''))
          expect(shown, `${clue.title} (${salt})`).toContain(String(clue.answer))
          for (const line of clue.solve) await run(line)
          await checkSide(ws)
          expect(store.side.solved, clue.title).toBe(at + 1)
        }
        expect(await accuse(ws, cause())).toBe(true)
      }
    },
    30_000,
  )
})

describe('사건 수첩 규칙', () => {
  it('하루에 단서 하나, 미루면 그대로 기다린다', async () => {
    await sideMorning(13, ws)
    expect(clueNow.value?.at).toBe(0)
    await sideMorning(14, ws)
    expect(store.side.opened).toBe(1)
    expect(await answerSide(ws, 'nope')).toBe(false)
    expect(await answerSide(ws, String(clueNow.value!.clue.answer))).toBe(true)
    // The next one only comes with the next morning.
    expect(clueNow.value).toBeNull()
    expect(await accuse(ws, cause())).toBe(false)
    await sideMorning(15, ws)
    expect(clueNow.value?.at).toBe(1)
  })

  it('틀리게 짚으면 까닭을 알려 주고 보상이 준다. 맞히면 노트가 남고 며칠 쉰 뒤 다음 사건이 온다', async () => {
    await solveAll()
    const right = cause()
    const wrong = right === 0 ? 1 : 0
    expect(await accuse(ws, wrong)).toBe(false)
    expect(store.side.wrong).toEqual([wrong])
    const before = store.wallet.cash
    expect(await accuse(ws, right)).toBe(true)
    expect(store.wallet.cash - before).toBe(balance.side.laterCash)
    expect(store.side.closed[0]).toMatchObject({ id: sideCases[0]!.id, clean: false })
    expect(store.notes.items.some((n) => n.title.startsWith('사건:'))).toBe(true)
    expect(await ws.disk.exists('/home/intern/case')).toBe(false)
    const day = store.career.day
    await sideMorning(day + balance.side.restDays, ws)
    expect(store.side.id).toBe('')
    await sideMorning(day + balance.side.restDays + 1, ws)
    expect(store.side.id).toBe(sideCases[1]!.id)
  })

  it('지옥회사에는 그곳의 사건이 오고, 잘못 짚으면 실장의 호감도가 깎인다', async () => {
    store.path.id = 'black'
    store.affinity.devil = 50
    await solveAll()
    expect(hellCases).toContain(sideCase.value)
    const right = cause()
    await accuse(ws, right === 0 ? 1 : 0)
    expect(store.affinity.devil).toBe(50 - balance.side.hell.wrong)
    expect(await accuse(ws, right)).toBe(true)
    store.path.id = 'cto'
    expect(sideCases).toContain(nextCase())
  })

  it('인턴에게는 오지 않는다', async () => {
    store.career.rank = 'intern'
    await sideMorning(13, ws)
    expect(store.side.id).toBe('')
  })

  it('case 명령으로 보고, 답하고, 짚는다', async () => {
    expect(await run('case')).toContain('없어요')
    await startCase(ws)
    expect(await run('case')).toContain(sideCases[0]!.title)
    expect(await run('case answer 0')).toContain('아직 아니에요')
    expect(await run(`case answer ${clueNow.value!.clue.answer}`)).toContain('맞아요')
    await solveAll()
    expect(await run('case')).toContain('case accuse')
    expect(await run(`case accuse ${cause() + 1}`)).toContain('사건 해결')
  })
})
