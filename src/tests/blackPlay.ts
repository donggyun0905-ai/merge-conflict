import { expect, it } from 'vitest'
import type { BankStep } from '../data/bank/types'
import type { Dealt } from '../missions/black/deal'
import { blackMission } from '../missions/black/kit'
import type { BlackSpec } from '../missions/black/kit'
import { comebackSpecs } from '../missions/black/comeback'
import { deepSpecs } from '../missions/black/deep'
import { hardLead } from '../missions/black/hardLead'
import { hardLead2 } from '../missions/black/hardLead2'
import { hardMid } from '../missions/black/hardMid'
import { hardMid2 } from '../missions/black/hardMid2'
import { hardSenior } from '../missions/black/hardSenior'
import { hardSenior2 } from '../missions/black/hardSenior2'
import { hellIncidentSpecs } from '../missions/black/hellIncidents'
import { runSql } from '../sql/console'
import { plainText } from '../terminal/io'
import { HOME } from '../terminal/fs'
import type { MissionDef } from '../missions/types'
import { freshDisk, testWorkspace } from './helpers'

/** The jobs written once for every deal (missions/black/deal.ts). */
export const dealtSpecs: Dealt[] = [
  ...Object.values(deepSpecs).flat(),
  ...hardMid,
  ...hardMid2,
  ...hardSenior,
  ...hardSenior2,
  ...hardLead,
  ...hardLead2,
]
export const afterSpecs: Dealt[] = [...hellIncidentSpecs, ...comebackSpecs]

const word = (a: string) => new RegExp(`(^|[^\\w.])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\w.]|$)`, 'm')
/** Plays every job as `deal` hands it out: no step passes before it is solved, and none breaks later. */
export function playDeal(deal: number, specs: (BlackSpec | Dealt)[]) {
  playJobs(
    specs.map((s) => ('at' in s ? s.at(deal) : s)),
    (spec) => ({ def: blackMission(spec), dir: `${HOME}/black/${spec.id}` }),
  )
}

/** The same walk for jobs handed out elsewhere (본사): `place` says how one becomes a mission, and its folder. */
export function playJobs(specs: BlackSpec[], place: (spec: BlackSpec) => { def: MissionDef; dir: string }) {
  for (const spec of specs)
    it(`${spec.id} 단계마다: 풀기 전엔 아니고, 풀면 되며, 앞 단계도 그대로다`, async () => {
      const { def, dir } = place(spec)
      const disk = freshDisk()
      await def.setup(disk)
      const t = testWorkspace(disk)
      await def.setupDb?.(t.ws.db)
      t.ws.cwd = dir
      const play = async (s: BankStep): Promise<string> => {
        if ('sh' in s) {
          const from = t.output.length
          await t.shell.run(s.sh)
          return `$ ${s.sh}\n${plainText(t.output.slice(from).join(''))}`
        }
        if ('sql' in s) {
          const { results, error } = await runSql(t.ws, s.sql)
          return error ?? JSON.stringify(results.map((r) => r.rows))
        }
        const path = `${dir}/${s.edit.file}`
        const text = await disk.readText(path)
        expect(text, path).toContain(s.edit.find)
        await disk.writeText(
          path,
          text.replace(s.edit.find, () => s.edit.replace),
        )
        return ''
      }
      for (const [i, step] of spec.steps.entries()) {
        expect(await def.steps[i]!.check(t.ws), `${i + 1}단계 풀기 전`).toBe(false)
        const out: string[] = []
        for (const x of step.solve) out.push(await play(x))
        if (process.env.SHOW) console.log(out.join('\n'))
        expect(await def.steps[i]!.check(t.ws), `${i + 1}단계 풀이 뒤: ${step.label}\n${out.join('\n')}`).toBe(true)
        // An answer worked out from the job's data here is the one a player sees when they look it up.
        const looked =
          step.solve.some((x) => 'sql' in x && /^\s*select/i.test(x.sql)) &&
          step.solve.some((x) => 'sh' in x && /^echo .*> answers/.test(x.sh))
        for (const c of looked ? step.check : []) {
          const answers = 'answer' in c ? [String(c.answer)] : 'lines' in c ? c.lines.equals : []
          for (const a of answers) expect(out.join('\n'), step.label).toMatch(word(a))
        }
        for (let j = 0; j < i; j++) expect(await def.steps[j]!.check(t.ws), `${j + 1}단계가 깨짐`).toBe(true)
      }
    }, 120_000)
}
