import type { MissionDef } from '../missions/types'
import type { RankId } from '../data/ranks'
import { HOME } from '../terminal/fs'

/**
 * "볼 곳" on a ticket: where the work is, read from the mission's own solution.
 * An intern is told the files, a junior only the folders, and from 미들 on the player finds them.
 */

/** Commands that open or read a file named as their last word. */
const READERS = /^(code|cat|vim|vi|nano|less|more|head|tail|nl|wc|grep)$/

/** A word that looks like a path (has a slash or a file extension), not a flag or a pattern. */
const looksLikePath = (w: string) => !w.startsWith('-') && /^[\w~./-]+$/.test(w) && /[/.]\w/.test(w)

function join(dir: string, path: string): string {
  if (path.startsWith('~/')) return path.slice(2)
  if (path.startsWith(`${HOME}/`)) return path.slice(HOME.length + 1)
  if (path.startsWith('/')) return path
  const parts = dir ? dir.split('/') : []
  for (const p of path.split('/')) {
    if (p === '..') parts.pop()
    else if (p && p !== '.') parts.push(p)
  }
  return parts.join('/')
}

/** Folders (from home) and files the solution goes to, in the order it meets them. */
export function placesOf(def: MissionDef): { folders: string[]; files: string[] } {
  const folders: string[] = []
  const files: string[] = []
  const add = (list: string[], p: string) => p && !list.includes(p) && list.push(p)
  /** Files the solution writes itself (`> out.txt`, `tee out.txt`): results, not places to look. */
  const made: string[] = []
  let cwd = ''
  for (const step of def.solution) {
    for (const line of step.commands ?? []) {
      for (const part of line.split(/&&|;/)) {
        for (const m of part.matchAll(/(?:>>?|\btee(?:\s+-a)?)\s*([\w~./-]+)/g)) add(made, join(cwd, m[1]!))
        // Only the first command of a pipe reads a file.
        const words = part.split('|')[0]!.trim().split(/\s+/)
        const cmd = words[0]
        if (cmd === 'cd') {
          const to = words[1]
          cwd = !to || to === '~' ? '' : join(cwd, to)
          continue
        }
        if (!cmd || !READERS.test(cmd)) continue
        const path = words.slice(1).reverse().find(looksLikePath)
        if (path) add(files, join(cwd, path))
      }
    }
    if (step.edit) add(files, join('', step.edit.file))
  }
  const read = files.filter((f) => !made.includes(f))
  for (const f of read) {
    const dir = f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : ''
    if (dir) add(folders, dir)
  }
  return { folders, files: read }
}

/** What the ticket shows under "볼 곳" for a player of this rank (empty from 미들 on). */
export function whereNote(def: MissionDef, rank: RankId): string[] {
  if (rank !== 'intern' && rank !== 'junior') return []
  const { folders, files } = placesOf(def)
  const list = rank === 'intern' ? files : folders
  return list.map((p) => (p.startsWith('/') ? p : `~/${p}`))
}
