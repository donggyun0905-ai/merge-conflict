import { passes, runSetup } from '../bank/run'
import { clearDailyData } from '../daily/data'
import { dropDailyTables } from '../daily/sql'
import type { DailyCtx } from '../daily/types'
import { HOME } from '../../terminal/fs'
import type { Disk } from '../../terminal/fs'
import type { Workspace } from '../../terminal/workspace'
import type { HardMission } from './types'

export const HARD_DIR = `${HOME}/hard`
export const HARD_PREFIX = 'hard'

export const hardCtx = (ws: Workspace, m: HardMission): DailyCtx => ({
  ws,
  dir: `${HARD_DIR}/${m.id}`,
  mongoDb: HARD_PREFIX,
})

async function removeTree(disk: Disk, path: string) {
  if (!(await disk.exists(path))) return
  if (!(await disk.isDir(path))) return disk.pfs.unlink(path)
  for (const name of await disk.pfs.readdir(path)) await removeTree(disk, `${path}/${name}`)
  await disk.pfs.rmdir(path)
}

/** Wipe every hard mission's files and data, then lay out this one from the start. */
export async function layOutHard(ws: Workspace, m: HardMission) {
  const c = hardCtx(ws, m)
  await removeTree(ws.disk, HARD_DIR)
  const runs = ws.pythonRuns
  for (let i = runs.length - 1; i >= 0; i--) if (runs[i]!.script.startsWith(`${HARD_DIR}/`)) runs.splice(i, 1)
  await dropDailyTables(ws.db, HARD_PREFIX)
  await clearDailyData(ws.disk, { redis: true, mongo: true, kafka: true }, HARD_PREFIX)
  await ws.disk.mkdirp(c.dir)
  for (const [path, text] of Object.entries(m.files ?? {})) {
    const full = `${c.dir}/${path}`
    await ws.disk.mkdirp(full.slice(0, full.lastIndexOf('/')))
    await ws.disk.writeText(full, text)
  }
  for (const s of m.setup ?? []) await runSetup(c, s)
}

/** Whether step `i` holds now. */
export const stepHolds = (ws: Workspace, m: HardMission, i: number) =>
  passes(hardCtx(ws, m), m.steps[i]!.check, m.files)
