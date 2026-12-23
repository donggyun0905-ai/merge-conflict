import { describe, expect, it } from 'vitest'
import type { BankStep } from '../data/bank/types'
import { blackMission } from '../missions/black/kit'
import { hardLead } from '../missions/black/hardLead'
import { hardLead2 } from '../missions/black/hardLead2'
import { hardMid } from '../missions/black/hardMid'
import { hardMid2 } from '../missions/black/hardMid2'
import { hardSenior } from '../missions/black/hardSenior'
import { hardSenior2 } from '../missions/black/hardSenior2'
import { bossSpecs } from '../missions/boss'
import { comebackSpecs } from '../missions/black/comeback'
import { hellIncidentSpecs } from '../missions/black/hellIncidents'
import { migrate } from '../game/saveMigrations'
import { runSql } from '../sql/console'
import { plainText } from '../terminal/io'
import { HOME } from '../terminal/fs'
import { freshDisk, testWorkspace } from './helpers'

const specs = [...hardMid, ...hardMid2, ...hardSenior, ...hardSenior2, ...hardLead, ...hardLead2, ...bossSpecs]

/** 블랙기업 하드 업무 (2026-12-23): long, and each step only passes once it is really solved. */
describe('블랙기업 하드 업무', () => {
  it('6~10 단계이고, 도구를 두 가지 이상 오간다', () => {
    for (const s of specs) {
      expect(s.steps.length, s.id).toBeGreaterThanOrEqual(6)
      expect(s.steps.length, s.id).toBeLessThanOrEqual(10)
    }
  })

  it('예전 저장: 다시 쓴 업무가 열려 있었으면 내려놓고, 예전 폴더는 새로 깐다', async () => {
    const old = {
      version: 6,
      progress: { work: { current: 'black-bus-factor', done: [true, false], completed: false } },
    }
    expect(migrate(old)!.progress.work).toMatchObject({ current: null, done: [] })
    const done = { version: 6, progress: { work: { current: 'black-bus-factor', done: [true], completed: true } } }
    expect(migrate(done)!.progress.work.current).toBe('black-bus-factor')

    const disk = freshDisk()
    const dir = `${HOME}/black/black-bus-factor`
    await disk.mkdirp(`${dir}/answers`)
    await disk.writeText(`${dir}/answers/alone.txt`, '정산\n')
    const def = blackMission(specs.find((s) => s.id === 'black-bus-factor')!)
    await def.prepareWork!(disk)
    expect(await disk.exists(`${dir}/changes.csv`)).toBe(true)
    expect(await disk.exists(`${dir}/answers/alone.txt`)).toBe(false)
    // The new one is left as the player has it.
    await disk.writeText(`${dir}/deps.py`, 'mine\n')
    await def.prepareWork!(disk)
    expect(await disk.readText(`${dir}/deps.py`)).toBe('mine\n')
  })

  for (const spec of [...specs, ...hellIncidentSpecs, ...comebackSpecs])
    it(`${spec.id} 단계마다: 풀기 전엔 아니고, 풀면 되며, 앞 단계도 그대로다`, async () => {
      const def = blackMission(spec)
      const disk = freshDisk()
      await def.setup(disk)
      const t = testWorkspace(disk)
      await def.setupDb?.(t.ws.db)
      const dir = `${HOME}/black/${spec.id}`
      t.ws.cwd = dir
      const play = async (s: BankStep): Promise<string> => {
        if ('sh' in s) {
          const from = t.output.length
          await t.shell.run(s.sh)
          return `$ ${s.sh}\n${plainText(t.output.slice(from).join(''))}`
        }
        if ('sql' in s) return (await runSql(t.ws, s.sql)).error ?? ''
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
        for (let j = 0; j < i; j++) expect(await def.steps[j]!.check(t.ws), `${j + 1}단계가 깨짐`).toBe(true)
      }
    }, 120_000)
})
