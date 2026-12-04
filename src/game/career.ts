import { computed } from 'vue'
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

/** Clock out from the PC: sign out, go back to the desk scene and start tomorrow. */
export function clockOut() {
  logOut()
  store.view = 'office'
  endDay()
  store.banner = `Day ${store.career.day}`
}

/** Leave the office; the next working day starts right away. */
export function endDay() {
  const day = store.career.day
  emit('day.ended', { day, unfinished: hasOpenWork() ? store.work.current : null })
  startDay(day + 1)
}
