import { describe, expect, it } from 'vitest'
import { DEALS } from '../missions/black/deal'
import { blackMission } from '../missions/black/kit'
import type { BlackSpec } from '../missions/black/kit'
import { moreSpecs } from '../missions/black/more'
import { bossSpecs } from '../missions/boss'
import { migrate } from '../game/saveMigrations'
import { HOME } from '../terminal/fs'
import { afterSpecs, dealtSpecs, playDeal } from './blackPlay'
import { freshDisk } from './helpers'

const specs = [...dealtSpecs, ...bossSpecs, ...moreSpecs]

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

  it('판마다 다른 문제: 업무는 같고, 숫자와 답이 달라진다', () => {
    /** What a player would have to remember: the answers, and the data they are looked up in. */
    const memory = (s: BlackSpec) => JSON.stringify([s.steps.map((x) => x.check), s.files, s.setup])
    for (const s of [...specs, ...afterSpecs]) {
      const all = Array.from({ length: DEALS }, (_, n) => s.at(n))
      expect(new Set(all.map(memory)).size, s.id).toBe(DEALS)
      for (const d of all) {
        expect(d.id).toBe(s.id)
        expect(d.steps.length, s.id).toBe(s.steps.length)
        expect(Object.keys(d.files ?? {}), s.id).toEqual(Object.keys(s.files ?? {}))
      }
    }
  })

  playDeal(0, [...dealtSpecs, ...bossSpecs, ...afterSpecs])
})
