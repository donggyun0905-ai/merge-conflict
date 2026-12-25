/**
 * Sound effects made in code with Web Audio: no sound files, nothing to license. Things you hit
 * (keys, desks, doors) are built from inharmonic partials, and sounds in the room get its echoes.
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
  'tick',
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

/**
 * A struck hard thing (a stone, a keycap, a wooden desk): a few sine partials at inharmonic ratios,
 * each dying fast, the higher ones faster. This is what makes a click sound like an object.
 */
export function strike(
  s: Synth,
  o: { freq: number; ratios: number[]; dur: number; gain: number; at?: number; spread?: number },
) {
  o.ratios.forEach((r, i) => {
    const jitter = 1 + (Math.random() - 0.5) * (o.spread ?? 0.04)
    tone(s, {
      freq: o.freq * r * jitter,
      dur: o.dur / (1 + i * 0.7),
      gain: o.gain / (1 + i * 0.9),
      attack: 0.0015,
      at: o.at,
    })
  })
}

/**
 * The room: a few quieter, darker copies of a noise hit a moment later (walls and floor of an
 * office). Sounds that happen in the room get it; screen sounds don't.
 */
function room(s: Synth, o: NoiseOpts) {
  const echoes: [number, number][] = [
    [0.023, 0.32],
    [0.051, 0.2],
    [0.094, 0.11],
  ]
  for (const [delay, level] of echoes)
    noise(s, {
      ...o,
      at: (o.at ?? 0) + delay,
      gain: (o.gain ?? 0.3) * level,
      filter: 'lowpass',
      freq: Math.min(o.freq ?? 1800, 1400),
      dur: o.dur * 1.6,
    })
}

/** Keyboard sounds the player can choose (settings). */
export const keySounds = ['pebble', 'thock', 'clicky', 'soft', 'typewriter', 'off'] as const
export type KeySound = (typeof keySounds)[number]
export const keySoundLabels: Record<KeySound, string> = {
  pebble: '조약돌',
  thock: '기계식 (묵직)',
  clicky: '기계식 (찰칵)',
  soft: '저소음',
  typewriter: '타자기',
  off: '끄기',
}

const rand = (a: number, b: number) => a + Math.random() * (b - a)

/** Each keyboard: an ordinary key and the Enter key (bigger, a little lower). */
export const keyRecipes: Record<Exclude<KeySound, 'off'>, { key: (s: Synth) => void; enter: (s: Synth) => void }> = {
  // Two smooth stones tapped together: a bright, round "tok" with no rattle.
  pebble: {
    key: (s) => {
      strike(s, { freq: rand(1900, 2500), ratios: [1, 1.59, 2.71], dur: 0.05, gain: 0.11, spread: 0.06 })
      noise(s, { dur: 0.006, gain: 0.05, filter: 'highpass', freq: 5000 })
    },
    enter: (s) => {
      strike(s, { freq: rand(1300, 1500), ratios: [1, 1.59, 2.71], dur: 0.08, gain: 0.15 })
      strike(s, { freq: rand(2100, 2400), ratios: [1, 1.59], dur: 0.04, gain: 0.07, at: 0.018 })
    },
  },
  // A lubed linear switch: a low, padded thock from the board under the key.
  thock: {
    key: (s) => {
      strike(s, { freq: rand(420, 520), ratios: [1, 2.4, 3.9], dur: 0.05, gain: 0.16 })
      noise(s, { dur: 0.025, gain: 0.1, filter: 'lowpass', freq: 1400 })
    },
    enter: (s) => {
      strike(s, { freq: rand(330, 380), ratios: [1, 2.4, 3.9], dur: 0.07, gain: 0.2 })
      noise(s, { dur: 0.035, gain: 0.13, filter: 'lowpass', freq: 1100 })
    },
  },
  // A click switch: the click jacket, then the key bottoming out.
  clicky: {
    key: (s) => {
      noise(s, { dur: 0.012, gain: 0.14, freq: rand(4200, 5200), q: 4 })
      strike(s, { freq: rand(900, 1100), ratios: [1, 2.2], dur: 0.03, gain: 0.08, at: 0.014 })
    },
    enter: (s) => {
      noise(s, { dur: 0.014, gain: 0.16, freq: 3900, q: 4 })
      strike(s, { freq: 700, ratios: [1, 2.2], dur: 0.05, gain: 0.12, at: 0.016 })
    },
  },
  // A quiet laptop keyboard: a soft pat.
  soft: {
    key: (s) => noise(s, { dur: 0.02, gain: 0.07, filter: 'lowpass', freq: rand(900, 1300) }),
    enter: (s) => noise(s, { dur: 0.03, gain: 0.09, filter: 'lowpass', freq: 800 }),
  },
  // A typewriter: the type bar hitting the platen; Enter is the carriage bell.
  typewriter: {
    key: (s) => {
      noise(s, { dur: 0.02, gain: 0.2, freq: rand(1800, 2400), q: 1.2 })
      strike(s, { freq: rand(240, 300), ratios: [1, 2.7], dur: 0.05, gain: 0.12, at: 0.004 })
    },
    enter: (s) => {
      strike(s, { freq: 2637, ratios: [1, 2.76, 5.4], dur: 0.6, gain: 0.12 })
      noise(s, { dur: 0.18, gain: 0.08, filter: 'lowpass', freq: 900, at: 0.05 })
    },
  },
}

