import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cast } from '../data/blackCast'
import { BOND_LEVELS, bondCutscenes, bondSceneId, bondStories } from '../data/cutscenes/bond'
import type { BondPerson } from '../data/cutscenes/bond'
import { coworkerIds } from '../data/bond'
import { addBond } from '../game/bond'
import {
  BOND80,
  BOND_SCENES_FROM_DAY,
  DEVIL_RAISE,
  canLookTogether,
  takeDevilRaise,
  useLookTogether,
} from '../game/bondScenes'
import { BOND_GAP_MINUTES, playNextCall } from '../game/discipline'
import { emit } from '../game/events'
import { resetGallery } from '../game/gallery'
import { installRules } from '../game/rules'
import { advance, choose, stage } from '../game/scene'
import type { SceneStep } from '../game/scene'
import { sceneArt } from '../game/sceneArt'
import { staffById } from '../data/staff'
import { adjustAffinity, initialProgress, store } from '../game/store'

const instant = () => Promise.resolve()
const tick = () => new Promise((r) => setTimeout(r, 0))

/** Play whatever comes on stage, answering with the choice whose id is `pick` (else the first). */
async function drive<T>(run: Promise<T>, pick = 'right'): Promise<T> {
  let done = false
  void run.then(() => (done = true))
  for (let i = 0; i < 3000 && !done; i++) {
    await tick()
    if (stage.choices)
      choose(
        Math.max(
          0,
          stage.choices.findIndex((c) => c.id === pick),
        ),
      )
    else if (stage.line) advance()
  }
  expect(done).toBe(true)
  return run
}

const bondQueue = () =>
  store.discipline.queue.flatMap((c) => (c.type === 'cut' && c.id.startsWith('bond-') ? [c.id] : []))

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), {
    title: false,
    introSeen: true,
    visit: null,
    banner: null,
    incident: null,
    view: 'office',
    paused: false,
  })
  store.clock = 10 * 60
  store.career.day = BOND_SCENES_FROM_DAY
  cast.black = false
  localStorage.clear()
  resetGallery()
})

describe('인연 장면이 큐에 들어가는 때', () => {
  it('50 · 80 · 100 을 처음 넘을 때 한 번만', () => {
    store.bond.level.park = 45
    addBond('park', 10)
    expect(bondQueue()).toEqual(['bond-park-50'])
    addBond('park', -10)
    addBond('park', 10)
    expect(bondQueue()).toEqual(['bond-park-50'])
    // A big jump passes two levels: both, in order.
    addBond('park', 60)
    expect(bondQueue()).toEqual(['bond-park-50', 'bond-park-80', 'bond-park-100'])
    expect(store.bondScenes).toEqual(['park-50', 'park-80', 'park-100'])
  })

  it('상사도 같아요 (호감도 70 넘으면 반만 오르는 규칙 그대로)', () => {
    store.affinity.angel = 78
    adjustAffinity('angel', 6)
    expect(store.affinity.angel).toBe(81)
    expect(bondQueue()).toEqual(['bond-angel-80'])
  })

  it('8-2: 사무실 사람 모두 (동료 11명 + 상사 2명) 장면이 있어요', () => {
    expect(Object.keys(bondStories).sort()).toEqual([...coworkerIds, 'angel', 'devil'].sort())
    store.bond.level.taesik = 45
    addBond('taesik', 60)
    expect(bondQueue()).toEqual(['bond-taesik-50', 'bond-taesik-80', 'bond-taesik-100'])
  })

  it('예전 세이브: 3일째부터 출근할 때 못 본 것 하나씩', () => {
    store.affinity.angel = 85
    store.bond.level.yuna = 100
    emit('day.started', { day: 1 })
    emit('day.started', { day: 2 })
    expect(bondQueue()).toEqual([])
    emit('day.started', { day: 3 })
    expect(bondQueue()).toEqual(['bond-angel-50'])
    emit('day.started', { day: 4 })
    expect(bondQueue()).toEqual(['bond-angel-50', 'bond-devil-50'])
    emit('day.started', { day: 5 })
    expect(bondQueue()).toHaveLength(3)
  })

  it('첫 이틀에 넘은 단계는 3일째부터 아침에 하나씩 와요 (1일차 교육만으로 50 장면이 뜨지 않게)', () => {
    store.career.day = 1
    store.bond.level.yuna = 40
    addBond('yuna', 11) // Git 교육 4개 (+2 씩) + 첫 업무 (+3)
    expect(bondQueue()).toEqual([])
    // One a day from day 3 (the bosses start at 50, so theirs come first).
    for (const day of [3, 4, 5]) emit('day.started', { day })
    expect(bondQueue()).toContain('bond-yuna-50')
  })

  it('창업 루트에서는 장면 대신 메신저', () => {
    store.path.id = 'founder'
    store.bond.level.seojun = 45
    addBond('seojun', 10)
    expect(bondQueue()).toEqual([])
    expect(store.messages.at(-1)).toMatchObject({ from: 'seojun' })
  })
})

describe('100 은 떨어지지 않아요', () => {
  it('동료 호감도', () => {
    store.bond.level.yuna = 100
    expect(addBond('yuna', -15)).toBe(0)
    expect(store.bond.level.yuna).toBe(100)
  })

  it('마도진이 100 이면 0 이 될 일이 없어 자회사로 가지 않아요', () => {
    store.affinity.devil = 100
    for (let i = 0; i < 20; i++) adjustAffinity('devil', -10)
    expect(store.affinity.devil).toBe(100)
    expect(store.discipline.queue.some((c) => c.type === 'transfer')).toBe(false)
  })
})

