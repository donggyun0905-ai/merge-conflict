import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { emit } from '../game/events'
import { chooseWay, followUpComes } from '../game/fork'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { assign } from '../game/work'
import { missionById, missions } from '../missions'
import { carryDone, FORK_PROMPT, forkVariant, HELL_FORK_PROMPT } from '../missions/fork'
import { runSql } from '../sql/console'
import { freshDisk, letCronRun, passedSteps, testWorkspace } from './helpers'

const BUS = 'bus-cache-timeout'
const FOLLOW = 'bus-cache-regression'
const forked = missions.filter((m) => m.fork)

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
})
const chance = missionById[BUS]!.fork!.chance
afterEach(() => {
  missionById[BUS]!.fork!.chance = chance
})

describe('두 상사의 길 (G-9f): 업무 변형', () => {
  it('갈림길 업무가 있고, 후속 업무는 모두 실제 미션이다', () => {
    expect(forked.map((m) => m.id)).toEqual(expect.arrayContaining([BUS, 'revert-test-server']))
    for (const m of forked) {
      expect(missionById[m.fork!.followUp], m.id).toBeDefined()
      const before = m.fork!.before
      if (before)
        expect(
          m.steps.some((s) => s.id === before),
          m.id,
        ).toBe(true)
    }
  })

  it('마도진 길은 그대로, 한결 길은 테스트 단계가 하나 더', () => {
    const def = missionById[BUS]!
    expect(forkVariant(def, 'devil')).toBe(def)
    expect(forkVariant(def, undefined)).toBe(def)
    const angel = forkVariant(def, 'angel')
    expect(angel.steps.length).toBe(def.steps.length + 1)
    expect(angel.steps.map((s) => s.id).indexOf('fork-test')).toBe(angel.steps.map((s) => s.id).indexOf('pr') - 1)
    expect(carryDone(def, [true, true, true, true, false, false], angel)).toEqual([
      true,
      true,
      true,
      true,
      false,
      false,
      false,
    ])
  })

  describe.each(forked.map((m) => [m.id, forkVariant(m, 'angel')] as const))(
    '한결 길 %s',
    { timeout: 30_000 },
    (_, def) => {
      it('테스트 단계는 처음엔 통과하지 않고, 풀이대로 하면 모든 단계를 통과한다', async () => {
        const disk = freshDisk()
        await def.setup(disk)
        await def.prepareWork?.(disk)
        const { ws, shell, output } = testWorkspace(disk)
        await def.setupDb?.(ws.db)
        expect(await def.steps.find((s) => s.id === 'fork-test')!.check(ws)).toBe(false)
        for (const step of def.solution) {
          if (step.waitMinutes) await letCronRun(ws, step.waitMinutes)
          for (const cmd of step.commands ?? []) await shell.run(cmd)
          for (const sql of step.sql ?? []) expect((await runSql(ws, sql)).error).toBeNull()
          if (step.edit) {
            const text = await disk.readText(step.edit.file)
            await disk.writeText(
              step.edit.file,
              text.replace(step.edit.find, () => step.edit!.replace),
            )
          }
        }
        expect(await passedSteps(def, ws), `터미널 출력:\n${output.join('')}`).toBe(def.steps.length)
      })
    },
  )
})

describe('두 상사의 길 (G-9f): 고르기와 후속 버그', () => {
  it('업무를 받으면 마도진이 묻고, 한결 길을 고르면 단계가 늘어도 한 단계는 그대로', () => {
    assign(BUS)
    expect(store.pending.devil).toBe(FORK_PROMPT)
    store.work.done[0] = true
    emit('reply.sent', { room: 'devil', promptId: FORK_PROMPT, index: 0 })
    expect(store.fork.way[BUS]).toBe('angel')
    expect(store.work.done.length).toBe(missionById[BUS]!.steps.length + 1)
    expect(store.work.done[0]).toBe(true)
    // Once chosen it stays.
    chooseWay(BUS, 'devil')
    expect(store.fork.way[BUS]).toBe('angel')
  })

  it('마도진이 다른 답을 기다리고 있으면 한결이 묻는다', () => {
    assign('revert-test-server')
    expect(store.pending.devil).toBe('d-revert')
    expect(store.pending.angel).toBe(FORK_PROMPT)
    emit('reply.sent', { room: 'angel', promptId: FORK_PROMPT, index: 0 })
    expect(store.fork.way['revert-test-server']).toBe('angel')
    expect(store.work.done.length).toBe(missionById['revert-test-server']!.steps.length + 1)
  })

  it('정해진 확률은 세이브마다 고정이다', () => {
    expect(followUpComes(BUS)).toBe(followUpComes(BUS))
    expect(followUpComes('first-day')).toBe(false)
  })

  it('마도진 길 (답 없음 포함) 은 며칠 뒤 후속 버그가 오고, 한결 길은 오지 않는다', () => {
    missionById[BUS]!.fork!.chance = 1
    store.career.day = 5
    store.work.current = BUS
    emit('mission.completed', { missionId: BUS })
    expect(store.fork.way[BUS]).toBe('devil')
    const due = 5 + balance.fork.afterDays
    expect(store.fork.due).toEqual([{ mission: FOLLOW, day: due }])
    store.work.current = null
    emit('day.started', { day: due - 1 })
    expect([store.work.current, ...store.work.queue]).not.toContain(FOLLOW)
    store.career.day = due
    emit('day.started', { day: due })
    expect(store.fork.due).toEqual([])
    expect([store.work.current, ...store.work.queue]).toContain(FOLLOW)
  })

  it('한결 길이나 확률이 0 이면 후속 버그가 없다', () => {
    missionById[BUS]!.fork!.chance = 1
    store.fork.way[BUS] = 'angel'
    emit('mission.completed', { missionId: BUS })
    expect(store.fork.due).toEqual([])
    store.fork.way = {}
    missionById[BUS]!.fork!.chance = 0
    emit('mission.completed', { missionId: BUS })
    expect(store.fork.due).toEqual([])
  })

  it('지옥회사: 마지막 단계를 미루면 며칠 뒤 돌아오고, 끝까지 하면 오지 않는다', () => {
    const JOB = 'black-green-lies'
    const def = missionById[JOB]!
    assign(JOB)
    const room = store.pending.devil === HELL_FORK_PROMPT ? 'devil' : 'angel'
    expect(store.pending[room]).toBe(HELL_FORK_PROMPT)
    emit('reply.sent', { room, promptId: HELL_FORK_PROMPT, index: 0 })
    expect(store.work.done.length).toBe(def.steps.length + 1)
    emit('mission.completed', { missionId: JOB })
    expect(store.fork.due).toEqual([])
    store.fork.way = { [JOB]: 'devil' }
    emit('mission.completed', { missionId: JOB })
    expect(store.fork.due.map((d) => d.mission)).toEqual([def.fork!.followUp])
  })
})
