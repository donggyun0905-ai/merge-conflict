import type { IconName } from './icons'

/**
 * PC 꾸미기 (STAGE8_PLAN.md 8-6): the computer's desktop. Four wallpapers come with the PC; eight
 * pictures (src/assets/wallpapers, CUTSCENE_PROMPTS.md 6장) and twenty stickers are sold at 다티몰
 * (category `pc`). Bought things are kept in `store.shop.owned` like the rest of the mall.
 */

export interface Wallpaper {
  id: string
  name: string
  /** Won at 다티몰, or 0: comes with the PC. */
  price: number
  /** A CSS background (the free ones; '' = the desktop's own sky). */
  css?: string
  /** A picture in src/assets/wallpapers (`<image>.webp`). */
  image?: string
  /** Icon labels go white on it. */
  dark?: boolean
}

/** The first four are the old `prefs.wallpaper` 0 ~ 3, in the same order. */
export const wallpapers: Wallpaper[] = [
  { id: 'sky', name: '다티부스 스카이', price: 0, css: '' },
  {
    id: 'dawn',
    name: '새벽 배포',
    price: 0,
    css: 'radial-gradient(900px 500px at 80% 110%, rgba(143,205,240,.35), transparent 60%), linear-gradient(160deg, #1b2a40 0%, #0e1724 100%)',
    dark: true,
  },
  { id: 'paper', name: '종이 한 장', price: 0, css: 'linear-gradient(160deg, #fbfcfd 0%, #eef2f5 100%)' },
  {
    id: 'sunset',
    name: '노을 야근',
    price: 0,
    css: 'radial-gradient(1000px 500px at 20% 120%, rgba(243,168,107,.55), transparent 60%), linear-gradient(160deg, #fde9d2 0%, #f3c6a5 100%)',
  },
  { id: 'wp-first-commit', name: '첫 커밋', price: 50_000, image: 'wp-first-commit', dark: true },
  { id: 'wp-blueprint', name: '설계도', price: 100_000, image: 'wp-blueprint', dark: true },
  { id: 'wp-rooftop', name: '새벽 옥상', price: 150_000, image: 'wp-rooftop' },
  { id: 'wp-rain-window', name: '비 오는 창', price: 150_000, image: 'wp-rain-window', dark: true },
  { id: 'wp-han-river', name: '한강의 밤', price: 200_000, image: 'wp-han-river', dark: true },
  { id: 'wp-cat-desk', name: '키보드 위 고양이', price: 250_000, image: 'wp-cat-desk', dark: true },
  { id: 'wp-server-room', name: '서버실', price: 300_000, image: 'wp-server-room', dark: true },
  { id: 'wp-jeju', name: '제주 바다', price: 500_000, image: 'wp-jeju', dark: true },
]

export const wallpaperById: Record<string, Wallpaper> = Object.fromEntries(wallpapers.map((w) => [w.id, w]))

/**
 * Stickers for the desktop: an icon or a short word on a round or square badge. Drag one from the
 * sticker tray onto the desktop, drag to move, right-click to take it off.
 */
export interface PcSticker {
  id: string
  name: string
  price: number
  /** One of the game's icons, or a short word. */
  icon?: IconName
  word?: string
  shape: 'round' | 'square'
  /** Badge and ink colors (sky blue, black, white, grey only). */
  bg: string
  ink: string
}

const SKY = '#8fcdf0'
const BLUE = '#2f8fd0'
const INK = '#121417'
const WHITE = '#ffffff'
const GREY = '#5a6672'

const s = (
  id: string,
  name: string,
  price: number,
  look: { icon?: IconName; word?: string },
  shape: PcSticker['shape'],
  bg: string,
  ink: string,
): PcSticker => ({ id: `pcs-${id}`, name, price, ...look, shape, bg, ink })

export const pcStickers: PcSticker[] = [
  s('coffee', '커피', 20_000, { icon: 'coffee' }, 'round', SKY, INK),
  s('bolt', '번개', 20_000, { icon: 'bolt' }, 'round', INK, SKY),
  s('cloud', '구름', 20_000, { icon: 'cloud' }, 'round', WHITE, BLUE),
  s('code', '코드', 30_000, { icon: 'code' }, 'square', INK, WHITE),
  s('keyboard', '키보드', 30_000, { icon: 'keyboard' }, 'square', WHITE, INK),
  s('bulb', '아이디어', 30_000, { icon: 'bulb' }, 'round', SKY, INK),
  s('shield', '보안', 40_000, { icon: 'shield' }, 'round', BLUE, WHITE),
  s('chart', '그래프', 40_000, { icon: 'chart' }, 'square', WHITE, BLUE),
  s('stream', '스트림', 40_000, { icon: 'stream' }, 'square', SKY, INK),
  s('gamepad', '게임패드', 50_000, { icon: 'gamepad' }, 'round', GREY, WHITE),
  s('rocket', '배포', 50_000, { icon: 'play' }, 'round', INK, WHITE),
  s('trophy', '트로피', 60_000, { icon: 'trophy' }, 'round', WHITE, INK),
  s('sparkle', '반짝', 60_000, { icon: 'sparkle' }, 'round', SKY, WHITE),
  s('books', '책 더미', 60_000, { icon: 'books' }, 'square', GREY, WHITE),
  s('lgtm', 'LGTM', 70_000, { word: 'LGTM' }, 'square', BLUE, WHITE),
  s('wip', 'WIP', 70_000, { word: 'WIP' }, 'square', WHITE, INK),
  s('ok', '200 OK', 80_000, { word: '200 OK' }, 'square', SKY, INK),
  s('404', '404', 80_000, { word: '404' }, 'round', INK, SKY),
  s('sudo', 'sudo', 90_000, { word: 'sudo' }, 'square', INK, WHITE),
  s('ship', 'Ship it', 100_000, { word: 'Ship it' }, 'square', SKY, INK),
]

export const pcStickerById: Record<string, PcSticker> = Object.fromEntries(pcStickers.map((x) => [x.id, x]))

/** How many stickers can be on the desktop at once. */
export const PC_STICKER_MAX = 20
