import { reactive, watch } from 'vue'
import { isSfx, recipes } from '../audio/recipes'
import type { SfxName } from '../audio/recipes'
import { on } from './events'
import { stage } from './scene'
import { store } from './store'

/**
 * The sound engine. Browsers only allow sound after the player clicks or presses a key, so the
 * audio context starts on the first one (the title screen's click). Until then, and with sound
 * off, effects are only noted in `heard`.
 *
 * Three buses (effects, music, voices) each have their own volume under the master volume.
 * Settings belong to the device, not a save slot.
 */

const KEY = 'merge-conflict:sound'

export type Bus = 'sfx' | 'music' | 'voice'

export interface SoundSettings {
  /** 0 ~ 1 */
  master: number
  sfx: number
  music: number
  voice: number
  muted: boolean
  /** Lines read out loud by the browser's speech (off by default: voices differ a lot between browsers). */
  readAloud: boolean
}

export const SOUND_DEFAULTS: SoundSettings = {
  master: 0.8,
  sfx: 0.7,
  music: 0.45,
  voice: 0.6,
  muted: false,
  readAloud: false,
}
const clamp01 = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback
const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback)

export function loadSoundSettings(): SoundSettings {
  const d = SOUND_DEFAULTS
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SoundSettings>
    return {
      master: clamp01(v.master, d.master),
      sfx: clamp01(v.sfx, d.sfx),
      music: clamp01(v.music, d.music),
      voice: clamp01(v.voice, d.voice),
      muted: bool(v.muted, d.muted),
      readAloud: bool(v.readAloud, d.readAloud),
    }
  } catch {
    return { ...d }
  }
}

export const soundSettings = reactive<SoundSettings>(loadSoundSettings())

/** The effects asked for, newest last (for tests and the debug panel). */
export const heard: SfxName[] = []

let ctx: AudioContext | null = null
const buses: Partial<Record<Bus, GainNode>> = {}
/** Music plays quieter while the game is paused. */
let musicDuck = 1
const lastPlayed: Partial<Record<SfxName, number>> = {}
/** The same effect again within this many ms is dropped (fast typing, many events at once). */
const GAP: Partial<Record<SfxName, number>> = { key: 30 }
const DEFAULT_GAP = 80

/** The volume a bus plays at now (0 when muted). */
export const busLevel = (bus: Bus) =>
  soundSettings.muted ? 0 : soundSettings.master * soundSettings[bus] * (bus === 'music' ? musicDuck : 1)

function applyVolumes() {
  if (!ctx) return
  for (const bus of ['sfx', 'music', 'voice'] as const)
    buses[bus]?.gain.setTargetAtTime(busLevel(bus), ctx.currentTime, 0.05)
}

/** Lower the music (paused) or bring it back. */
export function duckMusic(on: boolean) {
  musicDuck = on ? 0.35 : 1
  applyVolumes()
}

/** Start the audio context (call from a click or key press). Safe to call again. */
export function unlockAudio() {
  const Ctx = typeof AudioContext !== 'undefined' ? AudioContext : undefined
  if (!Ctx) return
  if (!ctx) {
    ctx = new Ctx()
    for (const bus of ['sfx', 'music', 'voice'] as const) {
      const g = ctx.createGain()
      g.gain.value = busLevel(bus)
      g.connect(ctx.destination)
      buses[bus] = g
    }
    for (const f of onUnlock) f()
  }
  if (ctx.state === 'suspended' && !(typeof document !== 'undefined' && document.hidden)) void ctx.resume()
}

const onUnlock: (() => void)[] = []
/** Run `f` once the audio context exists (music starts then). */
export function whenUnlocked(f: () => void) {
  onUnlock.push(f)
  if (ctx) f()
}

/** Whether the audio context has started. */
export const audioReady = () => !!ctx

/** Where to play on a bus right now, or null when nothing would be heard. */
export function audioOut(bus: Bus): { ctx: AudioContext; out: GainNode } | null {
  const out = buses[bus]
  if (!ctx || !out || ctx.state !== 'running' || busLevel(bus) === 0) return null
  return { ctx, out }
}

/** A bus and its context even while it is silent (music keeps its place in the loop when muted). */
export function busNode(bus: Bus): { ctx: AudioContext; out: GainNode } | null {
  const out = buses[bus]
  return ctx && out ? { ctx, out } : null
}

/** Play a sound effect by name. */
export function sfx(name: SfxName) {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const last = lastPlayed[name]
  if (last !== undefined && now - last < (GAP[name] ?? DEFAULT_GAP)) return
  lastPlayed[name] = now
  heard.push(name)
  if (heard.length > 50) heard.shift()
  const a = audioOut('sfx')
  if (a) recipes[name]({ ctx: a.ctx, out: a.out, t: a.ctx.currentTime + 0.005 })
}

/** For tests: forget the context and what was played. */
export function resetSound() {
  void ctx?.close?.()
  ctx = null
  for (const bus of ['sfx', 'music', 'voice'] as const) delete buses[bus]
  musicDuck = 1
  heard.length = 0
  for (const k of Object.keys(lastPlayed)) delete lastPlayed[k as SfxName]
}

let setUp = false
/** Wire the engine to the page and the game: unlock on first input, quiet in a background tab, effects on events. */
export function setupSound() {
  if (setUp) return
  setUp = true
  watch(
    soundSettings,
    (s) => {
      localStorage.setItem(KEY, JSON.stringify(s))
      applyVolumes()
    },
    { deep: true },
  )

  if (typeof window !== 'undefined') {
    const unlock = () => unlockAudio()
    window.addEventListener('pointerdown', unlock, true)
    window.addEventListener('keydown', unlock, true)
    document.addEventListener('visibilitychange', () => {
      if (!ctx) return
      if (document.hidden) void ctx.suspend()
      else void ctx.resume()
    })
  }

  on('mission.step', () => sfx('success'))
  on('mission.completed', () => sfx('missionDone'))
  on('incident.started', () => sfx('alarm'))
  on('incident.resolved', () => sfx('missionDone'))
  on('incident.failed', () => sfx('error'))
  on('money.changed', ({ amount }) => amount > 0 && sfx('money'))
  on('visit.started', () => sfx('door'))
  on('career.promoted', () => sfx('star'))
  on('achievement.unlocked', () => sfx('star'))
  on('review.finished', () => sfx('star'))

  // Someone writes to the player (not the player's own lines, not notes, not a save being loaded).
  watch(
    () => store.messages.length,
    (n, before) => {
      if (store.title || n <= before || n - before > 3) return
      const m = store.messages[n - 1]
      if (m && !m.mine && !m.system) sfx('message')
    },
  )
  // Sounds a scene asks for.
  watch(
    () => stage.sounds.length,
    (n, before) => {
      for (const name of stage.sounds.slice(n > before ? before : 0, n)) if (isSfx(name)) sfx(name)
    },
  )
}
