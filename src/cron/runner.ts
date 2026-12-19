import { createShell } from '../terminal/shell'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import type { Workspace } from '../terminal/workspace'
import type { CronExec } from './cron'

/**
 * cron's own shell for one PC: the same disk and database, started in the home folder with only the
 * crontab's variables, and nothing counted as the player's (no command log, no step checks), like the
 * CI runner. Each job gets a fresh shell, so `cd` in one job does not leak into the next.
 */
export function cronRunner(ws: Workspace): CronExec {
  return async (command, env) => {
    let out = ''
    const runner: Workspace = {
      ...{ disk: ws.disk, db: ws.db, sqlHistory: [], pythonRuns: [], cwd: HOME, openFilePath: null, pushes: [] },
      practice: true,
      openFile: () => {},
      afterChange: async () => {},
      commandLog: [],
    }
    const sh = createShell({ write: (t) => (out += t), clear: () => {} }, runner)
    for (const [k, v] of Object.entries(env)) sh.setEnv(k, v)
    const r = await sh.exec(command)
    return { out: plainText(out).replace(/\r/g, ''), code: r.code }
  }
}
