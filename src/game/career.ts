import { computed } from 'vue'
import { balance } from '../config/balance'
import { rankById } from '../data/ranks'
import { emit } from './events'
import { DAY_START, store } from './store'
import { hasOpenWork } from './work'
import { logOut } from '../os/windows'

export const rankName = computed(() => rankById[store.career.rank].name)

/** Morning: set the clock and let the campaign hand out the day's work. */
export function startDay(day: number) {
  store.career.day = day
  store.clock = DAY_START
  emit('day.started', { day })
}

/** Clock out from the PC: sign out and head home for the evening. */
export function clockOut() {
  logOut()
  leaveOffice()
  store.view = 'home'
  store.banner = { kicker: '퇴근', title: '집으로 🏠' }
}

/** The working day is over: commute home. */
export function leaveOffice() {
  const day = store.career.day
  emit('day.ended', { day, unfinished: hasOpenWork() ? store.work.current : null })
  store.home.at = true
  store.home.did = []
  store.clock = Math.min(balance.lastMinute, store.clock + balance.commuteMinutes)
}

/** Go to bed: the next working day starts. */
export function sleep() {
  const day = store.career.day
  logOut()
  emit('night.slept', { day, bedtime: store.clock })
  store.home.at = false
  startDay(day + 1)
  store.view = 'office'
  store.banner = { kicker: '잘 자고 출근', title: `Day ${store.career.day}` }
}

/** Leave the office and sleep right away (tests, dev tools). */
export function endDay() {
  leaveOffice()
  sleep()
}
