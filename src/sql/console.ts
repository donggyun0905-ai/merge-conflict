import type { Workspace } from '../terminal/workspace'
import type { SqlResult } from './db'
import { pumpCdc } from '../cdc/engine'

const HISTORY_SIZE = 50

/** Run SQL typed into the console: remembered in history, then the mission checks run. */
export async function runSql(ws: Workspace, sql: string): Promise<{ results: SqlResult[]; error: string | null }> {
  const text = sql.trim()
  if (!text) return { results: [], error: null }
  ws.sqlHistory.push(text)
  if (ws.sqlHistory.length > HISTORY_SIZE) ws.sqlHistory.splice(0, ws.sqlHistory.length - HISTORY_SIZE)
  ws.onCommand?.(text, 'sql')
  await ws.beforeSql?.().catch((e) => console.error(e))
  let results: SqlResult[] = []
  let error: string | null = null
  try {
    results = await ws.db.exec(text)
  } catch (e) {
    error = e instanceof Error ? e.message : String(e)
  }
  await ws.afterSql?.().catch((e) => console.error(e))
  // A running Debezium connector sends the change to Kafka (cdc/engine.ts).
  await pumpCdc(ws).catch((e) => console.error(e))
  await ws.afterChange()
  return { results, error }
}

/** Some SQL in the history mentions `pattern` (e.g. the player looked at a table). */
export const ranSqlMatching = (ws: Workspace, pattern: RegExp) => ws.sqlHistory.some((q) => pattern.test(q))
