import { reactive } from 'vue'
import type { Mood } from '../data/looks'
import type { StaffId } from '../data/staff'
import { blackVoice, cast } from '../data/blackCast'
import type { PlayId } from './music'
import { artUrl, backdropArt } from './sceneArt'

/**
 * Scenes: short staged moments (called to the 실장's office, praise at the desk, a promotion…).
 * A scene is data: steps played in order. This file plays them; SceneStage.vue draws `stage`.
 *
 * Steps that wait for the player (`say`, `choose`) stop the scene until `advance` / `choose`.
 * Steps that take time (walking, a place change, an effect, `wait`) are timed through `delay`,
 * which is instant when skipping, in tests, and for walks and shakes with reduced motion.
 */

/** Who can be on stage: the player, the bosses, and coworkers. */
export type ActorId = 'player' | StaffId
/** Where the stage is. */
export type Place =
  'desk' | 'hallway' | 'bossRoom' | 'meetingRoom' | 'pantry' | 'rooftop' | 'street' | 'restaurant' | 'cafe'
export const places: Place[] = [
  'desk',
  'hallway',
  'bossRoom',
  'meetingRoom',
  'pantry',
  'rooftop',
  'street',
  'restaurant',
  'cafe',
]
/** Where someone stands: off stage, or one of three spots. */
export type Spot = 'offLeft' | 'left' | 'center' | 'right' | 'offRight'
export type Side = 'left' | 'right'
/** What someone does with their body. */
export type Gesture = 'none' | 'slam' | 'crossArms' | 'point' | 'bow' | 'wave'

export interface SceneChoice {
  /** Recorded in the result so the game can react (호감도, quiz…). */
  id: string
  label: string
  then: SceneStep[]
}

export type SceneStep =
  | { place: Place }
  /**
   * A whole picture over the stage (src/assets/scenes/<art>.webp): 인연 100, group shots … The
   * people on stage are hidden under it until the next `place`. Without the picture the step is skipped.
   */
  | { art: string; caption?: string }
  | { enter: ActorId; at: Exclude<Spot, 'offLeft' | 'offRight'>; from?: Side; mood?: Mood }
  | { walk: ActorId; to: Exclude<Spot, 'offLeft' | 'offRight'> }
  | { exit: ActorId; to: Side }
  | { turn: ActorId; to: Side }
  | { mood: ActorId; is: Mood }
  | { gesture: ActorId; is: Gesture }
  /**
   * A line. `voice`: what the recorded actor says when the line has a changing part (a table
   * name …), without it; `direction`: a note for the actor (src/audio/voiceLines.ts).
   */
  | { say: ActorId; text: string; mood?: Mood; voice?: string; direction?: string }
  /** `seconds`: real ones to choose in; then `late` is taken for the player. */
  | { choose: SceneChoice[]; seconds?: number; late?: SceneChoice }
  /** Code held up for everyone to read, until the next one ('' takes it down). */
  | { board: string; title?: string; note?: string }
  | { effect: 'shake' | 'flash' }
  | { sound: string }
  | { wait: number }

export interface SceneDef {
  id: string
  /** For the skip button and previews. */
  title: string
  /** Background music while it plays (else the music goes on as it was). */
  music?: PlayId
  steps: SceneStep[]
}

export interface ActorState {
  spot: Spot
  facing: Side
  mood: Mood
  gesture: Gesture
  walking: boolean
}

export interface SceneResult {
  id: string
  /** Ids of the choices taken, in order. */
  picked: string[]
  skipped: boolean
}

/** How long timed steps take (ms). */
export const TIMING = { walk: 900, place: 500, effect: 450, gestureHold: 650 }

const SEEN_KEY = 'merge-conflict:scenes-seen'

