import { reactive } from 'vue'
import { PC_STICKER_MAX, pcStickerById, pcStickers, wallpaperById, wallpapers } from '../data/pcItems'
import type { Wallpaper } from '../data/pcItems'
import { on } from './events'
import { store } from './store'

/**
 * PC 꾸미기 (STAGE8_PLAN.md 8-6): the desktop's wallpaper and stickers.
 *
 * - The first four wallpapers come with the PC and are still chosen by `prefs.wallpaper` (0 ~ 3),
 *   so old saves keep theirs. A bought picture is chosen by id (`store.pc.wallpaper`).
 * - Each sticker bought can be on the desktop once; its place is kept as a share of the desktop's
 *   width and height (0 ~ 1), so it stays put when the window size changes.
 */

const files = import.meta.glob<string>('../assets/wallpapers/*.webp', { eager: true, query: '?url', import: 'default' })
const pictures: Record<string, string> = Object.fromEntries(
  Object.entries(files).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1, -'.webp'.length), url]),
)

/** The address of a wallpaper's picture (undefined for the drawn ones or a missing file). */
export const wallpaperUrl = (w: Wallpaper): string | undefined => (w.image ? pictures[w.image] : undefined)

/** The CSS background for a wallpaper ('' = the desktop's own sky). */
export function wallpaperCss(w: Wallpaper): string {
  const url = wallpaperUrl(w)
  if (url) return `#0e1724 url("${url}") center / cover no-repeat`
  return w.css ?? ''
}

const FREE = wallpapers.filter((w) => !w.price).length

export const ownsPc = (id: string) => store.shop?.owned[id] !== undefined
export const wallpaperOwned = (w: Wallpaper) => !w.price || ownsPc(w.id)
export const ownedWallpapers = () => wallpapers.filter(wallpaperOwned)

/** The wallpaper on the desktop now. */
export function currentWallpaper(): Wallpaper {
  const id = store.pc?.wallpaper
  const w = id ? wallpaperById[id] : undefined
  if (w && wallpaperOwned(w)) return w
  const i = Number(store.prefs?.wallpaper) || 0
  return wallpapers[((i % FREE) + FREE) % FREE]!
}

/** Put a wallpaper on. Returns why not, or null. */
export function setWallpaper(id: string): string | null {
  const w = wallpaperById[id]
  if (!w) return '없는 바탕화면이에요.'
  if (!wallpaperOwned(w)) return '아직 안 산 바탕화면이에요.'
  const i = wallpapers.indexOf(w)
  if (i < FREE) {
    store.prefs.wallpaper = i
    store.pc.wallpaper = null
  } else store.pc.wallpaper = id
  return null
}

/** The next wallpaper the player has (the old right-click "바꾸기"). */
export function nextWallpaper(): Wallpaper {
  const mine = ownedWallpapers()
  const next = mine[(mine.indexOf(currentWallpaper()) + 1) % mine.length]!
  setWallpaper(next.id)
  return next
}

// ── Stickers ──

export const ownedPcStickers = () => pcStickers.filter((x) => ownsPc(x.id))
/** Bought and not on the desktop yet. */
export const trayStickers = () => ownedPcStickers().filter((x) => !store.pc.stickers.some((p) => p.id === x.id))

const share = (v: number) => Math.min(0.97, Math.max(0.03, Math.round(v * 1000) / 1000))

export function placePcSticker(id: string, x: number, y: number): string | null {
  if (!pcStickerById[id]) return '없는 스티커예요.'
  if (!ownsPc(id)) return '아직 안 산 스티커예요.'
  if (store.pc.stickers.some((p) => p.id === id)) return '이미 붙어 있어요.'
  if (store.pc.stickers.length >= PC_STICKER_MAX) return `스티커는 ${PC_STICKER_MAX}개까지예요.`
  store.pc.stickers.push({ id, x: share(x), y: share(y) })
  return null
}

export function movePcSticker(id: string, x: number, y: number) {
  const p = store.pc.stickers.find((s) => s.id === id)
  if (p) Object.assign(p, { x: share(x), y: share(y) })
}

export function removePcSticker(id: string) {
  const i = store.pc.stickers.findIndex((s) => s.id === id)
  if (i >= 0) store.pc.stickers.splice(i, 1)
}

/** Which panel is open on the desktop (wallpaper picker, sticker tray). Not saved. */
export const pcUi = reactive({ panel: null as 'wallpaper' | 'stickers' | null })

export function installPcRules() {
  // A wallpaper just bought goes straight onto the desktop.
  on('shop.bought', ({ itemId }) => {
    const w = wallpaperById[itemId]
    if (w?.price) setWallpaper(w.id)
  })
}
