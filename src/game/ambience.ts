import { watch } from 'vue'
import { noise, strike } from '../audio/recipes'
import type { Synth } from '../audio/recipes'
import { onPath } from './path'
import { audioOut, soundSettings, whenUnlocked } from './sound'
import { store } from './store'

/**
 * The room behind everything (환경음): what the place sounds like when nobody is talking.
 * The office has air conditioning and people typing a few desks away; the black-company office
 * adds the buzz of old lights; home is nearly quiet with a wall clock; a founder's own office is
 * small and quiet. It plays on the effects bus at its own level, softer while at the PC.
 */

export type AmbiencePlace = 'office' | 'black' | 'founder' | 'home' | 'none'

/** Where the player is, as far as the room sound goes. */
export function ambiencePlace(): AmbiencePlace {
  if (store.title || !store.introSeen) return 'none'
  if (store.home.at || store.view === 'home') return 'home'
  if (onPath('founder')) return 'founder'
  if (onPath('black')) return 'black'
  return 'office'
}

/** How loud the bed is, 0 ~ 1 of the effects bus (at the PC the room is behind the screen). */
export function ambienceLevel(place: AmbiencePlace, atPc: boolean): number {
  if (place === 'none' || soundSettings.muted) return 0
  const base = { office: 0.5, black: 0.55, founder: 0.3, home: 0.25 }[place]
  return soundSettings.ambience * base * (atPc ? 0.6 : 1)
}

/** One kind of room: the steady air under it and the things that happen now and then. */
interface Room {
  /** The steady air: noise through a lowpass at this frequency, at this level. */
  air: { freq: number; gain: number }
  /** A steady hum (lights, a fridge), if any. */
  hum?: { freq: number; gain: number }
  /** Called about every quarter second with the time; schedules what happens next. */
  events?: (s: Synth, nowMs: number) => void
}

let nextTyping = 0
let nextTick = 0

/** Someone a few desks away typing a short burst. */
function farTyping(s: Synth, nowMs: number, every: [number, number]) {
  if (nowMs < nextTyping) return
  const keys = 4 + Math.floor(Math.random() * 12)
  for (let i = 0; i < keys; i++) {
    const at = i * (0.09 + Math.random() * 0.08)
    noise({ ...s, t: s.t + at }, { dur: 0.018, gain: 0.05, filter: 'lowpass', freq: 1600 + Math.random() * 500 })
  }
  nextTyping = nowMs + (every[0] + Math.random() * (every[1] - every[0])) * 1000
}

const rooms: Record<Exclude<AmbiencePlace, 'none'>, Room> = {
  office: { air: { freq: 320, gain: 0.07 }, events: (s, now) => farTyping(s, now, [2.5, 7]) },
  black: {
    air: { freq: 260, gain: 0.08 },
    hum: { freq: 120, gain: 0.012 },
    events: (s, now) => farTyping(s, now, [1.2, 3.5]),
  },
  founder: { air: { freq: 240, gain: 0.05 } },
  home: {
    air: { freq: 180, gain: 0.04 },
    // A wall clock, once a second.
    events: (s, now) => {
      if (now < nextTick) return
      strike(s, { freq: 3400, ratios: [1, 1.6], dur: 0.02, gain: 0.03 })
      nextTick = now + 1000
    },
  },
}

/** What is playing now (stopped when the place changes). */
let playing: { place: AmbiencePlace; stop: () => void; gain: GainNode } | null = null

function start(place: Exclude<AmbiencePlace, 'none'>) {
  const a = audioOut('sfx')
  if (!a) return
  const { ctx } = a
  const gain = ctx.createGain()
  gain.gain.value = 0
  gain.connect(a.out)
  const room = rooms[place]
  const parts: AudioScheduledSourceNode[] = []

  // Two seconds of noise, looped, through a lowpass: the air.
  const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate)
  const data = buf.getChannelData(0)
  let last = 0
  // Brown-ish noise (each sample leans on the last) sounds like air, not hiss.
  for (let i = 0; i < data.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
    data[i] = last * 3.5
  }
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.loop = true
  const lp = ctx.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = room.air.freq
  const airGain = ctx.createGain()
  airGain.gain.value = room.air.gain * 8
  src.connect(lp).connect(airGain).connect(gain)
  src.start()
  parts.push(src)

  if (room.hum) {
    const osc = ctx.createOscillator()
    osc.type = 'triangle'
    osc.frequency.value = room.hum.freq
    const g = ctx.createGain()
    g.gain.value = room.hum.gain
    osc.connect(g).connect(gain)
    osc.start()
    parts.push(osc)
  }

  const timer = room.events
    ? setInterval(() => {
        if (ctx.state !== 'running') return
        room.events!({ ctx, out: gain, t: ctx.currentTime + 0.05 }, Date.now())
      }, 250)
    : null

  playing = {
    place,
    gain,
    stop: () => {
      if (timer) clearInterval(timer)
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.3)
      setTimeout(() => {
        for (const p of parts) p.stop()
        gain.disconnect()
      }, 1500)
    },
  }
}

/** Fade to the level the place and settings ask for, changing rooms when the place changes. */
function update() {
  const place = ambiencePlace()
  if (playing && playing.place !== place) {
    playing.stop()
    playing = null
  }
  if (!playing && place !== 'none') start(place)
  const a = audioOut('sfx')
  if (playing && a)
    playing.gain.gain.setTargetAtTime(ambienceLevel(place, store.view === 'computer'), a.ctx.currentTime, 0.4)
}

let setUp = false
/** Start the room sound once audio is allowed, and follow the player around. */
export function setupAmbience() {
  if (setUp || typeof window === 'undefined') return
  setUp = true
  whenUnlocked(() => {
    update()
    watch(
      () => [ambiencePlace(), store.view, soundSettings.ambience, soundSettings.muted] as const,
      () => update(),
    )
    // The context may still be waking up when unlocked (or come back from a background tab).
    setInterval(update, 3000)
  })
}
