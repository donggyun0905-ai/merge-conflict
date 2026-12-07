import { beforeEach, describe, expect, it } from 'vitest'
import { cutsceneById, cutsceneInfo, cutscenes } from '../data/cutscenes'
import { RARE_CHANCE, cutCtx, pickVariant, playedToday, seeded, takeVariant } from '../game/cutscene'
import type { CutCtx, CutsceneVariant } from '../game/cutscene'
import { playNextCall } from '../game/discipline'
import { collection, gallery, resetGallery, sceneOpen } from '../game/gallery'
import { TIMING, advance, choose, playScene, places, stage } from '../game/scene'
import type { SceneDef } from '../game/scene'
import { artUrl, placeArt, sceneArt } from '../game/sceneArt'
import { initialProgress, store } from '../game/store'

const instant = () => Promise.resolve()
const tick = () => new Promise((r) => setTimeout(r, 0))

/** Click through whatever comes on stage. */
async function drive<T>(run: Promise<T>): Promise<T> {
  let done = false
  void run.then(() => (done = true))
  for (let i = 0; i < 2000 && !done; i++) {
    await tick()
    if (stage.choices) choose(0)
    else if (stage.line) advance()
  }
  expect(done).toBe(true)
  return run
}

const scene = (id: string, text = id): SceneDef => ({ id, title: id, steps: [{ say: 'angel', text }] })
const variant = (id: string, extra: Partial<CutsceneVariant> = {}): CutsceneVariant => ({
  id,
  long: () => scene(id, `${id} long`),
  short: () => scene(id, `${id} short`),
  ...extra,
})
const pool = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => variant(id))
const ctx = (day: number, extra: Partial<CutCtx> = {}): CutCtx => ({ ...cutCtx(), day, ...extra })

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
  localStorage.clear()
  resetGallery()
})

describe('반복 장면 고르기', () => {
  it('같은 날 · 같은 기억이면 같은 변형을 고른다 (Math.random 을 쓰지 않음)', () => {
    for (let day = 1; day <= 20; day++) {
      const a = pickVariant('cafe', pool, ctx(day))
      const b = pickVariant('cafe', pool, ctx(day))
      expect(a?.id).toBe(b?.id)
    }
    // Different days do not all pick the same one.
    const ids = new Set(Array.from({ length: 20 }, (_, i) => pickVariant('cafe', pool, ctx(i + 1))?.id))
    expect(ids.size).toBeGreaterThan(1)
  })

  it('하루에 한 번: 그날 두 번째는 null (숫자만 보여 줌)', () => {
    store.career.day = 3
    expect(takeVariant('cafe', pool, ctx(3))).not.toBeNull()
    expect(playedToday('cafe')).toBe(true)
    expect(takeVariant('cafe', pool, ctx(3))).toBeNull()
    // Another pool is its own.
    expect(takeVariant('lunch', pool, ctx(3))).not.toBeNull()
    expect(takeVariant('cafe', pool, ctx(4))).not.toBeNull()
  })

  it('최근 본 것 (묶음의 절반) 은 빼고, 다 빠지면 가장 오래전에 본 것', () => {
    const seen: string[] = []
    for (let day = 1; day <= 30; day++) {
      const def = takeVariant('cafe', pool, ctx(day))!
      // Never one of the last three (half of six).
      expect(seen.slice(-3), `day ${day}`).not.toContain(def.id)
      seen.push(def.id)
    }
    expect(store.cutscenes.recent.cafe).toHaveLength(3)
    // A pool of two where both were seen lately: the older one comes back.
    const two = [variant('x'), variant('y')]
    store.cutscenes.recent.two = ['x', 'y']
    expect(pickVariant('two', two, ctx(99))?.id).toBe('x')
  })

  it('조건 (when) 에 맞는 변형만, 드문 변형은 가끔만', () => {
    const monday = variant('monday', { when: (c) => c.weekday === 0 })
    const list = [monday, variant('plain')]
    expect(pickVariant('p', list, ctx(1, { weekday: 1 }))?.id).toBe('plain')
    expect(pickVariant('p', [monday], ctx(1, { weekday: 1 }))).toBeNull()

    const withRare = [...pool, variant('rare', { rare: true })]
    let rare = 0
    for (let day = 1; day <= 1000; day++) if (pickVariant('r', withRare, ctx(day))?.id === 'rare') rare++
    expect(rare).toBeGreaterThan(10)
    expect(rare).toBeLessThan(100)
  })

  it('이미 본 변형은 짧은 판, 설정을 끄면 긴 판', async () => {
    const one = [variant('only')]
    const first = takeVariant('one', one, ctx(1))!
    expect(first.steps).toEqual([{ say: 'angel', text: 'only long' }])
    await drive(playScene(first, { delay: instant }))
    expect(takeVariant('one', one, ctx(2))!.steps).toEqual([{ say: 'angel', text: 'only short' }])
    store.prefs.shortScenes = false
    expect(takeVariant('one', one, ctx(3))!.steps).toEqual([{ say: 'angel', text: 'only long' }])
  })
})

