import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { pathIds, paths, playablePaths } from '../data/paths'
import { ending, openEnding } from '../game/ending'
import { on } from '../game/events'
import { collect, collection, galleryEndings, gallery, resetGallery } from '../game/gallery'
import { cannotEnter, enterPath, onPath, pathId, pathLabel } from '../game/path'
import { installRules } from '../game/rules'
import { SAVE_VERSION } from '../game/saveMigrations'
import { slotStorage, slotSummary } from '../game/slots'
import { initialProgress, store } from '../game/store'
import type { Progress } from '../game/store'
import { slotPath } from '../game/titleText'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  ending.open = false
  localStorage.clear()
  resetGallery()
})
const built = { black: paths.black.playable, founder: paths.founder.playable }
afterEach(() => {
  paths.black.playable = built.black
  paths.founder.playable = built.founder
})

/** Writes a save into a slot the way the game does, then reads its card. */
function card(slot: 1 | 2 | 3, progress: Partial<Progress>) {
  localStorage.setItem(
    slotStorage(slot).save,
    JSON.stringify({ version: SAVE_VERSION, diskId: 'd', savedAt: 1, progress: { ...initialProgress(), ...progress } }),
  )
  return slotSummary(slot)
}

describe('세 갈래 루트', () => {
  it('새 게임은 CTO 루트에서 시작하고, 아직 만드는 루트는 숨어 있다', () => {
    expect(pathId()).toBe('cto')
    expect(store.path).toEqual({ id: 'cto', since: 1, how: 'start' })
    expect(pathLabel()).toBe('CTO 루트')
    expect(playablePaths().map((p) => p.id)).toEqual(['cto', 'black', 'founder'])
    paths.founder.playable = false
    expect(cannotEnter('founder')).toBe('아직 열리지 않은 루트예요.')
    expect(enterPath('founder', 'resign')).toBe(false)
    expect(pathId()).toBe('cto')
  })

  it('다른 루트로 가면 그날부터 그 슬롯은 되돌릴 수 없다', () => {
    paths.black.playable = paths.founder.playable = true
    const seen: unknown[] = []
    const stop = on('path.entered', (e) => seen.push(e))
    store.career.day = 40
    expect(enterPath('black', 'transfer')).toBe(true)
    stop()
    expect(store.path).toEqual({ id: 'black', since: 40, how: 'transfer' })
    expect(seen).toEqual([{ from: 'cto', to: 'black', how: 'transfer' }])
    expect(onPath('black')).toBe(true)
    expect(pathLabel()).toBe('블랙기업 루트 · Day 40부터')

    expect(cannotEnter('founder')).toBe('이 슬롯은 이미 다른 루트로 갈라졌어요.')
    expect(enterPath('founder', 'resign')).toBe(false)
    expect(enterPath('cto', 'start')).toBe(false)
    expect(pathId()).toBe('black')
  })

  it('세이브에 모르는 루트가 적혀 있으면 CTO 루트로 본다', () => {
    store.path = { id: 'pirate' as never, since: 3, how: 'start' }
    expect(pathId()).toBe('cto')
  })

  it('CTO 엔딩은 CTO 루트에서만, 블랙기업 루트는 블랙기업 CTO 엔딩, 창업자 루트는 열리지 않는다', () => {
    store.career.rank = 'cto'
    paths.black.playable = true
    enterPath('black', 'transfer')
    openEnding()
    expect(ending.open).toBe(true)
    expect(ending.mode).toBe('black')
    ending.open = false
    store.path = { id: 'founder', since: 90, how: 'resign' }
    openEnding()
    expect(ending.open).toBe(false)
  })
})

describe('슬롯 카드 · 갤러리', () => {
  it('슬롯 카드에 루트가 보이고, 루트가 없는 예전 세이브는 CTO 루트다', () => {
    expect(slotPath(card(1, {}))).toBe('CTO 루트')
    expect(card(2, { path: { id: 'founder', since: 90, how: 'resign' } }).path).toBe('founder')
    expect(slotPath(card(2, { path: { id: 'founder', since: 90, how: 'resign' } }))).toBe('창업자 루트')

    const old = { ...initialProgress() } as Partial<Progress>
    delete old.path
    localStorage.setItem(
      slotStorage(3).save,
      JSON.stringify({ version: SAVE_VERSION, diskId: 'd', savedAt: 1, progress: old }),
    )
    expect(slotSummary(3).path).toBe('cto')
    expect(slotSummary(3).empty).toBe(false)
    expect(slotSummary(1).path).toBe('cto')
  })

  it('본 엔딩은 루트별로 갤러리에 남고, 만드는 중인 루트의 엔딩은 목록에 없다', () => {
    expect(galleryEndings().map((e) => e.id)).toEqual(['cto', 'black', 'founder'])
    paths.founder.playable = false
    expect(galleryEndings().map((e) => e.id)).toEqual(['cto', 'black'])
    expect(galleryEndings()[0]).toMatchObject({ day: null, shown: false })
    const before = collection()
    expect(before.total.endings).toBe(2)
    expect(before.found.endings).toBe(0)

    expect(collect({ ...initialProgress(), ending: { seen: true, day: 251, epilogue: false } })).toBe(true)
    expect(gallery.endings).toEqual({ cto: 251 })
    expect(galleryEndings()[0]).toMatchObject({ id: 'cto', ending: 'CTO 엔딩', day: 251, shown: true })
    expect(collection().found.endings).toBe(1)
    // A later slot reaching it again keeps the first day.
    expect(collect({ ...initialProgress(), ending: { seen: true, day: 300, epilogue: false } })).toBe(false)
    expect(gallery.endings.cto).toBe(251)

    // An ending reached on another path counts there, not as the CTO ending.
    resetGallery()
    collect({
      ...initialProgress(),
      path: { id: 'founder', since: 20, how: 'resign' },
      ending: { seen: true, day: 260, epilogue: false },
    })
    expect(gallery.endings).toEqual({ founder: 260 })
    expect(collection().found.endings).toBe(0) // not built yet, so not counted
  })

  it('루트마다 이름 · 엔딩 · 설명이 있다', () => {
    for (const id of pathIds) {
      expect(paths[id].id).toBe(id)
      expect(paths[id].name).toMatch(/루트$/)
      expect(paths[id].ending.length).toBeGreaterThan(0)
      expect(paths[id].desc.length).toBeGreaterThan(0)
    }
  })
})