describe('장면을 본 뒤', () => {
  it('80: 맞히면 호감도 +2 · 숙련도 +3 · 개발 노트, 틀리면 숙련도 +1 만', async () => {
    store.bond.level.park = 79
    addBond('park', 1)
    store.discipline.queue = [{ type: 'cut', id: 'bond-park-80' }]
    const sql = store.mastery.level.sql ?? 0
    await drive(playNextCall({ delay: instant }), 'right')
    expect(store.bond.level.park).toBe(80 + BOND80.rightBond)
    expect(store.mastery.level.sql).toBe(sql + BOND80.rightMastery)
    const n = store.notes.items.find((x) => x.title === '인연: 박지훈의 사고 이야기')
    expect(n?.body).toContain('N+1')

    store.discipline.queue = [{ type: 'cut', id: 'bond-yuna-80' }]
    const yuna = store.bond.level.yuna ?? 40
    const git = store.mastery.level.git ?? 0
    store.clock += BOND_GAP_MINUTES // the next one keeps its distance
    await drive(playNextCall({ delay: instant }), 'wrong-1')
    expect(store.bond.level.yuna ?? 40).toBe(yuna)
    expect(store.mastery.level.git).toBe(git + BOND80.wrongMastery)
  })

  it('100: 칭호와 책상 물건 (두 번 받지 않음)', async () => {
    for (let i = 0; i < 2; i++) {
      store.discipline.queue = [{ type: 'cut', id: 'bond-seojun-100' }]
      await drive(playNextCall({ delay: instant }))
    }
    expect(store.titles).toEqual([bondStories.seojun.title])
    expect(store.desk.owned).toEqual([bondStories.seojun.gift.id])
  })

  it('마도진 100: 연봉 심사에서 한 번만 +2%p', () => {
    expect(takeDevilRaise()).toBe(0)
    store.affinity.devil = 100
    expect(takeDevilRaise()).toBe(DEVIL_RAISE)
    expect(takeDevilRaise()).toBe(0)
  })

  it('동료 100: 같이 보기는 주 1회', () => {
    expect(canLookTogether('park')).toBe(false)
    store.bond.level.park = 100
    expect(canLookTogether('park')).toBe(true)
    useLookTogether('park')
    expect(canLookTogether('park')).toBe(false)
    store.career.day += 5
    expect(canLookTogether('park')).toBe(true)
    expect(canLookTogether('angel')).toBe(false)
  })
})

describe('장면 데이터', () => {
  const says = (steps: SceneStep[]) => steps.filter((s) => 'say' in s).length
  const people = Object.keys(bondStories) as BondPerson[]

  it('13명 × 3단계, 100 은 그 사람 그림 + 짧게, 80 은 3지선다 (맞는 답 하나)', () => {
    expect(bondCutscenes).toHaveLength(people.length * BOND_LEVELS.length)
    for (const p of people) {
      const { scenes } = bondStories[p]
      const top = scenes[100]
      expect(
        top.some((s) => 'art' in s && s.art === bondSceneId(p, 100)),
        p,
      ).toBe(true)
      expect(sceneArt[bondSceneId(p, 100)], p).toBeTruthy()
      expect(says(top), p).toBeGreaterThanOrEqual(3)
      expect(says(top), p).toBeLessThanOrEqual(6)
      const quiz = scenes[80].find((s): s is Extract<SceneStep, { choose: unknown }> => 'choose' in s)!
      expect(quiz.choose.map((c) => c.id).sort(), p).toEqual(['right', 'wrong-1', 'wrong-2'])
      // A story: 8 to 12 lines as played (the answer's reply is one more).
      expect(says(scenes[80]) + 1, p).toBeGreaterThanOrEqual(8)
      expect(says(scenes[80]) + 1, p).toBeLessThanOrEqual(12)
      const choice = scenes[50].find((s) => 'choose' in s)
      expect(choice && 'choose' in choice && choice.choose, p).toHaveLength(2)
    }
  })

  it('칭호 · 선물은 사람마다 달라요, 80 은 정답이 늘 첫 자리에 있지 않아요', () => {
    const stories = people.map((p) => bondStories[p])
    expect(new Set(stories.map((s) => s.title)).size).toBe(people.length)
    expect(new Set(stories.map((s) => s.gift.id)).size).toBe(people.length)
    const firsts = people.map((p) => {
      const quiz = bondStories[p].scenes[80].find((s): s is Extract<SceneStep, { choose: unknown }> => 'choose' in s)!
      return quiz.choose[0]!.id
    })
    expect(firsts.filter((id) => id === 'right').length).toBeLessThan(people.length / 2)
  })

  it('장면 대사에는 이름 대신 직함 (블랙기업 루트에서 사람이 바뀌어요)', () => {
    const names = people.map((p) => staffById[p].name)
    for (const p of people)
      for (const level of BOND_LEVELS)
        for (const s of bondStories[p].scenes[level])
          if ('say' in s) for (const n of names) expect(s.text, `${p}-${level}`).not.toContain(n)
  })

  it('블랙기업 루트에서는 본사 사람 그림을 빼고 틀어요', () => {
    const entry = bondCutscenes.find((c) => c.id === 'bond-angel-100')!
    expect(entry.make().steps.some((s) => 'art' in s)).toBe(true)
    cast.black = true
    expect(entry.make().steps.some((s) => 'art' in s)).toBe(false)
  })
})