export const recipes: Record<SfxName, (s: Synth) => void> = {
  key: keyRecipes.pebble.key,
  enter: keyRecipes.pebble.enter,
  // A mouse button: a tiny plastic tick.
  click: (s) => strike(s, { freq: 3100, ratios: [1, 1.7], dur: 0.018, gain: 0.07 }),
  // Messenger: a soft two-note pop, like a desktop chat app.
  message: (s) => {
    tone(s, { freq: 988, dur: 0.12, gain: 0.12, attack: 0.004 })
    tone(s, { freq: 1319, dur: 0.22, gain: 0.11, attack: 0.004, at: 0.085 })
    tone(s, { freq: 2638, dur: 0.1, gain: 0.025, at: 0.085 })
  },
  success: (s) => {
    tone(s, { freq: 784, dur: 0.14, gain: 0.11 })
    tone(s, { freq: 1175, dur: 0.24, gain: 0.1, at: 0.07 })
  },
  // A soft "nope": two low, rounded notes going down (no buzzer).
  error: (s) => {
    tone(s, { freq: 330, to: 300, dur: 0.14, gain: 0.14, type: 'triangle' })
    tone(s, { freq: 247, to: 220, dur: 0.24, gain: 0.14, type: 'triangle', at: 0.11 })
  },
  // A commit: a rubber stamp on paper, then a short note.
  commit: (s) => {
    noise(s, { dur: 0.05, gain: 0.2, filter: 'lowpass', freq: 700 })
    strike(s, { freq: 180, ratios: [1, 2.3], dur: 0.06, gain: 0.12 })
    tone(s, { freq: 880, dur: 0.2, gain: 0.08, at: 0.06 })
  },
  // A push: air moving away.
  push: (s) => {
    noise(s, { dur: 0.32, gain: 0.1, freq: 700, q: 0.7 })
    noise(s, { dur: 0.22, gain: 0.06, freq: 2200, q: 0.9, at: 0.08 })
    tone(s, { freq: 523, to: 1046, dur: 0.28, gain: 0.05 })
  },
  // A merge conflict: two notes a semitone apart, rubbing against each other.
  conflict: (s) => {
    tone(s, { freq: 466, dur: 0.42, gain: 0.09, type: 'triangle' })
    tone(s, { freq: 494, dur: 0.42, gain: 0.09, type: 'triangle' })
    tone(s, { freq: 233, dur: 0.5, gain: 0.07, type: 'triangle', at: 0.16 })
  },
  // Work done: a short marimba run.
  missionDone: (s) =>
    [523, 659, 784, 1047].forEach((f, i) =>
      strike(s, { freq: f, ratios: [1, 3.93, 9.2], dur: 0.45, gain: 0.14, at: i * 0.085, spread: 0 }),
    ),
  // A star: a small bell.
  star: (s) => {
    strike(s, { freq: 1568, ratios: [1, 2.76, 5.4], dur: 0.6, gain: 0.1, spread: 0 })
    strike(s, { freq: 2093, ratios: [1, 2.76], dur: 0.5, gain: 0.07, at: 0.07, spread: 0 })
  },
  // Coins on a desk.
  money: (s) => {
    strike(s, { freq: 2350, ratios: [1, 1.48, 2.31], dur: 0.25, gain: 0.08 })
    strike(s, { freq: 2780, ratios: [1, 1.48, 2.31], dur: 0.22, gain: 0.07, at: 0.07 })
  },
  // The incident pager: a phone-like two-tone, three times.
  alarm: (s) => {
    for (let i = 0; i < 3; i++) {
      tone(s, { freq: 1046, dur: 0.16, gain: 0.12, type: 'triangle', at: i * 0.38 })
      tone(s, { freq: 1318, dur: 0.16, gain: 0.12, type: 'triangle', at: i * 0.38 + 0.17 })
    }
  },
  // One second of the last ten: a dry clock tick.
  tick: (s) => {
    strike(s, { freq: 1250, ratios: [1, 2.4], dur: 0.05, gain: 0.16, spread: 0 })
    strike(s, { freq: 180, ratios: [1], dur: 0.08, gain: 0.14, spread: 0 })
  },
  // A door: the latch, the swing, the soft close against the frame (in the room).
  door: (s) => {
    strike(s, { freq: 1900, ratios: [1, 2.3], dur: 0.03, gain: 0.1 })
    noise(s, { dur: 0.04, gain: 0.12, freq: 2600, q: 3 })
    noise(s, { dur: 0.35, gain: 0.05, freq: 500, q: 0.6, at: 0.08 })
    const close: NoiseOpts = { dur: 0.1, gain: 0.3, filter: 'lowpass', freq: 380, at: 0.46 }
    noise(s, close)
    strike(s, { freq: 120, ratios: [1, 2.1], dur: 0.12, gain: 0.14, at: 0.46 })
    room(s, close)
  },
  // Shoes on an office floor: heel, then toe, each step a little different (in the room).
  footsteps: (s) => {
    for (let i = 0; i < 4; i++) {
      const at = i * rand(0.3, 0.34)
      const heel: NoiseOpts = { dur: 0.05, gain: rand(0.22, 0.3), filter: 'lowpass', freq: rand(600, 800), at }
      noise(s, heel)
      noise(s, { dur: 0.03, gain: 0.08, freq: rand(1800, 2400), q: 1.5, at: at + 0.045 })
      room(s, heel)
    }
  },
  // A hand on a wooden desk: the board booms, the things on it rattle (in the room).
  'desk-slam': (s) => {
    const thud: NoiseOpts = { dur: 0.22, gain: 0.45, filter: 'lowpass', freq: 600 }
    strike(s, { freq: 95, ratios: [1, 2.3, 3.6], dur: 0.32, gain: 0.45 })
    noise(s, thud)
    strike(s, { freq: 2900, ratios: [1, 1.4], dur: 0.12, gain: 0.05, at: 0.04 })
    strike(s, { freq: 3600, ratios: [1, 1.3], dur: 0.1, gain: 0.04, at: 0.09 })
    room(s, thud)
  },
}
