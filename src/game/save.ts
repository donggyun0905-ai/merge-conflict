import { reactive, watch } from 'vue'
import { resumePlaytest } from './playtest'
import { checkAchievements } from './achievements'
import { prepareMainDisk } from '../terminal/seed'
import { wipeDiskOnNextLoad } from '../terminal/fs'
import { mainDb } from '../sql/db'
import { mainDisk } from '../terminal/fs'
import { on } from './events'
import { workPrepared } from './work'
import { dailyPrepared } from './daily'
import { forgetMorning, loadMorningInfo, morningInfo, restoreMorning, takeMorning } from './morning'
import { initialProgress, store } from './store'
import type { Progress } from './store'
import { installRules } from './rules'
import { installCloudRules } from './cloud'
import { startDay } from './career'
import { SAVE_VERSION, migrate } from './saveMigrations'
import type { OldSave, SaveData } from './saveMigrations'
import {
  active,
  activeSlot,
  chooseSlot,
  deleteSlot,
  requestEnter,
  setPendingMode,
  setPendingName,
  takePendingMode,
  takePendingName,
} from './slots'
import { careerHire, dealUsual, holdUsual, onBlack, startBlack } from './black'
import type { SlotId } from './slots'
import { collect } from './gallery'
import { seedMastery } from './mastery'
import { seedBond } from './bond'
import { applyHeir, heirArg, takePendingHeir } from './heir'
import { installNotebook } from './notes'

/** The save of the slot in play (see slots.ts). */
const SAVE_KEY = active.save

export const saveInfo = reactive({
  resumed: false,
  savedAt: null as number | null,
})

function currentProgress(): Progress {
  const keys = Object.keys(initialProgress()) as (keyof Progress)[]
  return JSON.parse(JSON.stringify(Object.fromEntries(keys.map((k) => [k, store[k]])))) as Progress
}

function snapshot(diskId: string): SaveData {
  return { version: SAVE_VERSION, diskId, savedAt: Date.now(), progress: currentProgress() }
}

function load(diskId: string): SaveData | null {
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null') as OldSave | null
    // A save only belongs to the disk it was made on; anything else is stale.
    if (!raw || raw.diskId !== diskId) return null
    return migrate(raw)
  } catch {
    return null // corrupt save: start over
  }
}

function apply(data: SaveData) {
  Object.assign(store, { ...initialProgress(), ...data.progress })
  seedMastery()
  seedBond()
  if (store.home.at) store.view = 'home' // the evening goes on where it was left
  resumePlaytest()
}

let currentDiskId = ''
let entered = false
/** This load started a new game: its first morning is copied once the player enters. */
let freshDay = false

/** Write the pending autosave right away (before leaving the page). */
let flushSave = () => {}
let autosaveOn = true

let collectedMessages = 0

// ── 오늘 처음부터 (game/morning.ts) ──

const morningPlace = { name: active.morning, disk: mainDisk, db: mainDb }
/** The morning copy being taken (a restart waits for it). */
let taking: Promise<void> = Promise.resolve()
let restarting = false

/** Copy the slot as the morning of `day`, once the day's work is handed out and the PC is set up. */
function keepMorning(day: number) {
  taking = taking.then(async () => {
    // Every other morning rule runs first (they all answer `day.started` before this resolves).
    await Promise.resolve()
    await Promise.all([workPrepared(), dailyPrepared()])
    if (store.career.day !== day || restarting) return
    try {
      await takeMorning(morningPlace, day, snapshot(currentDiskId))
    } catch (e) {
      console.error('아침 저장 실패', e)
    }
  })
}

/** Whether today can be started over (there is a copy of this morning). */
export const canRestartDay = () => morningInfo.day === store.career.day

/**
 * 오늘 처음부터: put the save, the PC disk and the company database back as they were this
 * morning and reload into the game. Returns an error message instead if that cannot be done.
 */
export async function restartDay(): Promise<string | null> {
  if (restarting) return null
  await taking
  const day = store.career.day
  if (morningInfo.day !== day) return '오늘 아침 저장본이 없어요. 다음 출근부터 쓸 수 있어요.'
  restarting = true
  autosaveOn = false
  try {
    const save = (await restoreMorning(morningPlace, day)) as SaveData | null
    if (!save) throw new Error(`Day ${day} 아침 저장본이 없어요`)
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...save, savedAt: Date.now() }))
    reloadWithoutSaving()
    return null
  } catch (e) {
    console.error('오늘 처음부터 실패', e)
    restarting = false
    return '되돌리지 못했어요. 다시 눌러 보세요.'
  }
}

function startAutosave(diskId: string) {
  let timer: ReturnType<typeof setTimeout> | undefined
  const write = () => {
    clearTimeout(timer)
    timer = undefined
    if (!autosaveOn) return
    const data = snapshot(diskId)
    localStorage.setItem(SAVE_KEY, JSON.stringify(data))
    saveInfo.savedAt = data.savedAt
    // The gallery opens what this slot has seen; only messages new since the last save are read.
    const { messages } = data.progress
    if (messages.length < collectedMessages) collectedMessages = 0
    collect({ ...data.progress, messages: messages.slice(collectedMessages) })
    collectedMessages = messages.length
  }
  watch(
    () => JSON.stringify(currentProgress()),
    () => {
      clearTimeout(timer)
      timer = setTimeout(write, 300)
    },
  )
  flushSave = () => timer !== undefined && write()
  window.addEventListener('pagehide', flushSave)
  write()
}

/**
 * Reload without the current state being written over what was just put in storage.
 * `enter`: go straight into the game after the reload; otherwise the title screen shows.
 */
