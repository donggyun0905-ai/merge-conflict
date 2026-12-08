/**
 * Cloud save, the ranking and error reports, behind the Cloudflare Pages Functions in
 * functions/api/{save,load,rank,report}.ts.
 * Data lives in a Cloudflare D1 database bound as DB. Without it every route answers 503 and the game
 * keeps playing on its local save.
 *
 * There are no accounts. A player's save code (16 random letters, kept in their browser) is the only key:
 * the server stores just its SHA-256, so the table never holds anything that opens a save.
 */
import type { RankId } from '../data/ranks'
import type { StackId } from '../data/stacks'
import { readCareer, reachRanks, stackIds } from './score'
import type { Career } from './score'

/** The few D1 calls used here (also met by the PGlite stand-in in the tests). */
export interface D1Stmt {
  bind(...values: unknown[]): D1Stmt
  run(): Promise<unknown>
  first<T = Record<string, unknown>>(): Promise<T | null>
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>
}
export interface D1Like {
  prepare(sql: string): D1Stmt
}
export interface CloudEnv {
  DB?: D1Like
}

/** Letters that cannot be mistaken for one another (no I, O, 0, 1). */
export const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const CODE_LENGTH = 16
export const LIMITS = {
  /** Largest save accepted, in characters of JSON. */
  saveChars: 1_000_000,
  /** Shown on the board. */
  top: 20,
  nameMin: 2,
  nameMax: 12,
}
/** Per visitor: this many writes in a window (kept in memory per server instance). */
export const RATE = { max: 30, windowMs: 10 * 60_000 }

/** A code as typed (any case, with dashes or spaces) → the bare code, or null if it is not one. */
export function normalizeCode(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const code = input.toUpperCase().replace(/[\s-]/g, '')
  if (code.length !== CODE_LENGTH) return null
  return [...code].every((c) => CODE_ALPHABET.includes(c)) ? code : null
}

/** What is stored in place of the code. */
export async function codeId(code: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`merge-conflict:${code}`))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** A name for the board: 2–12 letters, digits, spaces, _ or -. */
export function cleanName(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const name = input.replace(/\s+/g, ' ').trim()
  if ([...name].length < LIMITS.nameMin || [...name].length > LIMITS.nameMax) return null
  return /^[\p{L}\p{N} _-]+$/u.test(name) ? name : null
}

export type Standing = Career

/** The numbers the board shows, read from a saved game. Null if they cannot be real. */
export function standingOf(save: unknown): Standing | null {
  return readCareer((save as { progress?: unknown } | null)?.progress)
}

/**
 * The title (칭호, 8-8) worn in a saved game: its id (`t-…`), shown under the name on the boards.
 * The browser turns the id into words (data/titles.ts); anything else is dropped.
 */
export function titleOf(save: unknown): string | null {
  const t = (save as { progress?: { titleWorn?: unknown } } | null)?.progress?.titleWorn
  return typeof t === 'string' && /^t-[a-z0-9-]{1,40}$/.test(t) ? t : null
}

/** Columns added to `ranks` by the stage 4 boards (migrations/0002_ranking_boards.sql). */
export const BOARD_COLUMNS: { name: string; of: (s: Standing) => number | null }[] = [
  { name: 'score', of: (s) => s.score },
  { name: 'mastery_sum', of: (s) => s.masterySum },
  { name: 'hard', of: (s) => s.hard },
  { name: 'incidents', of: (s) => s.incidents },
  { name: 'streak', of: (s) => s.streak },
  ...reachRanks.map((r) => ({ name: `reach_${r}`, of: (s: Standing) => s.reached[r] ?? null })),
  ...stackIds.map((id) => ({ name: `m_${id}`, of: (s: Standing) => s.mastery[id] })),
]
const nullable = (col: string) => col.startsWith('reach_')

/** Every column written from a standing, in order. */
const WRITE_COLUMNS = ['rank', 'rank_index', 'day', 'stars', 'missions', ...BOARD_COLUMNS.map((c) => c.name)]
const writeValues = (st: Standing) => [
  st.rankName,
  st.rankIndex,
  st.day,
  st.stars,
  st.missions,
  ...BOARD_COLUMNS.map((c) => c.of(st)),
]

export type BoardId = 'total' | 'craft' | 'streak' | `speed:${RankId}` | `stack:${StackId}`
interface BoardQuery {
  where: string
  order: string
  value: string
}

