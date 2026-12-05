/**
 * Sound effects made in code with Web Audio: no sound files, nothing to license.
 * Each name maps to one recipe here, so a recipe can later be swapped for a recorded (CC0) sound
 * without touching the places that play it.
 */

export const sfxNames = [
  'key',
  'enter',
  'click',
  'message',
  'success',
  'error',
  'commit',
  'push',
  'conflict',
  'missionDone',
  'star',
  'money',
  'alarm',
  'door',
  'footsteps',
  'desk-slam',
] as const
export type SfxName = (typeof sfxNames)[number]
export const isSfx = (name: string): name is SfxName => (sfxNames as readonly string[]).includes(name)

/** Where a recipe plays: the context, the bus it connects to, and when it starts. */
export interface Synth {
  ctx: BaseAudioContext
  out: AudioNode
  t: number
}

export interface ToneOpts {
  freq: number
  /** Glide to this pitch by the end. */
  to?: number
  type?: OscillatorType
  at?: number
  dur: number
  gain?: number
  attack?: number
}

/** One oscillator note with a quick attack and an exponential fade. */
export function tone(s: Synth, o: ToneOpts) {
  const start = s.t + (o.at ?? 0)
  const end = start + o.dur
  const osc = s.ctx.createOscillator()
  const g = s.ctx.createGain()
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(o.freq, start)
  if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, end)
  const peak = o.gain ?? 0.3
  g.gain.setValueAtTime(0.0001, start)
  g.gain.exponentialRampToValueAtTime(peak, start + (o.attack ?? 0.008))
  g.gain.exponentialRampToValueAtTime(0.0001, end)
  osc.connect(g).connect(s.out)
  osc.start(start)
  osc.stop(end + 0.02)
}

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>()
/** Half a second of white noise, made once per context. */
function noiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  let b = noiseBuffers.get(ctx)
  if (!b) {
    b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate)
    const data = b.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    noiseBuffers.set(ctx, b)
  }
  return b
}

export interface NoiseOpts {
  at?: number
  dur: number
  gain?: number
  filter?: BiquadFilterType
  freq?: number
  q?: number
}

/** A burst of filtered noise: clicks, knocks, footsteps, thuds. */
export function noise(s: Synth, o: NoiseOpts) {
  const start = s.t + (o.at ?? 0)
  const end = start + o.dur
  const src = s.ctx.createBufferSource()
  src.buffer = noiseBuffer(s.ctx)
  const f = s.ctx.createBiquadFilter()
  f.type = o.filter ?? 'bandpass'
  f.frequency.setValueAtTime(o.freq ?? 1800, start)
  f.Q.setValueAtTime(o.q ?? 1, start)
  const g = s.ctx.createGain()
  g.gain.setValueAtTime(o.gain ?? 0.3, start)
  g.gain.exponentialRampToValueAtTime(0.0001, end)
  src.connect(f).connect(g).connect(s.out)
  src.start(start)
  src.stop(end + 0.02)
}

/** A short rising run of notes (frequencies in Hz), `step` seconds apart. */
function arpeggio(s: Synth, notes: number[], step: number, o: Omit<ToneOpts, 'freq' | 'at'>) {
  notes.forEach((freq, i) => tone(s, { ...o, freq, at: i * step }))
}

export const recipes: Record<SfxName, (s: Synth) => void> = {
  // A soft key: a little high click, slightly different every time.
  key: (s) => noise(s, { dur: 0.03, gain: 0.12, freq: 3200 + Math.random() * 900, q: 2.5 }),
  enter: (s) => {
    noise(s, { dur: 0.05, gain: 0.2, freq: 1700, q: 1.5 })
    tone(s, { freq: 180, dur: 0.06, gain: 0.08, type: 'triangle' })
  },
  click: (s) => tone(s, { freq: 1100, dur: 0.04, gain: 0.12, type: 'triangle' }),
  // Messenger: two bright notes going up.
  message: (s) => arpeggio(s, [880, 1320], 0.09, { dur: 0.16, gain: 0.18, type: 'sine' }),
  success: (s) => arpeggio(s, [660, 990], 0.07, { dur: 0.14, gain: 0.16, type: 'triangle' }),
  error: (s) => {
    tone(s, { freq: 220, to: 160, dur: 0.22, gain: 0.16, type: 'square' })
    tone(s, { freq: 233, to: 170, dur: 0.22, gain: 0.1, type: 'square' })
  },
  // A commit: a soft stamp, then a short note.
  commit: (s) => {
    noise(s, { dur: 0.06, gain: 0.18, filter: 'lowpass', freq: 900 })
    tone(s, { freq: 740, dur: 0.18, gain: 0.14, type: 'triangle', at: 0.04 })
  },
  // A push: a whoosh going up and away.
  push: (s) => {
    noise(s, { dur: 0.35, gain: 0.16, freq: 900, q: 0.8 })
    tone(s, { freq: 400, to: 1200, dur: 0.3, gain: 0.1, type: 'sine' })
  },
  // A merge conflict: two notes that clash.
  conflict: (s) => {
    tone(s, { freq: 466, dur: 0.4, gain: 0.12, type: 'sawtooth' })
    tone(s, { freq: 494, dur: 0.4, gain: 0.12, type: 'sawtooth' })
    tone(s, { freq: 311, dur: 0.5, gain: 0.1, type: 'square', at: 0.18 })
  },
  missionDone: (s) => arpeggio(s, [523, 659, 784, 1047], 0.09, { dur: 0.32, gain: 0.16, type: 'triangle' }),
  star: (s) => {
    tone(s, { freq: 1568, dur: 0.25, gain: 0.12, type: 'sine' })
    tone(s, { freq: 2093, dur: 0.35, gain: 0.1, type: 'sine', at: 0.06 })
  },
  // Coins: a quick double ping.
  money: (s) => arpeggio(s, [1319, 1976], 0.06, { dur: 0.18, gain: 0.13, type: 'square' }),
  // The incident alarm: a two-tone siren, three times.
  alarm: (s) => {
    for (let i = 0; i < 3; i++) {
      tone(s, { freq: 880, dur: 0.18, gain: 0.14, type: 'square', at: i * 0.36 })
      tone(s, { freq: 660, dur: 0.18, gain: 0.14, type: 'square', at: i * 0.36 + 0.18 })
    }
  },
  // A door: the handle, then a low creak.
  door: (s) => {
    noise(s, { dur: 0.05, gain: 0.25, freq: 2400, q: 3 })
    tone(s, { freq: 140, to: 95, dur: 0.45, gain: 0.08, type: 'sawtooth', at: 0.06 })
    noise(s, { dur: 0.12, gain: 0.3, filter: 'lowpass', freq: 400, at: 0.45 })
  },
  footsteps: (s) => {
    for (let i = 0; i < 4; i++) noise(s, { dur: 0.08, gain: 0.3, filter: 'lowpass', freq: 520, at: i * 0.32 })
  },
  // The desk slam: a low thud and the rattle of things on it.
  'desk-slam': (s) => {
    tone(s, { freq: 110, to: 45, dur: 0.3, gain: 0.5, type: 'sine', attack: 0.002 })
    noise(s, { dur: 0.25, gain: 0.45, filter: 'lowpass', freq: 700 })
    noise(s, { dur: 0.12, gain: 0.12, freq: 3800, q: 4, at: 0.05 })
  },
}
