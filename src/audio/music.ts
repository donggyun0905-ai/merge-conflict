import { noise, tone } from './recipes'
import type { Synth } from './recipes'

/**
 * Background music written as data and played by a small sequencer (game/music.ts): short loops of
 * chords, a bass line, an arpeggio and light drums, made in code like the sound effects.
 * One step is an eighth note; a bar has 8 steps.
 */

export const trackIds = [
  'title',
  'morning',
  'afternoon',
  'overtime',
  'home',
  'incident',
  'rush',
  'scold',
  'promotion',
  'ending',
] as const
export type TrackId = (typeof trackIds)[number]

export const STEPS_PER_BAR = 8

const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
/** A note name to MIDI: 'C4' = 60, 'F#3' = 54, 'Bb2' = 46. */
export function midi(name: string): number {
  const m = /^([A-G])(#|b)?(-?\d)$/.exec(name)
  if (!m) throw new Error(`bad note ${name}`)
  return 12 * (Number(m[3]) + 1) + NOTE[m[1]!]! + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0)
}
const chord = (names: string) => names.split(' ').map(midi)
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12)

interface Voice {
  wave: OscillatorType
  gain: number
}

export interface Track {
  /** Shown in the debug panel. */
  name: string
  bpm: number
  /** One chord per bar (MIDI notes, low to high); the bass plays the first note two octaves down. */
  chords: number[][]
  /** A held chord for each bar. */
  pad?: Voice
  /** Chord tones by index per step (-1 = rest), one octave up. */
  arp?: Voice & { pattern: number[] }
  /** 1 = the root on this step, 0 = rest. */
  bass?: Voice & { pattern: number[] }
  /** Steps in the bar with a kick / a hi-hat. */
  kick?: number[]
  hat?: number[]
  /** A tune over the whole loop: a note name per step, '' to rest, '-' to hold. */
  lead?: Voice & { notes: string[] }
}

const tune = (s: string) =>
  s
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => (t === '.' ? '' : t))

