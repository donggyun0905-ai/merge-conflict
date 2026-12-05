/**
 * Cloud save, the ranking and error reports, behind the Cloudflare Pages Functions in
 * functions/api/{save,load,rank,report}.ts.
 * Data lives in a Cloudflare D1 database bound as DB. Without it every route answers 503 and the game
 * keeps playing on its local save.
 *
 * There are no accounts. A player's save code (16 random letters, kept in their browser) is the only key:
 * the server stores just its SHA-256, so the table never holds anything that opens a save.
 */
import { ranks } from '../data/ranks'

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

export interface Standing {
  rank: string
  rankIndex: number
  day: number
  stars: number
  missions: number
}

/** The numbers the board shows, read from a saved game. Null if they cannot be real. */
export function standingOf(save: unknown): Standing | null {
  const p = (save as { progress?: Record<string, unknown> } | null)?.progress
  if (!p || typeof p !== 'object') return null
  const career = p.career as { day?: unknown; rank?: unknown } | undefined
  const rankIndex = ranks.findIndex((r) => r.id === career?.rank)
  const day = career?.day
  if (rankIndex < 0 || typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > 100_000) return null
  const records = Object.values((p.records ?? {}) as Record<string, { stars?: unknown }>)
  if (records.length > 500) return null
  let stars = 0
  for (const r of records) {
    const s = r?.stars
    if (typeof s !== 'number' || !Number.isInteger(s) || s < 0 || s > 3) return null
    stars += s
  }
  return { rank: ranks[rankIndex]!.name, rankIndex, day, stars, missions: records.length }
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
  ready.add(db)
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

async function placeOf(db: D1Like, id: string): Promise<number | null> {
  const me = await db.prepare('SELECT rank_index, stars, day, updated_at FROM ranks WHERE id = ?').bind(id).first<{
    rank_index: number
    stars: number
    day: number
    updated_at: number
  }>()
  if (!me) return null
  const ahead = await db
    .prepare(
      `SELECT count(*) AS n FROM ranks WHERE rank_index > ? OR (rank_index = ? AND stars > ?)
         OR (rank_index = ? AND stars = ? AND day < ?)
         OR (rank_index = ? AND stars = ? AND day = ? AND updated_at < ?)`,
    )
    .bind(
      me.rank_index,
      me.rank_index,
      me.stars,
      me.rank_index,
      me.stars,
      me.day,
      me.rank_index,
      me.stars,
      me.day,
      me.updated_at,
    )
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
  if (st)
    await db
      .prepare(
        'UPDATE ranks SET rank = ?, rank_index = ?, day = ?, stars = ?, missions = ?, updated_at = ? WHERE id = ?',
      )
      .bind(st.rank, st.rankIndex, st.day, st.stars, st.missions, at, id)
      .run()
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

/** GET /api/rank — the top of the board. */
export async function handleTop(env: CloudEnv): Promise<Response> {
  if (!env.DB) return json({ error: 'off' }, 503)
  await tables(env.DB)
  const { results } = await env.DB.prepare(
    'SELECT name, rank, day, stars, missions FROM ranks ORDER BY rank_index DESC, stars DESC, day ASC, updated_at ASC LIMIT ?',
  )
    .bind(LIMITS.top)
    .all<{ name: string; rank: string; day: number; stars: number; missions: number }>()
  return json({
    top: results.map((r) => ({
      name: r.name,
      rank: r.rank,
      day: Number(r.day),
      stars: Number(r.stars),
      missions: Number(r.missions),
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
  const st = standingOf(JSON.parse(row.data))
  if (!st) return json({ error: 'odd' }, 422)
  await db
    .prepare(
      `INSERT INTO ranks (id, name, rank, rank_index, day, stars, missions, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET name = excluded.name, rank = excluded.rank, rank_index = excluded.rank_index,
         day = excluded.day, stars = excluded.stars, missions = excluded.missions, updated_at = excluded.updated_at`,
    )
    .bind(id, name, st.rank, st.rankIndex, st.day, st.stars, st.missions, now())
    .run()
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
