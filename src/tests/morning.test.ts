import { describe, expect, it } from 'vitest'
import { freshDisk, testWorkspace } from './helpers'
import { seedCommuteApp } from '../terminal/seed'
import { REPO_DIR } from '../terminal/fs'
import { forgetMorning, morningInfo, readDisk, readMorning, restoreMorning, takeMorning } from '../game/morning'

const run = async (shell: ReturnType<typeof testWorkspace>['shell'], output: string[], line: string) => {
  output.length = 0
  await shell.run(line)
  return output.join('')
}

/** Disk entries in a form that compares by content (the disk may hand back Buffer or Uint8Array). */
const shape = async (disk: Parameters<typeof readDisk>[0]) =>
  (await readDisk(disk)).map((e) => ({ ...e, data: e.data && Buffer.from(e.data).toString('base64') }))

describe('오늘 처음부터 (아침 저장본)', () => {
  it('PC 디스크 · 회사 DB · 세이브를 아침 그대로 되돌리고, 다시 한 횟수를 센다', async () => {
    const disk = freshDisk()
    await seedCommuteApp(disk)
    const { ws, shell, output } = testWorkspace(disk)
    await disk.writeText('/home/intern/run.sh', 'echo hi\n')
    await run(shell, output, 'chmod +x ~/run.sh')
    const place = { name: `morning-test-${Date.now()}`, disk, db: ws.db }
    const membersAtMorning = (await ws.db.query<{ n: number }>('SELECT count(*)::int AS n FROM members'))[0]!.n

    await takeMorning(place, 3, { progress: { day: 3 } })
    expect(morningInfo).toMatchObject({ day: 3, restarts: 0 })
    const morningDisk = await shape(disk)

    // The day goes wrong: a commit on main, a new file, a deleted table row.
    await run(shell, output, 'cd ~/commute-app')
    await disk.writeText(`${REPO_DIR}/oops.txt`, '실수\n')
    await run(shell, output, 'git add .')
    await run(shell, output, 'git commit -m "실수"')
    await ws.db.exec('DELETE FROM members WHERE id <= 10')

    // Another day's copy cannot be used.
    expect(await restoreMorning(place, 4)).toBeNull()

    expect(await restoreMorning(place, 3)).toEqual({ progress: { day: 3 } })
    expect(await shape(disk)).toEqual(morningDisk)
    expect(await disk.exists(`${REPO_DIR}/oops.txt`)).toBe(false)
    expect((await disk.pfs.stat('/home/intern/run.sh')).mode & 0o111).toBeTruthy()
    const log = await run(shell, output, 'git log --oneline')
    expect(log).not.toContain('실수')
    expect(await run(shell, output, 'git status')).toContain('nothing to commit')
    const [{ n }] = await ws.db.query<{ n: number }>('SELECT count(*)::int AS n FROM members')
    expect(n).toBe(membersAtMorning)
    expect(morningInfo).toMatchObject({ day: 3, restarts: 1 })

    // Free and without a limit: the same morning again.
    await disk.writeText('/home/intern/again.txt', '또\n')
    expect(await restoreMorning(place, 3)).not.toBeNull()
    expect(await disk.exists('/home/intern/again.txt')).toBe(false)
    expect((await readMorning(place.name))?.restarts).toBe(2)

    // The next morning replaces the copy.
    await takeMorning(place, 4, { progress: { day: 4 } })
    expect(await restoreMorning(place, 3)).toBeNull()
    expect(morningInfo).toMatchObject({ day: 4, restarts: 0 })

    // A new game throws it away.
    await forgetMorning(place.name)
    expect(await readMorning(place.name)).toBeNull()
    expect(morningInfo.day).toBeNull()
  }, 60_000)
})