function reloadWithoutSaving(enter = true) {
  autosaveOn = false
  if (enter) requestEnter()
  location.reload()
}

/**
 * Resolves once the disk is ready and the game is restored or freshly started (in memory).
 * Nothing is saved until the player enters the game from the title screen (`enterGame`),
 * so an empty slot stays empty while the title screen is up.
 */
export const gameReady: Promise<void> = (async () => {
  installRules()
  installCloudRules()
  // A morning copy is only taken once the game is played (not behind the title screen, not in tests).
  on('day.started', ({ day }) => {
    if (entered) keepMorning(day)
  })
  const { diskId } = await prepareMainDisk()
  currentDiskId = diskId
  const data = load(diskId)
  if (data) {
    apply(data)
    saveInfo.resumed = true
    // Achievements already deserved in an older save, without a toast for each.
    checkAchievements(true)
    await loadMorningInfo(active.morning)
  } else {
    freshDay = true
    // Whatever copy is left belongs to the game this slot had before.
    await forgetMorning(active.morning)
    // A new game in 블랙기업 mode (chosen on the title screen before the reload): on the path before
    // the first morning, so the first work is already handed out the subsidiary's way.
    if (takePendingMode() === 'black') startBlack()
    // 2세 (game/heir.ts): the child's start, kept over the reload that wiped the slot.
    const heir = takePendingHeir()
    if (heir) applyHeir(heir)
    // 판마다 다른 문제: at the subsidiary startBlack has dealt already.
    if (!onBlack()) {
      dealUsual()
      holdUsual()
    }
    // 0일차 오리엔테이션 (data/campaign.ts): a new game starts the day before Day 1 (a 경력직 on Day 1).
    startDay(careerHire() ? 1 : 0)
    if (heir) store.discipline.queue.push({ type: 'cut', id: 'heir-first-day', arg: heirArg() })
  }
  // 개발 노트 보관함: every game's notes, kept apart from the slot (a new game keeps them).
  installNotebook()
  // The name typed on the title screen before the reload (a new game, or an older save without one).
  const name = takePendingName()
  if (name && !store.profile.name) store.profile.name = name
})()

/** Leave the title screen: the clock starts and the game is saved from now on. */
export async function enterGame() {
  await gameReady
  store.title = false
  if (entered) return
  entered = true
  startAutosave(currentDiskId)
  if (freshDay) keepMorning(store.career.day)
}

/** The save slot in play. */
export { activeSlot }

/** Save now and go back to the title screen (the game reloads behind it). */
export function backToTitle() {
  flushSave()
  reloadWithoutSaving(false)
}

/**
 * Erase the slot in play: its save, cloud code, morning copy, disk and database (the latter two on the reload).
 * The first day starts fresh after the reload, or the title screen shows with the slot empty.
 */
export function wipeThisSlot({ enter }: { enter: boolean }) {
  autosaveOn = false
  localStorage.removeItem(SAVE_KEY)
  localStorage.removeItem(active.cloud)
  wipeDiskOnNextLoad()
  void Promise.all([mainDb.wipe(), forgetMorning(active.morning)]).finally(() => reloadWithoutSaving(enter))
}

/** Throw away this slot's save, disk and database, then start a fresh first day in it. */
export function startNewGame() {
  wipeThisSlot({ enter: true })
}

/** Save this slot as it is, then reload into another slot (`enter`: skip the title screen). */
export function switchSlot(slot: SlotId, enter = true) {
  if (slot === activeSlot) return
  flushSave()
  chooseSlot(slot)
  reloadWithoutSaving(enter)
}

/**
 * Start over in any slot, as `name`. Returns false if another tab has that slot open
 * (nothing is reloaded; the player should close that tab first).
 */
export async function newGameIn(slot: SlotId, name: string, mode: 'black' | null = null): Promise<boolean> {
  if (slot === activeSlot) {
    setPendingName(name)
    setPendingMode(mode)
    startNewGame()
    return true
  }
  if (!(await deleteSlot(slot))) return false
  setPendingName(name)
  setPendingMode(mode)
  switchSlot(slot)
  return true
}

/** Play a saved slot. `name`: for an older save that has none yet. */
export async function continueIn(slot: SlotId, name?: string) {
  if (slot !== activeSlot) {
    if (name) setPendingName(name)
    switchSlot(slot)
    return
  }
  await gameReady
  if (name && !store.profile.name) store.profile.name = name
  await enterGame()
}

/** Erase a slot from the title screen. False if another tab has it open. */
export async function eraseSlot(slot: SlotId): Promise<boolean> {
  if (slot !== activeSlot) return deleteSlot(slot)
  wipeThisSlot({ enter: false })
  return true
}

/** The save game as it is now (uploaded to the cloud). */
export const currentSave = (): SaveData => snapshot(currentDiskId)

/** The save game as JSON text (for the dev panel). */
export function exportSave(): string {
  return JSON.stringify(snapshot(currentDiskId), null, 2)
}

/**
 * Load a save game from JSON text and reload. Returns an error message instead if it cannot be used.
 * The save is attached to this PC's disk; the files on the disk stay as they are.
 */
export function importSave(text: string): string | null {
  let raw: OldSave
  try {
    raw = JSON.parse(text)
  } catch {
    return 'JSON 형식이 아니에요.'
  }
  if (typeof raw?.version !== 'number' || !raw.progress) return '세이브 파일이 아니에요.'
  const data = migrate({ ...raw, diskId: currentDiskId })
  if (!data) return `읽을 수 없는 세이브 버전이에요 (v${raw.version}).`
  localStorage.setItem(SAVE_KEY, JSON.stringify(data))
  reloadWithoutSaving()
  return null
}
