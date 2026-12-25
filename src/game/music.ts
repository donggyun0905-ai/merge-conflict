import { reactive, watch } from 'vue'
import { balance } from '../config/balance'
import { playStep, stepEvents, stepSeconds, tracks } from '../audio/music'
import type { TrackId } from '../audio/music'
import { epics } from '../audio/epic'
import type { EpicId } from '../audio/epic'
import { loopedStep, playNote, songById, songChain, songEvents, songSteps, songStepSeconds } from '../audio/songs'
import type { Score } from '../audio/songs'
import { ending } from './ending'
import { on } from './events'
import { golden, rushTempo } from './goldenState'
import { bossScene } from './boss'
import { player, songEnded } from './player'
import { stage } from './scene'
import { busLevel, busNode, duckMusic, whenUnlocked } from './sound'
import { store } from './store'

/** What can play: a quiet loop, a big piece, or a song picked in the music app (`song:<id>`). */
export type PlayId = TrackId | EpicId | `song:${string}`
export const scoreOf = (id: PlayId): Score | null =>
  id.startsWith('song:') ? (songById[id.slice(5)] ?? null) : (epics[id as EpicId] ?? null)
export const playName = (id: PlayId) => scoreOf(id)?.name ?? tracks[id as TrackId].name

/**
 * Which background music plays, and the sequencer that plays it. The track follows the game:
 * the title, the time of day, home, an incident, a scene that asks for its own music.
 * Changing tracks crossfades.
 */

export const music = reactive({
  /** The track playing (or fading in). */
  track: null as PlayId | null,
  /** A short-lived track over everything else (a promotion), and when it ends (ms). */
  cue: null as { id: PlayId; until: number } | null,
})

/** A boss fight is on: his theme plays from the moment he appears until he falls, or the player does. */
const bossOn = () =>
  !!store.boss.id && store.boss.id === store.work.current && store.boss.lostDay === null && store.view !== 'home'

/** The track the game asks for right now. */
export function musicFor(now = Date.now()): PlayId | null {
  if (ending.open) return 'ending'
  if (store.title) return 'title'
  if (stage.scene?.music) return stage.scene.music
  if (music.cue && music.cue.until > now) return music.cue.id
  if (golden.phase === 'offer' || golden.phase === 'ready' || golden.phase === 'run') return 'rush'
  if (bossScene.kind === 'win') return 'promotion'
  if (bossOn()) return 'boss'
  if (store.incident) return 'incident'
  if (store.examOpen) return 'exam'
  // The player's own choice, whatever the hour; it goes on where it was after an emergency.
  if (player.playing && songById[player.song]) return `song:${player.song}`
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
  id: PlayId
  /** Fades the piece in and out. */
  gain: GainNode
  /** Where its notes go: the fade itself, or a piece's filter and echo before it. */
  into: AudioNode
  stop(): void
  step: number
  next: number
}
let playing: Playing | null = null

/** Switch to a track (null: silence), fading the old one out. */
export function setTrack(id: PlayId | null) {
  if (music.track === id && (playing?.id ?? null) === id) return
  music.track = id
  const a = busNode('music')
  if (!a) return
  const now = a.ctx.currentTime
  if (playing) {
    const old = playing
    old.gain.gain.setTargetAtTime(0, now, FADE / 2)
    setTimeout(() => {
      old.stop()
      old.gain.disconnect()
    }, 4000)
    playing = null
  }
  if (!id) return
  const score = scoreOf(id)
  const gain = a.ctx.createGain()
  gain.gain.setValueAtTime(0, now)
  // The big pieces come in at once; the quiet ones creep in.
  gain.gain.setTargetAtTime(score ? 1 : (tracks[id as TrackId].level ?? 1), now, score ? FADE / 4 : FADE)
  gain.connect(a.out)
  const chain = score ? songChain(a.ctx, score, gain) : null
  playing = {
    id,
    gain,
    into: chain?.input ?? gain,
    stop: () => chain?.stop(),
    step: id.startsWith('song:') ? player.step : 0,
    next: now + 0.05,
  }
}

/** What sounds at the step that is due, and how long the step is. */
function playDue(p: Playing, ctx: AudioContext, audible: boolean): number {
  const score = scoreOf(p.id)
  if (!score) {
    const t = tracks[p.id as TrackId]
    const sec = stepSeconds(t)
    if (audible) playStep({ ctx, out: p.into, t: p.next }, stepEvents(t, p.step), sec)
    return sec
  }
  const sec = songStepSeconds(score) / (p.id === 'rush' ? rushTempo() : 1)
  // Every other sixteenth leans back a little.
  const t = p.next + (p.step % 2 ? sec * score.swing : 0)
  if (audible) for (const e of songEvents(score, loopedStep(score, p.step))) playNote({ ctx, out: p.into, t }, e, sec)
  return sec
}

/** Schedule the notes due in the next moment (called every 60 ms). */
export function scheduleMusic() {
  const a = busNode('music')
  if (!playing || !a || a.ctx.state !== 'running') return
  const song = playing.id.startsWith('song:')
  // The player moved within the song (the bar in the app).
  if (song && Math.abs(player.step - playing.step) > 1) playing.step = player.step
  const now = a.ctx.currentTime
  // After the tab was in the background, pick up from now instead of rushing to catch up.
  if (playing.next < now - 0.1) playing.next = now + 0.05
  const audible = busLevel('music') > 0
  while (playing.next < now + AHEAD) {
    const sec = playDue(playing, a.ctx, audible)
    playing.step++
    playing.next += sec
  }
  if (!song) return
  player.step = playing.step
  if (playing.step >= songSteps(scoreOf(playing.id)!)) {
    songEnded()
    // The same song again: from its beginning.
    playing.step = player.step
  }
}

/** For tests. */
export function resetMusic() {
  playing = null
  music.track = null
  music.cue = null
  player.playing = false
  player.step = 0
}

let setUp = false
export function setupMusic() {
  if (setUp) return
  setUp = true
  const fanfare = (seconds: number) => {
    music.cue = { id: 'promotion', until: Date.now() + seconds * 1000 }
    setTimeout(
      () => {
        if (music.cue && music.cue.until <= Date.now()) music.cue = null
      },
      seconds * 1000 + 100,
    )
  }
  on('career.promoted', () => fanfare(29))
  on('contest.finished', ({ rank }) => rank !== null && rank <= 3 && fanfare(20))
  on('side.closed', () => fanfare(14.5))
  on('golden.finished', ({ grade }) => (grade === 'S' || grade === 'A') && fanfare(14.5))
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
