import { achievements } from '../data/achievements'
import { COUPONS, NO_COUPON_CATEGORIES, achievementDesk, eventTitles, titleById, titles } from '../data/titles'
import type { Title } from '../data/titles'
import type { ShopItem } from '../data/shop'
import { receiveDesk } from './desk'
import { on } from './events'
import { floatText } from './fx'
import { store } from './store'

/**
 * 업적 상 (STAGE8_PLAN.md 8-8).
 *
 * - Titles: an achievement's title is owned while the achievement is (nothing more to save); 인연 100
 *   and event titles are kept by name in `store.titles` (as 8-1 started it). One is worn
 *   (`store.titleWorn`, a title id).
 * - Coupons: one for each step of `COUPONS` once that many achievements are earned, kept in
 *   `store.coupons` and used up by one purchase at 다티몰.
 * - Some achievements also give a thing for the desk, and the secret ones a short scene.
 */

export function ownsTitle(t: Title): boolean {
  if (t.from === 'achievement') return !!store.achievements?.[t.source]
  return (store.titles ?? []).includes(t.name)
}

export const ownedTitles = (): Title[] => titles.filter(ownsTitle)

/** The title worn now, if the player still has it. */
export function wornTitle(): Title | null {
  const t = store.titleWorn ? titleById[store.titleWorn] : undefined
  return t && ownsTitle(t) ? t : null
}

/** Wear a title (null: none). Returns why not, or null. */
export function wearTitle(id: string | null): string | null {
  if (id === null) {
    store.titleWorn = null
    return null
  }
  const t = titleById[id]
  if (!t) return '없는 칭호예요.'
  if (!ownsTitle(t)) return '아직 없는 칭호예요.'
  store.titleWorn = id
  return null
}

// ── Coupons ──

const earned = () => Object.keys(store.achievements ?? {}).length

/** Unused coupons, with their place in `store.coupons`. */
export const openCoupons = () =>
  (store.coupons ?? []).flatMap((c, i) => (c.used ? [] : [{ index: i, pct: c.pct, at: c.at }]))

export const couponAllowed = (item: ShopItem) => !(NO_COUPON_CATEGORIES as readonly string[]).includes(item.category)

/** What `item` costs with coupon `index` (or without one), rounded to 100 won. */
export function priceWith(item: ShopItem, index: number | null = null): number {
  const c = index === null ? undefined : store.coupons?.[index]
  if (!c || c.used || !couponAllowed(item)) return item.price
  return Math.round((item.price * (100 - c.pct)) / 100 / 100) * 100
}

/** Why coupon `index` can't be used on `item`, or null. */
export function couponBlocker(item: ShopItem, index: number): string | null {
  const c = store.coupons?.[index]
  if (!c) return '없는 쿠폰이에요.'
  if (c.used) return '이미 쓴 쿠폰이에요.'
  if (!couponAllowed(item)) return '창업 자금에는 쿠폰을 못 써요.'
  return null
}

export function useCoupon(index: number) {
  const c = store.coupons[index]
  if (c) c.used = true
}

// ── Handing things out ──

/**
 * Give what the achievements so far have earned and has not been given yet: coupons, desk things.
 * Safe to call any time (after loading a save too). Returns the new coupons' percents.
 */
export function syncAwards(tell = true): number[] {
  const got: number[] = []
  for (const c of COUPONS) {
    if (earned() < c.at || store.coupons.some((x) => x.at === c.at)) continue
    store.coupons.push({ at: c.at, pct: c.pct, used: false })
    got.push(c.pct)
    if (tell) floatText(`업적 ${c.at}개 · 다티몰 ${c.pct}% 쿠폰`, 'up')
  }
  for (const [achId, itemId] of Object.entries(achievementDesk))
    if (store.achievements[achId] && !store.desk.owned.includes(itemId)) receiveDesk(itemId)
  return got
}

/**
 * A secret achievement's short scene, the morning after (never on top of the scolding, the 시말서
 * or the transfer the same thing may have brought). One a morning.
 */
export function queueSecretScene(): string | null {
  const a = achievements.find((x) => x.secret && store.achievements[x.id] && !store.secretScenes.includes(x.id))
  if (!a) return null
  store.secretScenes.push(a.id)
  store.discipline.queue.push({ type: 'cut', id: `secret-${a.id}` })
  return a.id
}

/** Give an event's title (once). */
export function giveEventTitle(source: string) {
  const t = eventTitles.find((x) => x.source === source)
  if (!t || store.titles.includes(t.name)) return
  store.titles.push(t.name)
  floatText(`칭호 「${t.name}」`, 'up')
}

export function installTitleRules() {
  on('achievement.unlocked', ({ id }) => {
    const t = titles.find((x) => x.from === 'achievement' && x.source === id)
    if (t) floatText(`칭호 「${t.name}」`, 'up')
    syncAwards()
  })
  on('day.started', () => {
    // After loading a save whose achievements were recorded quietly.
    syncAwards(false)
    queueSecretScene()
  })
  on('house.moved', ({ to }) => {
    if (to === 'apartment') giveEventTitle('house-apartment')
  })
}
