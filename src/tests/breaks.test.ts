import { beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { cutsceneById, cutsceneInfo } from '../data/cutscenes'
import {
  cafeVariants,
  dailyPools,
  dailyVariants,
  homeMonologues,
  lunchVariants,
  makeDaily,
  menuIds,
  parseArg,
  smallTalk,
} from '../data/cutscenes/daily'
import { floorPeople } from '../data/officeLife'
import { staffById } from '../data/staff'
import { bondOf, chatted } from '../game/bond'
import {
  atPantry,
  coffeeBreak,
  goLunch,
  goPantry,
  homeThought,
  lunchCompany,
  lunchOpen,
  pantryOpen,
} from '../game/breaks'
import { cutCtx } from '../game/cutscene'
import { playNextCall } from '../game/discipline'
import { whereIs } from '../game/officeLife'
import { advance, choose, stage } from '../game/scene'
import { sceneArt } from '../game/sceneArt'
import { initialProgress, store } from '../game/store'

const B = balance.bond
const L = balance.lunch
const tick = () => new Promise((r) => setTimeout(r, 0))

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
  store.career.day = 12
  store.clock = 12 * 60 + 5
  store.wallet.cash = 1_000_000
  store.condition.value = 50
  localStorage.clear()
})

const queued = () => store.discipline.queue.filter((q) => q.type === 'cut') as { id: string; arg?: string }[]

/** A day and minute when someone sits at their desk at lunch (for lunch with company). */
function lunchDayWithPeople(n = 1): number {
  for (let day = 5; day < 200; day++) {
    store.career.day = day
    if (lunchCompany().length >= n) return day
  }
  throw new Error('no day')
}

describe('점심', () => {
  it('12시 ~ 13시에만, 하루 한 번', () => {
    store.clock = 11 * 60 + 59
    expect(lunchOpen()).toBe(false)
    expect(goLunch('gukbap').ok).toBe(false)
    store.clock = L.to
    expect(lunchOpen()).toBe(false)
    store.clock = L.from
    expect(lunchOpen()).toBe(true)
    expect(goLunch('gukbap').ok).toBe(true)
    expect(lunchOpen()).toBe(false)
    store.clock = L.from + 10
    expect(goLunch('salad').ok).toBe(false)
    // The next day it is back.
    store.career.day += 1
    store.clock = L.from
    expect(lunchOpen()).toBe(true)
  })

  it('메뉴마다 값 · 컨디션 · 시간이 달라요', () => {
    for (const menu of menuIds) {
      Object.assign(store, initialProgress())
      store.career.day = 12
      store.clock = L.from
      store.wallet.cash = 100_000
      store.condition.value = 50
      const m = L.menus[menu]
      expect(goLunch(menu).ok, menu).toBe(true)
      expect(store.wallet.cash).toBe(100_000 - m.price)
      expect(store.condition.value).toBe(50 + m.condition)
      expect(store.clock).toBe(L.from + m.minutes)
    }
    expect(L.menus.gukbap.price).toBe(9_000)
    expect(L.menus.store.price).toBe(5_000)
  })

  it('돈이 모자라면 못 가요 (점심도 안 먹은 걸로)', () => {
    store.wallet.cash = 1_000
    expect(goLunch('salad')).toEqual({ ok: false, text: '잔액이 부족해요.' })
    expect(lunchOpen()).toBe(true)
  })

  it('자리에 있는 동료만, 둘까지 같이 가요', () => {
    const day = lunchDayWithPeople(3)
    const here = lunchCompany()
    for (const id of here) expect(whereIs(id, day, store.clock).state).toBe('seat')
    expect(here).not.toContain('angel') // 팀장은 동료 호감도가 아니에요
    const away = floorPeople.find((id) => id !== 'angel' && !here.includes(id as never))
    goLunch('donkatsu', [here[0]!, here[1]!, here[2]!, ...(away ? [away as never] : [])])
    const [cut] = queued()
    const arg = parseArg(cut!.arg)
    expect(arg.with).toBe(here[0])
    expect(arg.also).toBe(here[1])
    expect(arg.menu).toBe('donkatsu')
  })

  it('같이 간 첫 사람 호감도 +1, 카페 · 탕비실 · 수다와 합쳐 하루 +1 까지', () => {
    lunchDayWithPeople(2)
    const [a, b] = lunchCompany()
    const before = bondOf(a!)
    expect(goLunch('gukbap', [a!, b!]).text).toContain('호감도 +1')
    expect(bondOf(a!)).toBe(before + 1)
    expect(bondOf(b!)).toBe(B.start)
    // 수다 the same day: the day's casual 호감도 is used up.
    chatted(b!, false)
    expect(bondOf(b!)).toBe(B.start)
    // Own words in the AI chat are not small talk.
    chatted(b!, true)
    expect(bondOf(b!)).toBe(B.start + B.aiChat)
    expect(B.casualPerDay).toBe(1)
  })

  it('수다를 먼저 하면 점심 호감도는 없어요 (숫자에도 안 보임)', () => {
    lunchDayWithPeople(1)
    const [a] = lunchCompany()
    chatted('park', false)
    const r = goLunch('gukbap', [a!])
    expect(r.ok).toBe(true)
    expect(r.text).not.toContain('호감도')
  })

  it('블랙기업 · 창업 루트는 혼자 먹어요', () => {
    lunchDayWithPeople(1)
    store.path = { id: 'black', since: 1, how: 'transfer' as never }
    expect(lunchCompany()).toEqual([])
    store.path = { id: 'founder', since: 1, how: 'resign' }
    expect(lunchCompany()).toEqual([])
    expect(goLunch('store', ['park']).ok).toBe(true)
    expect(parseArg(queued()[0]!.arg).with).toBeUndefined()
  })

  it('점심 장면이 큐에 들어가고 끝까지 재생돼요', async () => {
    lunchDayWithPeople(1)
    goLunch('gukbap', [lunchCompany()[0]!])
    expect(queued()).toHaveLength(1)
    let done = false
    const run = playNextCall({ delay: () => Promise.resolve() }).then(() => (done = true))
    for (let i = 0; i < 500 && !done; i++) {
      await tick()
      if (stage.choices) choose(0)
      else if (stage.line) advance()
    }
    await run
    expect(done).toBe(true)
    expect(store.discipline.queue).toHaveLength(0)
  })
})

