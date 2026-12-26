import { reactive } from 'vue'
import { missionById } from '../missions'
import type { MissionDef } from '../missions'
import { HOME, practiceDisk } from '../terminal/fs'
import { practiceDb } from '../sql/db'
import { logCommand } from '../terminal/workspace'
import type { CommandRecord, PushRecord, PythonRun, Workspace } from '../terminal/workspace'
import { optionalWork } from './black'
import { stamp, store } from './store'
import { recordGalleryRun } from './gallery'
import { bossCommand, wonFlawless } from './boss'
import {
  beginRematch,
  endRematch,
  rematch,
  rematchFight,
  rematchHit,
  rematchScene,
  rematchWon,
  springRematch,
} from './rematch'

export interface PracticeResult {
  seconds: number
  commands: number
  stars: number
  newBest: boolean
  /** A rematch won without walking into a trap. */
  flawless: boolean
}

/** The 기록실's skill filter, shared so the portal can open it on the 기초 교육. */
export const TRAINING_FILTER = '기초 교육'
/** … and on the work this game does not hand out. */
export const UNDRAWN_FILTER = '안 나온 업무'
export const archiveView = reactive({ skill: '전체' })

/** One replay of a finished mission on the throwaway practice disk. */
export const practice = reactive({
  missionId: null as string | null,
  /** Changes on every start, so the terminal is recreated for a clean run. */
  runId: 0,
  status: 'idle' as 'idle' | 'loading' | 'running' | 'done',
  cwd: HOME,
  openFilePath: null as string | null,
  pushes: [] as PushRecord[],
  sqlHistory: [] as string[],
  commandLog: [] as CommandRecord[],
  pythonRuns: [] as PythonRun[],
  steps: [] as { id: string; label: string; done: boolean }[],
  startedAt: 0,
  commands: 0,
  /** Steps whose hint was shown. */
  hints: [] as string[],
  /** How many parts of the current step's hint are shown (missions/hintTiers.ts). */
  hintParts: 1,
  /** Opened the walkthrough during this run. */
  peeked: false,
  tab: 'terminal' as 'terminal' | 'editor' | 'sql',
  result: null as PracticeResult | null,
  /** Started from the gallery on the title screen (results go to the gallery, not the slot). */
  gallery: false,
})

/** The mission needs the DB client: an SQL mission, or one whose walkthrough runs SQL along the way. */
export const usesSql = (def: MissionDef) => def.tool === 'sql' || def.solution.some((s) => !!s.sql?.length)

export const practiceMission = (): MissionDef | null =>
  practice.missionId ? (missionById[practice.missionId] ?? null) : null

/** ★ finished · ★★ no hints and no walkthrough · ★★★ also within par time and commands. */
export function starsFor(def: MissionDef, seconds: number, commands: number, clean: boolean): number {
  if (!clean) return 1
  return seconds <= def.parSeconds && commands <= def.parCommands ? 3 : 2
}

let running: Promise<void> = Promise.resolve()

function checkPractice(): Promise<void> {
  running = running.then(async () => {
    const def = practiceMission()
    if (!def || practice.status !== 'running') return
    // The boss first: a step may pass on top of what the trap broke.
    if (rematch.boss && (await springRematch(practiceWorkspace)) && rematch.lost) {
      practice.status = 'done'
      return
    }
    for (const [i, step] of def.steps.entries()) {
      if (practice.steps[i].done) continue
      if (!(await step.check(practiceWorkspace))) break
      practice.steps[i].done = true
      rematchHit(practice.steps.map((s) => s.done))
    }
    if (practice.steps.every((s) => s.done)) finish(def)
  })
  return running
}

/** Step back from a rematch: lost, and the next one can start at once. */
export function giveUpRematch() {
  if (!rematch.boss || practice.status !== 'running') return
  rematch.lost = true
  rematchScene.kind = 'lose'
  practice.status = 'done'
}