export const stage = reactive({
  scene: null as SceneDef | null,
  place: 'desk' as Place,
  actors: {} as Partial<Record<ActorId, ActorState>>,
  /** The picture over the stage (an `art` step), until the next place. */
  art: null as { id: string; url: string; caption?: string } | null,
  /** Played again from the album: nothing it does counts, and it can always be skipped. */
  replay: false,
  /**
   * The place is a picture: people do not walk (they appear and leave, with footsteps), and the
   * player is not drawn (scenes on pictures are seen through the player's eyes).
   */
  still: false,
  /** The line being said (waits for `advance`). */
  /** `voice`: the words of its recorded clip, if it may have one (not on the 블랙기업 path's rewritten lines). */
  line: null as { who: ActorId; text: string; voice?: string } | null,
  /** The code held up (a `board` step). */
  board: null as { code: string; title: string; note: string } | null,
  /** Choices on screen (wait for `choose`). */
  choices: null as SceneChoice[] | null,
  /** The seconds left to choose in, if the choice has a limit. */
  limit: null as { left: number; total: number } | null,
  /** The latest effect; `n` changes every time so the same effect can play twice. */
  effect: null as { kind: 'shake' | 'flash'; n: number } | null,
  /** Sounds asked for, newest last (the sound engine plays them; kept for tests). */
  sounds: [] as string[],
  /** The rest of the scene plays without waiting (choices still wait). */
  skipping: false,
  /** Whether this scene was seen before on this device (it can then be skipped). */
  canSkip: false,
})

type Delay = (ms: number) => Promise<void>
const realDelay: Delay = (ms) => new Promise((r) => setTimeout(r, ms))

export interface PlayOptions {
  /** How time passes (tests pass an instant one). */
  delay?: Delay
  /** Walks and shakes happen at once (the "reduce motion" setting). */
  reducedMotion?: boolean
  /** Seen again from the album: `effect` steps do nothing and it can be skipped from the start. */
  replay?: boolean
}

let waiting: ((choice?: number) => void) | null = null
let options: Required<PlayOptions> = { delay: realDelay, reducedMotion: false, replay: false }
let picked: string[] = []

function seenIds(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '[]') as unknown
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}
function markSeen(id: string) {
  const seen = seenIds()
  if (!seen.includes(id)) localStorage.setItem(SEEN_KEY, JSON.stringify([...seen, id]))
}
export const sceneSeen = (id: string) => seenIds().includes(id)

/** The motion preference of this device. */
export function prefersReducedMotion(): boolean {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
}

const pause = (ms: number) => (stage.skipping || ms <= 0 ? Promise.resolve() : options.delay(ms))

function actor(id: ActorId): ActorState {
  let a = stage.actors[id]
  if (!a) {
    a = { spot: 'offLeft', facing: 'right', mood: 'neutral', gesture: 'none', walking: false }
    stage.actors[id] = a
  }
  return a
}

const ORDER: Spot[] = ['offLeft', 'left', 'center', 'right', 'offRight']
/** Face the way of travel. */
const facingFor = (from: Spot, to: Spot): Side | null =>
  ORDER.indexOf(to) > ORDER.indexOf(from) ? 'right' : ORDER.indexOf(to) < ORDER.indexOf(from) ? 'left' : null

async function walk(id: ActorId, to: Spot) {
  const a = actor(id)
  const facing = facingFor(a.spot, to)
  if (facing) a.facing = facing
  a.spot = to
  if (stage.still) {
    if (id !== 'player' && !stage.skipping) stage.sounds.push('footsteps')
    return
  }
  if (options.reducedMotion) return
  a.walking = true
  await pause(TIMING.walk)
  a.walking = false
}

/** Wait for the player: `advance` for a line, `choose` for choices. */
const waitForPlayer = () => new Promise<number | undefined>((resolve) => (waiting = resolve))

/** What `waiting` hears when the time to choose is up. */
const LATE = -1
/** Real seconds fall while the choices are up (not while the page is hidden). */
function countDown(seconds: number): () => void {
  const limit = (stage.limit = { left: seconds, total: seconds })
  let last = Date.now()
  const timer = setInterval(() => {
    const now = Date.now()
    const before = Math.ceil(limit.left)
    if (typeof document === 'undefined' || !document.hidden) limit.left = Math.max(0, limit.left - (now - last) / 1000)
    last = now
    stage.limit = { ...limit }
    const after = Math.ceil(limit.left)
    if (after < before && after <= 5 && after > 0) stage.sounds.push('tick')
    if (limit.left > 0 || !waiting) return
    const w = waiting
    waiting = null
    w(LATE)
  }, 100)
  return () => {
    clearInterval(timer)
    stage.limit = null
  }
}

