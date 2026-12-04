import { balance } from '../config/balance'
import { emit } from './events'
import { store } from './store'

/** Advance the in-game clock by one minute. */
export function tickMinute() {
  if (store.clock >= balance.lastMinute) return
  store.clock += 1
  emit('clock.tick', { minute: store.clock })
}

/** Let time pass in real time while the game is on screen (paused during visits and banners). */
export function startClock() {
  setInterval(() => {
    if (document.hidden || store.visit || store.banner || store.examOpen) return
    tickMinute()
  }, balance.msPerGameMinute)
}
