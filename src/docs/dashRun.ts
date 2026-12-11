import type { DuckResult } from '../duck/backend'
import type { Disk } from '../terminal/fs'
import { DashboardError, fitProblem, parseDashboard } from './dashboard'
import type { Dashboard, Panel } from './dashboard'

export interface PanelRun {
  panel: Panel
  result: DuckResult | null
  /** The query failed (DuckDB's message). */
  error: string | null
  /** The result does not suit the panel type. */
  problem: string | null
}

export interface DashboardRun {
  dashboard: Dashboard | null
  /** The file could not be read as a dashboard. */
  error: string | null
  panels: PanelRun[]
}

/** Read and run a dashboard file: each panel's SQL in DuckDB, from the file's folder. */
export async function runDashboard(disk: Disk, path: string): Promise<DashboardRun> {
  let dashboard: Dashboard
  try {
    dashboard = parseDashboard(await disk.readText(path))
  } catch (e) {
    if (e instanceof DashboardError) return { dashboard: null, error: e.message, panels: [] }
    throw e
  }
  const { DuckSession } = await import('../duck/session')
  const dir = path.slice(0, path.lastIndexOf('/')) || '/'
  const s = await DuckSession.open(disk, dir, true)
  const panels: PanelRun[] = []
  try {
    for (const panel of dashboard.panels) {
      try {
        const ran = await s.exec(panel.sql)
        const result = ran.at(-1)?.result ?? null
        panels.push({ panel, result, error: null, problem: result ? fitProblem(panel.type, result) : '쿼리가 없어요.' })
      } catch (e) {
        panels.push({ panel, result: null, error: e instanceof Error ? e.message : String(e), problem: null })
      }
    }
  } finally {
    await s.close()
  }
  return { dashboard, error: null, panels }
}

/** Every panel runs and fits its type. */
export const dashboardOk = (r: DashboardRun) =>
  !r.error && r.panels.length > 0 && r.panels.every((p) => !p.error && !p.problem)
