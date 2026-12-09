import { computed } from 'vue'
import { balance } from '../config/balance'
import { ACQUIRE_PCT, DIVIDEND_RATE, SELL_BACK, companies, companyById } from '../data/companies'
import type { Company, CompanyId } from '../data/companies'
import { companyMissions } from '../data/hard/company'
import { ranks } from '../data/ranks'
import { emit, on } from './events'
import { onFounder } from './founder'
import { note, store } from './store'
import { earn, spend, won } from './wallet'

/**
 * 회사 인수 (STAGE8_PLAN.md 8-11): buying into the user's own projects, from the 투자 tab of 증권.
 *
 * - Opens at 리드 (on the founder route, once the company is founded: the route itself).
 * - Shares come from the founders, 1% at a time at a fixed price (the company's price / 100).
 *   Before owning a company, shares can go back at 90% of what they cost; after, they stay.
 * - At 51% the company is the player's: its 대표 shakes hands (a scene), its two jobs open on
 *   the 업무 포털 (game/hard.ts), and every quarter the stake pays a small dividend.
 * - The child (2세) inherits the stakes and the companies, without the scene again.
 */

const C = () => store.companies
const rankIndex = (id: string) => ranks.findIndex((r) => r.id === id)

/** Why the 투자 tab is closed, or null. */
export function investBlocker(): string | null {
  if (onFounder()) return null
  if (rankIndex(store.career.rank) >= rankIndex('lead')) return null
  return '리드가 되면 (창업했다면 바로) 열려요.'
}

export const stakeOf = (id: CompanyId) => C().stake[id] ?? 0
export const owns = (id: CompanyId | string) => C().owned[id] !== undefined
/** What 1% of the company costs. */
export const pctPrice = (c: Company) => Math.round(c.price / 100)

/** The companies with where the player stands on each. */
export const companyRows = computed(() =>
  companies.map((c) => ({ company: c, stake: stakeOf(c.id), owned: owns(c.id), day: C().owned[c.id] ?? null })),
)
export const ownedCount = computed(() => companies.filter((c) => owns(c.id)).length)

/** The jobs of the companies owned, for the portal (game/hard.ts works them like hard missions). */
export const ownedMissions = computed(() => companyMissions.filter((m) => m.company && owns(m.company)))

/** The most `pct` can be now: up to 100%, and what the cash pays for. */
export function maxBuy(c: Company): number {
  return Math.max(0, Math.min(100 - stakeOf(c.id), Math.floor(store.wallet.cash / pctPrice(c))))
}

/** Buy `pct` percent of a company. Returns why not, or null. */
export function buyStake(id: CompanyId, pct: number): string | null {
  const c = companyById[id]
  if (!c) return '없는 회사예요.'
  const closed = investBlocker()
  if (closed) return closed
  if (!Number.isInteger(pct) || pct < 1) return '1% 이상 사요.'
  if (stakeOf(id) + pct > 100) return `남은 지분은 ${100 - stakeOf(id)}% 예요.`
  if (!spend(pctPrice(c) * pct, `지분 · ${c.name} ${pct}%`)) return '잔액이 모자라요.'
  const before = stakeOf(id)
  C().stake[id] = before + pct
  if (before < ACQUIRE_PCT && before + pct >= ACQUIRE_PCT && !owns(id)) acquire(c)
  return null
}

/** Give `pct` percent back to the founders (only before owning it). Returns why not, or null. */
export function sellStake(id: CompanyId, pct: number): string | null {
  const c = companyById[id]
  if (!c) return '없는 회사예요.'
  if (owns(id)) return '인수한 회사 지분은 팔지 않아요.'
  if (!Number.isInteger(pct) || pct < 1) return '1% 이상 팔아요.'
  if (pct > stakeOf(id)) return '가진 지분보다 많이 팔 수 없어요.'
  C().stake[id] = stakeOf(id) - pct
  if (!C().stake[id]) delete C().stake[id]
  earn(Math.round(pctPrice(c) * pct * SELL_BACK), `지분 반납 · ${c.name} ${pct}%`)
  return null
}

function acquire(c: Company) {
  C().owned[c.id] = store.career.day
  store.discipline.queue.push({ type: 'cut', id: 'company-acquire', arg: `id=${c.id}` })
  note('cto', `${c.name} 지분이 ${stakeOf(c.id)}% 가 됐어요. 이제 우리 회사예요. 업무 포털에 ${c.name} 일이 올라와요.`)
  emit('company.acquired', { id: c.id })
}

/** One quarter's dividend for a stake (rounded to 1,000 won). */
export const dividendOf = (c: Company, pct: number) => Math.floor((c.price * pct * DIVIDEND_RATE) / 100 / 1000) * 1000

/** Pay the quarter's dividends (the first morning of every review period after the first). */
export function payDividends(day: number): number {
  if (day <= 1 || (day - 1) % balance.review.everyDays !== 0 || C().paidDay === day) return 0
  C().paidDay = day
  let total = 0
  const parts: string[] = []
  for (const c of companies) {
    const pct = stakeOf(c.id)
    const amount = pct ? dividendOf(c, pct) : 0
    if (!amount) continue
    earn(amount, `배당 · ${c.name}`)
    total += amount
    parts.push(`${c.name} ${won(amount)}`)
  }
  if (total) note('cto', `분기 배당이 들어왔어요 · ${parts.join(' · ')}`)
  return total
}

export function installCompanyRules() {
  on('day.started', ({ day }) => {
    payDividends(day)
  })
}
