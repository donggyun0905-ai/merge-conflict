import { computed } from 'vue'
import { ranks } from '../data/ranks'
import type { RankId } from '../data/ranks'
import { shopItemById, shopItems } from '../data/shop'
import type { DecorId, ShopItem } from '../data/shop'
import { stackById } from '../data/stacks'
import { homeById } from '../data/homes'
import { livesIn } from './house'
import { couponBlocker, priceWith, useCoupon } from './titles'
import { adjustCondition } from './condition'
import { emit, on } from './events'
import { addMastery } from './mastery'
import { adjustAffinity, say, store } from './store'
import { spend, won } from './wallet'

/** Review points from certificates are capped here. */
export const CERT_CAP = 12
/** Cash on payday from which 한결 mentions the mall (once). */
export const HINT_CASH = 3_000_000

const rankIndex = (r: RankId) => ranks.findIndex((x) => x.id === r)

/** The day an item becomes buyable again (cooldown items), or null. */
export function readyOn(item: ShopItem): number | null {
  const last = store.shop.used[item.id]
  if (last === undefined || !item.cooldownDays) return null
  const day = last + item.cooldownDays
  return day > store.career.day ? day : null
}

/** Why `item` can't be bought right now (with coupon `coupon`, an index in `store.coupons`), or null. */
export function cannotBuy(item: ShopItem, coupon: number | null = null): string | null {
  if (item.from && rankIndex(store.career.rank) < rankIndex(item.from))
    return `${ranks[rankIndex(item.from)]!.name}부터`
  if (item.stack && rankIndex(store.career.rank) < rankIndex(stackById[item.stack].opens))
    return `${ranks[rankIndex(stackById[item.stack].opens)]!.name}부터`
  if (item.house && !livesIn(item.house)) return `${homeById[item.house].name}부터`
  if (!item.cooldownDays && store.shop.owned[item.id] !== undefined) return '보유 중'
  const ready = readyOn(item)
  if (ready !== null) return `Day ${ready}부터 다시`
  if (coupon !== null) {
    const why = couponBlocker(item, coupon)
    if (why) return why
  }
  if (store.wallet.cash < priceWith(item, coupon)) return '잔액 부족'
  return null
}

/** Buy an item and apply what it does. Returns why not, or null when bought. */
export function buy(id: string, coupon: number | null = null): string | null {
  const item = shopItemById[id]
  if (!item) return '없는 상품이에요.'
  const why = cannotBuy(item, coupon)
  if (why) return why
  const price = priceWith(item, coupon)
  const pct = coupon === null ? 0 : store.coupons[coupon]!.pct
  if (!spend(price, pct ? `${item.name} (쿠폰 ${pct}%)` : item.name)) return '잔액 부족'
  if (coupon !== null) useCoupon(coupon)
  const day = store.career.day
  if (store.shop.owned[id] === undefined) store.shop.owned[id] = day
  store.shop.used[id] = day
  store.shop.count[id] = (store.shop.count[id] ?? 0) + 1

  const e = item.effect
  if (e.mastery && item.stack) addMastery(item.stack, e.mastery)
  if (e.condition) adjustCondition(e.condition)
  if (e.conditionTo) adjustCondition(Math.max(0, e.conditionTo - store.condition.value))
  if (e.angel) adjustAffinity('angel', e.angel)
  if (e.devil) adjustAffinity('devil', e.devil)
  if (item.category === 'dinner') {
    say(
      'angel',
      item.id === 'dinner-all' ? '본부 전체가 다 왔어요! 다들 고맙대요.' : '회식 잘 먹었어요! 팀 분위기 최고예요.',
    )
    if (e.devil) say('devil', '…잘 먹었다. 내일 지각하지 말고.')
  }
  emit('shop.bought', { itemId: id })
  return null
}

const ownedItems = computed(() => shopItems.filter((i) => store.shop.owned[i.id] !== undefined))

/** Owned decor, drawn in the room at home. */
export const decor = computed(
  () => new Set<DecorId>(ownedItems.value.flatMap((i) => (i.effect.decor ? [i.effect.decor] : []))),
)

/** The dual monitor's side-by-side button is on the taskbar. */
export const hasSideBySide = computed(() => ownedItems.value.some((i) => i.effect.sideBySide))

/** Points certificates add to every quarter's performance. */
export function certPoints(): number {
  const n = ownedItems.value.reduce((sum, i) => sum + (i.effect.review ?? 0), 0)
  return Math.min(CERT_CAP, n)
}

/** Money put aside for the founder ending. */
export const startupSaved = computed(() =>
  ownedItems.value.reduce((sum, i) => sum + (i.effect.startup ? i.price : 0), 0),
)

/** Everything spent at the mall (repeat purchases included). */
export const spentAtShop = computed(() =>
  Object.entries(store.shop.count).reduce((sum, [id, n]) => sum + (shopItemById[id]?.price ?? 0) * n, 0),
)

export function installShopRules() {
  // Once there's real money in the account, 한결 points at the welfare mall.
  on('day.ended', () => {
    if (store.shop.hinted || store.wallet.cash < HINT_CASH) return
    store.shop.hinted = true
    say('angel', `통장에 ${won(store.wallet.cash)}이나 있네요! 컴퓨터의 다티몰에서 장비나 강의도 살 수 있어요.`)
  })
}
