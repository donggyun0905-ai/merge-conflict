import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { voiceOf } from '../data/voices'
import { coworkerIds, farewells, helpRequests, stackExpert } from '../data/bond'
import { hardMissions } from '../data/hard'
import { staffById } from '../data/staff'
import {
  addBond,
  answerRequest,
  bondOf,
  expertHint,
  expertOfMission,
  farewellsForEnding,
  hardHelper,
  hardTip,
  maybeAskForHelp,
  openRequest,
  seedBond,
} from '../game/bond'
import { applyEvent, pickWeekend } from '../game/calendar'
import { answer, questionsFor } from '../game/colleagues'
import { retrospective } from '../game/ending'
import { emit } from '../game/events'
import { collect, gallery } from '../game/gallery'
import { stuckOn } from '../game/help'
import { installRules } from '../game/rules'
import { buy } from '../game/shop'
import { adjustAffinity, initialProgress, store } from '../game/store'
import type { Progress } from '../game/store'
import { setRandom } from '../game/visits'
import { assign } from '../game/work'
import { migrate } from '../game/saveMigrations'
import { missionById } from '../missions'

const B = balance.bond

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null })
  store.bond.seeded = true
  setRandom(() => 0.99)
})

describe('동료 호감도 데이터', () => {
  it('동료 모두에게 작별 인사가 있고, 질문은 겹치지 않으며 답이 보기 안에 있다', () => {
    expect(coworkerIds).toHaveLength(11)
    for (const id of coworkerIds) {
      expect(staffById[id].boss).toBeUndefined()
      expect(farewells[id].length).toBeGreaterThan(10)
    }
    expect(new Set(helpRequests.map((r) => r.id)).size).toBe(helpRequests.length)
    for (const r of helpRequests) {
      expect(r.answer, r.id).toBeLessThan(r.choices.length)
      expect(coworkerIds).toContain(r.from)
    }
    // Everyone asks something at least once.
    expect(new Set(helpRequests.map((r) => r.from)).size).toBe(coworkerIds.length)
    for (const who of Object.values(stackExpert)) expect(coworkerIds).toContain(who)
  })
})

describe('호감도가 오르는 곳', () => {
  it('처음엔 모두 같은 값에서, 0 ~ 100 안에서만 움직이고, 100 이 되면 그대로', () => {
    expect(bondOf('park')).toBe(B.start)
    addBond('park', -500)
    expect(bondOf('park')).toBe(0)
    addBond('park', 500)
    expect(bondOf('park')).toBe(100)
    // At 100 it stays (8-1).
    addBond('park', -500)
    expect(bondOf('park')).toBe(100)
  })

  it('업무를 끝내면 그 분야 전문가가 · 오늘의 문제는 그 스택 담당이', () => {
    const id = 'commute-dust-grade'
    const who = expertOfMission(id)!
    emit('mission.completed', { missionId: id })
    expect(bondOf(who)).toBe(B.start + B.mission)
    expect(store.messages.some((m) => m.from === who && m.system && m.text.includes('호감도 +'))).toBe(true)
    emit('daily.solved', { templateId: 'x', stack: 'sql' })
    expect(bondOf('sungho')).toBe(B.start + B.daily)
  })

  it('회식 · 회사 행사 · 주말 약속은 여럿이 함께', () => {
    store.wallet.cash = 50_000_000
    store.career.rank = 'senior'
    expect(buy('dinner-team')).toBeNull()
    expect(bondOf('park')).toBe(B.start + B.dinnerTeam)
    expect(bondOf('taesik')).toBe(B.start)
    expect(buy('dinner-all')).toBeNull()
    expect(bondOf('taesik')).toBe(B.start + B.dinnerAll)
    applyEvent('welcome')
    expect(bondOf('taesik')).toBe(B.start + B.dinnerAll + B.event)
    store.calendar.weekend = { day: 6, picks: [] }
    expect(pickWeekend('meetup')).toBeNull()
    expect(bondOf('taesik')).toBe(B.start + B.dinnerAll + B.event + B.meetup)
  })

  it('수다는 하루에 한 번만 오른다', async () => {
    const before = bondOf('haneul')
    for (let i = 0; i < 3; i++) {
      const { ask } = await import('../game/colleagues')
      const p = ask('haneul', 'chat')
      await new Promise((r) => setTimeout(r, 1000))
      await p
    }
    expect(bondOf('haneul')).toBe(before + B.chat)
  })

  it('아침에 동료가 질문하고, 맞히면 많이 · 틀려도 조금 오른다', async () => {
    let day = B.helpFromDay
    while (!openRequest.value && day < 200) {
      store.career.day = ++day
      maybeAskForHelp(day)
    }
    const r = openRequest.value!
    expect(r).toBeTruthy()
    expect(store.messages.at(-1)).toMatchObject({ from: r.from, text: r.ask })
    expect(questionsFor(r.from)).toEqual([]) // the answer buttons take the place of the topics
    const p = answerRequest(r.answer)
    await new Promise((done) => setTimeout(done, 800))
    expect(await p).toBe(true)
    expect(bondOf(r.from)).toBe(B.start + B.helpRight)
    expect(store.messages.filter((m) => !m.system).at(-1)!.text).toBe(r.thanks)
    expect(openRequest.value).toBeNull()
    expect(store.bond.asked).toEqual([r.id])
    // The same day asks the same (or nothing): a question already answered never comes back.
    maybeAskForHelp(day)
    expect(openRequest.value?.id).not.toBe(r.id)
    expect(maybeAskForHelp(1)).toBeUndefined()
  })
})

