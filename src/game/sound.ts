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
 * Settings belong to the device, not a save slot.
 */

const KEY = 'merge-conflict:sound'

export interface SoundSettings {
  /** 0 ~ 1 */
  master: number
  sfx: number
  muted: boolean
}

const DEFAULTS: SoundSettings = { master: 0.8, sfx: 0.7, muted: false }
const clamp01 = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback

export function loadSoundSettings(): SoundSettings {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<SoundSettings>
    return {
      master: clamp01(v.master, DEFAULTS.master),
      sfx: clamp01(v.sfx, DEFAULTS.sfx),
      muted: typeof v.muted === 'boolean' ? v.muted : DEFAULTS.muted,
    }
  } catch {
    return { ...DEFAULTS }
  }
}

export const soundSettings = reactive<SoundSettings>(loadSoundSettings())

/** The effects asked for, newest last (for tests and the debug panel). */
export const heard: SfxName[] = []

let ctx: AudioContext | null = null
let sfxBus: GainNode | null = null
const lastPlayed: Partial<Record<SfxName, number>> = {}
/** The same effect again within this many ms is dropped (fast typing, many events at once). */
const GAP: Partial<Record<SfxName, number>> = { key: 30 }
const DEFAULT_GAP = 80

const sfxLevel = () => (soundSettings.muted ? 0 : soundSettings.master * soundSettings.sfx)

function applyVolumes() {
  if (!ctx || !sfxBus) return
  sfxBus.gain.setTargetAtTime(sfxLevel(), ctx.currentTime, 0.02)
}

/** Start the audio context (call from a click or key press). Safe to call again. */
export function unlockAudio() {
  const Ctx = typeof AudioContext !== 'undefined' ? AudioContext : undefined
  if (!Ctx) return
  if (!ctx) {
    ctx = new Ctx()
    sfxBus = ctx.createGain()
    sfxBus.gain.value = sfxLevel()
    sfxBus.connect(ctx.destination)
  }
  if (ctx.state === 'suspended' && !(typeof document !== 'undefined' && document.hidden)) void ctx.resume()
}

/** Whether the audio context has started. */
export const audioReady = () => !!ctx

/** Play a sound effect by name. */
export function sfx(name: SfxName) {
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now()
  const last = lastPlayed[name]
  if (last !== undefined && now - last < (GAP[name] ?? DEFAULT_GAP)) return
  lastPlayed[name] = now
  heard.push(name)
  if (heard.length > 50) heard.shift()
  if (!ctx || !sfxBus || sfxLevel() === 0 || ctx.state !== 'running') return
  recipes[name]({ ctx, out: sfxBus, t: ctx.currentTime + 0.005 })
}

/** For tests: forget the context and what was played. */
export function resetSound() {
  void ctx?.close?.()
  ctx = null
  sfxBus = null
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
