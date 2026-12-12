import { ensureLake } from '../duck/lake'
import { installTemplates } from '../docs/files'
import { reactive } from 'vue'
import { refBooks, refEntries, refEntryById } from '../data/reference'
import type { RefBookId, RefEntry, RefExample } from '../data/reference'
import { prepareSandbox } from '../data/reference/sandbox'
import { missions } from '../missions'
import type { MissionDef } from '../missions'
import { HOME, REPO_DIR, createDisk } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { createDb } from '../sql/db'
import type { Db } from '../sql/db'
import { runSql } from '../sql/console'
import { formatSql } from '../sql/format'
import type { PushRecord, PythonRun, Workspace } from '../terminal/workspace'
import { store } from './store'
import { gainForReference } from './mastery'

/** Which book and entry the reference reader shows, and whether it is open. */
export const reader = reactive({
  open: false,
  book: 'linux' as RefBookId,
  entry: refBooks[0]!.entries[0]!.id,
  /** The example being run in the sandbox terminal (changes recreate the terminal). */
  run: null as { entryId: string; index: number; runId: number } | null,
})

/** Open a book from the shelf (a book still being written opens at its "coming soon" page). */
export function openReference(book: RefBookId = reader.book, entryId?: string) {
  const b = refBooks.find((x) => x.id === book)
  if (!b) return
  reader.book = book
  reader.entry = entryId && b.entries.some((e) => e.id === entryId) ? entryId : (b.entries[0]?.id ?? reader.entry)
  reader.run = null
  reader.open = true
  store.bookOpen = true
}

export function closeReference() {
  reader.open = false
  reader.run = null
  store.bookOpen = false
}

export function showEntry(id: string) {
  const e = refEntryById[id]
  if (!e) return
  reader.book = e.book
  reader.entry = id
  reader.run = null
}

/** The folder an example starts in. */
export const exampleCwd = (ex: RefExample) => (ex.cwd === 'repo' ? REPO_DIR : HOME)

/**
 * Missions whose walkthrough uses this entry: a command by the first words of a typed line, or
 * an entry with a `pattern` by its SQL, commands and code edits.
 */
export function missionsUsing(entry: RefEntry): MissionDef[] {
  const name = entry.name
  const pattern = entry.pattern
  if (pattern) {
    return missions.filter((m) =>
      m.solution.some((s) =>
        [...(s.sql ?? []), ...(s.commands ?? []), s.edit?.replace ?? ''].some((t) => pattern.test(t)),
      ),
    )
  }
  const uses = (line: string) =>
    line
      .split('|')
      .map((part) => part.trim())
      .some((part) => part === name || part.startsWith(name + ' '))
  return missions.filter((m) => m.solution.some((s) => s.commands?.some(uses)))
}

/** Entries in a book that match a search (name, summary or body). */
export function searchEntries(book: RefBookId, query: string): RefEntry[] {
  const q = query.trim().toLowerCase()
  const list = refEntries.filter((e) => e.book === book)
  if (!q) return list
  return list.filter((e) => [e.name, e.summary, e.body].some((t) => t.toLowerCase().includes(q)))
}

// ── The sandbox PC the examples run on ──

let sandboxDisk: Disk | null = null
let sandboxDb: Db | null = null

const sandboxState = reactive({
  cwd: HOME,
  openFilePath: null as string | null,
  pushes: [] as PushRecord[],
  sqlHistory: [] as string[],
  pythonRuns: [] as PythonRun[],
})

/** The practice PC of the reference books (its own disk; wiped for every example). */
export function sandboxWorkspace(): Workspace {
  sandboxDisk ??= createDisk('merge-conflict-reference')
  sandboxDb ??= createDb('merge-conflict-reference-db', false)
  return {
    disk: sandboxDisk,
    db: sandboxDb,
    get sqlHistory() {
      return sandboxState.sqlHistory
    },
    get pythonRuns() {
      return sandboxState.pythonRuns
    },
    practice: true,
    get cwd() {
      return sandboxState.cwd
    },
    set cwd(v) {
      sandboxState.cwd = v
    },
    get openFilePath() {
      return sandboxState.openFilePath
    },
    set openFilePath(v) {
      sandboxState.openFilePath = v
    },
    get pushes() {
      return sandboxState.pushes
    },
    openFile(path) {
      sandboxState.openFilePath = path
    },
    afterChange: async () => {},
  }
}

/**
 * Put a workspace in the state an example starts from: a fresh sandbox, its folder and its
 * hidden setup lines run. `run` runs one command line on that workspace's shell.
 */
export async function prepareExample(
  ws: Workspace,
  ex: RefExample,
  run: (line: string) => Promise<void>,
  book: RefBookId = 'linux',
) {
  if (book === 'sql') {
    // A fresh company database; the setup statements run on it.
    await ws.db.wipe()
    ws.sqlHistory.splice(0)
    for (const sql of ex.setup ?? []) await ws.db.exec(sql)
    return
  }
  ws.disk.wipe()
  await prepareSandbox(ws.disk)
  // The analysis books read the data lake; lay it out so `ls /srv/lake` works before any duckdb run.
  if (book === 'duck' || book === 'pipeline') await ensureLake(ws.disk)
  if (book === 'docs') await installTemplates(ws.disk)
  for (const [name, text] of Object.entries(ex.files ?? {})) await ws.disk.writeText(`${HOME}/${name}`, text)
  ws.cwd = exampleCwd(ex)
  ws.openFilePath = null
  ws.pushes.splice(0)
  for (const line of ex.setup ?? []) await run(line)
}

/** Run one SQL example statement as the console does and give back what the book prints. */
export async function sqlStep(ws: Workspace, sql: string): Promise<string> {
  const { results, error } = await runSql(ws, sql)
  return formatSql(results, error)
}

/** Start an example in the reader's terminal. */
export function runExample(entryId: string, index: number) {
  reader.run = { entryId, index, runId: (reader.run?.runId ?? 0) + 1 }
  const entry = refEntryById[entryId]
  if (entry) gainForReference(entry.book)
}
