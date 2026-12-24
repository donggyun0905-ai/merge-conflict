import { describe, expect, it } from 'vitest'
import { busCache } from '../missions/busCache'
import { commuteDust } from '../missions/commuteDust'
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
  await disk.writeText(
    edit.file,
    (await disk.readText(edit.file)).replace(edit.find, () => edit.replace),
  )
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

  it('fix: 뒤 띄어쓰기가 없어도 커밋 규칙을 통과한다', async () => {
    const { ws, disk, run } = await setup()
    await run('cd commute-app')
    await run('git switch -c fix/bus')
    await fixBusCache(disk)
    await run('git commit -am "fix:..."')
    expect(await passedSteps(busCache, ws)).toBe(3)
  })

  it('커밋 메시지가 규칙과 다르면 왜 안 되는지 알려 준다', async () => {
    const { ws, disk, run } = await setup()
    await run('cd commute-app')
    await run('git switch -c fix/bus-cache')
    await fixBusCache(disk)
    await run('git commit -am "버스 캐시 수정"')
    const reason = await busCache.steps[2]!.stuck!(ws)
    expect(reason).toContain('버스 캐시 수정')
    expect(reason).toContain('git commit --amend')
  })

  it('push 할 브랜치 이름이 틀리면 지금 브랜치 이름을 알려 준다', async () => {
    const { disk, run } = await setup()
    await run('cd commute-app')
    await run('git switch -c fix/bus')
    await fixBusCache(disk)
    await run('git commit -am "fix: 버스 캐시 10초"')
    const out = await run('git push origin fix/bus-cache')
    expect(out).toContain('src refspec fix/bus-cache does not match any')
    expect(out).toContain("지금 브랜치는 'fix/bus'")
    expect(out).toContain('git push origin fix/bus')
  })

  it('git branch 로 만들기만 하면 아직 옮겨 가지 않았다고 알려 준다', async () => {
    const { run } = await setup()
    await run('cd commute-app')
    expect(await run('git branch fix/bus-cache')).toContain('git switch fix/bus-cache')
  })

  it('어제 push 한 브랜치에서 오늘 일을 하고 있으면 새 브랜치를 따라고 알려 준다', async () => {
    const { ws, disk, run } = await setup()
    await run('cd commute-app')
    await run('git switch -c fix/dust-grade')
    const dust = commuteDust.solution.find((s) => s.edit)!.edit!
    await disk.writeText(dust.file, (await disk.readText(dust.file)).replace(dust.find, dust.replace))
    await run('git commit -am "fix: 미세먼지 좋음 기준"')
    await run('git push origin fix/dust-grade')
    expect(await passedSteps(busCache, ws)).toBe(0)
    expect(await busCache.steps[0]!.stuck!(ws)).toBeNull() // just arrived: nothing to say yet
    await fixBusCache(disk)
    const reason = await busCache.steps[0]!.stuck!(ws)
    expect(reason).toContain('어제 브랜치(fix/dust-grade)')
    expect(reason).toContain('git switch main')
    // Following it carries the edit over and passes the step.
    await run('git switch main')
    await run('git switch -c fix/bus-cache')
    expect(await passedSteps(busCache, ws)).toBe(2)
  })
})
