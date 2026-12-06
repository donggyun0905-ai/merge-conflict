/**
 * Anonymous play statistics, behind functions/api/stats.ts: how each mission at work went, so we
 * can see where people get stuck. Only the mission, the in-game minutes it took, wrong tries,
 * hints, whether the answer had to be shown or the emergency was lost, the build, and the day.
 * No name, no save code, no address, nothing typed by the player. Players can turn it off.
 */
import { allow } from './server'
import type { CloudEnv, D1Like } from './server'

export interface PlayStat {
  mission: string
  /** In-game minutes from being handed the mission to the end (null when unknown). */
  minutes: number | null
  tries: number
  hints: number
  /** 마도진 spelled out the answer. */
  revealed: boolean
  /** An emergency that ran out of time. */
  failed: boolean
}

export const STAT_LIMITS = { perRequest: 50, minutes: 60 * 24 * 30, tries: 999, hints: 50, build: 20 }
const MISSION = /^[a-z0-9][a-z0-9-]{0,59}$/

const int = (v: unknown, max: number): number | null =>
  typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : null

/** One event as the server keeps it, or null if it isn't one. */
export function cleanStat(v: unknown): PlayStat | null {
  const e = v as Partial<Record<keyof PlayStat, unknown>> | null
  if (!e || typeof e !== 'object' || typeof e.mission !== 'string' || !MISSION.test(e.mission)) return null
  const tries = int(e.tries, STAT_LIMITS.tries)
  const hints = int(e.hints, STAT_LIMITS.hints)
  const minutes = e.minutes === null ? null : int(e.minutes, STAT_LIMITS.minutes)
  if (tries === null || hints === null || (e.minutes !== null && minutes === null)) return null
  if (typeof e.revealed !== 'boolean' || typeof e.failed !== 'boolean') return null
  return { mission: e.mission, minutes, tries, hints, revealed: e.revealed, failed: e.failed }
}

const json = (body: unknown, status = 200, cache = 'no-store') =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
  })

const ready = new WeakSet<D1Like>()
async function table(db: D1Like) {
  if (ready.has(db)) return
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS play_stats (
        day INTEGER NOT NULL, build TEXT NOT NULL, mission TEXT NOT NULL, minutes INTEGER,
        tries INTEGER NOT NULL, hints INTEGER NOT NULL, revealed INTEGER NOT NULL, failed INTEGER NOT NULL)`,
    )
    .run()
  ready.add(db)
}

/** Days since 1970 (UTC): when, without the time of day. */
const today = () => Math.floor(Date.now() / 86_400_000)

/** POST /api/stats { events, build } — keep a batch of anonymous mission results. */
export async function handleStatsPost(request: Request, env: CloudEnv): Promise<Response> {
  if (!env.DB) return json({ error: 'off' }, 503)
  if (!allow(request.headers.get('cf-connecting-ip') ?? 'local')) return json({ error: 'slow' }, 429)
  let b: { events?: unknown; build?: unknown }
  try {
    const text = await request.text()
    if (text.length > 20_000) return json({ error: 'big' }, 413)
    b = JSON.parse(text)
  } catch {
    return json({ error: 'bad' }, 400)
  }
  if (!Array.isArray(b?.events) || b.events.length > STAT_LIMITS.perRequest) return json({ error: 'bad' }, 400)
  const events = b.events.map(cleanStat).filter((e): e is PlayStat => !!e)
  const build = typeof b.build === 'string' ? b.build.replace(/[^\w.-]/g, '').slice(0, STAT_LIMITS.build) : ''
  const db = env.DB
  await table(db)
  const day = today()
  for (const e of events)
    await db
      .prepare(
        'INSERT INTO play_stats (day, build, mission, minutes, tries, hints, revealed, failed) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .bind(day, build || 'unknown', e.mission, e.minutes, e.tries, e.hints, e.revealed ? 1 : 0, e.failed ? 1 : 0)
      .run()
  return json({ kept: events.length })
}

export interface MissionSummary {
  mission: string
  plays: number
  /** Share that needed the answer shown or ran out of time (0 ~ 1). */
  failRate: number
  avgMinutes: number | null
  avgTries: number
  avgHints: number
}

/** GET /api/stats — per mission, hardest first: only totals, never single plays. */
export async function handleStatsGet(env: CloudEnv): Promise<Response> {
  if (!env.DB) return json({ error: 'off' }, 503)
  await table(env.DB)
  const { results } = await env.DB.prepare(
    `SELECT mission, count(*) AS plays, avg(CASE WHEN revealed = 1 OR failed = 1 THEN 1.0 ELSE 0.0 END) AS fail_rate,
       avg(minutes) AS avg_minutes, avg(tries * 1.0) AS avg_tries, avg(hints * 1.0) AS avg_hints
     FROM play_stats GROUP BY mission ORDER BY fail_rate DESC, avg_tries DESC, mission ASC`,
  ).all<Record<string, string | number | null>>()
  const round = (v: unknown, d = 2) => Math.round(Number(v) * 10 ** d) / 10 ** d
  const missions: MissionSummary[] = results.map((r) => ({
    mission: String(r.mission),
    plays: Number(r.plays),
    failRate: round(r.fail_rate),
    avgMinutes: r.avg_minutes === null ? null : round(r.avg_minutes, 0),
    avgTries: round(r.avg_tries, 1),
    avgHints: round(r.avg_hints, 1),
  }))
  return json({ missions }, 200, 'public, max-age=600')
}