function finish(def: MissionDef) {
  const flawless = !!rematch.boss && !rematch.traps.length
  rematchWon()
  const seconds = Math.round((Date.now() - practice.startedAt) / 1000)
  const clean = practice.hints.length === 0 && !practice.peeked
  const stars = starsFor(def, seconds, practice.commands, clean)
  // A run from the gallery keeps its result in the gallery; the slot's records stay as they were.
  if (practice.gallery) {
    const newBest = recordGalleryRun(def.id, stars, seconds, flawless)
    practice.result = { seconds, commands: practice.commands, stars, newBest, flawless }
    practice.status = 'done'
    return
  }
  if (flawless) wonFlawless(def.id)
  // A 경력직 slot's 기초 교육, and work a game does not hand out, are taken here: the first run is what puts it in the records.
  if (!store.records[def.id] && optionalWork(def.id))
    store.records[def.id] = {
      doneAt: `Day ${store.career.day} ${stamp()}`,
      runs: 0,
      stars: 0,
      bestSeconds: null,
      bestCommands: null,
    }
  const rec = store.records[def.id]
  let newBest = false
  if (rec) {
    newBest = rec.bestSeconds === null || seconds < rec.bestSeconds
    rec.runs += 1
    rec.stars = Math.max(rec.stars, stars)
    if (newBest) {
      rec.bestSeconds = seconds
      rec.bestCommands = practice.commands
    }
  }
  practice.result = { seconds, commands: practice.commands, stars, newBest, flawless }
  practice.status = 'done'
}

export const practiceWorkspace: Workspace = {
  disk: practiceDisk,
  db: practiceDb,
  get sqlHistory() {
    return practice.sqlHistory
  },
  get pythonRuns() {
    return practice.pythonRuns
  },
  practice: true,
  get cwd() {
    return practice.cwd
  },
  set cwd(value) {
    practice.cwd = value
  },
  get openFilePath() {
    return practice.openFilePath
  },
  set openFilePath(value) {
    practice.openFilePath = value
  },
  get pushes() {
    return practice.pushes
  },
  openFile(path) {
    practice.openFilePath = path
    practice.tab = 'editor'
  },
  afterChange: () => checkPractice(),
  get commandLog() {
    return practice.commandLog
  },
  onCommand(input, kind) {
    logCommand(practiceWorkspace, input, kind)
    if (practice.status === 'running') practice.commands += 1
  },
  boss: async (args, io) => bossCommand(rematchFight.value, rematch.traps, giveUpRematch, '바로', args, io),
}

/**
 * Wipe the practice disk, lay out the mission's starting files and start the clock.
 * `gallery`: a run from the title screen's gallery. `fight`: a boss's work as the fight (game/rematch.ts).
 */
export async function startPractice(missionId: string, { gallery = false, fight = false } = {}) {
  const def = missionById[missionId]
  if (!def) return
  endRematch()
  Object.assign(practice, {
    gallery,
    missionId,
    runId: practice.runId + 1,
    status: 'loading',
    cwd: HOME,
    openFilePath: null,
    pushes: [],
    sqlHistory: [],
    commandLog: [],
    pythonRuns: [],
    steps: def.steps.map(({ id, label }) => ({ id, label, done: false })),
    commands: 0,
    hints: [],
    peeked: false,
    tab: def.tool === 'sql' ? 'sql' : 'terminal',
    result: null,
  })
  practiceDisk.wipe()
  await practiceDb.wipe()
  await def.setup(practiceDisk)
  await def.setupDb?.(practiceDb)
  practice.startedAt = Date.now()
  practice.status = 'running'
  if (fight) beginRematch(missionId)
}

export function showHint(stepId: string) {
  // Asked again: the next part.
  if (practice.hints.at(-1) === stepId) practice.hintParts += 1
  else {
    practice.hints = [...practice.hints.filter((id) => id !== stepId), stepId]
    practice.hintParts = 1
  }
}

export function leavePractice() {
  endRematch()
  practice.status = 'idle'
  practice.missionId = null
  practice.gallery = false
}
