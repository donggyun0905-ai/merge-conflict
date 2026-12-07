import { balance } from '../config/balance'
import { blackTexts, SUBSIDIARY } from '../data/black'
import { paths } from '../data/paths'
import { rankById } from '../data/ranks'
import { on } from './events'
import { cannotEnter, enterPath, onPath } from './path'
import { note, say, store } from './store'

/**
 * 블랙기업 루트: how a slot gets there, and what is harder once it is.
 *
 * - The new-game mode puts a slot on it from the first morning (`startBlack`).
 * - On the CTO path, 마도진's affinity at `balance.black.warnAt` or below brings one warning
 *   (한결, and the rumour from a coworker); at 0 the transfer scene is queued, and after it the
 *   slot is on the path for good (`transferToSubsidiary`).
 * - On the path: lower pay, the day ends later, the PC wears you down faster, emergencies come
 *   closer together. Mission variants and the path's own work and ending come with later PRs.
 */

const B = () => balance.black

export const onBlack = () => onPath('black')

/** When the working day ends: later at the subsidiary. */
export const workEnd = () => (onBlack() ? B().workEnd : balance.workEnd)

/** How fast work at the PC wears the player down (1 = normal). */
export const fatigueRate = () => (onBlack() ? B().fatigueRate : 1)

/** Days between emergencies. */
export const incidentGapDays = () => (onBlack() ? B().incidentGapDays : balance.incidents.gapDays)

/** A salary as the subsidiary pays it (rounded to 10,000 won). */
export const blackPay = (salary: number) => Math.round((salary * B().salaryRate) / 10_000) * 10_000

/** The lowest salary of a rank on this slot's path. */
export const rankFloor = (rank: keyof typeof rankById) =>
  onBlack() ? blackPay(rankById[rank].salary) : rankById[rank].salary

/** Pay cut and the first words, once the slot is on the path. */
function arrive(how: 'start' | 'transfer') {
  store.wallet.salary = blackPay(store.wallet.salary)
  note('devil', `${SUBSIDIARY} 소속 · 연봉 ${Math.round(store.wallet.salary / 10_000).toLocaleString('ko-KR')}만 원`)
  if (how === 'transfer') {
    store.affinity.devil = B().afterTransfer
    say('devil', blackTexts.transferDevil)
    say('angel', blackTexts.transferAngel)
  } else {
    say('devil', blackTexts.startDevil)
    say('angel', blackTexts.startAngel)
  }
}

/** A new game in 블랙기업 mode: the slot is on the path from Day 1. */
export function startBlack(): boolean {
  if (!enterPath('black', 'start')) return false
  arrive('start')
  return true
}

/** After the transfer scene: the slot moves to the subsidiary, for good. */
export function transferToSubsidiary(): boolean {
  store.black.transfer = false
  if (!enterPath('black', 'transfer')) return false
  arrive('transfer')
  return true
}

/** Whether 마도진's affinity can still send this slot away (CTO path, path open). */
const canBeSent = () => paths.black.playable && !cannotEnter('black')

export function installBlackRules() {
  on('affinity.changed', ({ boss }) => {
    if (boss !== 'devil' || !canBeSent()) return
    const a = store.affinity.devil
    if (a <= B().warnAt && !store.black.warned) {
      store.black.warned = true
      say('angel', blackTexts.warnAngel)
      say('park', blackTexts.warnRumor)
    }
    if (a <= 0 && !store.black.transfer) {
      store.black.transfer = true
      store.discipline.queue.push({ type: 'transfer' })
    }
  })
}
