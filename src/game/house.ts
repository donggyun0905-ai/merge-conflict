import { balance } from '../config/balance'
import { coworkerIds } from '../data/bond'
import type { CoworkerId } from '../data/bond'
import {
  HOUSE_MORNING_BONUS,
  INVITE_BOND,
  INVITE_GAP_DAYS,
  MOVE_GAP_DAYS,
  MOVE_MINUTES,
  homeById,
  homeIndex,
  homes,
} from '../data/homes'
import type { Home, HouseId } from '../data/homes'
import { ranks } from '../data/ranks'
import { emit, on } from './events'
import { onPath } from './path'
import { note, store } from './store'
import { earn, spend, weeklyPay, won } from './wallet'

/**
 * 이사 (STAGE8_PLAN.md 8-7): the home the player lives in, the deposit paid for it, the move.
 *
 * - Moving is done from home in the evening (`집 알아보기`), takes two hours and at most once every
 *   five days. The old deposit comes back and the new one is paid in the same move, so only the
 *   difference has to be in the account.
 * - On the founder path the deposit can go into the startup instead (`depositToFund`).
 * - 오피스텔 월세 is taken on payday, after the pay. If the account is short, from the deposit.
 */

/** The home now (the studio for a save from before 8-7). */
export function currentHome(): Home {
  return homeById[store.house?.place as HouseId] ?? homes[0]!
}

/** Whether the player lives in `id` or a bigger home. */
export const livesIn = (id: HouseId) => homeIndex(currentHome().id) >= homeIndex(id)

/** In-game minutes from the office to home. */
export const commuteMinutes = () => currentHome().commute

/** Condition added to a night's sleep by the home. */
export const houseSleepBonus = () => (livesIn('officetel') ? HOUSE_MORNING_BONUS : 0)

/** 동료 호감도, read from the store (game/bond.ts pulls in the missions: kept out of this import chain). */
const bondOf = (id: CoworkerId) => Math.round(store.bond?.level[id] ?? balance.bond.start)

const rankIndex = (id: string) => ranks.findIndex((r) => r.id === id)

/** What moving to `id` costs (+) or gives back (−) right now. */
export const moveCost = (id: HouseId) => homeById[id].deposit - (store.house?.deposit ?? 0)

/** Why the player can't move to `id` now, or null. */
export function moveBlocker(id: HouseId): string | null {
  const h = homeById[id]
  if (!h) return '없는 집이에요.'
  if (currentHome().id === id) return '지금 사는 집이에요.'
  if (rankIndex(store.career.rank) < rankIndex(h.from)) return `${ranks[rankIndex(h.from)]!.name}부터`
  if (!store.home.at) return '이사는 퇴근하고 집에서 해요.'
  const moved = store.house.movedDay
  if (moved !== null && store.career.day - moved < MOVE_GAP_DAYS)
    return `이사한 지 얼마 안 됐어요 (Day ${moved + MOVE_GAP_DAYS}부터)`
  if (store.clock + MOVE_MINUTES > balance.lastMinute) return '오늘은 너무 늦었어요.'
  const cost = moveCost(id)
  if (cost > 0 && store.wallet.cash < cost) return `${won(cost - store.wallet.cash)} 모자라요`
  return null
}

/** A scene waiting for the evening at home (game/discipline.ts plays it when it is quiet). */
const homeCut = (id: string, arg?: string) =>
  store.discipline.queue.push({ type: 'cut', id, ...(arg ? { arg } : {}), home: true })

function settle(id: HouseId, toFund: boolean) {
  const from = currentHome()
  const to = homeById[id]
  const old = store.house.deposit
  if (old > 0) {
    if (toFund) {
      store.founder.fund += old
      note('angel', `보증금 ${won(old)}을 창업 자금에 넣었어요.`)
    } else earn(old, `보증금 돌려받음 (${from.name})`)
  }
  if (to.deposit > 0) spend(to.deposit, `보증금 (${to.name})`)
  const first = !store.house.lived.includes(id)
  Object.assign(store.house, { place: id, deposit: to.deposit, movedDay: store.career.day })
  if (first) store.house.lived.push(id)
  store.clock = Math.min(balance.lastMinute, store.clock + MOVE_MINUTES)
  // The moving-day scene, the first time in each home.
  if (first && id !== 'studio') homeCut(`move-${id}`)
  emit('house.moved', { from: from.id, to: id })
}

/** Move to `id`. Returns why not, or null when moved. */
export function moveTo(id: HouseId): string | null {
  const why = moveBlocker(id)
  if (why) return why
  settle(id, false)
  return null
}

/** On the founder path: back to the studio, the deposit goes into the startup's money. */
export function depositToFund(): string | null {
  if (!onPath('founder')) return '창업한 뒤에만 할 수 있어요.'
  if (!store.house.deposit) return '뺄 보증금이 없어요.'
  const why = moveBlocker('studio')
  if (why) return why
  settle('studio', true)
  return null
}

/** This week's rent (오피스텔), rounded to 100 won. */
export const rentDue = () => Math.round((weeklyPay() * currentHome().rent) / 100) * 100

function payRent() {
  const amount = rentDue()
  if (amount <= 0) return
  const label = `월세 (${currentHome().name})`
  if (spend(amount, label)) return
  // Short this week: the landlord takes it from the deposit.
  store.house.deposit = Math.max(0, store.house.deposit - amount)
  note('angel', `통장이 비어서 ${label} ${won(amount)}이 보증금에서 빠졌어요.`)
}

// ── 손님 초대 (아파트) ──

/** Colleagues close enough to come over (인연 80 이상), closest first. */
export function guests(): CoworkerId[] {
  return coworkerIds
    .filter((id) => bondOf(id) >= INVITE_BOND)
    .sort((a, b) => bondOf(b) - bondOf(a) || coworkerIds.indexOf(a) - coworkerIds.indexOf(b))
}

/** Why the player can't have guests tonight, or null. */
export function inviteBlocker(): string | null {
  if (!livesIn('apartment')) return '아파트로 이사하면 할 수 있어요.'
  const last = store.house.invitedDay
  if (last !== null && store.career.day - last < INVITE_GAP_DAYS) return `Day ${last + INVITE_GAP_DAYS}부터 다시`
  if (!guests().length) return `인연 ${INVITE_BOND} 이상인 동료가 없어요.`
  return null
}

/** Have up to three colleagues over: the housewarming scene plays tonight. */
export function invite(): string | null {
  const why = inviteBlocker()
  if (why) return why
  store.house.invitedDay = store.career.day
  homeCut('housewarming', `who=${guests().slice(0, 3).join(',')}`)
  return null
}

export function installHouseRules() {
  // After the pay (installWalletRules runs first), the officetel's rent.
  on('day.ended', ({ day }) => {
    if (day > 0 && day % balance.payEveryDays === 0 && currentHome().rent > 0) payRent()
  })
}
