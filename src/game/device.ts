import { reactive, watch } from 'vue'
import { store } from './store'

/**
 * The game is made for a keyboard and a wide screen. On a phone, entering it first says so and
 * lets the player choose; the choice is remembered on that phone.
 */
const OK_KEY = 'merge-conflict:phone-ok'

export const deviceNotice = reactive({ open: false })

/** A phone: a touch screen whose short side is phone-sized. Tablets and touch laptops are not. */
export function isPhone(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false
  const coarse = window.matchMedia('(pointer: coarse)').matches
  const short = Math.min(window.screen?.width ?? window.innerWidth, window.screen?.height ?? window.innerHeight)
  return coarse && short < 600
}

export function setupDeviceNotice() {
  watch(
    () => store.title,
    (onTitle) => {
      if (!onTitle && isPhone() && localStorage.getItem(OK_KEY) !== '1') deviceNotice.open = true
    },
    { immediate: true },
  )
}

/** Play on this phone anyway (not asked again here). */
export function playOnPhone() {
  localStorage.setItem(OK_KEY, '1')
  deviceNotice.open = false
}

/** Back to the title screen (the gallery and slots work fine on a phone). */
export function leaveToTitle() {
  deviceNotice.open = false
  store.title = true
}
