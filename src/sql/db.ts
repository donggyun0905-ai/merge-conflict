import type { PGlite } from '@electric-sql/pglite'
import { prepareCompanyDb } from './seed'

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
}

/**
 * @param name  Database name; with `persist` it is stored in IndexedDB under this name.
 * @param persist  Keep the data between visits (the company database) or only in memory (practice, tests).
 * Every database opens with the company's tables and data already in place.
 */
export function createDb(name: string, persist: boolean): Db {
  let instance: Promise<PGlite> | null = null

  const open = () =>
    (instance ??= import('@electric-sql/pglite').then(async ({ PGlite }) => {
      const pg = persist ? new PGlite(`idb://${name}`) : new PGlite()
      await prepareCompanyDb(pg)
      return pg
    }))

  return {
    name,
    async query<T>(sql: string, params?: unknown[]) {
      const pg = await open()
      return (await pg.query<T>(sql, params)).rows
    },
    async exec(sql: string) {
      const pg = await open()
      const results = await pg.exec(sql)
      // PGlite reports affected rows as a running total over the script.
      let before = 0
      return results.map((r) => {
        const total = r.affectedRows ?? 0
        const affected = Math.max(0, total - before)
        before = total
        return { columns: r.fields.map((f) => f.name), rows: r.rows as Record<string, unknown>[], affected }
      })
    },
    async wipe() {
      const pg = instance && (await instance)
      instance = null
      if (pg) await pg.close()
      if (persist && typeof indexedDB !== 'undefined') {
        await new Promise<void>((resolve) => {
          const req = indexedDB.deleteDatabase(`/pglite/${name}`)
          req.onsuccess = req.onerror = req.onblocked = () => resolve()
        })
      }
    },
  }
}

/** The company's production database (saved in the browser). */
export const mainDb = createDb('merge-conflict-db', true)
/** A throwaway in-memory database for practice runs in the archive. */
export const practiceDb = createDb('merge-conflict-practice-db', false)
