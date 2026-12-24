import { describe, expect, it } from 'vitest'
import { blackMission } from '../missions/black/kit'
import { moreSpecs } from '../missions/black/more'
import { HOME } from '../terminal/fs'
import { freshDisk, testWorkspace } from './helpers'

/** A hard job as it is dealt first, with its folder. */
async function start(id: string) {
  const spec = moreSpecs.map((d) => d.at(0)).find((s) => s.id === id)!
  const def = blackMission(spec)
  const disk = freshDisk()
  await def.setup(disk)
  const t = testWorkspace(disk)
  const dir = `${HOME}/black/${id}`
  t.ws.cwd = dir
  const step = def.steps.find((s) => s.label.includes('AFTER.md'))
  return { spec, def, t, dir, step }
}

describe('하드: 막혔을 때 무엇이 빠졌는지', () => {
  it('글로 남기는 단계는 힌트가 줄 첫머리를 알려 주고, 빠진 줄을 짚는다', async () => {
    const { t, dir, step } = await start('black-wide-delete')
    expect(step).toBeTruthy()
    for (const head of ['무슨 일:', '되살린 방법:', '다음부터:']) expect(step!.hint).toContain(head)
    expect(await step!.stuck!(t.ws)).toBeNull()
    await t.ws.disk.writeText(`${dir}/AFTER.md`, '무슨 일: 너무 많이 지웠다\n다음부터: 먼저 센다\n')
    expect(await step!.stuck!(t.ws)).toContain('되살린 방법:')
  })
})
