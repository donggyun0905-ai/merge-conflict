import { ranks } from './ranks'
import type { RankId } from './ranks'
import type { StaffId } from './staff'
import { blackCast, cast } from './blackCast'

/** How a person looks: drawn from these parts by FaceAvatar (and the player's back view at the desk). */

export type HairStyle = 'short' | 'buzz' | 'curly' | 'bob' | 'long' | 'ponytail' | 'updo'
export type Outfit =
  'hoodie' | 'tee' | 'shirt' | 'knit' | 'jacket' | 'blazer' | 'turtleneck' | 'zipup' | 'vest' | 'cardigan' | 'padding'
export type Accessory = 'none' | 'glasses' | 'headphones' | 'cap' | 'beanie' | 'earphones' | 'scarf'

export interface Look {
  skin: string
  hair: HairStyle
  hairColor: string
  outfit: Outfit
  outfitColor: string
  accessory: Accessory
}

export const skins = ['#ffe3cc', '#f1c9a5', '#d9a47c', '#a8714f']

export const hairStyles: { id: HairStyle; name: string }[] = [
  { id: 'short', name: '짧은 머리' },
  { id: 'buzz', name: '스포츠' },
  { id: 'curly', name: '곱슬' },
  { id: 'bob', name: '단발' },
  { id: 'long', name: '긴 머리' },
  { id: 'ponytail', name: '묶은 머리' },
  { id: 'updo', name: '올림머리' },
]

export const hairColors = ['#121417', '#3b2a20', '#7a4a2a', '#c99a5b', '#9aa4ae', '#2f8fd0']

/**
 * Outfits open up as the player is promoted: what people wear as they move up. Two more are
 * earned only by clearing hard missions (`hard`: how many), two are bought at 다티몰 (`price`,
 * 8-6, shop item `look-<id>`).
 */
export const outfits: { id: Outfit; name: string; from: RankId; hard?: number; price?: number }[] = [
  { id: 'hoodie', name: '후드티', from: 'intern' },
  { id: 'tee', name: '티셔츠', from: 'intern' },
  { id: 'shirt', name: '셔츠', from: 'junior' },
  { id: 'knit', name: '니트', from: 'mid' },
  { id: 'jacket', name: '재킷', from: 'senior' },
  { id: 'blazer', name: '블레이저', from: 'lead' },
  { id: 'turtleneck', name: '터틀넥', from: 'cto' },
  { id: 'zipup', name: '하드 집업', from: 'intern', hard: 1 },
  { id: 'vest', name: '하드 조끼', from: 'intern', hard: 3 },
  { id: 'cardigan', name: '가디건', from: 'intern', price: 600_000 },
  { id: 'padding', name: '패딩', from: 'intern', price: 2_000_000 },
]

export const outfitColors = ['#7fbde6', '#2f8fd0', '#121417', '#5a6672', '#f7f9fb', '#e4f2fb']

/** Accessories; the ones with a `price` are bought at 다티몰 first (8-6, shop item `look-<id>`). */
export const accessories: { id: Accessory; name: string; price?: number }[] = [
  { id: 'none', name: '없음' },
  { id: 'glasses', name: '안경' },
  { id: 'headphones', name: '헤드폰' },
  { id: 'cap', name: '모자' },
  { id: 'beanie', name: '비니', price: 200_000 },
  { id: 'earphones', name: '무선 이어폰', price: 300_000 },
  { id: 'scarf', name: '목도리', price: 400_000 },
]

/** The 다티몰 item that opens a bought outfit or accessory. */
export const lookShopId = (part: Outfit | Accessory) => `look-${part}`

/** The new hire on day one (what the desk scene always showed). */
export const defaultLook: Look = {
  skin: '#f1c9a5',
  hair: 'short',
  hairColor: '#121417',
  outfit: 'hoodie',
  outfitColor: '#7fbde6',
  accessory: 'headphones',
}

const rankIndex = (r: RankId) => ranks.findIndex((x) => x.id === r)

/** `hard`: hard missions cleared in this save; `bought`: 다티몰 items owned (`look-<id>`). */
export function outfitUnlocked(outfit: Outfit, rank: RankId, hard = 0, bought: readonly string[] = []): boolean {
  const o = outfits.find((x) => x.id === outfit)!
  if (o.price && !bought.includes(lookShopId(o.id))) return false
  return rankIndex(o.from) <= rankIndex(rank) && (o.hard ?? 0) <= hard
}

export function accessoryUnlocked(accessory: Accessory, bought: readonly string[] = []): boolean {
  const a = accessories.find((x) => x.id === accessory)
  return !!a && (!a.price || bought.includes(lookShopId(a.id)))
}

/** Outfits that open exactly at this rank (said on promotion). */
export const outfitsFrom = (rank: RankId) => outfits.filter((o) => o.from === rank && !o.hard && !o.price)

/** Outfits that open exactly when the `hard`-th hard mission is cleared. */
export const outfitsForHard = (hard: number) => outfits.filter((o) => o.hard === hard)

/**
 * A look made only of known parts, an outfit the rank allows and things bought; anything else
 * falls back to the default part.
 */
