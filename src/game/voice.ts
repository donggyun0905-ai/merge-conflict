import { playBlip, voiceOf, voiced } from '../audio/voice'
import { clipKey } from '../audio/voiceKey'
import voiceClips from '../data/voiceClips.json'
import type { SceneStep } from './scene'
import { audioOut, busNode, duckForTalk, soundSettings } from './sound'

/**
 * People talking. A line with a recorded voice (성우 음성, public/voice, made with tools/voice)
 * plays it. Others get a note per letter or two while the line types out, or (with 읽어 주기 on)
 * the browser reading the line out loud instead.
 */

// ── Recorded voices ──

/** What the 팀장 says when the voice volume is tried in the settings (it has a recorded clip). */
export const VOICE_SAMPLE = '이 정도 크기면 괜찮아요?'

/** Clip key → its length in ms (src/data/voiceClips.json, written by tools/voice). */
const clips: Record<string, number> = voiceClips

/** The recorded clip for these words in this person's voice, if there is one. */
export function clipOf(who: string, words: string | undefined): { key: string; ms: number } | null {
  if (!words) return null
  const key = clipKey(who, words)
  const ms = clips[key]
  return ms ? { key, ms } : null
}

/** Clips started, newest last (for tests). */
export const clipsPlayed: string[] = []

const buffers = new Map<string, Promise<AudioBuffer | null>>()
function load(ctx: AudioContext, key: string, ms: number): Promise<AudioBuffer | null> {
  let p = buffers.get(key)
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}voice/${key}.mp3?v=${ms}`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((b) => ctx.decodeAudioData(b))
      .catch(() => {
        buffers.delete(key)
        return null
      })
    buffers.set(key, p)
  }
  return p
}

/**
 * Fetch and decode every recorded line of a scene as it starts, so each voice begins with its line
 * instead of after a download. `rewritten`: the 블랙기업 path changes the lines (no clips there).
 */
export function preloadClips(steps: SceneStep[], rewritten = false) {
  const a = busNode('voice')
  if (!a || rewritten || !soundSettings.actorVoice) return
  const walk = (list: SceneStep[]) => {
    for (const s of list) {
      if ('say' in s) {
        const clip = clipOf(s.say, s.voice ?? s.text)
        if (clip) void load(a.ctx, clip.key, clip.ms)
      } else if ('choose' in s) for (const c of s.choose) walk(c.then)
    }
  }
  walk(steps)
}

let playing: AudioBufferSourceNode | null = null
/** Counts starts and stops, so a clip that finishes loading after its line moved on stays quiet. */
let turn = 0

/**
 * Play a line's recorded voice (the music dips under it). Returns its length in ms, or 0 when it
 * has none, or it would not be heard (sound off, 성우 음성 off, before the first click).
 */
export function playClip(who: string, words: string | undefined): number {
  stopClip()
  const clip = soundSettings.actorVoice && !soundSettings.muted ? clipOf(who, words) : null
  const a = clip ? audioOut('voice') : null
  if (!clip || !a) return 0
  clipsPlayed.push(clip.key)
  if (clipsPlayed.length > 100) clipsPlayed.shift()
  const mine = ++turn
  duckForTalk(true)
  void load(a.ctx, clip.key, clip.ms).then((buf) => {
    if (mine !== turn) return
    if (!buf) return duckForTalk(false)
    const src = a.ctx.createBufferSource()
    src.buffer = buf
    src.connect(a.out)
    src.onended = () => {
      if (playing !== src) return
      playing = null
      duckForTalk(false)
    }
    playing = src
    src.start()
  })
  return clip.ms
}

/** Stop the clip being played (the line moved on, the scene closed). */
export function stopClip() {
  turn++
  if (playing) {
    const src = playing
    playing = null
    try {
      src.stop()
    } catch {
      // Already stopped.
    }
  }
  duckForTalk(false)
}

// ── Notes and the browser's speech ──

/** Notes asked for, newest last (for tests). */
export const blips: { who: string; ch: string }[] = []

/** One letter of `who`'s line just appeared (`index` counts from 0). */
export function voiceLetter(who: string, ch: string, index: number) {
  if (soundSettings.readAloud && canRead()) return
  const v = voiceOf(who)
  if (!voiced(ch) || index % v.every !== 0) return
  blips.push({ who, ch })
  if (blips.length > 200) blips.shift()
  const a = audioOut('voice')
  if (a) playBlip({ ctx: a.ctx, out: a.out, t: a.ctx.currentTime + 0.003 }, v, ch)
}

/** A line shown all at once (a visit): a short burst of its first letters, then it reads on silently. */
export function voiceLine(who: string, text: string, words: string = text) {
  if (playClip(who, words) || readLine(who, text)) return
  const v = voiceOf(who)
  const letters = [...text].filter(voiced).slice(0, 10)
  const a = audioOut('voice')
  letters.forEach((ch, i) => {
    blips.push({ who, ch })
    if (a) playBlip({ ctx: a.ctx, out: a.out, t: a.ctx.currentTime + 0.01 + i * v.len * 1.6 }, v, ch)
  })
}

const canRead = () => typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined'

/** Read a line out loud when 읽어 주기 is on. Returns whether it did. */
export function readLine(who: string, text: string): boolean {
  if (!soundSettings.readAloud || !canRead() || soundSettings.muted) return false
  const v = voiceOf(who)
  speechSynthesis.cancel()
  const u = new SpeechSynthesisUtterance(text)
  u.lang = 'ko-KR'
  u.rate = v.rate
  u.pitch = v.pitch
  u.volume = Math.min(1, soundSettings.master * soundSettings.voice * 1.4)
  speechSynthesis.speak(u)
  return true
}

/** Stop reading and any recorded voice (the scene or visit closed). */
export function stopReading() {
  stopClip()
  if (canRead()) speechSynthesis.cancel()
}
