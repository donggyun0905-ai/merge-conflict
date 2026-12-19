import { createDisk, HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import { createShell } from '../terminal/shell'
import { logCommand } from '../terminal/workspace'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from '../missions'
import { createDb } from '../sql/db'

let diskCount = 0

/** A brand-new, empty disk of its own. */
export function freshDisk(): Disk {
  return createDisk(`test-disk-${Date.now()}-${++diskCount}`, true)
}

/** A workspace like a practice run (with its own in-memory company database), plus the terminal output. */
export function testWorkspace(disk: Disk) {
  const output: string[] = []
  const ws: Workspace = {
    disk,
    db: createDb(`test-db-${++diskCount}`, false),
    sqlHistory: [],
    pythonRuns: [],
    cwd: HOME,
    openFilePath: null,
    pushes: [],
    practice: true,
    openFile(path) {
      this.openFilePath = path
    },
    afterChange: async () => {},
    commandLog: [],
    onCommand(input, kind) {
      logCommand(ws, input, kind)
    },
  }
  const shell = createShell({ write: (s) => output.push(s), clear: () => {} }, ws)
  return { ws, shell, output }
}

/** How many steps from the start pass, in order. */
export async function passedSteps(def: MissionDef, ws: Workspace): Promise<number> {
  let n = 0
  for (const step of def.steps) {
    if (!(await step.check(ws))) break
    n++
  }
  return n
}

/** Let `minutes` of game time pass for cron on this PC (solution steps with `waitMinutes`, G-7c). */
export async function letCronRun(ws: Workspace, minutes: number) {
  const { tickCron } = await import('../cron/cron')
  const { cronRunner } = await import('../cron/runner')
  const t0 = Date.UTC(2026, 2, 3, 9, 0)
  await tickCron(ws.disk, t0, cronRunner(ws))
  await tickCron(ws.disk, t0 + minutes * 60_000, cronRunner(ws))
}