/** How a board is filtered and sorted. Column names come from fixed lists, never from the request. */
export function boardQuery(board: string): BoardQuery | null {
  if (board === 'total') return { where: '1 = 1', order: 'score DESC, day ASC, updated_at ASC', value: 'score' }
  if (board === 'craft')
    return { where: 'stars + hard > 0', order: 'hard DESC, stars DESC, updated_at ASC', value: 'hard' }
  if (board === 'streak') return { where: 'streak > 0', order: 'streak DESC, updated_at ASC', value: 'streak' }
  const [kind, id] = board.split(':')
  const rank = reachRanks.find((r) => r === id)
  if (kind === 'speed' && rank)
    return { where: `reach_${rank} IS NOT NULL`, order: `reach_${rank} ASC, updated_at ASC`, value: `reach_${rank}` }
  const stack = stackIds.find((s) => s === id)
  if (kind === 'stack' && stack)
    return { where: `m_${stack} > 0`, order: `m_${stack} DESC, updated_at ASC`, value: `m_${stack}` }
  return null
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })

const seen = new Map<string, number[]>()
export function allow(ip: string, now = Date.now()): boolean {
  const recent = (seen.get(ip) ?? []).filter((t) => now - t < RATE.windowMs)
  const ok = recent.length < RATE.max
  if (ok) recent.push(now)
  if (seen.size > 5000) seen.clear()
  seen.set(ip, recent)
  return ok
}
export function resetRate() {
  seen.clear()
}

