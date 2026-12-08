import type { Note } from './notes'

/**
 * 개발 노트 보관함: the notes belong to the player (this browser), not to a save slot. Like the
 * gallery it is kept apart from the slots, so a new game or an erased slot keeps every note;
 * only deleting a note (or clearing the browser's data) removes it.
 *
 * The slot save still carries the notes (and the cloud save with it); loading any slot folds its
 * notes in here, so notes written before the 보관함 existed are not lost either.
 */
export const NOTEBOOK_KEY = 'merge-conflict:notebook'

export interface Notebook {
  items: Note[]
  /** The last id number handed out, across every game (ids stay unique). */
  seq: number
  /** Ids deleted on purpose, so another slot's old copy does not bring them back. */
  removed: string[]
}

const empty = (): Notebook => ({ items: [], seq: 0, removed: [] })

export function readNotebook(): Notebook {
  try {
    const raw = JSON.parse(localStorage.getItem(NOTEBOOK_KEY) ?? 'null') as Partial<Notebook> | null
    if (!raw || !Array.isArray(raw.items)) return empty()
    return { items: raw.items, seq: Number(raw.seq) || 0, removed: Array.isArray(raw.removed) ? raw.removed : [] }
  } catch {
    return empty()
  }
}

export function writeNotebook(book: Notebook) {
  try {
    localStorage.setItem(NOTEBOOK_KEY, JSON.stringify(book))
  } catch {
    // storage full or blocked: the slot save still has the notes
  }
}

const idNumber = (id: string) => Number(/^n(\d+)$/.exec(id)?.[1] ?? 0)

/**
 * A slot's notes folded into the 보관함. The same note (same id, day and template) keeps the copy
 * changed last (editedAt); a different note that happens to share an id (another slot's n1) gets a fresh id.
 * Notes without a game (`run`) are this game's: they get `run`.
 */
export function mergeNotes(book: Notebook, slot: Note[], run: string): Notebook {
  const items = book.items.map((n) => ({ ...n }))
  let seq = Math.max(book.seq, ...items.map((n) => idNumber(n.id)))
  const removed = new Set(book.removed)
  const added: Note[] = []
  for (const raw of slot) {
    const n = { ...raw, run: raw.run ?? run }
    if (removed.has(n.id)) continue
    const same = items.find((m) => m.id === n.id)
    if (!same) {
      added.push(n)
      seq = Math.max(seq, idNumber(n.id))
    } else if (same.created === n.created && same.template === n.template && (same.run ?? run) === n.run) {
      if ((n.editedAt ?? 0) > (same.editedAt ?? 0)) Object.assign(same, n)
    } else added.push({ ...n, id: `n${++seq}` })
  }
  // Newest first, as the list shows them.
  return { items: [...added, ...items], seq, removed: book.removed }
}
