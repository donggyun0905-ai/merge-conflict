import { beforeEach, describe, expect, it } from 'vitest'
import { chapterFor } from '../data/chapterFor'
import { Rand, dailyPool } from '../data/daily'
import { chapterById } from '../data/textbook'
import {
  chapterOfProblem,
  checkDrill,
  drill,
  drillBlocker,
  installDrillRules,
  problemsOf,
  startDrill,
} from '../game/drill'
import { solutionOf, startDaily } from '../game/daily'
import { emit } from '../game/events'
import { initialProgress, store } from '../game/store'
import { answerCheck } from '../game/textbook'
import { addWeak, easeWeak, installWeakRules, weakSpots } from '../game/weak'
import { runSql } from '../sql/console'
import { freshDisk, testWorkspace } from './helpers'

installWeakRules()
installDrillRules()

beforeEach(() => Object.assign(store, initialProgress()))

const ids = () => weakSpots.value.map((w) => w.chapter.id)

describe('약한 곳', () => {
  it('모든 문제는 위키에 있는 장 하나와 이어진다', () => {
    for (const t of dailyPool) {
      const id = chapterFor(t.stack, t.title, t.make(new Rand(1)).hint, t.chapter)
      expect(chapterById[id ?? ''], `${t.id} ${t.title} → ${id}`).toBeTruthy()
    }
  })

  it('확인 문제를 틀리면 나타나고, 맞히면 사라진다', () => {
    const { answer } = chapterById['sql-join']!.check
    answerCheck('sql-join', answer + 1)
    expect(ids()).toEqual(['sql-join'])
    expect(weakSpots.value[0]!.why).toBe('확인 문제를 틀림')
    answerCheck('sql-join', answer)
    expect(ids()).toEqual([])
  })

  it('한 번 넘긴 문제는 약한 곳이 아니고, 두 번이면 맞다. 많이 틀린 장이 먼저다', () => {
    const t = dailyPool.find((x) => x.chapter === 'cs-tcp')!
    emit('daily.missed', { templateId: t.id })
    expect(ids()).toEqual([])
    emit('daily.missed', { templateId: t.id })
    expect(ids()).toEqual(['cs-tcp'])
    addWeak('cs-race', 'check')
    addWeak('cs-race', 'exam')
    expect(ids()).toEqual(['cs-race', 'cs-tcp'])
    emit('daily.solved', { templateId: t.id, stack: t.stack })
    expect(ids()).toEqual(['cs-race'])
    easeWeak('cs-race')
    easeWeak('cs-race')
    expect(store.weak).toEqual({})
  })

  it('없는 장은 받지 않는다', () => {
    addWeak('no-such-chapter', 'check')
    addWeak(undefined, 'check')
    expect(store.weak).toEqual({})
  })
})

describe('비슷한 문제', { timeout: 60_000 }, () => {
  async function solve(t: ReturnType<typeof testWorkspace>) {
    const d = drill.value!
    t.ws.cwd = d.dir
    for (const s of await solutionOf(t.ws, d.template.id, d.seed)) {
      if ('sh' in s) await t.shell.run(s.sh)
      else if ('sql' in s) expect((await runSql(t.ws, s.sql)).error).toBeFalsy()
      else {
        const path = `${d.dir}/${s.edit.file}`
        await t.ws.disk.writeText(
          path,
          (await t.ws.disk.readText(path)).replace(s.edit.find, () => s.edit.replace),
        )
      }
    }
    await checkDrill(t.ws)
  }

  it('그 장의 문제를 깔고, 풀면 약한 곳이 지워진다. 돈은 없다', async () => {
    const t = testWorkspace(freshDisk())
    store.career.day = 5
    addWeak('sql-group', 'check')
    const cash = store.wallet.cash
    expect(await startDrill(t.ws, 'sql-group')).toBe(true)
    const first = drill.value!.template
    expect(chapterOfProblem(first.id)).toBe('sql-group')
    await checkDrill(t.ws)
    expect(store.drill.done).toBe(false)
    await solve(t)
    expect(store.drill.done).toBe(true)
    expect(ids()).toEqual([])
    expect(store.wallet.cash).toEqual(cash)
    // Another one of the same database: the first one's tables are gone, so it lays out cleanly.
    expect(await startDrill(t.ws, 'sql-group')).toBe(true)
    expect(drill.value!.template.id).not.toBe(first.id)
    await solve(t)
    expect(store.drill.done).toBe(true)
  })

  it('하루 다섯 개까지, 같은 DB 를 쓰는 오늘의 문제가 남아 있으면 기다린다', async () => {
    const t = testWorkspace(freshDisk())
    store.career.day = 5
    const sql = dailyPool.find((x) => x.stack === 'sql')!
    store.daily.day = 5
    store.daily.items = [{ id: sql.id, seed: 1, done: false }]
    expect(drillBlocker('sql-group')).toContain('먼저 풀어 주세요')
    expect(await startDrill(t.ws, 'sql-group')).toBe(false)
    expect(drillBlocker('linux-logs')).toBeNull()
    for (let i = 0; i < 5; i++) expect(await startDrill(t.ws, 'linux-logs')).toBe(true)
    expect(drillBlocker('linux-logs')).toContain('하루 5개')
    store.career.day = 6
    expect(drill.value).toBeNull()
    expect(drillBlocker('linux-logs')).toBeNull()
  })

  it('다음 날 아침 오늘의 문제가 깔릴 때 어제의 비슷한 문제는 없어진다', async () => {
    const t = testWorkspace(freshDisk())
    store.career.day = 5
    await startDrill(t.ws, 'redis-cache')
    const dir = drill.value!.dir
    expect(await t.ws.disk.exists(dir)).toBe(true)
    store.career.day = 6
    await startDaily(6, t.ws)
    expect(await t.ws.disk.exists(dir)).toBe(false)
  })

  it('문제가 없는 장은 단추가 이유를 말한다', () => {
    expect(problemsOf('lead-okr')).toEqual([])
    expect(drillBlocker('lead-okr')).toContain('아직 없어요')
  })
})