export const tracks: Record<TrackId, Track> = {
  // A quiet night, the city lights outside.
  title: {
    name: '타이틀 · 잔잔한 밤',
    bpm: 72,
    chords: [chord('A3 C4 E4 G4'), chord('F3 A3 C4 E4'), chord('C4 E4 G4 B4'), chord('G3 B3 D4 E4')],
    pad: { wave: 'sine', gain: 0.05 },
    arp: { wave: 'sine', gain: 0.045, pattern: [0, 2, 3, 2, 1, 2, 3, -1] },
  },
  morning: {
    name: '사무실 · 오전',
    bpm: 104,
    chords: [chord('C4 E4 G4'), chord('B3 D4 G4'), chord('A3 C4 E4'), chord('F3 A3 C4')],
    arp: { wave: 'triangle', gain: 0.05, pattern: [0, 1, 2, 1, 0, 1, 2, 1] },
    bass: { wave: 'triangle', gain: 0.11, pattern: [1, 0, 0, 1, 1, 0, 0, 0] },
    hat: [2, 6],
  },
  afternoon: {
    name: '사무실 · 오후',
    bpm: 96,
    chords: [chord('F3 A3 C4 E4'), chord('G3 B3 D4'), chord('E3 G3 B3 D4'), chord('A3 C4 E4')],
    pad: { wave: 'triangle', gain: 0.03 },
    arp: { wave: 'square', gain: 0.018, pattern: [-1, 0, -1, 2, -1, 1, -1, 2] },
    bass: { wave: 'sine', gain: 0.13, pattern: [1, 0, 0, 0, 1, 0, 1, 0] },
    kick: [0, 4],
    hat: [1, 3, 5, 7],
  },
  // Late in the office: slower, darker, a lo-fi beat.
  overtime: {
    name: '야근',
    bpm: 80,
    chords: [chord('D3 F3 A3 C4'), chord('Bb2 D3 F3 A3'), chord('G2 Bb2 D3 F3'), chord('A2 C#3 E3 G3')],
    pad: { wave: 'sine', gain: 0.06 },
    arp: { wave: 'sine', gain: 0.03, pattern: [3, -1, 2, -1, -1, 1, -1, -1] },
    bass: { wave: 'sine', gain: 0.14, pattern: [1, 0, 0, 0, 0, 0, 1, 0] },
    kick: [0, 5],
    hat: [2, 6],
  },
  home: {
    name: '집',
    bpm: 76,
    chords: [chord('Eb3 G3 Bb3 D4'), chord('C3 Eb3 G3 Bb3'), chord('Ab3 C4 Eb4 G4'), chord('Bb3 D4 F4')],
    pad: { wave: 'sine', gain: 0.05 },
    arp: { wave: 'triangle', gain: 0.035, pattern: [0, 2, 1, 3, 0, 2, 1, 2] },
    bass: { wave: 'sine', gain: 0.09, pattern: [1, 0, 0, 0, 0, 0, 0, 0] },
  },
  // An emergency: fast and tense.
  incident: {
    name: '긴급 장애',
    bpm: 150,
    chords: [chord('E3 G3 B3'), chord('C3 E3 G3'), chord('D3 F#3 A3'), chord('B2 D#3 F#3')],
    arp: { wave: 'square', gain: 0.025, pattern: [0, 2, 1, 2, 0, 2, 1, 2] },
    bass: { wave: 'sawtooth', gain: 0.06, pattern: [1, 1, 1, 1, 1, 1, 1, 1] },
    kick: [0, 2, 4, 6],
    hat: [1, 3, 5, 7],
  },
  // 골든 타임: driving and tight. The scheduler plays it faster as the time runs out (game/music.ts).
  rush: {
    name: '골든 타임',
    bpm: 144,
    chords: [chord('D3 F3 A3'), chord('Bb2 D3 F3'), chord('G2 Bb2 D3'), chord('A2 C#3 E3')],
    arp: { wave: 'sawtooth', gain: 0.022, pattern: [0, 0, 1, 0, 2, 0, 1, 2] },
    bass: { wave: 'sawtooth', gain: 0.07, pattern: [1, 0, 1, 1, 0, 1, 1, 1] },
    kick: [0, 2, 4, 6],
    hat: [1, 3, 5, 6, 7],
  },
  // Called to the 실장's office: low and heavy.
  scold: {
    name: '꾸중',
    bpm: 62,
    chords: [chord('C3 Eb3 G3'), chord('Ab2 C3 Eb3'), chord('F2 Ab2 C3'), chord('G2 B2 D3')],
    pad: { wave: 'sawtooth', gain: 0.018 },
    bass: { wave: 'sine', gain: 0.16, pattern: [1, 0, 0, 0, 0, 0, 0, 0] },
    kick: [0],
  },
  promotion: {
    name: '진급',
    bpm: 120,
    chords: [chord('C4 E4 G4'), chord('F3 A3 C4'), chord('G3 B3 D4'), chord('C4 E4 G4')],
    arp: { wave: 'triangle', gain: 0.04, pattern: [0, 1, 2, 1, 0, 1, 2, 1] },
    bass: { wave: 'triangle', gain: 0.11, pattern: [1, 0, 1, 0, 1, 0, 1, 0] },
    kick: [0, 4],
    hat: [2, 6],
    lead: {
      wave: 'square',
      gain: 0.03,
      notes: tune(`
        G5 - E5 - G5 - C6 -    A5 - - - F5 - A5 -
        B5 - - - G5 - D5 -     C6 - - - - - . .`),
    },
  },
  ending: {
    name: '엔딩',
    bpm: 84,
    chords: [
      chord('F3 A3 C4'),
      chord('E3 G3 C4'),
      chord('D3 F3 A3'),
      chord('Bb2 D3 F3'),
      chord('F3 A3 C4'),
      chord('C3 E3 G3'),
      chord('Bb2 D3 F3'),
      chord('C3 E3 G3'),
    ],
    pad: { wave: 'sine', gain: 0.05 },
    arp: { wave: 'triangle', gain: 0.03, pattern: [0, 1, 2, 1, 0, 1, 2, 1] },
    bass: { wave: 'sine', gain: 0.1, pattern: [1, 0, 0, 0, 1, 0, 0, 0] },
    lead: {
      wave: 'sine',
      gain: 0.06,
      notes: tune(`
        C5 - - - A4 - C5 -    E5 - - - D5 - C5 -    D5 - - - F5 - - -    D5 - - - - - . .
        C5 - - - A4 - F4 -    G4 - - - E5 - - -     D5 - C5 - Bb4 - A4 -    G4 - - - - - . .`),
    },
  },
}

