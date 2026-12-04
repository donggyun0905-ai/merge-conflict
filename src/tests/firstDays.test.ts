import { describe, expect, it } from 'vitest'
import { busCache } from '../missions/busCache'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

/** The first days' Git slips a new player makes, and the ways out of them. */
async function setup() {
  const disk = freshDisk()
  await busCache.setup(disk)
  const t = testWorkspace(disk)
  const run = async (line: string) => {
    const from = t.output.length
    await t.shell.run(line)
    return plainText(t.output.slice(from).join('')).trimEnd()
  }
  return { ...t, disk, run }
}

async function fixBusCache(disk: Awaited<ReturnType<typeof setup>>['disk']) {
  const edit = busCache.solution.find((s) => s.edit)!.edit!
  await disk.writeText(edit.file, (await disk.readText(edit.file)).replace(edit.find, edit.replace))
}

describe('처음 며칠의 Git 실수 되돌리기', { timeout: 60_000 }, () => {
  it('커밋 메시지를 틀렸으면 --amend 로 고치고, 업무 단계도 통과한다', async () => {
    const { ws, disk, run } = await setup()
    await run('cd commute-app')
    await run('git switch -c fix/bus-cache')
    await fixBusCache(disk)
    await run('git commit -am "버스 캐시 수정"')
    expect(await passedSteps(busCache, ws)).toBe(2)
    const before = await run('git log --oneline')

    const out = await run('git commit --amend -m "fix: 버스 도착 캐시 10초로 단축"')
    expect(out).toContain('fix: 버스 도착 캐시 10초로 단축')
    expect(out).toContain('마지막 커밋을 고쳤어요')
    const after = await run('git log --oneline')
    expect(after.split('\n')).toHaveLength(before.split('\n').length)
    expect(after).not.toContain('버스 캐시 수정')
    expect(await passedSteps(busCache, ws)).toBe(3)
  })

  it('--amend 만 쓰면 메시지는 그대로 두고 내용을 고친다', async () => {
    const { run } = await setup()
    await run('cd commute-app')
    const last = (await run('git log --oneline')).split('\n')[0]!.slice(8)
    expect(await run('git commit --amend')).toContain(last)
  })

  it('잘못 딴 브랜치는 git branch -D 로 지운다 (main · 지금 브랜치는 못 지움)', async () => {
    const { run } = await setup()
    await run('cd commute-app')
    await run('git branch fix/oops')
    expect(await run('git branch fix/oops')).toContain("a branch named 'fix/oops' already exists")
    expect(await run('git branch -D fix/oops')).toMatch(/^Deleted branch fix\/oops \(was [0-9a-f]{7}\)\.$/)
    expect(await run('git branch')).not.toContain('fix/oops')
    expect(await run('git branch -d main')).toContain('지울 수 없어요')
    await run('git switch -c fix/here')
    expect(await run('git branch -D fix/here')).toContain('지금 있는 브랜치')
    expect(await run('git branch -D nope')).toContain("branch 'nope' not found")
  })

  it('이미 들어와 있는 폴더로 cd 하면 그렇다고 알려 준다', async () => {
    const { run } = await setup()
    await run('cd commute-app')
    const out = await run('cd commute-app')
    expect(out).toContain('그런 디렉터리가 없습니다')
    expect(out).toContain('이미 commute-app 안에 있어요')
  })
})
