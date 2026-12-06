/**
 * The problem bank in D1, behind functions/api/problems.ts.
 *
 * The hand-written problems live in the repo (src/data/bank) and ship inside the game. The first
 * request after a deploy copies them into the `problems` table, so D1 always holds the whole bank:
 * that is where problems written later (by the AI pipeline) join them. The game already has the
 * bundled ones, so GET returns only the others.
 */
import { BANK_VERSION, bankProblems } from '../data/bank'
import type { BankProblem } from '../data/bank'
import { problemError } from '../data/bank/types'
import type { CloudEnv, D1Like } from './server'

/** Rows per INSERT: D1 takes at most 100 bound values in one statement (4 per row here). */
const CHUNK = 20
/** The most problems sent back at once (newest first). */
export const REMOTE_MAX = 300

const json = (body: unknown, status = 200, cache = 'no-store') =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
  })

const ready = new WeakSet<D1Like>()
async function tables(db: D1Like) {
  if (ready.has(db)) return
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS problems (
        id TEXT PRIMARY KEY, source TEXT NOT NULL, data TEXT NOT NULL, version TEXT NOT NULL, added_at INTEGER NOT NULL)`,
    )
    .run()
  await db.prepare('CREATE TABLE IF NOT EXISTS problem_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL)').run()
  ready.add(db)
}

/**
 * Make D1's copy of the bundled bank match this build: upsert every problem, drop the ones taken
 * out of the repo. Skipped when D1 already has this version. Returns whether it ran.
 */
export async function syncBank(
  db: D1Like,
  problems: BankProblem[] = bankProblems,
  version = BANK_VERSION,
): Promise<boolean> {
  await tables(db)
  const had = await db.prepare("SELECT value FROM problem_meta WHERE key = 'bank_version'").first<{ value: string }>()
  if (had?.value === version) return false
  const at = Math.floor(Date.now() / 1000)
  for (let i = 0; i < problems.length; i += CHUNK) {
    const rows = problems.slice(i, i + CHUNK)
    await db
      .prepare(
        `INSERT INTO problems (id, source, data, version, added_at) VALUES ${rows.map(() => "(?, 'bank', ?, ?, ?)").join(', ')}
         ON CONFLICT (id) DO UPDATE SET data = excluded.data, version = excluded.version`,
      )
      .bind(...rows.flatMap((p) => [p.id, JSON.stringify(p), version, at]))
      .run()
  }
  await db.prepare("DELETE FROM problems WHERE source = 'bank' AND version <> ?").bind(version).run()
  await db
    .prepare(
      "INSERT INTO problem_meta (key, value) VALUES ('bank_version', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value",
    )
    .bind(version)
    .run()
  return true
}

/** GET /api/problems — problems the game does not ship with (each checked again before it is sent). */
export async function handleProblems(env: CloudEnv): Promise<Response> {
  if (!env.DB) return json({ error: 'off' }, 503)
  const db = env.DB
  await syncBank(db)
  const { results } = await db
    .prepare("SELECT data FROM problems WHERE source <> 'bank' ORDER BY added_at DESC LIMIT ?")
    .bind(REMOTE_MAX)
    .all<{ data: string }>()
  const problems: BankProblem[] = []
  for (const r of results) {
    try {
      const p = JSON.parse(r.data) as BankProblem
      if (!problemError(p)) problems.push(p)
    } catch {
      // A broken row is left out; the rest still go.
    }
  }
  return json({ version: BANK_VERSION, problems }, 200, 'public, max-age=300')
}