/** How many steps one loop of the track lasts. */
export const loopSteps = (t: Track) => Math.max(t.chords.length * STEPS_PER_BAR, t.lead?.notes.length ?? 0)
/** Seconds per step (an eighth note). */
export const stepSeconds = (t: Track) => 60 / t.bpm / 2

export interface NoteEvent {
  part: 'pad' | 'arp' | 'bass' | 'lead' | 'kick' | 'hat'
  /** MIDI note (none for drums). */
  note?: number
  /** Length in steps. */
  steps: number
  wave?: OscillatorType
  gain: number
}

/** The chord's root two octaves down, but never below A1 (55 Hz): lower than that small speakers cannot play. */
const bassNote = (root: number) => {
  let n = root - 24
  while (n < 33) n += 12
  return n
}

/** What the track plays at `step` (counted from the start; the loop repeats). */
export function stepEvents(t: Track, step: number): NoteEvent[] {
  const s = step % loopSteps(t)
  const inBar = s % STEPS_PER_BAR
  const bar = Math.floor(s / STEPS_PER_BAR) % t.chords.length
  const c = t.chords[bar]!
  const out: NoteEvent[] = []
  if (t.pad && inBar === 0) {
    for (const note of c) out.push({ part: 'pad', note, steps: STEPS_PER_BAR, wave: t.pad.wave, gain: t.pad.gain })
  }
  if (t.arp) {
    const i = t.arp.pattern[inBar] ?? -1
    if (i >= 0) out.push({ part: 'arp', note: c[i % c.length]! + 12, steps: 1, wave: t.arp.wave, gain: t.arp.gain })
  }
  if (t.bass?.pattern[inBar]) {
    let len = 1
    while (inBar + len < STEPS_PER_BAR && !t.bass.pattern[inBar + len]) len++
    out.push({ part: 'bass', note: bassNote(c[0]!), steps: Math.min(len, 4), wave: t.bass.wave, gain: t.bass.gain })
  }
  if (t.lead) {
    const n = t.lead.notes[s] ?? ''
    if (n && n !== '-') {
      let len = 1
      while (t.lead.notes[s + len] === '-') len++
      out.push({ part: 'lead', note: midi(n), steps: len, wave: t.lead.wave, gain: t.lead.gain })
    }
  }
  if (t.kick?.includes(inBar)) out.push({ part: 'kick', steps: 1, gain: 0.22 })
  if (t.hat?.includes(inBar)) out.push({ part: 'hat', steps: 1, gain: 0.05 })
  return out
}

/** Play one step's notes at `s.t`. */
export function playStep(s: Synth, events: NoteEvent[], stepSec: number) {
  for (const e of events) {
    const dur = e.steps * stepSec
    if (e.part === 'kick') tone(s, { freq: 120, to: 42, dur: 0.2, gain: e.gain, attack: 0.002 })
    else if (e.part === 'hat') noise(s, { dur: 0.045, gain: e.gain, filter: 'highpass', freq: 7000 })
    else if (e.part === 'pad') tone(s, { freq: hz(e.note!), dur: dur * 0.98, gain: e.gain, type: e.wave, attack: 0.35 })
    else tone(s, { freq: hz(e.note!), dur: dur * 0.9, gain: e.gain, type: e.wave, attack: 0.01 })
  }
}