export function validLook(
  look: Partial<Look> | undefined,
  rank: RankId,
  hard = 0,
  bought: readonly string[] = [],
): Look {
  const l = { ...defaultLook, ...look }
  return {
    skin: skins.includes(l.skin) ? l.skin : defaultLook.skin,
    hair: hairStyles.some((h) => h.id === l.hair) ? l.hair : defaultLook.hair,
    hairColor: hairColors.includes(l.hairColor) ? l.hairColor : defaultLook.hairColor,
    outfit:
      outfits.some((o) => o.id === l.outfit) && outfitUnlocked(l.outfit, rank, hard, bought)
        ? l.outfit
        : defaultLook.outfit,
    outfitColor: outfitColors.includes(l.outfitColor) ? l.outfitColor : defaultLook.outfitColor,
    accessory: accessoryUnlocked(l.accessory, bought) ? l.accessory : defaultLook.accessory,
  }
}

/** Coworkers, drawn to match who they are (the bosses keep their own faces). */
const headOfficeLooks: Record<Exclude<StaffId, 'devil' | 'angel'>, Look> = {
  ceo: {
    skin: '#f3d2b8',
    hair: 'updo',
    hairColor: '#e8a9bd',
    outfit: 'blazer',
    outfitColor: '#121417',
    accessory: 'none',
  },
  cto: {
    skin: '#f1c9a5',
    hair: 'short',
    hairColor: '#9aa4ae',
    outfit: 'turtleneck',
    outfitColor: '#5a6672',
    accessory: 'glasses',
  },
  park: {
    skin: '#f1c9a5',
    hair: 'curly',
    hairColor: '#3b2a20',
    outfit: 'shirt',
    outfitColor: '#f7f9fb',
    accessory: 'none',
  },
  seojun: {
    skin: '#ffe3cc',
    hair: 'short',
    hairColor: '#7a4a2a',
    outfit: 'hoodie',
    outfitColor: '#f7f9fb',
    accessory: 'none',
  },
  yuna: {
    skin: '#ffe3cc',
    hair: 'bob',
    hairColor: '#121417',
    outfit: 'knit',
    outfitColor: '#e4f2fb',
    accessory: 'none',
  },
  sungho: {
    skin: '#f1c9a5',
    hair: 'short',
    hairColor: '#121417',
    outfit: 'shirt',
    outfitColor: '#7fbde6',
    accessory: 'none',
  },
  haneul: {
    skin: '#ffe3cc',
    hair: 'ponytail',
    hairColor: '#c99a5b',
    outfit: 'tee',
    outfitColor: '#7fbde6',
    accessory: 'none',
  },
  jaehyun: {
    skin: '#d9a47c',
    hair: 'short',
    hairColor: '#3b2a20',
    outfit: 'shirt',
    outfitColor: '#2f8fd0',
    accessory: 'none',
  },
  jiyoon: {
    skin: '#ffe3cc',
    hair: 'ponytail',
    hairColor: '#121417',
    outfit: 'hoodie',
    outfitColor: '#121417',
    accessory: 'headphones',
  },
  taesik: {
    skin: '#a8714f',
    hair: 'buzz',
    hairColor: '#121417',
    outfit: 'tee',
    outfitColor: '#5a6672',
    accessory: 'cap',
  },
  bora: {
    skin: '#f1c9a5',
    hair: 'long',
    hairColor: '#121417',
    outfit: 'jacket',
    outfitColor: '#121417',
    accessory: 'none',
  },
  eunbi: {
    skin: '#ffe3cc',
    hair: 'long',
    hairColor: '#7a4a2a',
    outfit: 'blazer',
    outfitColor: '#f7f9fb',
    accessory: 'none',
  },
}

/** Colleagues' faces (the subsidiary's people on the 블랙기업 path). */
export const staffLooks = new Proxy(headOfficeLooks, {
  get(target, id: string) {
    const p = cast.black ? blackCast[id as StaffId] : undefined
    return p?.look ?? target[id as Exclude<StaffId, 'devil' | 'angel'>]
  },
})

/** The 팀장's look on the 블랙기업 path (구태호, in 한결's place), or null on other paths. */
export const blackLead = () =>
  cast.black && blackCast.angel ? { ...blackCast.angel.look, mark: blackCast.angel.mark } : null

/** A color mixed toward black by `amount` (0–1), for shading parts. */
export function shade(hex: string, amount: number): string {
  const n = parseInt(hex.slice(1), 16)
  const c = [n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * (1 - amount)))
  return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

/** Light outfits need a darker detail line; dark ones a lighter one. */
export function detail(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const light = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 140
  return light ? shade(hex, 0.25) : '#3a4450'
}

/** A face's expression (scenes, and wherever a face reacts). */
export type Mood = 'neutral' | 'smile' | 'angry' | 'sigh' | 'surprised'
export const moods: Mood[] = ['neutral', 'smile', 'angry', 'sigh', 'surprised']

/** What marks a boss in a drawing: 한결's halo, 마도진's horns. */
export type Mark = 'halo' | 'horns'

/** The two bosses drawn like everyone else (in scenes), with their mark. */
export const bossLooks: Record<'angel' | 'devil', Look & { mark: Mark }> = {
  angel: {
    skin: '#ffe3cc',
    hair: 'ponytail',
    hairColor: '#3b2a20',
    outfit: 'shirt',
    outfitColor: '#7fbde6',
    accessory: 'none',
    mark: 'halo',
  },
  devil: {
    skin: '#f1c9a5',
    hair: 'short',
    hairColor: '#121417',
    outfit: 'blazer',
    outfitColor: '#121417',
    accessory: 'none',
    mark: 'horns',
  },
}
