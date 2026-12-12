import { describe, expect, it } from 'vitest'
import { readPrs } from '../pr/engine'
import { REPO_DIR } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { seedCommuteApp } from '../terminal/seed'
import { freshDisk, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await seedCommuteApp(t.ws.disk)
  t.ws.cwd = REPO_DIR
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).replace(/\r/g, '')
  }
  return { ...t, run }
}

const BUS = `${REPO_DIR}/src/BusService.java`

describe('PR 과 리뷰 (G-8a)', () => {
  it('push 전에는 PR 을 못 만들고, 만들면 바로 리뷰가 달린다', async () => {
    const t = await ready()
    await t.run('git switch -c fix/bus')
    const text = await t.ws.disk.readText(BUS)
    await t.ws.disk.writeText(BUS, text.replace('new Cache<>(30)', 'new Cache<>(10)'))
    await t.run('git commit -am "fix: 캐시 10초"')
    expect(await t.run('gh pr create --title "fix: 캐시 10초"')).toContain('must first push')
    await t.run('git push origin fix/bus')
    const made = await t.run('gh pr create --fill')
    expect(made).toContain('/pull/101')
    expect(made).toContain('박지훈 변경 요청')
    const view = await t.run('gh pr view --comments')
    expect(view).toContain('src/BusService.java:5')
    expect(view).toContain('CACHE_SECONDS = 10')
    expect(await t.run('gh pr create --fill')).toContain('already exists: #101')
    expect(await t.run('gh pr checks')).toContain("no checks reported on the 'fix/bus' branch")
    expect(await t.run('gh pr merge 101')).toContain('팀장만 머지')
  })

  it('고쳐서 push 하면 다시 리뷰하고, 코멘트는 해결되며 승인된다', async () => {
    const t = await ready()
    await t.run('git switch -c fix/bus')
    const text = await t.ws.disk.readText(BUS)
    await t.ws.disk.writeText(BUS, text.replace('new Cache<>(30)', 'new Cache<>(10)'))
    await t.run('git commit -am "fix: 캐시 10초"')
    await t.run('git push origin fix/bus')
    await t.run('gh pr create --title "fix: 캐시 10초" --body "느린 도착 정보"')
    await t.ws.disk.writeText(
      BUS,
      (await t.ws.disk.readText(BUS)).replace(
        '    private final Cache<String, BusArrival> cache = new Cache<>(10); // seconds',
        '    private static final int CACHE_SECONDS = 10;\n\n    private final Cache<String, BusArrival> cache = new Cache<>(CACHE_SECONDS);',
      ),
    )
    await t.run('git commit -am "refactor: 상수로"')
    expect(await t.run('git push origin fix/bus')).toContain('PR #101 리뷰: 박지훈 승인')
    const [pr] = await readPrs(t.ws.disk)
    expect(pr!.state).toBe('approved')
    expect(pr!.reviews[0]!.comments[0]!.resolved).toBe(true)
    expect(await t.run('gh pr view 101 --comments')).toContain('[해결됨]')
    expect(await t.run('gh pr list')).toMatch(/#101\s+fix: 캐시 10초\s+fix\/bus\s+승인됨/)
  })

  it('남이 바꾼 줄이 아니라 이 PR 이 바꾼 줄만 본다, 문제가 없으면 바로 승인', async () => {
    const t = await ready()
    await t.run('git switch -c docs/readme')
    await t.ws.disk.writeText(`${REPO_DIR}/README.md`, '# 맑은 출근길\n')
    await t.run('git commit -am "docs: README 줄이기"')
    await t.run('git push origin docs/readme')
    expect(await t.run('gh pr create --fill')).toContain('박지훈 승인')
  })

  it('-m 을 두 번 쓰면 두 번째가 커밋 본문이 된다', async () => {
    const t = await ready()
    await t.run('git switch -c fix/x')
    await t.ws.disk.writeText(`${REPO_DIR}/a.txt`, 'a\n')
    await t.run('git add a.txt')
    await t.run('git commit -m "fix: a" -m "왜냐하면"')
    expect(await t.run('git log -1')).toContain('왜냐하면')
  })
})
