import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { accessories, defaultLook, outfits, outfitsFrom, validLook } from '../data/looks'
import { PC_STICKER_MAX, pcStickers, wallpapers } from '../data/pcItems'
import { shopItemById, shopItems } from '../data/shop'
import { playerLook, setLook } from '../game/look'
import {
  currentWallpaper,
  installPcRules,
  movePcSticker,
  nextWallpaper,
  placePcSticker,
  removePcSticker,
  setWallpaper,
  trayStickers,
  wallpaperUrl,
} from '../game/pc'
import { buy } from '../game/shop'
import { initialProgress, store } from '../game/store'
import { slotLook } from '../game/titleText'

beforeAll(() => installPcRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { title: false, introSeen: true })
  store.wallet.cash = 50_000_000
})

describe('바탕화면', () => {
  it('예전 prefs.wallpaper 0~3 은 그대로 같은 바탕화면', () => {
    const names = ['다티부스 스카이', '새벽 배포', '종이 한 장', '노을 야근']
    for (let i = 0; i < 4; i++) {
      store.prefs.wallpaper = i
      expect(currentWallpaper().name).toBe(names[i])
    }
    store.prefs.wallpaper = 5 // the old menu only cycled, but keep anything sane
    expect(currentWallpaper().name).toBe('새벽 배포')
    store.prefs.wallpaper = 1
    expect(currentWallpaper().dark).toBe(true)
  })

  it('다티몰에 8개 (5만 ~ 50만), 그림이 모두 있어요', () => {
    const sold = wallpapers.filter((w) => w.price)
    expect(sold).toHaveLength(8)
    for (const w of sold) {
      expect(shopItemById[w.id]?.category).toBe('pc')
      expect(w.price).toBeGreaterThanOrEqual(50_000)
      expect(w.price).toBeLessThanOrEqual(500_000)
      expect(wallpaperUrl(w), w.id).toBeTruthy()
    }
  })

  it('안 산 바탕화면은 못 고르고, 사면 바로 바뀌어요', () => {
    expect(setWallpaper('wp-jeju')).toBe('아직 안 산 바탕화면이에요.')
    expect(currentWallpaper().id).toBe('sky')
    expect(buy('wp-jeju')).toBeNull()
    expect(currentWallpaper().id).toBe('wp-jeju')
    // A free one again: back to prefs.wallpaper.
    expect(setWallpaper('paper')).toBeNull()
    expect(store.prefs.wallpaper).toBe(2)
    expect(store.pc.wallpaper).toBeNull()
    expect(currentWallpaper().id).toBe('paper')
  })

  it('우클릭 바꾸기는 가진 것만 돌아가며', () => {
    buy('wp-rooftop')
    store.prefs.wallpaper = 3
    store.pc.wallpaper = null
    const seen = [nextWallpaper().id, nextWallpaper().id, nextWallpaper().id]
    expect(seen).toEqual(['wp-rooftop', 'sky', 'dawn'])
  })

  it('산 바탕화면 기록이 사라지면 (다른 세이브) 공짜 바탕화면으로', () => {
    store.pc.wallpaper = 'wp-han-river'
    expect(currentWallpaper().id).toBe('sky')
  })
})

