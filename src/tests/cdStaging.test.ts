import { describe, expect, it } from 'vitest'
import { readDeploys } from '../ci/deploy'
import { readRuns } from '../ci/engine'
import { rankTrack } from '../data/campaign'
import {
  BAD_URL,
  GOOD_URL,
  PROD_JOB,
  PROPS,
  REPO,
  STAGED,
  WORKFLOW,
  WORKFLOW_PATH,
  cdStagingFirst,
  pipelineProblem,
} from '../missions/cdStagingFirst'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await cdStagingFirst.setup(t.ws.disk)
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).replace(/\r/g, '')
  }
  await run('cd ~/commute-release')
  return { ...t, run }
}

const APPROVE =
  "gw change request --what '맑은 출근길 API 1.5.0 운영 배포' --impact '맑은 출근길 API 전체, 1분 재시작' --rollback '이전 버전 1.4.2 로 롤백'"

describe('CD: 스테이징 먼저 (G-3d)', () => {
  it('시니어 순번에서 게이트웨이 다음', () => {
    const s = rankTrack.senior!
    expect(s.indexOf('cd-staging-first')).toBe(s.indexOf('gateway-rate-limit') + 1)
  })

  it('사람이 손으로 deploy 하면 거절', async () => {
    const t = await ready()
    expect(await t.run('deploy production')).toContain('사람이 손으로 배포하지 않아요')
    expect((await readDeploys(t.ws.disk)).current.production?.version).toBe('1.4.2')
  })

  it('스테이징 · 스모크 판정', () => {
    expect(pipelineProblem(WORKFLOW)).toContain('staging')
    const staged = WORKFLOW.replace(PROD_JOB, STAGED)
    expect(pipelineProblem(staged)).toBeNull()
    expect(pipelineProblem(staged.replace(/curl -fsS/g, 'curl -s'))).toContain('스모크')
    expect(pipelineProblem(staged.replace('    needs: smoke', '    needs: staging'))).toContain('기다리지')
  })

  it('옛 워크플로로 push 하면 승인이 없어서 운영 잡이 막히고, 승인 뒤 다시 돌리면 깨진 버전이 운영에 나간다', async () => {
    const t = await ready()
    const out = await t.run('git push origin release/1.5.0')
    expect(out).toContain('실패')
    const [run] = (await readRuns(t.ws.disk)).filter((r) => r.dir === REPO)
    expect(run!.jobs.find((j) => j.id === 'production')!.steps[0]!.log).toContain('변경 요청')
    expect((await readDeploys(t.ws.disk)).current.production?.version).toBe('1.4.2')
    await t.run(APPROVE)
    await t.run(`gh run rerun ${run!.id}`)
    expect((await readDeploys(t.ws.disk)).current.production?.healthy).toBe(false)
    expect(await t.run('curl -s https://commute.dativus.internal/api/stations')).toContain('JDBC')
    expect(await cdStagingFirst.steps[1]!.stuck!(t.ws)).toContain('운영에 나갔어요')
  })

  it('스테이징 먼저면 오타가 스테이징에서 멈추고, 고치고 승인받으면 운영에 나간다', async () => {
    const t = await ready()
    const path = `${REPO}/${WORKFLOW_PATH}`
    await t.ws.disk.writeText(path, (await t.ws.disk.readText(path)).replace(PROD_JOB, STAGED))
    await t.run('git commit -am "ci: 스테이징 먼저"')
    await t.run('git push origin release/1.5.0')
    const first = (await readRuns(t.ws.disk)).filter((r) => r.dir === REPO).at(-1)!
    expect(first.jobs.map((j) => `${j.id}:${j.status}`)).toEqual([
      'test:success',
      'staging:success',
      'smoke:failure',
      'production:skipped',
    ])
    expect(await t.run('curl -s https://commute-staging.dativus.internal/actuator/health')).toContain('5433')
    expect(await passedSteps(cdStagingFirst, t.ws)).toBe(2)

    const props = `${REPO}/${PROPS}`
    await t.ws.disk.writeText(props, (await t.ws.disk.readText(props)).replace(BAD_URL, GOOD_URL))
    await t.run('git commit -am "fix: DB 포트"')
    await t.run('git push origin release/1.5.0')
    const second = (await readRuns(t.ws.disk)).filter((r) => r.dir === REPO).at(-1)!
    expect(second.jobs.find((j) => j.id === 'smoke')!.status).toBe('success')
    expect(second.jobs.find((j) => j.id === 'production')!.status).toBe('failure')
    expect(await passedSteps(cdStagingFirst, t.ws)).toBe(3)

    await t.run(APPROVE)
    await t.run(`gh run rerun ${second.id}`)
    expect(await t.run('curl -s https://commute.dativus.internal/api/version')).toContain('"version":"1.5.0"')
    expect(await passedSteps(cdStagingFirst, t.ws)).toBe(6)
  })
})
