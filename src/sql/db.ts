import type { PGlite } from '@electric-sql/pglite'
import { prepareCompanyDb } from './seed'
import { active } from '../game/slots'

/** One statement's outcome, as the SQL console shows it. */
export interface SqlResult {
  /** Column names; empty for statements that return no rows. */
  columns: string[]
  rows: Record<string, unknown>[]
  /** Rows changed by INSERT / UPDATE / DELETE. */
  affected: number
}

/**
 * A PostgreSQL database running in the browser (PGlite). Created lazily: nothing
 * is downloaded or started until the first query.
 */
export interface Db {
  readonly name: string
  /** Run one statement with parameters. */
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T[]>
  /** Run a script of one or more statements; one result per statement. */
  exec(sql: string): Promise<SqlResult[]>
  /** Throw everything away (the next query starts from an empty database). */
  wipe(): Promise<void>
  /** The whole database as a tarball of its data folder (오늘 처음부터 keeps one each morning). */
  dump(): Promise<Uint8Array>
  /** Replace everything with a tarball from `dump` (kept in IndexedDB at once when persisted). */
  restore(data: Uint8Array): Promise<void>
}

/** Column names, told apart when a query has the same one twice: sum, sum (2). */
export function apart(names: string[]): string[] {
  const seen = new Map<string, number>()
  return names.map((name) => {
    const n = (seen.get(name) ?? 0) + 1
    seen.set(name, n)
    return n === 1 ? name : `${name} (${n})`
  })
}

/**
 * @param name  Database name; with `persist` it is stored in IndexedDB under this name.
 * @param persist  Keep the data between visits (the company database) or only in memory (practice, tests).
 * Every database opens with the company's tables and data already in place.
 */
export function createDb(name: string, persist: boolean): Db {
  let instance: Promise<PGlite> | null = null

  const start = (loadDataDir?: Blob) =>
    import('@electric-sql/pglite').then(async ({ PGlite }) => {
      const pg = persist ? new PGlite(`idb://${name}`, { loadDataDir }) : new PGlite({ loadDataDir })
      await prepareCompanyDb(pg)
      return pg
    })
  const open = () => (instance ??= start())

  async function wipe() {
    const pg = instance && (await instance)
    instance = null
    if (pg) await pg.close()
    if (persist && typeof indexedDB !== 'undefined') {
      await new Promise<void>((resolve) => {
        const req = indexedDB.deleteDatabase(`/pglite/${name}`)
        req.onsuccess = req.onerror = req.onblocked = () => resolve()
      })
    }
  }

  return {
    name,
    async query<T>(sql: string, params?: unknown[]) {
      const pg = await open()
      if (!pg.isInTransaction()) return (await pg.query<T>(sql, params)).rows
      // The player typed BEGIN and the game looks something up (a step's check, a daily problem) on the
      // same connection. If that fails (a table not made yet) PostgreSQL would abort the player's
      // transaction and every later statement of theirs, so it runs inside a savepoint.
      await pg.exec('SAVEPOINT game_lookup')
      try {
        const { rows } = await pg.query<T>(sql, params)
        await pg.exec('RELEASE SAVEPOINT game_lookup')
        return rows
      } catch (e) {
        await pg.exec('ROLLBACK TO SAVEPOINT game_lookup; RELEASE SAVEPOINT game_lookup')
        throw e
      }
    },
    async exec(sql: string) {
      const pg = await open()
      // DATE (1082) stays as typed: a JS Date would show as `2026-04-11 00:00:00` in the console.
      // Rows come as arrays: `SELECT sum(a), sum(b)` has two columns named sum, and objects would keep only the last.
      const results = await pg.exec(sql, { rowMode: 'array', parsers: { 1082: (v: string) => v } })
      // PGlite reports affected rows as a running total over the script.
      let before = 0
      return results.map((r) => {
        const total = r.affectedRows ?? 0
        const affected = Math.max(0, total - before)
        before = total
        const columns = apart(r.fields.map((f) => f.name))
        const rows = (r.rows as unknown[][]).map((row) => Object.fromEntries(columns.map((c, i) => [c, row[i]])))
        return { columns, rows, affected }
      })
    },
    wipe,
    async dump() {
      const pg = await open()
      const tar = await pg.dumpDataDir('none')
      return new Uint8Array(await tar.arrayBuffer())
    },
    async restore(data) {
      await wipe()
      const pg = await (instance = start(new Blob([data as Uint8Array<ArrayBuffer>])))
      if (persist) await pg.syncToFs()
    },
  }
}

/** The company's production database of the save slot in play (saved in the browser). */
export const mainDb = createDb(active.db, true)
/** A throwaway in-memory database for practice runs in the archive. */
export const practiceDb = createDb('merge-conflict-practice-db', false)

/** The database exam answers are run against (in memory, changes are always rolled back). */
export const examDb = createDb('merge-conflict-exam-db', false)

/** Rows as comparable strings (column names ignored). */
const rowKeys = (rows: Record<string, unknown>[]) =>
  rows.map((r) =>
    JSON.stringify(
      Object.values(r).map((v) => (v instanceof Date ? v.toISOString() : typeof v === 'number' ? Number(v) : v)),
    ),
  )

/** Run SQL inside a transaction that is always rolled back; returns the last result with columns. */
export async function tryQuery(db: Db, sql: string): Promise<{ result: SqlResult | null; error: string | null }> {
  try {
    const results = await db.exec(`BEGIN; ${sql.trim().replace(/;+\s*$/, '')}; ROLLBACK;`)
    return { result: [...results].reverse().find((r) => r.columns.length) ?? null, error: null }
  } catch (e) {
    await db.exec('ROLLBACK').catch(() => {})
    return { result: null, error: e instanceof Error ? e.message : String(e) }
  }
}

/** The player's query returns the same rows as the expected one. */
export async function sameRows(db: Db, sql: string, expected: string, ordered = false): Promise<boolean> {
  const [mine, want] = [await tryQuery(db, sql), await tryQuery(db, expected)]
  if (!mine.result || !want.result) return false
  const a = rowKeys(mine.result.rows)
  const b = rowKeys(want.result.rows)
  if (!ordered) {
    a.sort()
    b.sort()
  }
  return a.length === b.length && a.every((k, i) => k === b[i])
}
