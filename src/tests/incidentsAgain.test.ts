import { describe, expect, it } from 'vitest'
import { incidents } from '../data/incidents'
import { failIncident, startIncident } from '../game/incidents'
import { store } from '../game/store'
import { mainWorkspace as ws } from '../game/workspaces'
import { missionById } from '../missions'
import { runSql } from '../sql/console'
import { createShell } from '../terminal/shell'
import { prepareMainDisk } from '../terminal/seed'

/** A missed emergency comes back days later: broken again, not as the person who repaired it left it. */
describe('놓친 긴급 상황이 다시 올 때', () => {
  it.each(incidents.map((i) => [i.id, i] as const))(
    '%s: 다시 망가져 있고, 풀이대로 하면 풀린다',
    async (id, def) => {
      await prepareMainDisk()
      const mission = missionById[def.missionId]!
      const steps = async () => {
        const out: boolean[] = []
        for (const s of mission.steps) out.push(await s.check(ws).catch(() => false))
        return out
      }
      const fresh = () => {
        store.incident = null
        ws.commandLog = []
        ws.httpLog = []
      }
      fresh()
      store.incidentLog = {}
      expect(await startIncident(id)).toBe(true)
      await failIncident()
      fresh()
      expect(await startIncident(id)).toBe(true)
      expect(await steps()).not.toEqual(mission.steps.map(() => true))

      const shell = createShell({ write: () => {}, clear: () => {} }, ws)
      await shell.run('cd ~')
      for (const s of mission.solution) {
        for (const c of s.commands ?? []) await shell.run(c)
        for (const q of s.sql ?? []) await runSql(ws, q)
        if (s.edit) {
          const text = await ws.disk.readText(s.edit.file)
          const { replace } = s.edit
          await ws.disk.writeText(
            s.edit.file,
            text.replace(s.edit.find, () => replace),
          )
        }
      }
      expect(await steps()).toEqual(mission.steps.map(() => true))
    },
    60_000,
  )
})