describe('카페', () => {
  it('그날 첫 잔만 장면 하나, 둘째 잔은 숫자만', () => {
    store.clock = 10 * 60
    expect(coffeeBreak().ok).toBe(true)
    expect(queued()).toHaveLength(1)
    expect(dailyPools.cafe.map((v) => v.id)).toContain(queued()[0]!.id)
    expect(coffeeBreak().ok).toBe(true)
    expect(queued()).toHaveLength(1)
  })

  it('30% 쯤 아는 사람과 마주쳐요 (그날 정해진 대로), 마주치면 호감도 +1', () => {
    let met = 0
    const days = 200
    for (let day = 1; day <= days; day++) {
      Object.assign(store, initialProgress())
      store.career.day = day
      store.clock = 10 * 60 + 30
      store.wallet.cash = 100_000
      const r = coffeeBreak()
      const arg = parseArg(queued()[0]?.arg)
      if (arg.with) {
        met++
        expect(r.text).toContain('호감도 +1')
        expect(bondOf(arg.with as never)).toBe(B.start + 1)
        expect(queued()[0]!.id.startsWith('cafe-meet')).toBe(true)
      }
    }
    expect(met).toBeGreaterThan(days * 0.15)
    expect(met).toBeLessThan(days * 0.45)
  })
})

describe('탕비실', () => {
  it('근무 시간에, 공짜로, 하루 몇 번만', () => {
    store.clock = 8 * 60
    expect(pantryOpen()).toBe(false)
    store.clock = 15 * 60
    const cash = store.wallet.cash
    for (let i = 0; i < balance.pantryBreak.maxPerDay; i++) expect(goPantry().ok).toBe(true)
    expect(store.wallet.cash).toBe(cash)
    expect(store.condition.value).toBe(50 + balance.pantryBreak.condition * balance.pantryBreak.maxPerDay)
    expect(pantryOpen()).toBe(false)
    expect(goPantry().ok).toBe(false)
    store.path = { id: 'black', since: 1, how: 'transfer' as never }
    store.career.day += 1
    expect(pantryOpen()).toBe(false)
  })

  it('그때 탕비실에 있는 동료와 하루 한 번 마주쳐요', () => {
    // Find a minute when someone is at the pantry.
    let found = false
    for (let day = 5; day < 60 && !found; day++)
      for (let m = 10 * 60; m < 16 * 60 + 30 && !found; m += 5) {
        store.career.day = day
        store.clock = m
        if (atPantry().length) found = true
      }
    expect(found).toBe(true)
    const who = atPantry()
    const r = goPantry()
    const [cut] = queued()
    expect(cut!.id.startsWith('pantry-meet')).toBe(true)
    expect(who).toContain(parseArg(cut!.arg).with)
    expect(r.text).toContain('호감도 +1')
    expect(store.breaks.met).toBe(true)
    // Again the same day: a quiet visit at most, no second meeting.
    goPantry()
    expect(queued().filter((q) => q.id.startsWith('pantry-meet'))).toHaveLength(1)
  })
})

