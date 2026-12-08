import type { NewsTopic } from './news'

/**
 * 주식 (STAGE8_PLAN.md 8-9): a pretend market inside the game. Every company here is made up;
 * no real ticker, price or advice. Prices move by a small seeded walk each day and by what
 * happens in the game (game/stocks.ts).
 */

export type StockId = 'dativus' | 'dvsol' | 'gureum' | 'pixel' | 'chip' | 'hanip'

export interface Stock {
  id: StockId
  name: string
  /** What the company does, one line. */
  what: string
  /** The price it starts the game at (won). */
  base: number
  /** How much a day's walk can move it (share, about one standard step). */
  vol: number
  /** 기술 소식 fields that lift it a little on the day they are in the news. */
  topics: NewsTopic[]
}

export const stocks: Stock[] = [
  {
    id: 'dativus',
    name: '다티부스',
    what: '우리 회사. 데이터 · AI 플랫폼.',
    base: 42_000,
    vol: 0.012,
    topics: ['data', 'stream'],
  },
  {
    id: 'dvsol',
    name: '다티부스솔루션즈',
    what: '자회사. SI · 유지보수.',
    base: 8_500,
    vol: 0.018,
    topics: ['sql'],
  },
  {
    id: 'gureum',
    name: '구름결클라우드',
    what: '서버 · 클라우드 임대.',
    base: 61_000,
    vol: 0.015,
    topics: ['linux', 'arch'],
  },
  {
    id: 'pixel',
    name: '픽셀숲게임즈',
    what: '모바일 게임 개발사.',
    base: 23_000,
    vol: 0.025,
    topics: ['front'],
  },
  {
    id: 'chip',
    name: '하늘반도체',
    what: 'AI 가속 칩 설계.',
    base: 118_000,
    vol: 0.02,
    topics: ['arch', 'security'],
  },
  {
    id: 'hanip',
    name: '한입배달',
    what: '음식 배달 앱.',
    base: 15_000,
    vol: 0.022,
    topics: ['git'],
  },
]

export const stockById = Object.fromEntries(stocks.map((s) => [s.id, s])) as Record<StockId, Stock>

/** Market hours on the game clock (minutes). There is no market on the weekend screen. */
export const MARKET = { open: 9 * 60, close: 15 * 60 + 30 }
/** Fee on every order, tax on selling (shares of the amount). */
export const STOCK_FEE = 0.00015
export const STOCK_TAX = 0.002
/** Closing prices kept for the chart. */
export const HISTORY_DAYS = 60
/** Price moves from what happens (share of the price, applied at the next open). */
export const SHOCK = {
  incidentFailed: -0.04,
  incidentResolved: 0.005,
  contestFirst: 0.02,
  capstonePrize: 0.03,
  news: 0.008,
}
