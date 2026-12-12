/**
 * The key of a recorded line (성우 음성): who says it and a hash of what they say. The tool that
 * records (tools/voice, through src/audio/voiceLines.ts) and the game that plays (game/voice.ts)
 * both use this, so a changed line never plays an old clip.
 */

/** FNV-1a, 2 × 32 bits → 12 hex letters. The same in Node and the browser. */
export function textHash(text: string): string {
  let a = 0x811c9dc5
  let b = 0x01000193
  for (const ch of text.normalize('NFC')) {
    const c = ch.codePointAt(0)!
    a = Math.imul(a ^ c, 0x01000193) >>> 0
    b = Math.imul(b ^ c ^ (a >>> 7), 0x01000193 ^ 0x5bd1e995) >>> 0
  }
  return (a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0')).slice(0, 12)
}

export const clipKey = (who: string, spoken: string) => `${who}-${textHash(spoken.trim())}`
