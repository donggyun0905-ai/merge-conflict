import { balance } from '../config/balance'
import { emit, on } from './events'
import { note, say, stamp, store } from './store'
import { onPath } from './path'

const LEDGER_SIZE = 30

export const won = (n: number) => `${n.toLocaleString('ko-KR')}원`

/** One week's pay at the current salary. */
export function weeklyPay(): number {
  return Math.round(store.wallet.salary / balance.payPeriodsPerYear / 100) * 100
}

/** The day whose end brings the next pay. */
export function nextPayday(day = store.career.day): number {
  return Math.max(1, Math.ceil(day / balance.payEveryDays)) * balance.payEveryDays
}

function record(amount: number, label: string) {
  store.wallet.cash += amount
  store.wallet.ledger.unshift({ at: `Day ${store.career.day} ${stamp()}`, label, amount })
  store.wallet.ledger.length = Math.min(store.wallet.ledger.length, LEDGER_SIZE)
  emit('money.changed', { amount, label })
}

/** Money comes in (pay, bonus, prize). */
export function earn(amount: number, label: string) {
  if (amount > 0) record(amount, label)
}

/** Pay for something. Returns false (and changes nothing) if there is not enough cash. */
export function spend(amount: number, label: string): boolean {
  if (amount <= 0 || store.wallet.cash < amount) return false
  record(-amount, label)
  return true
}

/** Pay the week's salary. */
export function payday() {
  const amount = weeklyPay()
  earn(amount, `주급 (Day ${store.career.day})`)
  note('angel', `급여 입금 +${won(amount)}`)
  say('angel', '이번 주 급여 들어왔어요! 한 주 동안 고생 많았어요')
}

export function installWalletRules() {
  on('day.ended', ({ day }) => {
    // No salary after resigning (창업자 루트).
    if (day > 0 && day % balance.payEveryDays === 0 && !onPath('founder')) payday()
  })
}
