import { HISTORY_DAYS, MARKET, SHOCK, STOCK_FEE, STOCK_TAX, stockById, stocks } from '../data/stocks'
import type { StockId } from '../data/stocks'
import { on } from './events'
import { store } from './store'
import { earn, spend } from './wallet'

/**
 * 주식 (STAGE8_PLAN.md 8-9): a pretend market of made-up companies.
 *
 * - Each morning every stock gets the day's closing price: yesterday's close moved by a walk drawn
 *   from a seed (the stock and the day, so the same day always gives the same price) plus whatever
 *   happened (`shock`: incidents, the contest, the capstone, the news of the day before).
 * - During the day the price goes from yesterday's close to today's along a seeded wiggle, so it
 *   moves while the player watches. Orders only between 09:00 and 15:30, with the money in hand.
 * - Selling 다티부스 while an incident is still open is a joke the security team asks about
 *   (achievement `oops-insider`; its scene comes the next morning, game/titles.ts).
 */

// ── Pure: prices from seeds ──

/** A number in [0, 1) from a string, always the same for the same string. */
export function seed01(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  h ^= h >>> 13
  h = Math.imul(h, 0x5bd1e995)
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

/** About one standard step, from three seeded numbers (−3 … 3). */
function step(id: string, day: number): number {
  const u = seed01(`${id}:${day}:a`) + seed01(`${id}:${day}:b`) + seed01(`${id}:${day}:c`)
  return (u - 1.5) * 2
}

/** The price steps of the (pretend) exchange. */
export function tick(price: number): number {
  if (price < 2_000) return 1
  if (price < 5_000) return 5
  if (price < 20_000) return 10
  if (price < 50_000) return 50
  if (price < 200_000) return 100
  return 500
}
export const toTick = (p: number) => Math.max(tick(p), Math.round(p / tick(p)) * tick(p))

/** A day's close from the day before's: the seeded walk plus a shock (a share). */
export function nextClose(prev: number, id: StockId, day: number, shock = 0): number {
  const vol = stockById[id].vol
  const move = Math.max(-0.3, Math.min(0.3, vol * step(id, day) + shock))
  return toTick(prev * (1 + move))
}

/** Closing prices from `base` over `days` days ending the day before `day` (the chart at the start). */
export function pastCloses(id: StockId, day: number, days = HISTORY_DAYS): number[] {
  const out: number[] = []
  let p = stockById[id].base
  for (let d = day - days; d < day; d++) {
    p = nextClose(p, id, d)
    out.push(p)
  }
  return out
}

/** The price at `minute`: yesterday's close → today's, with a seeded wiggle on the way. */
export function priceAt(id: StockId, prev: number, close: number, day: number, minute: number): number {
  if (minute <= MARKET.open) return prev
  if (minute >= MARKET.close) return close
  const t = (minute - MARKET.open) / (MARKET.close - MARKET.open)
  const wiggle =
    Math.sin(t * Math.PI) * stockById[id].vol * 0.6 * prev * (seed01(`${id}:${day}:${Math.floor(minute / 10)}`) - 0.5)
  return toTick(prev + (close - prev) * t + wiggle)
}

// ── The market in the save ──

const S = () => store.stocks

/** Set the market up the first time it is looked at (a new game, or a save from before 8-9). */
export function ensureMarket(day = store.career.day) {
  if (S().day !== null) return
  for (const s of stocks) {
    const past = pastCloses(s.id, day)
    S().history[s.id] = past
    S().prev[s.id] = past[past.length - 1]!
    S().close[s.id] = nextClose(S().prev[s.id]!, s.id, day)
  }
  S().day = day
}

/** A new day on the market: yesterday's close goes into the chart, today's close is drawn. */
export function openDay(day: number) {
  ensureMarket(day)
  if (S().day! >= day) return
  for (const s of stocks) {
    const close = S().close[s.id]!
    const h = (S().history[s.id] ??= [])
    h.push(close)
    if (h.length > HISTORY_DAYS) h.splice(0, h.length - HISTORY_DAYS)
    S().prev[s.id] = close
    S().close[s.id] = nextClose(close, s.id, day, S().shock[s.id] ?? 0)
    S().shock[s.id] = 0
  }
  S().day = day
}

/** The price now. */
export function priceNow(id: StockId): number {
  ensureMarket()
  return priceAt(id, S().prev[id]!, S().close[id]!, store.career.day, store.clock)
}

/** Change since yesterday's close (a share). */
export const changeNow = (id: StockId) => priceNow(id) / S().prev[id]! - 1

/** Why orders can't be placed now, or null. */
export function marketBlocker(): string | null {
  if (store.calendar?.weekend) return '주말이라 장이 쉬어요.'
  if (store.clock < MARKET.open) return '장 시작 전이에요 (09:00).'
  if (store.clock >= MARKET.close) return '장이 끝났어요 (15:30).'
  return null
}

export const fee = (amount: number) => Math.round(amount * STOCK_FEE)
export const tax = (amount: number) => Math.round(amount * STOCK_TAX)

/** Buy `qty` shares at the price now. Returns why not, or null. */
export function buyStock(id: StockId, qty: number): string | null {
  const s = stockById[id]
  if (!s) return '없는 종목이에요.'
  if (!Number.isInteger(qty) || qty < 1) return '1주 이상 사요.'
  const closed = marketBlocker()
  if (closed) return closed
  const price = priceNow(id)
  const amount = price * qty
  if (!spend(amount + fee(amount), `주식 매수 · ${s.name} ${qty}주`)) return '잔액이 모자라요.'
  const h = S().held[id] ?? { qty: 0, avg: 0 }
  S().held[id] = { qty: h.qty + qty, avg: Math.round((h.avg * h.qty + amount) / (h.qty + qty)) }
  return null
}

/** Sell `qty` shares at the price now (fee and tax taken). Returns why not, or null. */
export function sellStock(id: StockId, qty: number): string | null {
  const s = stockById[id]
  if (!s) return '없는 종목이에요.'
  const h = S().held[id]
  if (!Number.isInteger(qty) || qty < 1) return '1주 이상 팔아요.'
  if (!h || h.qty < qty) return '가진 주식보다 많이 팔 수 없어요.'
  const closed = marketBlocker()
  if (closed) return closed
  const gross = priceNow(id) * qty
  // Our own company's stock while an incident is still going on: the security team will ask
  // (set first: the money moving checks the achievements).
  if (id === 'dativus' && store.incident) S().insider = true
  earn(gross - fee(gross) - tax(gross), `주식 매도 · ${s.name} ${qty}주`)
  if (h.qty === qty) delete S().held[id]
  else h.qty -= qty
  return null
}

/** What the shares are worth now, and what they cost. */
export function portfolioValue(): { value: number; cost: number } {
  let value = 0
  let cost = 0
  for (const [id, h] of Object.entries(S().held)) {
    value += priceNow(id as StockId) * h.qty
    cost += h.avg * h.qty
  }
  return { value, cost }
}

const shock = (id: StockId, share: number) => (S().shock[id] = (S().shock[id] ?? 0) + share)

export function installStockRules() {
  on('day.started', ({ day }) => openDay(day))
  on('incident.failed', () => shock('dativus', SHOCK.incidentFailed))
  on('incident.resolved', () => shock('dativus', SHOCK.incidentResolved))
  on('contest.finished', ({ rank }) => {
    if (rank === 1) shock('dativus', SHOCK.contestFirst)
  })
  on('capstone.finished', ({ prize }) => {
    if (prize > 0) shock('dativus', SHOCK.capstonePrize)
  })
  // The day's tech news lifts the companies in those fields at the next open.
  on('day.ended', ({ day }) => {
    if (store.news?.day !== day) return
    const topics = new Set(store.news.today.map((n) => n.item.topic))
    for (const s of stocks) if (s.topics.some((t) => topics.has(t))) shock(s.id, SHOCK.news)
  })
}
