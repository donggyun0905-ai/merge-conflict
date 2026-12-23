import { describe, expect, it } from 'vitest'
import { rankTrack } from '../data/campaign'
import { BOUNDARY_LINE, DIVIDE_LINE, reviewSeojunPr } from '../missions/reviewSeojunPr'
import { PRS_FILE, readPrs } from '../pr/engine'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await reviewSeojunPr.setup(t.ws.disk)
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).replace(/\r/g, '')
  }
  await run('cd ~/commute-app')
  return { ...t, run }
}

describe('리뷰 하기: 이서준의 PR (G-8c)', () => {
  it('시니어 순번 두 번째', () => {
    expect(rankTrack.senior![1]).toBe('review-seojun-pr')
  })

  it('목록 · 보기 · diff · checkout 으로 읽는다', async () => {
    const t = await ready()
    expect(await t.run('gh pr list')).toContain('이서준 (리뷰 요청: 나)')
    expect(await t.run('gh pr view 101')).toContain('gh pr review 101')
    const diff = await t.run('gh pr diff 101')
    expect(diff).toContain('+++ b/src/DustAlertService.java')
    expect(diff).toContain('+        if (avg >= BAD_FROM - 1) {')
    await t.run('gh pr checkout 101')
    expect(await t.run('cat -n src/DustAlertService.java')).toContain(`${BOUNDARY_LINE}`)
    expect(DIVIDE_LINE + 1).toBe(BOUNDARY_LINE)
  })

  it('내 PR 이 먼저 있어 번호가 달라져도, 브랜치 이름으로 보는 정답 순서가 통한다', async () => {
    const t = await ready()
    const [pr] = await readPrs(t.ws.disk)
    const mine = { ...pr!, number: 102, branch: 'fix/mine', author: undefined }
    await t.ws.disk.writeText(PRS_FILE, JSON.stringify([mine, { ...pr!, number: 103 }]))
    for (const s of reviewSeojunPr.solution) for (const c of s.commands ?? []) await t.run(c)
    expect(await passedSteps(reviewSeojunPr, t.ws)).toBe(reviewSeojunPr.steps.length)
    expect(await t.run('gh pr view 9')).toContain('number of 9')
    expect(await t.run('gh pr view nope/x')).toContain('branch "nope/x"')
  })

  it('버그가 있는데 승인하면 결론 단계가 막히고, 다시 변경 요청하면 된다', async () => {
    const t = await ready()
    await t.run('gh pr diff 101')
    const body = `L${BOUNDARY_LINE}: 80 도 알림이 가요. L${DIVIDE_LINE}: 비어 있으면 0 으로 나눠요. 테스트 좋아요.`
    await t.run(`gh pr review 101 --approve -b '${body}'`)
    expect(await passedSteps(reviewSeojunPr, t.ws)).toBe(5)
    const verdict = reviewSeojunPr.steps.find((s) => s.id === 'verdict')!
    expect(await verdict.stuck!(t.ws)).toContain('승인')
    expect(await t.run(`gh pr review 101 --request-changes -b ''`)).toContain('body cannot be blank')
    await t.run(`gh pr review 101 --request-changes -b '${body}'`)
    expect(await passedSteps(reviewSeojunPr, t.ws)).toBe(reviewSeojunPr.steps.length)
  })

  it('줄 번호 없이 "버그 있어요" 만 쓰면 버그 단계는 통과하지 않는다', async () => {
    const t = await ready()
    await t.run('gh pr diff 101')
    await t.run(`gh pr review 101 --request-changes -b '경계값이랑 빈 목록이 이상해요. 좋아요.'`)
    expect(await passedSteps(reviewSeojunPr, t.ws)).toBe(2)
  })

  it('내 PR 은 gh pr review 로 승인할 수 없다', async () => {
    const t = await ready()
    await t.run(
      'git switch main && git switch -c fix/x && echo x >> README.md && git commit -am "fix: x" && git push origin fix/x',
    )
    await t.run('gh pr create --title "fix: x" --body "x"')
    expect(await t.run('gh pr review 102 --approve')).toContain('your own pull request')
  })
})
