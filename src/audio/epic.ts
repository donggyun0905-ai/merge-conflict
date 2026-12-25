import type { Score } from './songs'

/**
 * The game's own big music: fights, races and victories, written the same way as the music app's songs
 * (songs.ts) with a small orchestra. Each starts strong, builds as its form goes on, and loops for as long
 * as the scene lasts.
 */
export const epicIds = ['incident', 'rush', 'boss', 'exam', 'promotion'] as const
export type EpicId = (typeof epicIds)[number]

/** Harmonic minor: the raised seventh is what makes it sound grave. */
const GRAVE = [0, 2, 3, 5, 7, 8, 11]
const MINOR = [0, 2, 3, 5, 7, 8, 10]
const MAJOR = [0, 2, 4, 5, 7, 9, 11]

export const epics: Record<EpicId, Score> = {
  // An emergency at work: a pulse that never rests, and an alarm call on top.
  incident: {
    id: 'incident',
    name: '긴급 장애',
    bpm: 148,
    beats: 4,
    swing: 0,
    scale: { from: 'E4', steps: MINOR },
    parts: {
      A: {
        chords: ['Em', 'Em', 'C', 'C', 'Am', 'Am', 'B', 'B'],
        tune: `7 - - - - - 9 -   8 - 7 - 4 - - -   5 - - - - - 7 -   6 - 5 - 4 - - -
               3 - - - - - 5 -   4 - 3 - 2 - - -   1 - - - 4 - - -   6 - - - - - . .`,
      },
      B: {
        chords: ['C', 'D', 'Em', 'Em', 'C', 'D', 'B', 'B'],
        tune: `9 - - 9 - - 8 -   8 - - 8 - - 6 -   7 - - - 9 - 11 -   11 - - - - - . .
               9 - - 9 - - 11 -   10 - - 10 - - 8 -   8 - - - 6 - - -   11 - - - - - . .`,
      },
    },
    comp: { by: 'staccato', gain: 0.244, bar: '0.0.1.0.2.0.1.0.' },
    tune: { by: 'brass', gain: 0.156 },
    bass: { by: 'synthbass', gain: 0.0861, bar: 'r.rrr.rrr.rrr.8.' },
    drums: { kick: 'x..x..x.x..x..x.', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', gain: 1.16, war: true },
    drive: [{ by: 'staccato', gain: 0.065, bar: '0121012101210121', up: 1 }],
    tone: 6200,
    level: 1.35,
    form: [
      { part: 'A', tune: false, drums: true, bass: true },
      { part: 'A', drums: true, bass: true },
      { part: 'B', drums: true, bass: true, drive: true },
      { part: 'A', drums: true, bass: true, drive: true, high: true },
      { part: 'B', drums: true, bass: true, drive: true, high: true },
    ],
    loopFrom: 1,
  },
  // 골든 타임: a race. The clock ticks in the hi-hat, and the player speeds it up (game/music.ts).
  rush: {
    id: 'rush',
    name: '골든 타임',
    bpm: 140,
    beats: 4,
    swing: 0,
    scale: { from: 'D5', steps: MINOR },
    parts: {
      A: {
        chords: ['Dm', 'Dm', 'Bb', 'C', 'Dm', 'Dm', 'Gm', 'A'],
        tune: `4 . 4 . 4 - 2 .   0 - - - . . . .   5 . 5 . 5 - 3 .   1 - - - . . 2 .
               4 . 4 . 4 - 7 .   7 - - - . . . .   5 . 4 . 3 . 2 .   1 - - - - - . .`,
      },
      B: {
        chords: ['Bb', 'C', 'Dm', 'F', 'Bb', 'C', 'A', 'A'],
        tune: `5 - - 7 - - 9 -   8 - - 6 - - 4 -   7 - - - 4 - 7 -   9 - - - - - . .
               5 - - 7 - - 9 -   8 - - 10 - - 8 -   8 - - - - - - -   11 - - - - - . .`,
      },
    },
    comp: { by: 'square', gain: 0.0381, bar: '0.2.1.2.0.2.1.2.' },
    tune: { by: 'saw', gain: 0.123 },
    bass: { by: 'synthbass', gain: 0.101, bar: 'r.r.r.r.r.r.8.r.' },
    drums: { kick: 'x...x...x...x...', snare: '....x.......x..x', hat: 'xxxxxxxxxxxxxxxx', gain: 2.48 },
    drive: [
      { by: 'staccato', gain: 0.0761, bar: '0.0.1.1.2.2.1.1.' },
      { by: 'choir', gain: 0.0291, bar: 'x---------------' },
    ],
    tone: 7000,
    level: 1.35,
    form: [
      { part: 'A', drums: true, bass: true },
      { part: 'A', drums: true, bass: true, drive: true },
      { part: 'B', drums: true, bass: true, drive: true },
      { part: 'A', drums: true, bass: true, drive: true, high: true },
      { part: 'B', drums: true, bass: true, drive: true, high: true },
    ],
    loopFrom: 1,
  },
  // A boss fight in 지옥회사: grave and grand. Drums, low strings, a choir, then the brass theme.
  boss: {
    id: 'boss',
    name: '보스전',
    bpm: 100,
    beats: 4,
    swing: 0,
    scale: { from: 'D4', steps: GRAVE },
    parts: {
      A: {
        chords: ['Dm', 'Bb', 'Gm', 'A', 'Dm', 'Bb', 'Gm', 'A'],
        tune: `0 - - - - - 2 -   4 - - - - - - -   3 - - - 2 - 1 -   4 - - - - - - -
               7 - - - - - 6 -   5 - - - - - 4 -   3 - 4 - 5 - 3 -   4 - - - - - - .`,
      },
      B: {
        chords: ['F', 'C', 'Gm', 'Dm', 'Bb', 'Gm', 'A', 'A'],
        tune: `9 - - - 7 - - -   8 - - - - - 7 -   8 - - - 5 - - -   7 - - - - - - -
               7 - - - 9 - - -   10 - - - 9 - 8 -   8 - - - - - 6 -   8 - - - - - - .`,
      },
    },
    comp: { by: 'staccato', gain: 0.0986, bar: '0.001.000.001.2.' },
    pad: 0.0394,
    tune: { by: 'brass', gain: 0.17 },
    bass: { by: 'synthbass', gain: 0.0832, bar: 'r---r-r-r---r-5-' },
    drums: { kick: 'x..x..x...x.x...', snare: '....x.......x...', gain: 1.48, war: true },
    drive: [
      { by: 'choir', gain: 0.0513, bar: 'x---------------', up: 1 },
      { by: 'staccato', gain: 0.0513, bar: '0120120120120121', up: 1 },
    ],
    tone: 5600,
    level: 1.4,
    form: [
      { part: 'A', tune: false, drums: true, bass: true },
      { part: 'A', drums: true, bass: true },
      { part: 'B', drums: true, bass: true, drive: true, high: true },
      { part: 'A', drums: false, bass: true, drive: true, tune: false },
      { part: 'A', drums: true, bass: true, drive: true, high: true },
      { part: 'B', drums: true, bass: true, drive: true, high: true },
    ],
    loopFrom: 1,
  },
  // Exams, contests, the capstone: resolute, with room left to think.
  exam: {
    id: 'exam',
    name: '평가 · 대회',
    bpm: 96,
    beats: 4,
    swing: 0,
    scale: { from: 'C5', steps: MINOR },
    parts: {
      A: {
        chords: ['Cm', 'Ab', 'Eb', 'Bb', 'Cm', 'Ab', 'Fm', 'G'],
        tune: `0 - - - 2 - 4 -   5 - - - 4 - 2 -   4 - - - - - 2 -   1 - - - - - . .
               0 - - - 2 - 4 -   7 - - - 5 - 4 -   3 - - - 5 - 3 -   1 - - - - - . .`,
      },
      B: {
        chords: ['Ab', 'Bb', 'Cm', 'Cm', 'Ab', 'Bb', 'G', 'G'],
        tune: `7 - - - 5 - 7 -   8 - - - 6 - 8 -   9 - - - - - 8 -   7 - - - - - . .
               7 - - - 5 - 7 -   8 - - - 10 - 8 -   8 - - - - - - -   . . . . . . . .`,
      },
    },
    comp: { by: 'staccato', gain: 0.0925, bar: '0...1.0.2...1.0.' },
    pad: 0.036,
    tune: { by: 'strings', gain: 0.167 },
    bass: { by: 'bass', gain: 0.107, bar: 'r-----r-r-----5-' },
    drums: { kick: 'x.......x.x.....', gain: 1.05, war: true },
    drive: [{ by: 'choir', gain: 0.04, bar: 'x---------------' }],
    tone: 4600,
    level: 1.5,
    form: [
      { part: 'A', tune: false, bass: true },
      { part: 'A', bass: true, drums: true },
      { part: 'B', bass: true, drums: true, drive: true },
      { part: 'A', bass: true, drums: true, drive: true, high: true },
    ],
    loopFrom: 1,
  },
  // A promotion, and any great thing done: a fanfare with everyone in.
  promotion: {
    id: 'promotion',
    name: '승리',
    bpm: 132,
    beats: 4,
    swing: 0,
    scale: { from: 'C5', steps: MAJOR },
    parts: {
      A: {
        chords: ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G'],
        tune: `4 - 4 4 4 - 7 -   6 - - - 4 - - -   5 - 5 5 5 - 7 -   7 - - - 5 - - -
               9 - - 8 7 - 9 -   8 - - 7 6 - 4 -   5 - 6 - 7 - 8 -   8 - - - - - . .`,
      },
      B: {
        chords: ['F', 'G', 'Em', 'Am', 'F', 'G', 'C', 'C'],
        tune: `7 - 9 - 10 - 9 -   8 - - - 6 - 8 -   9 - 8 - 6 - 4 -   7 - - - - - . .
               7 - 9 - 10 - 12 -   11 - - - 10 - 8 -   9 - - - 7 - 9 -   14 - - - - - . .`,
      },
    },
    comp: { by: 'staccato', gain: 0.0577, bar: '0.1.2.1.0.1.2.1.' },
    pad: 0.0238,
    tune: { by: 'brass', gain: 0.124 },
    bass: { by: 'bass', gain: 0.1, bar: 'r---r-r-5---5-8-' },
    drums: { kick: 'x.....x.x.......', snare: '....x..x.x..x...', hat: 'x.x.x.x.x.x.x.x.', gain: 1.46, war: true },
    drive: [{ by: 'choir', gain: 0.0306, bar: 'x---------------', up: 1 }],
    tone: 6800,
    level: 1.4,
    form: [
      { part: 'A', drums: true, bass: true, drive: true, high: true },
      { part: 'B', drums: true, bass: true, drive: true, high: true },
    ],
    loopFrom: 0,
  },
}
