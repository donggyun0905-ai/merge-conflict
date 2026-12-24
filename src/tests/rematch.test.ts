import { beforeEach, describe, expect, it } from 'vitest'
import { startBlack } from '../game/black'
import { gallery } from '../game/gallery'
import { leavePractice, practice, practiceWorkspace as ws, startPractice } from '../game/practice'
import { closeRematchScene, rematch, rematchFight, rematchScene } from '../game/rematch'
import { initialProgress, store } from '../game/store'
import { inPlay } from '../missions/black/deal'
import { bossSpecs } from '../missions/boss'
import { runSql } from '../sql/console'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { createShell } from '../terminal/shell'

const ID = 'boss-frost'
const dir = `${HOME}/black/${ID}`

async function sh(line: string) {
  let out = ''
  ws.cwd = dir
  await createShell({ write: (s) => (out += s), clear: () => {} }, ws).run(line)
  await ws.afterChange()
  return plainText(out)
}

async function win() {
  for (const step of inPlay(bossSpecs.find((s) => s.id === ID)!).steps)
    for (const x of step.solve) {
      if ('sh' in x) await sh(x.sh)
      else if ('sql' in x) await runSql(ws, x.sql)
      else {
        const path = `${dir}/${x.edit.file}`
        await ws.disk.writeText(
          path,
          (await ws.disk.readText(path)).replace(x.edit.find, () => x.edit.replace),
        )
      }
      await ws.afterChange()
    }
}

beforeEach(() => {
  Object.assign(store, initialProgress())
  startBlack()
  leavePractice()
})

describe('보스 재도전', { timeout: 60_000 }, () => {
  it('함정 없이 이기면 완승이 남고, 하던 일과 본 싸움은 그대로다', async () => {
    store.records[ID] = { doneAt: 'Day 8', runs: 0, stars: 0, bestSeconds: null, bestCommands: null }
    const work = JSON.stringify([store.work, store.boss.id, store.condition])
    await startPractice(ID, { fight: true })
    expect(rematchScene.kind).toBe('intro')
    closeRematchScene()
    expect(rematchFight.value).toMatchObject({ hp: 100, mind: 3, step: 0, lost: false })
    expect(await sh('boss')).toContain('서리안')
    await win()
    expect(practice.status).toBe('done')
    expect(practice.result?.flawless).toBe(true)
    expect(rematchScene.kind).toBe('win')
    expect(store.boss.flawless).toEqual([ID])
    expect(store.records[ID].runs).toBe(1)
    expect(JSON.stringify([store.work, store.boss.id, store.condition])).toBe(work)
  })

  it('함정에 걸리면 정신력을 잃고, 다 잃으면 끝나며 바로 다시 싸울 수 있다', async () => {
    await startPractice(ID, { fight: true })
    closeRematchScene()
    for (const mind of [2, 1, 0]) {
      await sh('rm test_fee.py')
      expect(rematchScene.kind).toBe('trap')
      expect(rematch.mind).toBe(mind)
      expect(await ws.disk.exists(`${dir}/test_fee.py`)).toBe(true)
      closeRematchScene()
    }
    expect(rematchScene.kind).toBe('lose')
    expect(practice.status).toBe('done')
    expect(practice.result).toBeNull()
    expect(store.boss.lostDay).toBeNull()

    await startPractice(ID, { fight: true })
    expect(rematchFight.value).toMatchObject({ hp: 100, mind: 3, lost: false })
    // One trap on the way: won, but not 완승. In the gallery the slot stays as it was.
    await startPractice(ID, { fight: true, gallery: true })
    await sh('rm test_fee.py')
    await win()
    expect(practice.result?.flawless).toBe(false)
    expect(gallery.missions[ID]!.flawless).toBeUndefined()
    expect(store.records[ID]).toBeUndefined()
    expect(store.boss.flawless).toEqual([])
  })

  it('문제만 풀 때는 보스가 없고, boss retreat 는 그 판만 끝낸다', async () => {
    await startPractice(ID)
    expect(rematchFight.value).toBeNull()
    expect(await sh('boss')).toContain('싸우는 보스가 없어요')
    await sh('rm test_fee.py')
    expect(rematchScene.kind).toBeNull()

    await startPractice(ID, { fight: true })
    closeRematchScene()
    expect(await sh('boss retreat')).toContain('바로')
    expect(practice.status).toBe('done')
    expect(store.boss.lostDay).toBeNull()
  })
})
