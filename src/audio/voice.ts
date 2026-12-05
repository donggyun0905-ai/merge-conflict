import { tone } from './recipes'
import type { Synth } from './recipes'

/**
 * Each person's "voice": short notes while their line types out, like talking in a game.
 * Lower and faster for the 실장, soft for 한결 팀장. Also how the browser's speech reads them.
 */
export interface VoiceProfile {
  /** MIDI note the voice centers on. */
  base: number
  /** Notes above the base the voice moves between. */
  steps: number[]
  wave: OscillatorType
  /** One note every this many letters. */
  every: number
  /** Seconds per note. */
  len: number
  gain: number
  /** For reading aloud (speechSynthesis): speed and pitch. */
  rate: number
  pitch: number
}

const PENTA = [0, 2, 4, 7, 9]

export const voices: Record<string, VoiceProfile> = {
  devil: { base: 45, steps: [0, 1, 3], wave: 'square', every: 1, len: 0.035, gain: 0.06, rate: 1.15, pitch: 0.7 },
  angel: { base: 64, steps: PENTA, wave: 'sine', every: 2, len: 0.075, gain: 0.13, rate: 1, pitch: 1.15 },
  player: { base: 60, steps: PENTA, wave: 'triangle', every: 2, len: 0.055, gain: 0.1, rate: 1.05, pitch: 1 },
  cto: { base: 50, steps: [0, 2, 5], wave: 'triangle', every: 2, len: 0.07, gain: 0.1, rate: 0.95, pitch: 0.85 },
}

/** Everyone else gets a voice of their own from their id, the same every time. */
export function voiceOf(id: string): VoiceProfile {
  const known = voices[id]
  if (known) return known
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return {
    base: 52 + (h % 14),
    steps: PENTA,
    wave: h % 2 ? 'triangle' : 'sine',
    every: 2,
    len: 0.05 + (h % 3) * 0.01,
    gain: 0.1,
    rate: 0.95 + (h % 3) * 0.05,
    pitch: 0.85 + (h % 5) * 0.08,
  }
}

/** Letters that make a sound (not spaces or punctuation). */
export const voiced = (ch: string) => /[\p{L}\p{N}]/u.test(ch)

/** The note for one letter: the same letter always sounds the same for one person. */
export const letterNote = (v: VoiceProfile, ch: string) => v.base + v.steps[ch.codePointAt(0)! % v.steps.length]!

export function playBlip(s: Synth, v: VoiceProfile, ch: string) {
  const f = 440 * 2 ** ((letterNote(v, ch) - 69) / 12)
  tone(s, { freq: f, to: f * 0.94, dur: v.len, gain: v.gain, type: v.wave, attack: 0.004 })
}
