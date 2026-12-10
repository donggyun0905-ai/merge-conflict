/**
 * File permissions as `ls -l` · `stat` · `chmod` see them. The browser disk stores a mode per file;
 * files the game writes get its defaults (0o666 for files, 0o777 for folders), which read as the
 * usual 644 / 755 (umask 022). Only `chmod` stores anything else.
 */

const DEFAULT_FILE = 0o666
const DEFAULT_DIR = 0o777

/** The permission bits a file or folder shows (the defaults become 644 / 755). */
export function effectiveMode(mode: number, dir: boolean): number {
  const bits = mode & 0o777
  if (dir) return bits === DEFAULT_DIR ? 0o755 : bits
  return bits === DEFAULT_FILE ? 0o644 : bits
}

/** `-rwxr-xr-x` / `drwxr-xr-x`. */
export function modeString(mode: number, dir: boolean): string {
  const m = effectiveMode(mode, dir)
  const rwx = (b: number) => `${b & 4 ? 'r' : '-'}${b & 2 ? 'w' : '-'}${b & 1 ? 'x' : '-'}`
  return `${dir ? 'd' : '-'}${rwx(m >> 6)}${rwx((m >> 3) & 7)}${rwx(m & 7)}`
}

/** Can the owner (the player) run it? */
export const executable = (mode: number) => (effectiveMode(mode, false) & 0o100) !== 0

/**
 * The new bits for a chmod spec: octal (`755`), or symbolic (`+x`, `u+x`, `go-w`, `a=r`, `u+x,g-w`).
 * null when the spec does not parse.
 */
export function applyChmod(spec: string, mode: number, dir: boolean): number | null {
  let m = effectiveMode(mode, dir)
  if (/^[0-7]{1,4}$/.test(spec)) return parseInt(spec, 8) & 0o777
  for (const part of spec.split(',')) {
    const p = /^([ugoa]*)([+\-=])([rwx]*)$/.exec(part)
    if (!p) return null
    const who = p[1] || 'a'
    const what = (p[3]!.includes('r') ? 4 : 0) | (p[3]!.includes('w') ? 2 : 0) | (p[3]!.includes('x') ? 1 : 0)
    let mask = 0
    let bits = 0
    for (const [ch, shift] of [
      ['u', 6],
      ['g', 3],
      ['o', 0],
    ] as const) {
      if (!who.includes(ch) && !who.includes('a')) continue
      // Plain `+w` (no who) leaves group and others alone, as umask 022 would.
      if (!p[1] && p[2] !== '-' && what & 2 && ch !== 'u') {
        bits |= (what & ~2) << shift
      } else bits |= what << shift
      mask |= 7 << shift
    }
    if (p[2] === '+') m |= bits
    else if (p[2] === '-') m &= ~bits
    else m = (m & ~mask) | bits
  }
  return m
}
