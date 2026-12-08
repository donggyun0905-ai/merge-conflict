import { computed } from 'vue'
import { balance } from '../config/balance'
import { rankById } from '../data/ranks'
import { emit } from './events'
import { DAY_START, store } from './store'
import { workEnd } from './black'
import { hasOpenWork } from './work'
import { logOut } from '../os/windows'
import { commuteMinutes } from './house'

export const rankName = computed(() => rankById[store.career.rank].name)

/** Morning: set the clock and let the campaign hand out the day's work. */
export function startDay(day: number) {
  store.career.day = day
  store.clock = DAY_START
  emit('day.started', { day })
}

/** Clock out from the PC: sign out and head home for the evening. */
export function clockOut() {
  const early = store.clock < workEnd()
  logOut()
  leaveOffice()
  store.view = 'home'
  store.banner = { kicker: early ? '남은 오후는 회의와 코드 리뷰로 지나갔어요 · 퇴근' : '퇴근', title: '집으로' }
}

/** The working day is over: commute home. */
export function leaveOffice() {
  const day = store.career.day
  emit('day.ended', { day, unfinished: hasOpenWork() ? store.work.current : null })
  store.home.at = true
  store.home.did = []
  // Finishing early still means staying until the end of the working day (meetings, reviews).
  const leaveAt = Math.max(store.clock, workEnd())
  store.clock = Math.min(balance.lastMinute, leaveAt + commuteMinutes())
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
