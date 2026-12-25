import { balance } from '../config/balance'
import { emit } from './events'
import { crash } from './crash'
import { deviceNotice } from './device'
import { letter } from './discipline'
import { golden } from './goldenState'
import { stage } from './scene'
import { watchingFilm } from './film'
import { store } from './store'

/** Advance the in-game clock by one minute. */
export function tickMinute() {
  if (store.clock >= balance.lastMinute) return
  store.clock += 1
  emit('clock.tick', { minute: store.clock })
}

/**
 * Whether game time should pass right now: not on the title screen, before the intro is read,
 * nor during visits, banners, exams, a pause, a scene, a 시말서, the phone notice, the error screen or a lesson film.
 */
export function clockRunning(): boolean {
  return (
    !store.title &&
    store.introSeen &&
    !store.paused &&
    !store.visit &&
    !store.banner &&
    !store.examOpen &&
    !store.bookOpen &&
    !stage.scene &&
    !deviceNotice.open &&
    !crash.open &&
    !letter.open &&
    golden.phase === 'idle' &&
    !store.calendar.weekend &&
    !watchingFilm()
  )
}

/** Let time pass in real time while the game is on screen. */
export function startClock() {
  setInterval(() => {
    if (document.hidden || !clockRunning()) return
    tickMinute()
  }, balance.msPerGameMinute)
}

/**
 * Esc: pause or resume. Exams and contests keep their own real-time countdown, so they cannot be paused
 * (the game clock is already stopped while they are on screen).
 */
export function togglePause(): boolean {
  if (
    !store.paused &&
    (store.title || golden.phase !== 'idle' || stage.scene || store.examOpen || store.bookOpen || !store.introSeen)
  )
    return false
  store.paused = !store.paused
  return true
}