describe('장면 데이터', () => {
  const names = Object.values(staffById).map((s) => s.name)
  const texts = (id: string, arg?: string) =>
    cutsceneById[id]!(arg).steps.flatMap((s) =>
      'say' in s
        ? [s.text]
        : 'choose' in s
          ? s.choose.flatMap((c) => [c.label, ...c.then.flatMap((t) => ('say' in t ? [t.text] : []))])
          : [],
    )

  it('점심 묶음은 6개 이상, 희귀 하나, 모두 짧은 판이 있어요 (희귀 빼고)', () => {
    expect(lunchVariants.filter((v) => !v.rare).length).toBeGreaterThanOrEqual(6)
    expect(lunchVariants.filter((v) => v.rare)).toHaveLength(1)
    for (const v of dailyVariants) if (!v.rare) expect(v.short, v.id).toBeTruthy()
    expect(cafeVariants.length).toBeGreaterThanOrEqual(6)
  })

  it('어떤 조합이든 들어갈 변형이 있어요 (메뉴 × 혼자 / 같이 × 요일)', () => {
    for (const menu of menuIds)
      for (const withWho of [undefined, 'park', 'haneul'] as const)
        for (const weekday of [0, 2, 4]) {
          const c = { ...cutCtx(), menu, with: withWho, weekday }
          expect(
            dailyPools.lunch.some((v) => !v.rare && (!v.when || v.when(c))),
            `${menu} ${withWho} ${weekday}`,
          ).toBe(true)
        }
    for (const withWho of [undefined, 'bora'] as const) {
      const c = { ...cutCtx(), with: withWho }
      expect(dailyPools.cafe.some((v) => !v.when || v.when(c))).toBe(true)
    }
  })

  it('대사에 이름이 없고, 누구와 가도 장면이 만들어져요', () => {
    for (const v of dailyVariants)
      for (const arg of [undefined, 'menu=gukbap', 'with=jiyoon&also=sungho&menu=salad', 'with=cto&short=1']) {
        const def = makeDaily(v, arg)
        expect(def.id).toBe(v.id)
        for (const t of texts(v.id, arg)) for (const n of names) expect(t, v.id).not.toContain(n)
      }
    for (const line of Object.values(smallTalk)) for (const n of names) expect(line).not.toContain(n)
  })

  it('짧은 판은 짧게 (대사 3줄 이하)', () => {
    for (const v of dailyVariants)
      if (v.short) expect(texts(v.id, 'with=park&menu=gukbap&short=1').length, v.id).toBeLessThanOrEqual(3)
  })

  it('앨범: 일상 그룹, 장소 그림이 있어요', () => {
    for (const v of dailyVariants) {
      const info = cutsceneInfo.find((c) => c.id === v.id)!
      expect(info.group).toBe('daily')
      expect(sceneArt[info.art!], v.id).toBeTruthy()
    }
  })
})

describe('집 활동 혼잣말', () => {
  it('활동마다 2~3줄, 다음 날은 다른 말', () => {
    for (const [id, list] of Object.entries(homeMonologues)) {
      expect(list.length, id).toBeGreaterThanOrEqual(3)
      store.career.day = 20
      const first = homeThought(id)
      expect(first.length).toBeGreaterThanOrEqual(2)
      expect(first.length).toBeLessThanOrEqual(3)
      expect(homeThought(id)).toEqual([]) // once a night
      store.career.day = 21
      expect(homeThought(id)).not.toEqual(first)
    }
    expect(homeThought('remote-work')).toEqual([])
  })
})
