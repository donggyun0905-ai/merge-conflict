import { playBlip, voiceOf, voiced } from '../audio/voice'
import { audioOut, soundSettings } from './sound'

/**
 * People talking: a note per letter or two while a line types out, or (with 읽어 주기 on) the
 * browser reading the line out loud instead.
 */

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
export function voiceLine(who: string, text: string) {
  if (readLine(who, text)) return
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

/** Stop reading (the scene or visit closed). */
export function stopReading() {
  if (canRead()) speechSynthesis.cancel()
}
