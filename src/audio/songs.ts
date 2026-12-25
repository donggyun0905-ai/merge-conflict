import { hashSeed, Rand } from '../data/daily/rand'
import type { StaffId } from '../data/staff'
import { midi } from './music'
import { noise, tone } from './recipes'
import type { Synth } from './recipes'

/**
 * The music app's songs. Like the background tracks they are written here and played by the synthesizer
 * (no audio files), but they are whole pieces of two to four minutes: chords by name, tunes for the A and
 * B parts, a rhythm section, and a form that brings the parts in and out. `songEvents` says what sounds at
 * a step (a sixteenth note), so the player, the tests and the video tool all read the same score.
 */
export type Mood = 'focus' | 'calm' | 'up'
export const moods: Record<Mood, string> = { focus: '집중', calm: '느긋', up: '신남' }

export type Instrument =
  | 'epiano'
  | 'piano'
  | 'nylon'
  | 'bell'
  | 'vibes'
  | 'flute'
  | 'saw'
  | 'square'
  | 'pad'
  | 'bass'
  | 'synthbass'
  | 'strings'
  | 'staccato'
  | 'brass'
  | 'choir'

export type Texture = 'rain' | 'vinyl' | 'wind'

type Part = 'A' | 'B'
interface Section {
  /** Whose chords; a tune of that part plays unless `tune` is false. */
  part: Part
  tune?: boolean
  drums?: boolean
  bass?: boolean
  /** The song's `drive` layers play (an ostinato, a choir). */
  drive?: boolean
  /** The tune is doubled an octave up. */
  high?: boolean
}

/** A piece of music as written: what the music app and the game's own big scenes (epic.ts) share. */
export interface Score {
  id: string
  name: string
  bpm: number
  /** Quarter notes in a bar. */
  beats: 3 | 4
  /** How late every other sixteenth comes (share of a step). */
  swing: number
  /** The tune's scale: `0` in a tune is `from`, and each number is one step up the scale. */
  scale: { from: string; steps: number[] }
  parts: Record<Part, { chords: string[]; tune: string }>
  /** Sixteenths of a bar: `x` strikes the chord, `-` holds it, `0`~`3` plays one of its notes. */
  comp: { by: Instrument; gain: number; bar: string }
  pad?: number
  tune: { by: Instrument; gain: number }
  /** Sixteenths of a bar: r root, 5 fifth, 8 octave, `-` hold. */
  bass: { by: 'bass' | 'synthbass'; gain: number; bar: string }
  drums?: { kick: string; snare?: string; hat?: string; gain: number; /** Big drums instead of a kit. */ war?: boolean }
  /** More parts under the tune, in the sections with `drive`; `up` in octaves. */
  drive?: { by: Instrument; gain: number; bar: string; up?: number }[]
  texture?: { kind: Texture; gain: number }
  /** Everything passes a low-pass filter here (Hz): low is warm and far, high is bright. */
  tone: number
  /** Evens out how loud the pieces are (measured by tools/video/songs.mjs). */
  level?: number
  form: Section[]
  /** The game plays it as long as the scene lasts: after the last section it goes on from this one. */
  loopFrom?: number
}

/** A song of the music app. */
export interface Song extends Score {
  mood: Mood
  /** One line about it, and who at the company put it on the list. */
  about: string
  by: StaffId
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11]
const MINOR = [0, 2, 3, 5, 7, 8, 10]
const PENTA = [0, 2, 4, 7, 9]
const MINOR_PENTA = [0, 3, 5, 7, 10]
const DORIAN = [0, 2, 3, 5, 7, 9, 10]

/** intro · A · A · B · A · quiet B · A · A · outro */
const FORM: Section[] = [
  { part: 'A', tune: false, drums: false, bass: false },
  { part: 'A', drums: true, bass: true },
  { part: 'A', drums: true, bass: true },
  { part: 'B', drums: true, bass: true },
  { part: 'A', drums: true, bass: true },
  { part: 'B', tune: false, bass: true },
  { part: 'B', drums: true, bass: true },
  { part: 'A', drums: true, bass: true },
  { part: 'A', tune: false },
]