describe('PC 스티커', () => {
  it('20개 안팎, 2만 ~ 10만, 색은 하늘색 · 검정 · 흰색 · 회색', () => {
    expect(pcStickers.length).toBeGreaterThanOrEqual(18)
    expect(pcStickers.length).toBeLessThanOrEqual(22)
    const allowed = ['#8fcdf0', '#2f8fd0', '#121417', '#ffffff', '#5a6672']
    for (const x of pcStickers) {
      expect(x.price).toBeGreaterThanOrEqual(20_000)
      expect(x.price).toBeLessThanOrEqual(100_000)
      expect(allowed).toContain(x.bg)
      expect(allowed).toContain(x.ink)
      expect(x.bg).not.toBe(x.ink)
      expect(!!x.icon !== !!x.word, x.id).toBe(true)
      expect(shopItemById[x.id]?.category).toBe('pc')
    }
  })

  it('산 것만, 하나에 한 번, 바탕화면 안으로, 옮기고 떼기', () => {
    expect(placePcSticker('pcs-coffee', 0.5, 0.5)).toBe('아직 안 산 스티커예요.')
    buy('pcs-coffee')
    expect(trayStickers().map((x) => x.id)).toEqual(['pcs-coffee'])
    expect(placePcSticker('pcs-coffee', 1.4, -1)).toBeNull()
    expect(store.pc.stickers[0]).toEqual({ id: 'pcs-coffee', x: 0.97, y: 0.03 })
    expect(trayStickers()).toEqual([])
    expect(placePcSticker('pcs-coffee', 0.5, 0.5)).toBe('이미 붙어 있어요.')
    movePcSticker('pcs-coffee', 0.25, 0.75)
    expect(store.pc.stickers[0]).toMatchObject({ x: 0.25, y: 0.75 })
    removePcSticker('pcs-coffee')
    expect(store.pc.stickers).toEqual([])
    expect(trayStickers().map((x) => x.id)).toEqual(['pcs-coffee'])
  })

  it(`한 번에 ${PC_STICKER_MAX}개까지`, () => {
    for (const x of pcStickers) buy(x.id)
    for (const x of pcStickers) placePcSticker(x.id, 0.5, 0.5)
    expect(store.pc.stickers.length).toBe(Math.min(PC_STICKER_MAX, pcStickers.length))
  })
})

describe('옷 · 소품', () => {
  it('사서 여는 옷 2 · 소품 3, 20만 ~ 200만, 다티몰 분류 look', () => {
    const paid = [...outfits, ...accessories].filter((x) => x.price)
    expect(paid.map((x) => x.id)).toEqual(['cardigan', 'padding', 'beanie', 'earphones', 'scarf'])
    for (const x of paid) {
      expect(x.price!).toBeGreaterThanOrEqual(200_000)
      expect(x.price!).toBeLessThanOrEqual(2_000_000)
      expect(shopItemById[`look-${x.id}`]?.category).toBe('look')
    }
    expect(shopItems.filter((i) => i.category === 'look')).toHaveLength(5)
    // Promotions do not announce them.
    for (const r of ['intern', 'junior', 'mid'] as const) expect(outfitsFrom(r).some((o) => o.price)).toBe(false)
  })

  it('안 사면 거울에서 못 고르고, 사면 입을 수 있어요', () => {
    expect(setLook({ accessory: 'beanie' })).toBe(false)
    expect(setLook({ outfit: 'padding' })).toBe(false)
    buy('look-beanie')
    buy('look-padding')
    expect(setLook({ accessory: 'beanie' })).toBe(true)
    expect(setLook({ outfit: 'padding' })).toBe(true)
    expect(playerLook.value).toMatchObject({ accessory: 'beanie', outfit: 'padding' })
  })

  it('세이브에 남은 안 산 소품은 기본으로 (validLook), 세이브 카드는 산 것을 보여 줘요', () => {
    const look = { ...defaultLook, accessory: 'scarf' as const, outfit: 'cardigan' as const }
    expect(validLook(look, 'cto')).toMatchObject({ accessory: defaultLook.accessory, outfit: defaultLook.outfit })
    expect(validLook(look, 'intern', 0, ['look-scarf', 'look-cardigan'])).toMatchObject({
      accessory: 'scarf',
      outfit: 'cardigan',
    })
    const card = {
      slot: 1 as const,
      empty: false,
      name: 'x',
      rank: 'intern',
      day: 3,
      savedAt: 0,
      look,
      bought: ['look-scarf'],
    }
    expect(slotLook(card as never)).toMatchObject({ accessory: 'scarf', outfit: defaultLook.outfit })
  })
})
