import { reactive } from 'vue'
import { missionById } from '../missions'
import { on } from './events'
import { store } from './store'
import { currentMission } from './work'

/**
 * 플레이 기록 (G-10a): for each step at work, the real time spent on it (only while the page is
 * visible), hints asked, `stuck` explanations shown and tries that did not move the step. Kept in
 * this browser only (next to the save, never sent to a server); exported from the pause menu as a
 * JSON file. `tools/playtest/report.mjs` reads several of those files and lists the slowest steps.
 */

export const PLAYTEST_KEY = 'merge-conflict:playtest'
/** Steps kept at most (oldest dropped first). */
export const PLAYTEST_MAX = 2000

export interface StepLog {
  mission: string
  step: string
  /** The step's place in the mission as handed out (a variant can have more steps). */
  index: number
  label: string
  /** The game day it was started on. */
  day: number
  /** Real time spent on it, in milliseconds. */
  ms: number
  hints: number
  stuck: number
  fails: number
  done: boolean
}

export interface PlaytestFile {
  format: 'merge-conflict-playtest'
  version: 1
  exportedAt: string
  /** Where the save was when it was exported (no name, nothing that says who played). */
  game: { day: number; rank: string }
  steps: StepLog[]
}

function load(): StepLog[] {
  try {
    const got = JSON.parse(localStorage.getItem(PLAYTEST_KEY) ?? 'null') as StepLog[] | null
    return Array.isArray(got) ? got : []
  } catch {
    return []
  }
}

export const playLog = reactive({
  steps: load(),
  /** The step being timed (an index into `steps`), and since when (null while the page is hidden). */
  open: null as number | null,
  since: null as number | null,
})

/** Without a key or the mouse for this long the player has walked away: the time after it does not count. */
export const IDLE_MS = 5 * 60_000
/** The last key or mouse move (null: none seen yet, nothing is taken off). */
let touched: number | null = null

let now = () => Date.now()
/** For tests: a clock to use instead of the real one. */
export function useClock(clock: () => number) {
  now = clock
}

function keep() {
  if (playLog.steps.length > PLAYTEST_MAX) {
    const drop = playLog.steps.length - PLAYTEST_MAX
    playLog.steps.splice(0, drop)
    if (playLog.open !== null) playLog.open = playLog.open >= drop ? playLog.open - drop : null
  }
  try {
    localStorage.setItem(PLAYTEST_KEY, JSON.stringify(playLog.steps))
  } catch {
    // Storage full: the log is a nicety, the game goes on.
  }
}

/** Add the time since the last look to the open step. */
function settle() {
  const at = playLog.open
  if (at === null || playLog.since === null) return
  const t = now()
  const until = touched === null ? t : Math.min(t, Math.max(touched, playLog.since) + IDLE_MS)
  playLog.steps[at]!.ms += Math.max(0, until - playLog.since)
  playLog.since = t
}

/** Stop timing the open step (marking it done or not). */
function close(done: boolean) {
  settle()
  if (playLog.open !== null && done) playLog.steps[playLog.open]!.done = true
  playLog.open = null
  playLog.since = null
  keep()
}

/** Start timing the first step of the current mission that is not done yet. */
function openNext() {
  const def = currentMission.value
  if (!def || store.work.completed) return
  const index = def.steps.findIndex((_, i) => !store.work.done[i])
  if (index < 0) return
  const step = def.steps[index]!
  // The same step met again (a reload, a variant): go on with its record.
  let at = playLog.steps.findIndex((s) => s.mission === def.id && s.step === step.id && !s.done)
  if (at < 0)
    at =
      playLog.steps.push({
        mission: def.id,
        step: step.id,
        index,
        label: step.label,
        day: store.career.day,
        ms: 0,
        hints: 0,
        stuck: 0,
        fails: 0,
        done: false,
      }) - 1
  playLog.open = at
  playLog.since = typeof document !== 'undefined' && document.hidden ? null : now()
  keep()
}

/** Count something on the open step of `missionId`. */
function bump(missionId: string, field: 'hints' | 'stuck' | 'fails') {
  // Work opened from a save loaded after the rules were installed: start timing it now.
  if (playLog.open === null) openNext()
  const at = playLog.open
  if (at === null || playLog.steps[at]!.mission !== missionId) return
  playLog.steps[at]![field] += 1
  keep()
}

/** A save was loaded (or work is open and nothing is timed): start timing where it stands. */
export function resumePlaytest() {
  if (playLog.open === null) openNext()
}

/** A key or the mouse: whoever plays is here. */
export function touch() {
  // Settled first, so a long absence is cut off before the clock runs on.
  if (touched !== null && now() - touched > IDLE_MS) settle()
  touched = now()
}

/** The page was hidden or shown again: time away does not count. */
export function setVisible(visible: boolean) {
  if (visible) {
    if (playLog.open !== null && playLog.since === null) playLog.since = now()
  } else {
    settle()
    playLog.since = null
    keep()
  }
}

/** The file the pause menu offers (also what the tests and the report read). */
export function playtestFile(): PlaytestFile {
  settle()
  return {
    format: 'merge-conflict-playtest',
    version: 1,
    exportedAt: new Date(now()).toISOString(),
    game: { day: store.career.day, rank: store.career.rank },
    steps: playLog.steps.map((s) => ({ ...s })),
  }
}

/** Throw the log away (the pause menu's 지우기). */
export function clearPlaytest() {
  playLog.steps = []
  playLog.open = null
  playLog.since = null
  keep()
  openNext()
}

export function installPlaytestRules() {
  on('mission.assigned', () => {
    close(false)
    openNext()
  })
  on('mission.step', ({ missionId, stepId }) => {
    const at = playLog.open
    if (at !== null && playLog.steps[at]!.mission === missionId && playLog.steps[at]!.step === stepId) close(true)
    else {
      // Done out of order (or not timed): mark that step's record if there is one.
      const i = playLog.steps.findIndex((s) => s.mission === missionId && s.step === stepId && !s.done)
      if (i >= 0) playLog.steps[i]!.done = true
      close(false)
    }
    openNext()
  })
  on('mission.completed', ({ missionId }) => {
    if (missionById[missionId] && playLog.open !== null && playLog.steps[playLog.open]!.mission === missionId)
      close(false)
  })
  on('mission.tried', ({ missionId }) => bump(missionId, 'fails'))
  on('mission.hinted', ({ missionId }) => bump(missionId, 'hints'))
  on('mission.stuck', ({ missionId }) => bump(missionId, 'stuck'))
  if (typeof document !== 'undefined')
    for (const e of ['keydown', 'pointerdown', 'pointermove', 'wheel'])
      document.addEventListener(e, touch, { capture: true, passive: true })
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => setVisible(!document.hidden))
}
