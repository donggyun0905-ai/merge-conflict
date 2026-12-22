// The sound under the narration: a quiet bed of chords and small effects, made from sine waves (nothing to license).
const RATE = 48000
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12)

/** Four seconds a chord; `held` keeps one low open fifth so the music waits too. */
const CHORDS = [
  [48, 55, 64, 71],
  [45, 52, 60, 67],
  [41, 53, 60, 64],
  [43, 50, 59, 64],
]
const HELD = [40, 47, 52]
const BAR = 4

/** { left, right } samples for a film: `music` moods and `sounds` as its film file lists them. */
export function bed(total, music, sounds) {
  const n = Math.ceil(total * RATE)
  const L = new Float32Array(n)
  const R = new Float32Array(n)
  /** One soft note: `shape(u, s)` is its loudness u = 0..1 through it, s in seconds. */
  const note = (at, len, freq, gain, { pan = 0, attack = 0.01, decay = 3, overtone = 0.2, bend = 0 } = {}) => {
    const from = Math.floor(at * RATE)
    const count = Math.floor(len * RATE)
    let phase = 0
    for (let i = 0; i < count; i++) {
      const at = from + i
      if (at < 0 || at >= n) continue
      const s = i / RATE
      const env =
        Math.min(1, s / attack) * Math.exp((-decay * s) / len) * Math.min(1, (len - s) / Math.min(0.4, len / 3))
      phase += (2 * Math.PI * freq * (1 + bend * Math.exp(-s * 30))) / RATE
      const v = (Math.sin(phase) + overtone * Math.sin(2 * phase) + overtone * 0.35 * Math.sin(3 * phase)) * env * gain
      L[at] += v * (1 - pan * 0.5)
      R[at] += v * (1 + pan * 0.5)
    }
  }
  /** A breath of air (something slides): noise through a moving filter. */
  const air = (at, len, gain) => {
    let low = 0
    let seed = 7
    for (let i = 0; i < len * RATE; i++) {
      const k = Math.floor(at * RATE) + i
      if (k < 0 || k >= n) continue
      seed = (seed * 16807) % 2147483647
      const u = i / (len * RATE)
      low += (0.03 + 0.1 * Math.sin(Math.PI * u)) * ((seed / 2147483647) * 2 - 1 - low)
      const v = low * Math.sin(Math.PI * u) ** 2 * gain
      L[k] += v * (1.2 - u * 0.4)
      R[k] += v * (0.8 + u * 0.4)
    }
  }

  const moodAt = (t) => music.filter((m) => m.from <= t + 0.01).at(-1).mood
  const cuts = [...music.map((m) => m.from), total]
  music.forEach((m, i) => {
    const end = cuts[i + 1]
    if (m.mood === 'held') {
      HELD.forEach((k, j) => note(m.from, end - m.from + 0.6, hz(k), 0.02, { attack: 1.2, decay: 0.3, pan: j - 1 }))
      return
    }
    for (let t = m.from, b = 0; t < end - 0.2; t += BAR, b++) {
      const len = Math.min(BAR + 0.7, end - t + 0.5)
      const chord = CHORDS[b % CHORDS.length]
      chord.forEach((k, j) =>
        note(t, len, hz(k), 0.017, { attack: 0.7, decay: 0.8, pan: (j - 1.5) / 2, overtone: 0.12 }),
      )
      const beats = m.mood === 'open' ? [0, 1, 1.5, 2.5, 3] : [0, 1.5, 3]
      beats.forEach((at, j) => {
        if (t + at < end - 0.1 && moodAt(t + at) === m.mood)
          note(t + at, 1.6, hz(chord[(j * 2 + 1) % 4] + 12), 0.02, { decay: 5, pan: j % 2 ? 0.6 : -0.6 })
      })
    }
  })

  for (const s of sounds) {
    if (s.kind === 'pop') note(s.at, 0.16, hz(76 + (s.up ?? 0)), 0.09, { decay: 6, bend: -0.35, attack: 0.004 })
    else if (s.kind === 'tick') note(s.at, 0.07, hz(88), 0.06, { decay: 7, attack: 0.002 })
    else if (s.kind === 'low') {
      note(s.at, 0.5, hz(52), 0.09, { decay: 5 })
      note(s.at + 0.13, 0.6, hz(48), 0.09, { decay: 5 })
    } else if (s.kind === 'thud') {
      note(s.at, 0.5, 70, 0.34, { decay: 7, bend: 1.4, attack: 0.002, overtone: 0.35 })
      air(s.at - 0.02, 0.12, 0.5)
    } else if (s.kind === 'chime')
      [72, 76, 79, 84].forEach((k, i) =>
        note(s.at + i * 0.07, 1.3, hz(k), s.soft ? 0.03 : 0.055, { decay: 5, pan: (i - 1.5) / 2 }),
      )
    else if (s.kind === 'slide') air(s.at, 0.55, 0.3)
    else if (s.kind === 'type')
      for (let i = 0; i < s.letters; i++)
        note(s.at + i / 30, 0.022, 1500 + ((i * 7919) % 900), 0.022, { decay: 5, attack: 0.001, overtone: 0.6 })
  }
  const fade = 1.4 * RATE
  for (let i = 0; i < fade; i++) {
    L[n - 1 - i] *= i / fade
    R[n - 1 - i] *= i / fade
  }
  return { left: L, right: R }
}

/** Two channels → a 16-bit WAV file. */
export function stereoWav({ left, right }) {
  const pcm = Buffer.alloc(left.length * 4)
  for (let i = 0; i < left.length; i++) {
    pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, left[i])) * 32767), i * 4)
    pcm.writeInt16LE(Math.round(Math.max(-1, Math.min(1, right[i])) * 32767), i * 4 + 2)
  }
  const h = Buffer.alloc(44)
  h.write('RIFF', 0)
  h.writeUInt32LE(36 + pcm.length, 4)
  h.write('WAVEfmt ', 8)
  h.writeUInt32LE(16, 16)
  h.writeUInt16LE(1, 20)
  h.writeUInt16LE(2, 22)
  h.writeUInt32LE(RATE, 24)
  h.writeUInt32LE(RATE * 4, 28)
  h.writeUInt16LE(4, 32)
  h.writeUInt16LE(16, 34)
  h.write('data', 36)
  h.writeUInt32LE(pcm.length, 40)
  return Buffer.concat([h, pcm])
}