export const songs: Song[] = [
  {
    id: 'two-am-commit',
    name: '새벽 두 시의 커밋',
    mood: 'focus',
    about: '느린 박자에 기대서 한 줄씩. 로파이.',
    by: 'taesik',
    bpm: 76,
    beats: 4,
    swing: 0.3,
    scale: { from: 'C5', steps: PENTA },
    parts: {
      A: {
        chords: ['Fmaj7', 'Em7', 'Dm9', 'Cmaj7', 'Fmaj7', 'Em7', 'Dm9', 'G7'],
        tune: `4 . 3 . 2 - . .   . . 2 3 4 - - .   3 . 2 . 1 - . .   0 - - - . . . .
               4 . 3 . 2 - . .   . . 4 5 6 - - .   5 . 4 . 3 - 1 .   2 - - - . . . .`,
      },
      B: {
        chords: ['Am7', 'Am7', 'Dm9', 'G7', 'Em7', 'Am7', 'Dm9', 'G7'],
        tune: `. . 5 - 4 - 3 -   4 - - - . . . .   . . 4 - 3 - 2 -   3 - - - . . 1 .
               . . 5 - 6 - 5 -   4 - 3 - 2 - . .   1 . 2 . 3 - 4 -   3 - - - - . . .`,
      },
    },
    comp: { by: 'epiano', gain: 0.0849, bar: 'x-----x---x-----' },
    tune: { by: 'vibes', gain: 0.253 },
    bass: { by: 'bass', gain: 0.104, bar: 'r-----r---5---8-' },
    drums: { kick: 'x.....x...x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx', gain: 1.81 },
    texture: { kind: 'vinyl', gain: 0.5 },
    tone: 3200,
    level: 1.35,
    form: FORM,
  },
  {
    id: 'rainy-window',
    name: '비 오는 날의 회의실',
    mood: 'calm',
    about: '창밖에 비가 와요. 회의는 취소됐고요.',
    by: 'yuna',
    bpm: 66,
    beats: 4,
    swing: 0.18,
    scale: { from: 'Bb4', steps: MAJOR },
    parts: {
      A: {
        chords: ['Ebmaj7', 'Dm7', 'Cm9', 'Bbmaj7', 'Ebmaj7', 'Dm7', 'Gm7', 'F7'],
        tune: `4 - - . 3 . 2 -   1 - - - . . . .   2 - - . 1 . 0 -   2 - - - . . . .
               4 - - . 5 . 6 -   5 - 4 - . . . .   4 . 3 . 2 - 1 -   1 - - - - . . .`,
      },
      B: {
        chords: ['Gm7', 'Dm7', 'Ebmaj7', 'F7', 'Gm7', 'Dm7', 'Cm9', 'F7'],
        tune: `7 - - - 5 - - -   . . 4 . 5 - - .   6 - - - 4 - - -   . . 3 . 4 - - .
               7 - - - 5 - - -   . . 4 . 2 - - .   3 - 2 - 1 - 0 -   1 - - - - . . .`,
      },
    },
    comp: { by: 'epiano', gain: 0.083, bar: 'x-------0-1-2-3-' },
    pad: 0.0266,
    tune: { by: 'flute', gain: 0.152 },
    bass: { by: 'bass', gain: 0.113, bar: 'r-------5-------' },
    drums: { kick: 'x.........x.....', snare: '....x.......x...', hat: '..x...x...x...x.', gain: 1.92 },
    texture: { kind: 'rain', gain: 1 },
    tone: 2800,
    level: 1.3,
    form: FORM,
  },
  {
    id: 'all-green',
    name: '초록 불',
    mood: 'up',
    about: '모든 검사가 통과한 날의 신스웨이브.',
    by: 'park',
    bpm: 104,
    beats: 4,
    swing: 0,
    scale: { from: 'A4', steps: MINOR },
    parts: {
      A: {
        chords: ['Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G'],
        tune: `4 - - 2 - - 4 -   5 - - 4 - - 2 -   4 - - 2 - - 1 -   1 - - - . . . .
               4 - - 2 - - 4 -   5 - - 7 - - 5 -   4 - 2 - 4 - 5 -   6 - - - - - . .`,
      },
      B: {
        chords: ['Dm', 'Am', 'F', 'G', 'Dm', 'Am', 'F', 'E'],
        tune: `7 - - - 5 - 3 -   4 - - - . . 2 .   5 - - - 4 - 2 -   1 - - - . . . .
               7 - - - 8 - 7 -   7 - 4 - 2 - 4 -   5 - 7 - 9 - 7 -   8 - - - - - . .`,
      },
    },
    comp: { by: 'square', gain: 0.0599, bar: '0.1.2.1.0.1.2.3.' },
    pad: 0.0259,
    tune: { by: 'saw', gain: 0.102 },
    bass: { by: 'synthbass', gain: 0.0911, bar: 'r.r.r.r.r.r.r.8.' },
    drums: { kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...x.', gain: 2.29 },
    tone: 6500,
    level: 1.35,
    form: FORM,
  },
  {
    id: 'quiet-study',
    name: '조용한 서재',
    mood: 'focus',
    about: '피아노 한 대. 긴 글을 읽을 때 좋아요.',
    by: 'haneul',
    bpm: 72,
    beats: 4,
    swing: 0,
    scale: { from: 'G4', steps: MAJOR },
    parts: {
      A: {
        chords: ['G', 'D', 'Em', 'C', 'G', 'D', 'C', 'D'],
        tune: `4 - - - 2 - 4 -   3 - - - 1 - - -   2 - - - 0 - 2 -   3 - - - - - . .
               4 - - - 7 - 6 -   6 - - - 4 - - -   5 - 4 - 3 - 2 -   1 - - - - - . .`,
      },
      B: {
        chords: ['Em', 'Bm', 'C', 'G', 'Em', 'Bm', 'C', 'D'],
        tune: `7 - - 8 9 - 7 -   6 - - - 4 - - -   5 - - 6 7 - 5 -   4 - - - . . . .
               7 - - 8 9 - 11 -   9 - 8 - 6 - - -   7 - 5 - 4 - 3 -   4 - - - - - . .`,
      },
    },
    comp: { by: 'piano', gain: 0.156, bar: '0---1---2---1---' },
    tune: { by: 'piano', gain: 0.232 },
    bass: { by: 'bass', gain: 0.123, bar: 'r---------------' },
    texture: { kind: 'vinyl', gain: 0.2 },
    tone: 4200,
    level: 1.35,
    form: FORM,
  },
  {
    id: 'lunch-walk',
    name: '점심 산책',
    mood: 'calm',
    about: '커피 하나 들고 한 바퀴. 보사노바.',
    by: 'jiyoon',
    bpm: 128,
    beats: 4,
    swing: 0,
    scale: { from: 'D5', steps: MAJOR },
    parts: {
      A: {
        chords: ['Dmaj7', 'Dmaj7', 'E7', 'E7', 'Em7', 'A7', 'Dmaj7', 'A7'],
        tune: `. . 4 - - 2 - 4   - - 2 - - - . .   . . 4 - - 2 - 4   - - 1 - - - . .
               . . 3 - - 1 - 3   - - 4 - 3 - 1 -   2 - - - - - - -   . . . . . . . .`,
      },
      B: {
        chords: ['Gmaj7', 'Gmaj7', 'F#m7', 'Bm7', 'Em7', 'A7', 'Dmaj7', 'A7'],
        tune: `5 - - 5 - 6 - 5   - - 3 - - - . .   4 - - 4 - 5 - 4   - - 2 - - - . .
               3 - - 3 - 4 - 3   - - 1 - 3 - 4 -   4 - - - - - - -   . . . . . . . .`,
      },
    },
    comp: { by: 'nylon', gain: 0.0913, bar: 'x-----x-----x---' },
    tune: { by: 'flute', gain: 0.137 },
    bass: { by: 'bass', gain: 0.101, bar: 'r-----5-5-----r-' },
    drums: { kick: 'x.....x.x.....x.', snare: 'x.....x.....x...', hat: 'x.x.x.x.x.x.x.x.', gain: 1.25 },
    tone: 4600,
    level: 1.15,
    form: [...FORM.slice(0, 5), FORM[5]!, FORM[6]!, FORM[2]!, FORM[3]!, FORM[4]!, FORM[8]!],
  },
  {
    id: 'deep-focus',
    name: '깊은 집중',
    mood: 'focus',
    about: '박자도 가락도 거의 없어요. 생각만 남아요.',
    by: 'sungho',
    bpm: 56,
    beats: 4,
    swing: 0,
    scale: { from: 'D5', steps: PENTA },
    parts: {
      A: {
        chords: ['Dmaj9', 'Dmaj9', 'Gmaj7', 'Gmaj7', 'Bm7', 'Bm7', 'Gmaj7', 'Asus'],
        tune: `. . . . 4 - - -   . . . . . . . .   . . 3 - - - - -   . . . . . . . .
               . . . . 2 - - -   . . 4 - - - - -   . . . . 3 - - -   . . . . . . . .`,
      },
      B: {
        chords: ['Em9', 'Em9', 'Gmaj7', 'Gmaj7', 'Dmaj9', 'Dmaj9', 'Asus', 'Asus'],
        tune: `. . . . 6 - - -   . . . . . . . .   . . 5 - - - - -   . . . . . . . .
               . . . . 4 - - -   . . 2 - - - - -   . . . . 1 - - -   . . . . . . . .`,
      },
    },
    comp: { by: 'bell', gain: 0.0237, bar: '........2.......' },
    pad: 0.0395,
    tune: { by: 'bell', gain: 0.153 },
    bass: { by: 'bass', gain: 0.0891, bar: 'r---------------' },
    texture: { kind: 'wind', gain: 0.8 },
    tone: 2400,
    level: 1.6,
    form: [FORM[0]!, { part: 'A', bass: true }, { part: 'B', bass: true }, { part: 'A', bass: true }, FORM[8]!],
  },
  {
    id: 'night-deploy',
    name: '밤샘 배포',
    mood: 'up',
    about: '고속도로를 달리듯이. 손이 빨라져요.',
    by: 'jaehyun',
    bpm: 118,
    beats: 4,
    swing: 0,
    scale: { from: 'E4', steps: MINOR_PENTA },
    parts: {
      A: {
        chords: ['Em7', 'Em7', 'Cmaj7', 'Cmaj7', 'Am7', 'Am7', 'Bm7', 'Bm7'],
        tune: `. . 5 . 5 . 4 .   3 - - - . . . .   . . 5 . 5 . 6 .   5 - - - . . . .
               . . 5 . 5 . 7 .   6 - 5 - 4 - . .   3 . 4 . 3 . 2 .   3 - - - - - . .`,
      },
      B: {
        chords: ['Cmaj7', 'D', 'Em7', 'Em7', 'Cmaj7', 'D', 'Bm7', 'Bm7'],
        tune: `8 - - 7 - - 6 -   7 - - 6 - - 5 -   5 - - - - - 3 .   5 - - - . . . .
               8 - - 7 - - 6 -   7 - - 8 - - 9 -   8 - - - 7 - 6 -   5 - - - - - . .`,
      },
    },
    comp: { by: 'square', gain: 0.0364, bar: '0.2.1.3.0.2.1.3.' },
    pad: 0.0312,
    tune: { by: 'saw', gain: 0.117 },
    bass: { by: 'synthbass', gain: 0.0943, bar: 'r.rr..r.r.rr..8.' },
    drums: { kick: 'x...x...x...x...', snare: '....x.......x..x', hat: 'x.x.x.x.x.x.x.x.', gain: 2.31 },
    tone: 5600,
    level: 1.3,
    form: [...FORM, FORM[3]!, FORM[4]!, FORM[8]!],
  },
  {
    id: 'window-cat',
    name: '창가의 고양이',
    mood: 'calm',
    about: '하품하는 고양이처럼 느긋한 재즈 왈츠.',
    by: 'seojun',
    bpm: 108,
    beats: 3,
    swing: 0.2,
    scale: { from: 'F4', steps: MAJOR },
    parts: {
      A: {
        chords: ['Fmaj7', 'Dm7', 'Gm7', 'C7', 'Am7', 'Dm7', 'Gm7', 'C7'],
        tune: `4 - - - 2 -   . . 3 - 4 -   3 - - - 1 -   . . 2 - 1 -   2 - - - 4 -   . . 5 - 4 -   3 - - - 5 -   4 - - - . .`,
      },
      B: {
        chords: ['Bbmaj7', 'Bm7b5', 'Am7', 'D7', 'Gm7', 'C7', 'Fmaj7', 'C7'],
        tune: `7 - - - 5 -   6 - - - 3 -   6 - - - 4 -   5 - - - . .   5 - - 4 3 -   4 - - 3 2 -   2 - - - - -   . . . . . .`,
      },
    },
    comp: { by: 'epiano', gain: 0.102, bar: '....x-----x-' },
    tune: { by: 'vibes', gain: 0.271 },
    bass: { by: 'bass', gain: 0.0978, bar: 'r---5---8---' },
    drums: { kick: 'x...........', snare: '......x.....', hat: 'x...x.x.x.x.', gain: 1.98 },
    texture: { kind: 'vinyl', gain: 0.3 },
    tone: 3800,
    level: 1.3,
    form: [...FORM, FORM[2]!, FORM[3]!, FORM[4]!, FORM[8]!],
  },
  {
    id: 'snowy-road',
    name: '눈 오는 퇴근길',
    mood: 'calm',
    about: '발자국 소리만 남는 밤. 오르골.',
    by: 'ceo',
    bpm: 80,
    beats: 4,
    swing: 0,
    scale: { from: 'E5', steps: MAJOR },
    parts: {
      A: {
        chords: ['E', 'C#m7', 'A', 'B', 'E', 'G#m7', 'A', 'B'],
        tune: `2 - 4 - 7 - 4 -   5 - 4 - 2 - - -   3 - 5 - 7 - 5 -   4 - - - . . . .
               2 - 4 - 7 - 9 -   8 - 6 - 4 - - -   5 - 4 - 3 - 2 -   1 - - - - - . .`,
      },
      B: {
        chords: ['A', 'B', 'G#m7', 'C#m7', 'A', 'B', 'E', 'B'],
        tune: `7 - - 6 5 - 3 -   6 - - 5 4 - 1 -   4 - - 3 2 - 1 -   2 - - - . . . .
               3 - 4 - 5 - 7 -   6 - 7 - 8 - 6 -   7 - - - - - - -   . . . . . . . .`,
      },
    },
    comp: { by: 'bell', gain: 0.0528, bar: '0...2...1...3...' },
    pad: 0.036,
    tune: { by: 'bell', gain: 0.195 },
    bass: { by: 'bass', gain: 0.115, bar: 'r-------5-------' },
    texture: { kind: 'wind', gain: 0.6 },
    tone: 5000,
    level: 1.35,
    form: FORM,
  },
  {
    id: 'bug-hunter',
    name: '8비트 버그 사냥',
    mood: 'up',
    about: '버그가 도망가요. 잡으러 가요!',
    by: 'seojun',
    bpm: 138,
    beats: 4,
    swing: 0,
    scale: { from: 'C5', steps: MAJOR },
    parts: {
      A: {
        chords: ['C', 'G', 'Am', 'F', 'C', 'G', 'F', 'G'],
        tune: `4 . 4 2 4 - 7 .   6 . 5 4 1 - . .   2 . 2 4 5 - 4 .   3 - 5 - 3 - . .
               4 . 4 2 4 - 7 .   8 . 7 6 4 - . .   5 . 5 4 3 . 5 .   4 - - - . . . .`,
      },
      B: {
        chords: ['Am', 'Em', 'F', 'C', 'Dm', 'Am', 'F', 'G'],
        tune: `9 - 7 - 5 . 7 .   6 - 4 - 2 . 4 .   5 - 3 - 0 . 3 .   4 - - - 2 . 4 .
               8 - 5 - 3 . 5 .   7 - 5 - 4 . 5 .   5 . 7 . 9 . 10 .   8 - - - 6 - . .`,
      },
    },
    comp: { by: 'square', gain: 0.0731, bar: '0.1.2.1.0.1.2.1.' },
    tune: { by: 'square', gain: 0.0958 },
    bass: { by: 'synthbass', gain: 0.0822, bar: 'r.8.r.8.r.8.r.8.' },
    drums: { kick: 'x.......x.x.....', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.x.', gain: 2.48 },
    tone: 7500,
    level: 1.3,
    form: [...FORM, FORM[1]!, FORM[3]!, FORM[4]!, FORM[8]!],
  },
  {
    id: 'refactoring',
    name: '리팩터링',
    mood: 'focus',
    about: '조금씩, 깔끔하게. 낮은 베이스가 끌고 가요.',
    by: 'cto',
    bpm: 92,
    beats: 4,
    swing: 0.22,
    scale: { from: 'D5', steps: DORIAN },
    parts: {
      A: {
        chords: ['Dm7', 'G7', 'Dm7', 'G7', 'Dm7', 'G7', 'Fmaj7', 'Em7'],
        tune: `. . 4 . 2 . 4 -   . . . . 3 . 1 .   . . 4 . 6 . 4 -   . . . . . . . .
               . . 4 . 2 . 4 -   . . 5 . 3 . 1 .   2 - - . 4 - - .   1 - - - . . . .`,
      },
      B: {
        chords: ['Bbmaj7', 'Am7', 'Gm7', 'Dm7', 'Bbmaj7', 'Am7', 'Gm7', 'A7'],
        tune: `5 - - 4 - - 2 -   4 - - - . . . .   3 - - 2 - - 1 -   2 - - - . . . .
               5 - - 7 - - 8 -   7 - 6 - 4 - - -   5 . 4 . 3 . 2 .   1 - - - - - . .`,
      },
    },
    comp: { by: 'epiano', gain: 0.119, bar: '....x-....x-..x-' },
    tune: { by: 'nylon', gain: 0.275 },
    bass: { by: 'bass', gain: 0.111, bar: 'r--r..8-..5-r.5.' },
    drums: { kick: 'x..x......x..x..', snare: '....x..x.x..x...', hat: 'x.xxx.x.x.xxx.x.', gain: 1.59 },
    tone: 3600,
    level: 1.35,
    form: [...FORM, FORM[8]!],
  },
]
export const songById: Record<string, Song> = Object.fromEntries(songs.map((s) => [s.id, s]))

const QUALITY: Record<string, number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '7': [0, 4, 7, 10],
  m7: [0, 3, 7, 10],
  maj7: [0, 4, 7, 11],
  m9: [0, 3, 7, 10, 14],
  maj9: [0, 4, 7, 11, 14],
  sus: [0, 5, 7],
  dim: [0, 3, 6],
  m7b5: [0, 3, 6, 10],
}
/** A chord by name: its root (0 ~ 11) and its notes, voiced close together around middle C. */
export function chordNotes(name: string): { root: number; notes: number[] } {
  const m = /^([A-G][#b]?)(.*)$/.exec(name)
  const quality = m && QUALITY[m[2]!]
  if (!m || !quality) throw new Error(`bad chord ${name}`)
  const root = midi(`${m[1]}4`) % 12
  const low = 53
  return { root, notes: quality.map((i) => low + ((root + i - low + 120) % 12)).sort((a, b) => a - b) }
}

export const stepsPerBar = (s: Score) => s.beats * 4
/** Seconds of a sixteenth note. */
export const songStepSeconds = (s: Score) => 60 / s.bpm / 4
export const songSteps = (s: Score) => s.form.reduce((n, f) => n + s.parts[f.part].chords.length, 0) * stepsPerBar(s)
export const songSeconds = (s: Score) => songSteps(s) * songStepSeconds(s)

export interface SongNote {
  by: Instrument | 'kick' | 'snare' | 'hat' | 'taiko' | 'crash'
  note?: number
  steps: number
  gain: number
  /** Which part of the mix it belongs to. */
  part: 'tune' | 'bass' | 'drums' | 'comp'
}

const tokens = (tune: string) => tune.split(/\s+/).filter(Boolean)

/** The tune of a section as notes: strong beats land on the chord, and every return is a little different. */
function tuneOf(song: Score, at: number): Map<number, { note: number; steps: number }> {
  const section = song.form[at]!
  const part = song.parts[section.part]
  const { from, steps } = song.scale
  const pitch = (degree: number) =>
    midi(from) +
    12 * Math.floor(degree / steps.length) +
    steps[((degree % steps.length) + steps.length) % steps.length]!
  const rnd = new Rand(hashSeed(`${song.id}:${at}`))
  const again = song.form.slice(0, at).some((f) => f.part === section.part && f.tune !== false)
  const list = tokens(part.tune)
  const perBar = song.beats * 2
  const out = new Map<number, { note: number; steps: number }>()
  list.forEach((t, i) => {
    if (t === '.' || t === '-') return
    let length = 1
    while (list[i + length] === '-') length++
    const strong = i % 4 === 0 || length >= 3
    const degree = Number(t) + (again && !strong && rnd.next() < 0.3 ? rnd.pick([-1, 1]) : 0)
    let note = pitch(degree)
    if (strong) {
      // A long or accented note that rubs against the chord moves to the nearest note of it.
      const inChord = chordNotes(part.chords[Math.floor(i / perBar)]!).notes.map((n) => n % 12)
      for (let d = 0; d < 7; d++) {
        const near = [note - d, note + d].find((n) => inChord.includes(((n % 12) + 12) % 12))
        if (near !== undefined) {
          note = near
          break
        }
      }
    }
    out.set(i * 2, { note, steps: length * 2 })
  })
  return out
}
const tuneCache = new Map<string, ReturnType<typeof tuneOf>>()

const held = (bar: string, i: number) => {
  let n = 1
  while (bar[i + n] === '-') n++
  return n
}

/** The step a looping piece is at after `step` steps from the start (others just end). */
export function loopedStep(s: Score, step: number): number {
  const all = songSteps(s)
  if (s.loopFrom === undefined || step < all) return step
  const from = s.form.slice(0, s.loopFrom).reduce((n, f) => n + s.parts[f.part].chords.length, 0) * stepsPerBar(s)
  return from + ((step - from) % (all - from))
}

/** Everything that starts at `step` of the song (a sixteenth from its beginning); nothing after the end. */
export function songEvents(song: Score, step: number): SongNote[] {
  const perBar = stepsPerBar(song)
  let at = 0
  let inSection = step
  while (song.form[at]) {
    const length = song.parts[song.form[at]!.part].chords.length * perBar
    if (inSection < length) break
    inSection -= length
    at++
  }
  const section = song.form[at]
  if (!section || step < 0) return []
  const chords = song.parts[section.part].chords
  const bar = Math.floor(inSection / perBar)
  const i = inSection % perBar
  const { root, notes } = chordNotes(chords[bar]!)
  const last = song.loopFrom === undefined && at === song.form.length - 1 && bar === chords.length - 1
  const out: SongNote[] = []

  if (last) {
    // The end: the home chord, left to ring.
    if (i === 0) for (const n of chordNotes(song.parts.A.chords[0]!).notes) out.push(ring(song, n, perBar))
    return out
  }
  if (song.pad && i === 0)
    for (const n of notes) out.push({ by: 'pad', note: n, steps: perBar, gain: song.pad, part: 'comp' })
  const layers: NonNullable<Score['drive']> = [song.comp, ...(section.drive ? (song.drive ?? []) : [])]
  for (const layer of layers) {
    const c = layer.bar[i]!
    const steps = held(layer.bar, i)
    const up = 12 * (layer.up ?? 0)
    if (c === 'x')
      for (const n of notes) out.push({ by: layer.by, note: n + up, steps, gain: layer.gain, part: 'comp' })
    else if (/\d/.test(c)) {
      const n = Number(c) < notes.length ? notes[Number(c)]! : notes[0]! + 12
      out.push({ by: layer.by, note: n + up, steps, gain: layer.gain, part: 'comp' })
    }
  }
  if (section.bass) {
    const b = song.bass.bar[i]!
    if ('r58'.includes(b)) {
      let low = 24 + root
      while (low < 33) low += 12
      const note =
        b === '5' ? low + (notes.some((n) => n % 12 === (root + 6) % 12) ? 6 : 7) : b === '8' ? low + 12 : low
      out.push({ by: song.bass.by, note, steps: held(song.bass.bar, i), gain: song.bass.gain, part: 'bass' })
    }
  }
  if (section.tune !== false) {
    const key = `${song.id}:${at}`
    let tune = tuneCache.get(key)
    if (!tune) tuneCache.set(key, (tune = tuneOf(song, at)))
    const n = tune.get(inSection)
    if (n) out.push({ by: song.tune.by, note: n.note, steps: n.steps, gain: song.tune.gain, part: 'tune' })
    if (n && section.high)
      out.push({ by: 'strings', note: n.note + 12, steps: n.steps, gain: song.tune.gain * 0.5, part: 'tune' })
  }
  const d = song.drums
  if (d && section.drums) {
    // The last bar of a part rolls into the next one.
    const fill = bar === chords.length - 1 && i >= perBar - 4
    if (d.war && i === 0 && bar % 4 === 0) out.push({ by: 'crash', steps: 8, gain: 0.07 * d.gain, part: 'drums' })
    if (d.kick[i] === 'x') out.push({ by: d.war ? 'taiko' : 'kick', steps: 1, gain: 0.19 * d.gain, part: 'drums' })
    if (d.snare?.[i] === 'x' || (fill && i % 2 === 0))
      out.push({ by: 'snare', steps: 1, gain: 0.11 * d.gain, part: 'drums' })
    if (d.hat?.[i] === 'x')
      out.push({ by: 'hat', steps: 1, gain: (i % 4 === 0 ? 0.05 : 0.034) * d.gain, part: 'drums' })
  }
  return out
}
const ring = (song: Score, note: number, steps: number): SongNote => ({
  by: song.comp.by,
  note,
  steps,
  gain: song.comp.gain,
  part: 'comp',
})

const hz = (m: number) => 440 * 2 ** ((m - 69) / 12)

/** A note that is held at its level for its whole length (bows, breath, organs), unlike `tone`, which dies away. */
function hold(
  s: Synth,
  o: { freq: number; dur: number; gain: number; type?: OscillatorType; attack: number; release?: number },
) {
  const end = s.t + Math.max(o.dur, o.attack + 0.02)
  const osc = s.ctx.createOscillator()
  const g = s.ctx.createGain()
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(o.freq, s.t)
  g.gain.setValueAtTime(0.0001, s.t)
  g.gain.linearRampToValueAtTime(o.gain, s.t + o.attack)
  g.gain.setTargetAtTime(o.gain * 0.75, s.t + o.attack, 0.3)
  g.gain.setTargetAtTime(0.0001, end, (o.release ?? 0.12) / 3)
  osc.connect(g).connect(s.out)
  osc.start(s.t)
  osc.stop(end + (o.release ?? 0.12) * 2)
}

/** One note on its instrument. Decaying ones (keys, strings, bells) ring by themselves; the others are held. */
export function playNote(s: Synth, e: SongNote, stepSec: number) {
  const dur = e.steps * stepSec
  const g = e.gain
  if (e.by === 'kick') {
    tone(s, { freq: 130, to: 44, dur: 0.24, gain: g, attack: 0.002 })
    return
  }
  if (e.by === 'taiko') {
    tone(s, { freq: 92, to: 48, dur: 0.55, gain: g * 1.25, attack: 0.003 })
    tone(s, { freq: 184, to: 90, dur: 0.16, gain: g * 0.5, type: 'triangle', attack: 0.002 })
    return noise(s, { dur: 0.09, gain: g * 0.55, filter: 'lowpass', freq: 900 })
  }
  if (e.by === 'crash') return noise(s, { dur: 1.6, gain: g, filter: 'highpass', freq: 4200 })
  if (e.by === 'snare') {
    noise(s, { dur: 0.13, gain: g, filter: 'bandpass', freq: 1900, q: 0.7 })
    tone(s, { freq: 210, to: 150, dur: 0.08, gain: g * 0.6, attack: 0.002 })
    return
  }
  if (e.by === 'hat') return noise(s, { dur: 0.04, gain: g, filter: 'highpass', freq: 7200 })
  const f = hz(e.note!)
  const partials = (list: [number, number, number][], type: OscillatorType = 'sine', attack = 0.005) => {
    for (const [ratio, level, seconds] of list)
      if (f * ratio < 9000) tone(s, { freq: f * ratio, dur: seconds, gain: g * level, type, attack })
  }
  switch (e.by) {
    case 'epiano':
      return partials([
        [1, 1, Math.max(0.5, dur * 1.1)],
        [2, 0.22, Math.max(0.35, dur * 0.6)],
        [7, 0.06, 0.09],
      ])
    case 'piano':
      return partials([
        [1, 1, Math.max(1.1, dur * 1.3)],
        [2.001, 0.42, 0.8],
        [3.003, 0.18, 0.45],
        [4.01, 0.09, 0.28],
      ])
    case 'nylon':
      return partials([
        [1, 1, Math.min(0.9, dur + 0.25)],
        [2, 0.4, 0.32],
        [3, 0.22, 0.16],
      ])
    case 'bell':
      return partials([
        [1, 1, 1.7],
        [2.76, 0.3, 0.8],
        [5.4, 0.12, 0.3],
      ])
    case 'vibes':
      return partials([
        [1, 1, Math.max(0.9, dur)],
        [4, 0.16, 0.3],
      ])
    case 'flute':
      hold(s, { freq: f, dur: dur * 0.96 + 0.06, gain: g, type: 'triangle', attack: 0.05 })
      return hold(s, { freq: f * 2, dur: dur * 0.8, gain: g * 0.12, attack: 0.08 })
    case 'saw':
      hold(s, { freq: f * 1.003, dur: dur * 0.95 + 0.08, gain: g, type: 'sawtooth', attack: 0.015 })
      return hold(s, { freq: f * 0.997, dur: dur * 0.95 + 0.08, gain: g, type: 'sawtooth', attack: 0.015 })
    case 'strings':
      // Three players a hair apart.
      for (const off of [0.996, 1, 1.005])
        hold(s, { freq: f * off, dur: dur + 0.15, gain: g * 0.5, type: 'sawtooth', attack: Math.min(0.09, dur * 0.3) })
      return
    case 'staccato':
      for (const off of [0.997, 1.004])
        tone(s, { freq: f * off, dur: 0.17, gain: g * 0.7, type: 'sawtooth', attack: 0.008 })
      return
    case 'brass':
      hold(s, { freq: f, dur: dur + 0.1, gain: g * 0.75, type: 'sawtooth', attack: 0.035 })
      hold(s, { freq: f * 1.004, dur: dur + 0.1, gain: g * 0.45, type: 'sawtooth', attack: 0.05 })
      return hold(s, { freq: f / 2, dur, gain: g * 0.5, type: 'triangle', attack: 0.03 })
    case 'choir':
      for (const [ratio, level] of [
        [0.997, 1],
        [1.004, 1],
        [2.002, 0.35],
        [3, 0.12],
      ] as const)
        hold(s, {
          freq: f * ratio,
          dur,
          gain: g * level,
          type: 'triangle',
          attack: Math.min(0.4, dur * 0.25),
          release: 0.4,
        })
      return
    case 'square':
      return hold(s, { freq: f, dur: dur * 0.85, gain: g, type: 'square', attack: 0.006 })
    case 'pad':
      hold(s, { freq: f * 1.002, dur, gain: g, type: 'triangle', attack: Math.min(0.6, dur * 0.3), release: 0.5 })
      return hold(s, {
        freq: f * 0.998,
        dur,
        gain: g,
        type: 'triangle',
        attack: Math.min(0.7, dur * 0.35),
        release: 0.5,
      })
    case 'synthbass':
      hold(s, { freq: f, dur: dur * 0.9, gain: g, type: 'sawtooth', attack: 0.006 })
      return hold(s, { freq: f, dur: dur * 0.9, gain: g * 0.9, attack: 0.006 })
    case 'bass':
      hold(s, { freq: f, dur: dur * 0.95 + 0.05, gain: g, attack: 0.012 })
      return hold(s, { freq: f * 2, dur: dur * 0.6, gain: g * 0.22, type: 'triangle', attack: 0.012 })
  }
}

/** Where a song plays: a warm filter, and an echo half a beat and a quarter later that gives it a room. */
export function songChain(ctx: BaseAudioContext, song: Score, out: AudioNode): { input: GainNode; stop(): void } {
  const input = ctx.createGain()
  // Loud and soft moments come closer together, so a quiet part can still be heard over the room.
  const press = ctx.createDynamicsCompressor()
  press.threshold.value = -20
  press.ratio.value = 3.5
  press.attack.value = 0.008
  press.release.value = 0.2
  const level = ctx.createGain()
  level.gain.value = song.level ?? 1
  press.connect(level).connect(out)
  const warm = ctx.createBiquadFilter()
  warm.type = 'lowpass'
  warm.frequency.value = song.tone
  warm.Q.value = 0.4
  input.connect(warm).connect(press)
  const echo = ctx.createDelay(1)
  echo.delayTime.value = Math.min(0.9, songStepSeconds(song) * 3)
  const back = ctx.createGain()
  back.gain.value = 0.28
  const wet = ctx.createGain()
  wet.gain.value = 0.2
  warm.connect(echo)
  echo.connect(back).connect(echo)
  echo.connect(wet).connect(press)
  const source = song.texture ? texture(ctx, song.texture, press) : null
  return {
    input,
    stop() {
      source?.stop()
      for (const n of [input, warm, echo, back, wet, press, level]) n.disconnect()
    },
  }
}

/** Rain, a record's crackle or the wind: a few seconds of shaped noise, looped quietly under the song. */
function texture(ctx: BaseAudioContext, t: NonNullable<Score['texture']>, out: AudioNode): AudioBufferSourceNode {
  const seconds = 4
  const rate = ctx.sampleRate
  const buffer = ctx.createBuffer(1, Math.floor(seconds * rate), rate)
  const data = buffer.getChannelData(0)
  const rnd = new Rand(hashSeed(t.kind))
  let low = 0
  for (let i = 0; i < data.length; i++) {
    const white = rnd.next() * 2 - 1
    if (t.kind === 'rain') {
      low += (white - low) * 0.35
      data[i] = low * 0.05
    } else if (t.kind === 'wind') {
      low += (white - low) * 0.02
      // A swell that comes back to where it began, so the loop has no seam.
      data[i] = low * 0.16 * (0.6 + 0.4 * Math.sin((2 * Math.PI * i) / data.length))
    } else data[i] = white * 0.0025
  }
  // Drops on the glass, dust on the record.
  const specks = t.kind === 'rain' ? 130 : t.kind === 'vinyl' ? 26 : 0
  for (let k = 0; k < specks; k++) {
    const at = rnd.int(0, data.length - 400)
    const loud = (t.kind === 'rain' ? 0.05 : 0.035) * (0.3 + rnd.next())
    const fade = t.kind === 'rain' ? 90 : 14
    for (let i = 0; i < 400; i++) data[at + i]! += loud * Math.exp(-i / fade) * (rnd.next() * 2 - 1)
  }
  const src = ctx.createBufferSource()
  src.buffer = buffer
  src.loop = true
  const g = ctx.createGain()
  g.gain.value = t.gain
  src.connect(g).connect(out)
  src.start()
  return src
}