describe('호감도가 주는 것', () => {
  it('친한 전문가는 힌트 하나를 더 준다', () => {
    const def = missionById['commute-dust-grade']!
    assign(def.id)
    const at = stuckOn.value!
    expect(at).toBeTruthy()
    const who = expertOfMission(def.id)!
    const base = voiceOf(who).hint(at.step.hint)
    expect(expertHint(who)).toBe(base)
    addBond(who, B.deepHintAt)
    expect(expertHint(who)).toContain(base)
    expect(expertHint(who)).toContain(voiceOf(who).secret)
    expect(answer(who, 'work')).toContain(voiceOf(who).secret)
  })

  it('하드 업무는 그 분야 동료와 아주 친하면 한 번만 조언', () => {
    const m = hardMissions[0]!
    store.hard.active = m.id
    store.hard.done = m.steps.map(() => false)
    const who = stackExpert[m.stack]
    expect(hardHelper.value).toBeNull()
    addBond(who, B.hardHelpAt)
    expect(hardHelper.value).toBe(who)
    expect(questionsFor(who).map((q) => q.topic)).toContain('hard')
    expect(hardTip()).toMatch(m.steps[0]!.label)
    expect(hardHelper.value).toBeNull()
    expect(hardTip()).toBeNull()
  })

  it('엔딩 회고에 친한 동료가 나온다 (가까운 순, 최대 몇 명)', () => {
    expect(farewellsForEnding()).toEqual([])
    addBond('jiyoon', 40)
    addBond('taesik', 35)
    for (const id of ['park', 'yuna', 'bora', 'cto'] as const) addBond(id, B.farewellAt - B.start + 1)
    const list = farewellsForEnding()
    expect(list).toHaveLength(B.farewellMax)
    expect(list[0]!.id).toBe('jiyoon')
    expect(retrospective().farewells[0]).toMatchObject({ id: 'jiyoon', bond: B.start + 40 })
  })

  it('인물 도감에 동료의 최고 호감도가 남는다', () => {
    addBond('sungho', 25)
    collect(store as unknown as Progress)
    expect(gallery.people.sungho?.affinity).toBe(B.start + 25)
    addBond('sungho', -30)
    collect(store as unknown as Progress)
    expect(gallery.people.sungho?.affinity).toBe(B.start + 25)
  })

  it('상사 호감도는 높아지면 절반만 오른다', () => {
    store.affinity.angel = 50
    adjustAffinity('angel', 4)
    expect(store.affinity.angel).toBe(54)
    store.affinity.angel = balance.bossSlowFrom
    adjustAffinity('angel', 3)
    expect(store.affinity.angel).toBe(balance.bossSlowFrom + 2)
    adjustAffinity('angel', -4)
    expect(store.affinity.angel).toBe(balance.bossSlowFrom - 2)
  })
})

describe('예전 세이브', () => {
  it('동료 호감도가 없던 세이브는 끝낸 업무로 한 번만 채운다', () => {
    const old = migrate({
      version: 5,
      diskId: 'd',
      savedAt: 0,
      progress: { ...initialProgress(), bond: undefined, records: {} },
    })!
    const progress = old.progress as Partial<Progress>
    delete progress.bond
    const done = ['commute-dust-grade', 'bus-cache-timeout'].filter((id) => missionById[id])
    for (const id of done)
      progress.records![id] = { doneAt: 'Day 1 10:00', runs: 0, stars: 0, bestSeconds: null, bestCommands: null }
    // What loading does: the new game's defaults under the old progress, then seed.
    Object.assign(store, { ...initialProgress(), ...progress })
    seedBond()
    const gained = coworkerIds.reduce((s, id) => s + bondOf(id) - B.start, 0)
    expect(gained).toBe(done.length * B.mission)
    seedBond()
    expect(coworkerIds.reduce((s, id) => s + bondOf(id) - B.start, 0)).toBe(gained)
    expect(store.messages.filter((m) => m.text.includes('호감도'))).toEqual([]) // quietly
  })
})