describe('날마다 고르는 수', () => {
  it('날짜만 다른 글자도 고르게 퍼져요 (희귀 5% 가 묶음마다 3~7%)', () => {
    for (const pool of ['lunch', 'cafe', 'pantry', 'pantry-meet', 'dinner']) {
      let rare = 0
      for (let day = 1; day <= 2000; day++) if (seeded(`${pool}:${day}`) < RARE_CHANCE) rare++
      expect(rare / 2000, pool).toBeGreaterThan(0.03)
      expect(rare / 2000, pool).toBeLessThan(0.07)
    }
  })
})

describe('컷신 큐와 앨범', () => {
  it('큐의 컷신은 조용할 때만 틀고, 끝나면 앨범에 남는다', async () => {
    store.discipline.queue.push({ type: 'cut', id: 'demo-rooftop' })
    store.incident = { id: 'db-delete', startedAt: 600, deadline: 800, done: [] }
    expect(await playNextCall({ delay: instant })).toBe(false)
    expect(sceneOpen('demo-rooftop')).toBe(false)
    store.incident = null
    store.career.day = 7
    expect(await drive(playNextCall({ delay: instant }))).toBe(true)
    expect(store.discipline.queue).toEqual([])
    expect(gallery.scenes['demo-rooftop']).toMatchObject({ day: 7, rank: 'intern' })
    expect(sceneOpen('demo-rooftop')).toBe(true)
  })

  it('다시 보기 (replay) 는 효과를 내지 않고 처음부터 건너뛸 수 있다', async () => {
    const def: SceneDef = {
      id: 'fx',
      title: 'fx',
      steps: [{ effect: 'shake' }, { say: 'angel', text: '다시' }],
    }
    const run = playScene(def, { delay: instant, replay: true })
    await tick()
    expect(stage.canSkip).toBe(true)
    expect(stage.replay).toBe(true)
    expect(stage.effect).toBeNull()
    await drive(run)
    expect(stage.replay).toBe(false)
  })

  it('데모 장면은 앨범 수집률에 세지 않는다', () => {
    const demo = cutsceneInfo.find((c) => c.id === 'demo-rooftop')!
    expect(demo.dev).toBe(true)
    expect(collection().total.scenes).toBe(cutsceneInfo.filter((c) => !c.dev).length)
  })

  it('목록의 id 는 겹치지 않고, 만든 장면의 id 가 같다', () => {
    const ids = cutscenes.map((c) => c.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const c of cutscenes) expect(cutsceneById[c.id]!().id, c.id).toBe(c.id)
  })
})

describe('그림 층', () => {
  it('넣은 그림을 id 로 찾고, 없는 그림은 undefined', () => {
    expect(artUrl('bond-angel-100')).toBeTruthy()
    expect(artUrl('no-such-picture')).toBeUndefined()
    expect(artUrl(undefined)).toBeUndefined()
    // The places with a picture.
    for (const p of ['desk', 'meetingRoom', 'pantry', 'rooftop', 'street', 'restaurant', 'cafe'])
      expect(placeArt(p), p).toBeTruthy()
    expect(places).toHaveLength(9)
    // Album thumbnails point at pictures that exist.
    for (const c of cutsceneInfo) if (c.art) expect(sceneArt[c.art], c.id).toBeTruthy()
  })

  it('그림 단계: 그림이 있으면 무대 위에 깔고, 없으면 건너뛴다', async () => {
    const def: SceneDef = {
      id: 'art',
      title: 'art',
      steps: [
        { art: 'no-such-picture' },
        { say: 'angel', text: '없음' },
        { art: 'bond-angel-100', caption: '인연 100' },
        { say: 'angel', text: '있음' },
        { place: 'rooftop' },
        { say: 'angel', text: '장소' },
      ],
    }
    const arts: (string | null)[] = []
    const run = playScene(def, { delay: instant })
    for (let i = 0; i < 200 && stage.scene; i++) {
      await tick()
      if (stage.line) {
        arts.push(stage.art?.id ?? null)
        advance()
      }
    }
    await run
    expect(arts).toEqual([null, 'bond-angel-100', null])
    expect(stage.art).toBeNull()
  })

  it('그림 배경에서는 걷지 않고 발소리만 낸다, SVG 장소에서는 걷는다', async () => {
    const delays: number[] = []
    const delay = (ms: number) => (delays.push(ms), Promise.resolve())
    const walkOn = (place: 'rooftop' | 'hallway'): SceneDef => ({
      id: `walk-${place}`,
      title: place,
      steps: [
        { place },
        { enter: 'angel', at: 'right' },
        { say: 'angel', text: '안녕' },
        { exit: 'angel', to: 'right' },
      ],
    })
    const run = playScene(walkOn('rooftop'), { delay, reducedMotion: false })
    for (let i = 0; i < 50 && !stage.line; i++) await tick()
    expect(stage.still).toBe(true)
    expect(stage.actors.angel?.spot).toBe('right')
    advance()
    await run
    expect(stage.sounds.filter((x) => x === 'footsteps')).toHaveLength(2)
    expect(delays).not.toContain(TIMING.walk)

    delays.length = 0
    await drive(playScene(walkOn('hallway'), { delay, reducedMotion: false }))
    expect(delays).toContain(TIMING.walk)
    expect(stage.still).toBe(false)
  })
})