const ready = new WeakSet<D1Like>()
/** The tables, made on first use so setting up D1 needs no SQL by hand. */
async function tables(db: D1Like) {
  if (ready.has(db)) return
  await db
    .prepare('CREATE TABLE IF NOT EXISTS saves (id TEXT PRIMARY KEY, data TEXT NOT NULL, saved_at INTEGER NOT NULL)')
    .run()
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS ranks (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, rank TEXT NOT NULL, rank_index INTEGER NOT NULL,
        day INTEGER NOT NULL, stars INTEGER NOT NULL, missions INTEGER NOT NULL, updated_at INTEGER NOT NULL)`,
    )
    .run()
  await db
    .prepare(
      'CREATE TABLE IF NOT EXISTS reports (at INTEGER NOT NULL, build TEXT NOT NULL, place TEXT NOT NULL, message TEXT NOT NULL, stack TEXT NOT NULL)',
    )
    .run()
  await migrateRanks(db)
  await migrateTitle(db)
  ready.add(db)
}

/**
 * Bring a `ranks` table from before the stage 4 boards up to date: add the new columns (the same
 * SQL as migrations/0002_ranking_boards.sql) and fill them from each player's cloud save.
 */
async function migrateRanks(db: D1Like) {
  const last = BOARD_COLUMNS[BOARD_COLUMNS.length - 1]!.name
  try {
    await db.prepare(`SELECT ${last} FROM ranks LIMIT 1`).first()
    return
  } catch {
    // Not there yet.
  }
  for (const c of BOARD_COLUMNS) {
    try {
      await db
        .prepare(`ALTER TABLE ranks ADD COLUMN ${c.name} INTEGER${nullable(c.name) ? '' : ' NOT NULL DEFAULT 0'}`)
        .run()
    } catch {
      // Added by an earlier, interrupted run.
    }
  }
  const { results } = await db
    .prepare('SELECT r.id AS id, s.data AS data FROM ranks r JOIN saves s ON s.id = r.id')
    .all<{ id: string; data: string }>()
  for (const row of results) {
    const st = standingOf(JSON.parse(row.data))
    if (st) await writeStanding(db, row.id, st)
  }
}

/**
 * 8-8: the `title` column (migrations/0004_rank_title.sql), added on first use and filled from
 * each player's cloud save.
 */
async function migrateTitle(db: D1Like) {
  try {
    await db.prepare('SELECT title FROM ranks LIMIT 1').first()
    return
  } catch {
    // Not there yet.
  }
  try {
    await db.prepare('ALTER TABLE ranks ADD COLUMN title TEXT').run()
  } catch {
    // Added by an earlier, interrupted run.
  }
  const { results } = await db
    .prepare('SELECT r.id AS id, s.data AS data FROM ranks r JOIN saves s ON s.id = r.id')
    .all<{ id: string; data: string }>()
  for (const row of results) await writeTitle(db, row.id, JSON.parse(row.data))
}

const writeTitle = (db: D1Like, id: string, save: unknown) =>
  db.prepare('UPDATE ranks SET title = ? WHERE id = ?').bind(titleOf(save), id).run()

async function writeStanding(db: D1Like, id: string, st: Standing, at?: number) {
  const cols = at === undefined ? WRITE_COLUMNS : [...WRITE_COLUMNS, 'updated_at']
  const values = at === undefined ? writeValues(st) : [...writeValues(st), at]
  await db
    .prepare(`UPDATE ranks SET ${cols.map((c) => `${c} = ?`).join(', ')} WHERE id = ?`)
    .bind(...values, id)
    .run()
}

const now = () => Math.floor(Date.now() / 1000)

/** Read a small JSON body, or null if it is too big or not JSON. */
async function body(request: Request, max: number): Promise<Record<string, unknown> | null> {
  if ((Number(request.headers.get('content-length')) || 0) > max) return null
  try {
    const text = await request.text()
    if (text.length > max) return null
    const b = JSON.parse(text)
    return b && typeof b === 'object' ? b : null
  } catch {
    return null
  }
}

/** Set up a request: D1 there, under the rate limit, with a body and a valid code. */
async function start(request: Request, env: CloudEnv, max: number) {
  if (!env.DB) return { error: json({ error: 'off' }, 503) }
  if (!allow(request.headers.get('cf-connecting-ip') ?? 'local')) return { error: json({ error: 'slow' }, 429) }
  const b = await body(request, max)
  const code = normalizeCode(b?.code)
  if (!b || !code) return { error: json({ error: 'bad' }, 400) }
  await tables(env.DB)
  return { db: env.DB, b, id: await codeId(code) }
}

/** Place on the overall board (커리어 점수, then fewer days worked). */
async function placeOf(db: D1Like, id: string): Promise<number | null> {
  const me = await db.prepare('SELECT score, day, updated_at FROM ranks WHERE id = ?').bind(id).first<{
    score: number
    day: number
    updated_at: number
  }>()
  if (!me) return null
  const ahead = await db
    .prepare(
      `SELECT count(*) AS n FROM ranks WHERE score > ? OR (score = ? AND day < ?)
         OR (score = ? AND day = ? AND updated_at < ?)`,
    )
    .bind(me.score, me.score, me.day, me.score, me.day, me.updated_at)
    .first<{ n: number | string }>()
  return Number(ahead?.n ?? 0) + 1
}

/** POST /api/save { code, save } — keep the latest save for this code (and refresh its board entry). */
export async function handleSave(request: Request, env: CloudEnv): Promise<Response> {
  const s = await start(request, env, LIMITS.saveChars + 1000)
  if ('error' in s) return s.error!
  const { db, b, id } = s
  const save = b.save as { version?: unknown; progress?: unknown } | undefined
  if (!save || typeof save.version !== 'number' || !save.progress || typeof save.progress !== 'object')
    return json({ error: 'bad' }, 400)
  const data = JSON.stringify(save)
  if (data.length > LIMITS.saveChars) return json({ error: 'big' }, 413)
  const at = now()
  await db
    .prepare(
      'INSERT INTO saves (id, data, saved_at) VALUES (?, ?, ?) ON CONFLICT (id) DO UPDATE SET data = excluded.data, saved_at = excluded.saved_at',
    )
    .bind(id, data, at)
    .run()
  const st = standingOf(save)
  if (st) await writeStanding(db, id, st, at)
  await writeTitle(db, id, save)
  return json({ savedAt: at, place: await placeOf(db, id) })
}

/** POST /api/load { code } — the save kept for this code. */
export async function handleLoad(request: Request, env: CloudEnv): Promise<Response> {
  const s = await start(request, env, 1000)
  if ('error' in s) return s.error!
  const row = await s.db.prepare('SELECT data, saved_at FROM saves WHERE id = ?').bind(s.id).first<{
    data: string
    saved_at: number
  }>()
  if (!row) return json({ error: 'none' }, 404)
  return json({ save: JSON.parse(row.data), savedAt: Number(row.saved_at) })
}

export interface BoardRow {
  name: string
  rank: string
  day: number
  score: number
  stars: number
  missions: number
  hard: number
  streak: number
  /** The title id worn (`t-…`), or null. */
  title: string | null
  /** The number this board is sorted by. */
  value: number
}

/** GET /api/rank?board=… — the top of one board (overall when not given). */
export async function handleTop(env: CloudEnv, request?: Request): Promise<Response> {
  if (!env.DB) return json({ error: 'off' }, 503)
  const board = (request ? new URL(request.url).searchParams.get('board') : null) ?? 'total'
  const q = boardQuery(board)
  if (!q) return json({ error: 'bad' }, 400)
  await tables(env.DB)
  const { results } = await env.DB.prepare(
    `SELECT name, rank, day, score, stars, missions, hard, streak, title, ${q.value} AS value FROM ranks
       WHERE ${q.where} ORDER BY ${q.order} LIMIT ?`,
  )
    .bind(LIMITS.top)
    .all<Record<keyof BoardRow, string | number | null>>()
  return json({
    board,
    top: results.map((r): BoardRow => ({
      name: String(r.name),
      rank: String(r.rank),
      day: Number(r.day),
      score: Number(r.score),
      stars: Number(r.stars),
      missions: Number(r.missions),
      hard: Number(r.hard),
      streak: Number(r.streak),
      title: typeof r.title === 'string' ? r.title : null,
      value: Number(r.value),
    })),
  })
}

/**
 * POST /api/rank { code, name } — put this save on the board under `name` (numbers come from the
 * cloud save, not from the browser), or take it off with name null.
 */
export async function handleJoin(request: Request, env: CloudEnv): Promise<Response> {
  const s = await start(request, env, 1000)
  if ('error' in s) return s.error!
  const { db, b, id } = s
  if (b.name === null) {
    await db.prepare('DELETE FROM ranks WHERE id = ?').bind(id).run()
    return json({ place: null })
  }
  const name = cleanName(b.name)
  if (!name) return json({ error: 'name' }, 400)
  const row = await db.prepare('SELECT data FROM saves WHERE id = ?').bind(id).first<{ data: string }>()
  if (!row) return json({ error: 'none' }, 404)
  const save = JSON.parse(row.data)
  const st = standingOf(save)
  if (!st) return json({ error: 'odd' }, 422)
  await db
    .prepare(
      `INSERT INTO ranks (id, name, rank, rank_index, day, stars, missions, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name`,
    )
    .bind(id, name, st.rankName, st.rankIndex, st.day, st.stars, st.missions, now())
    .run()
  await writeStanding(db, id, st, now())
  await writeTitle(db, id, save)
  return json({ name, place: await placeOf(db, id) })
}

// ── Error reports ──

/** How much of a report is kept (characters). */
export const REPORT_LIMITS = { message: 300, stack: 3000, build: 20, place: 40 }

/**
 * Error text with anything personal taken out: e-mail addresses, long numbers, and the site
 * address (only the file path matters). Cut to `max` characters.
 */
export function scrub(input: unknown, max: number): string {
  if (typeof input !== 'string') return ''
  return input
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '<email>')
    .replace(/\b(https?:\/\/|chrome-extension:\/\/|moz-extension:\/\/)[^/\s)]+/g, '')
    .replace(/(\.\w+)\?[^\s):]*/g, '$1')
    .replace(/\d{6,}/g, '<number>')
    .slice(0, max)
}

/**
 * POST /api/report { message, stack, build, place } — keep an error report. Only the error, the
 * game build and which screen it was on: no save, no code, no address.
 */
export async function handleReport(request: Request, env: CloudEnv): Promise<Response> {
  if (!env.DB) return json({ error: 'off' }, 503)
  if (!allow(request.headers.get('cf-connecting-ip') ?? 'local')) return json({ error: 'slow' }, 429)
  const b = await body(request, 8000)
  const message = scrub(b?.message, REPORT_LIMITS.message)
  if (!b || !message) return json({ error: 'bad' }, 400)
  const db = env.DB
  await tables(db)
  await db
    .prepare('INSERT INTO reports (at, build, place, message, stack) VALUES (?, ?, ?, ?, ?)')
    .bind(
      now(),
      scrub(b.build, REPORT_LIMITS.build) || 'unknown',
      scrub(b.place, REPORT_LIMITS.place),
      message,
      scrub(b.stack, REPORT_LIMITS.stack),
    )
    .run()
  return json({ ok: true })
}
