import { reactive, watch } from 'vue'
import { balance } from '../config/balance'
import { playStep, stepEvents, stepSeconds, tracks } from '../audio/music'
import type { TrackId } from '../audio/music'
import { ending } from './ending'
import { on } from './events'
import { golden, rushTempo } from './goldenState'
import { stage } from './scene'
import { busLevel, busNode, duckMusic, whenUnlocked } from './sound'
import { store } from './store'

/**
 * Which background music plays, and the sequencer that plays it. The track follows the game:
 * the title, the time of day, home, an incident, a scene that asks for its own music.
 * Changing tracks crossfades.
 */

export const music = reactive({
  /** The track playing (or fading in). */
  track: null as TrackId | null,
  /** A short-lived track over everything else (a promotion), and when it ends (ms). */
  cue: null as { id: TrackId; until: number } | null,
})

/** The track the game asks for right now. */
export function musicFor(now = Date.now()): TrackId | null {
  if (ending.open) return 'ending'
  if (store.title) return 'title'
  if (stage.scene?.music) return stage.scene.music
  if (music.cue && music.cue.until > now) return music.cue.id
  if (golden.phase === 'offer' || golden.phase === 'ready' || golden.phase === 'run') return 'rush'
  if (store.incident) return 'incident'
  if (store.view === 'home' || store.home.at) return 'home'
  if (store.clock < 12 * 60) return 'morning'
  if (store.clock < balance.workEnd) return 'afternoon'
  return 'overtime'
}

/** How long a crossfade takes (time constant, seconds). */
const FADE = 0.6
/** How far ahead notes are scheduled (seconds). */
const AHEAD = 0.3

interface Playing {
  id: TrackId
  gain: GainNode
  step: number
  next: number
}
let playing: Playing | null = null

/** Switch to a track (null: silence), fading the old one out. */
export function setTrack(id: TrackId | null) {
  if (music.track === id && (playing?.id ?? null) === id) return
  music.track = id
  const a = busNode('music')
  if (!a) return
  const now = a.ctx.currentTime
  if (playing) {
    const old = playing.gain
    old.gain.setTargetAtTime(0, now, FADE / 2)
    setTimeout(() => old.disconnect(), 4000)
    playing = null
  }
  if (!id) return
  const gain = a.ctx.createGain()
  gain.gain.setValueAtTime(0, now)
  gain.gain.setTargetAtTime(1, now, FADE)
  gain.connect(a.out)
  playing = { id, gain, step: 0, next: now + 0.05 }
}

/** Schedule the notes due in the next moment (called every 60 ms). */
export function scheduleMusic() {
  const a = busNode('music')
  if (!playing || !a || a.ctx.state !== 'running') return
  const t = tracks[playing.id]
  const sec = stepSeconds(t) / (playing.id === 'rush' ? rushTempo() : 1)
  const now = a.ctx.currentTime
  // After the tab was in the background, pick up from now instead of rushing to catch up.
  if (playing.next < now - 0.1) playing.next = now + 0.05
  const audible = busLevel('music') > 0
  while (playing.next < now + AHEAD) {
    if (audible) playStep({ ctx: a.ctx, out: playing.gain, t: playing.next }, stepEvents(t, playing.step), sec)
    playing.step++
    playing.next += sec
  }
}

/** For tests. */
export function resetMusic() {
  playing = null
  music.track = null
  music.cue = null
}

let setUp = false
export function setupMusic() {
  if (setUp) return
  setUp = true
  on('career.promoted', () => {
    music.cue = { id: 'promotion', until: Date.now() + 25_000 }
    setTimeout(() => {
      if (music.cue && music.cue.until <= Date.now()) music.cue = null
    }, 25_100)
  })
  watch(
    () => store.paused,
    (p) => duckMusic(p),
  )
  whenUnlocked(() => {
    // The interval sits outside a watcher so it lives as long as the page.
    setInterval(scheduleMusic, 60)
    watch(() => musicFor(), setTrack, { immediate: true })
  })
}