async function runStep(step: SceneStep, queue: SceneStep[]) {
  if ('place' in step) {
    stage.place = step.place
    // Whoever was standing in the old place is not in the new one.
    stage.actors = {}
    stage.art = null
    stage.still = !!backdropArt(step.place, cast.black)
    await pause(TIMING.place)
  } else if ('art' in step) {
    const url = artUrl(step.art)
    if (!url) return
    stage.art = { id: step.art, url, caption: step.caption }
    await pause(TIMING.place)
  } else if ('enter' in step) {
    const a = actor(step.enter)
    const from = step.from ?? (step.at === 'left' ? 'left' : 'right')
    a.spot = from === 'left' ? 'offLeft' : 'offRight'
    a.facing = from === 'left' ? 'right' : 'left'
    a.mood = step.mood ?? a.mood
    a.gesture = 'none'
    await walk(step.enter, step.at)
    // At a side spot, turn toward the middle of the stage.
    if (step.at !== 'center') a.facing = step.at === 'left' ? 'right' : 'left'
  } else if ('walk' in step) {
    await walk(step.walk, step.to)
  } else if ('exit' in step) {
    await walk(step.exit, step.to === 'left' ? 'offLeft' : 'offRight')
    delete stage.actors[step.exit]
  } else if ('turn' in step) {
    actor(step.turn).facing = step.to
  } else if ('say' in step) {
    // Before 'mood': a line can carry a mood too.
    if (step.mood) actor(step.say).mood = step.mood
    // On the 블랙기업 path people talk like the subsidiary's (the player stays the player).
    const rewritten = cast.black && step.say !== 'player'
    const text = rewritten ? blackVoice(step.say as StaffId, step.text, true) : step.text
    stage.line = { who: step.say, text, voice: rewritten ? undefined : (step.voice ?? step.text) }
    if (!stage.skipping) await waitForPlayer()
    stage.line = null
  } else if ('mood' in step) {
    actor(step.mood).mood = step.is
  } else if ('gesture' in step) {
    actor(step.gesture).gesture = step.is
    if (step.is !== 'none') await pause(TIMING.gestureHold)
  } else if ('choose' in step) {
    stage.choices = step.choose
    const stop = step.seconds && step.late && !options.replay ? countDown(step.seconds) : null
    const i = (await waitForPlayer()) ?? 0
    stop?.()
    const choice = (i === LATE ? step.late : step.choose[i]) ?? step.choose[0]!
    stage.choices = null
    picked.push(choice.id)
    queue.unshift(...choice.then)
  } else if ('board' in step) {
    stage.board = step.board ? { code: step.board, title: step.title ?? '', note: step.note ?? '' } : null
  } else if ('effect' in step) {
    if (options.replay) return
    stage.effect = { kind: step.effect, n: (stage.effect?.n ?? 0) + 1 }
    await pause(options.reducedMotion ? 0 : TIMING.effect)
  } else if ('sound' in step) {
    stage.sounds.push(step.sound)
  } else if ('wait' in step) {
    await pause(step.wait)
  }
}

let current: Promise<SceneResult> | null = null

/** Play a scene to its end. Only one plays at a time: a second call waits for the first. */
export async function playScene(def: SceneDef, opts: PlayOptions = {}): Promise<SceneResult> {
  while (current) await current
  current = (async () => {
    options = {
      delay: opts.delay ?? realDelay,
      reducedMotion: opts.reducedMotion ?? prefersReducedMotion(),
      replay: opts.replay ?? false,
    }
    picked = []
    Object.assign(stage, {
      scene: def,
      place: 'desk',
      actors: {},
      art: null,
      replay: options.replay,
      still: false,
      line: null,
      board: null,
      choices: null,
      limit: null,
      effect: null,
      sounds: [],
      skipping: false,
      canSkip: options.replay || sceneSeen(def.id),
    })
    const queue = [...def.steps]
    while (queue.length) await runStep(queue.shift()!, queue)
    const result: SceneResult = { id: def.id, picked: [...picked], skipped: stage.skipping }
    markSeen(def.id)
    stage.scene = null
    stage.actors = {}
    stage.art = null
    stage.board = null
    stage.replay = false
    stage.still = false
    stage.skipping = false
    return result
  })()
  try {
    return await current
  } finally {
    current = null
  }
}

/** Next line (a click, Enter or Space). */
export function advance() {
  if (!stage.line || !waiting) return
  const w = waiting
  waiting = null
  w()
}

/** Take a choice. */
export function choose(i: number) {
  if (!stage.choices || !waiting || !stage.choices[i]) return
  const w = waiting
  waiting = null
  w(i)
}

/** Play the rest without waiting for lines (only for a scene seen before). Choices still wait. */
export function skipScene() {
  if (!stage.scene || !stage.canSkip) return
  stage.skipping = true
  advance()
}
