import { describe, expect, it } from 'vitest'
import { condition, readRuns, triggers } from '../ci/engine'
import { rankTrack } from '../data/campaign'
import { CI_REPO, RED_BRANCH, ciTraining } from '../missions/training/ci'
import { REPO_DIR } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { seedCommuteApp } from '../terminal/seed'
import { freshDisk, testWorkspace } from './helpers'

const WORKFLOW = `name: CI
on:
  push:
    branches: ['**']
jobs:
  lint:
    name: 형식 검사
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: 디버그 출력 금지
        run: |
          grep -rn "System.out.println" src && exit 1
          echo 깨끗해요
  test:
    needs: lint
    runs-on: ubuntu-latest
    env:
      GREETING: 안녕
    steps:
      - uses: actions/checkout@v4
      - name: 테스트
        run: |
          cd src
          ls DustService.java
          echo "$GREETING CI=$CI"
      - name: 실패하면만
        if: failure()
        run: echo 실패 알림
`

async function ready() {
  const t = testWorkspace(freshDisk())
  await seedCommuteApp(t.ws.disk)
  t.ws.cwd = REPO_DIR
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).replace(/\r/g, '')
  }
  await run('git config --global user.name 김인턴')
  await run('git config --global user.email intern@dativus.example')
  return { ...t, run }
}

async function addWorkflow(t: Awaited<ReturnType<typeof ready>>, text = WORKFLOW) {
  await t.ws.disk.mkdirp(`${REPO_DIR}/.github/workflows`)
  await t.ws.disk.writeText(`${REPO_DIR}/.github/workflows/ci.yml`, text)
  await t.run('git switch -c ci/setup')
  await t.run('git add .github')
  await t.run('git commit -m "ci: 워크플로 추가"')
}

describe('CI 엔진 (G-3a)', () => {
  it('브랜치 필터와 if 식', () => {
    expect(triggers({ push: { branches: ['main'] } }, 'main')).toBe(true)
    expect(triggers({ push: { branches: ['main'] } }, 'fix/a')).toBe(false)
    expect(triggers({ push: { branches: ['fix/*'] } }, 'fix/a')).toBe(true)
    expect(triggers({ push: { branches: ['fix/*'] } }, 'fix/a/b')).toBe(false)
    expect(triggers({ push: { 'branches-ignore': ['main'] } }, 'main')).toBe(false)
    expect(triggers(['push'], 'x')).toBe(true)
    expect(triggers({ workflow_dispatch: null }, 'x')).toBe(false)
    expect(condition('failure()', true, 'refs/heads/x')).toBe(true)
    expect(condition(undefined, true, 'refs/heads/x')).toBe(false)
    expect(condition("github.ref == 'refs/heads/main'", false, 'refs/heads/main')).toBe(true)
    expect(condition('${{ always() }}', true, '')).toBe(true)
    expect(condition('matrix.os', false, '')).toBeNull()
  })

  it('워크플로가 없는 커밋은 push 해도 아무것도 돌지 않는다', async () => {
    const t = await ready()
    await t.run('git switch -c fix/x')
    await t.ws.disk.writeText(`${REPO_DIR}/a.txt`, 'a\n')
    await t.run('git add a.txt')
    await t.run('git commit -m "a"')
    expect(await t.run('git push origin fix/x')).not.toContain('remote: CI')
    expect(await t.run('gh run list')).toContain('아직 실행된 워크플로가 없어요')
  })

  it('push 하면 잡이 needs 순서로 돌고, 줄마다 셸에서 실행된다 (cd · env 가 이어진다)', async () => {
    const t = await ready()
    await addWorkflow(t)
    expect(await t.run('git push origin ci/setup')).toContain('remote: CI CI #1 통과')
    const [run] = await readRuns(t.ws.disk)
    expect(run!.jobs.map((j) => [j.id, j.status])).toEqual([
      ['lint', 'success'],
      ['test', 'success'],
    ])
    const log = await t.run('gh run view 1 --log')
    expect(log).toContain('깨끗해요')
    expect(log).toContain('안녕 CI=true')
    expect(log).toContain('HEAD is now at')
    expect(await t.run('gh run list')).toMatch(/✓\s+ci: 워크플로 추가/)
    // The runner works in its own copy: the player's folder has no new files.
    expect(await t.ws.disk.exists(`${REPO_DIR}/src/ci`)).toBe(false)
  })

  it('실패한 줄에서 멈추고 (bash -e), 뒤 잡은 건너뛰며, --log-failed 는 실패 단계만', async () => {
    const t = await ready()
    await addWorkflow(t)
    await t.ws.disk.writeText(`${REPO_DIR}/src/Debug.java`, 'class Debug { void x() { System.out.println("x"); } }\n')
    await t.run('git add src/Debug.java')
    await t.run('git commit -m "debug"')
    expect(await t.run('git push origin ci/setup')).toContain('실패')
    const run = (await readRuns(t.ws.disk)).at(-1)!
    expect(run.jobs.map((j) => j.status)).toEqual(['failure', 'skipped'])
    const failed = await t.run(`gh run view ${run.id} --log-failed`)
    expect(failed).toContain('System.out.println')
    expect(failed).toContain('exit code 1')
    expect(failed).not.toContain('깨끗해요')
    expect(await t.run(`gh run view ${run.id}`)).toContain('X 디버그 출력 금지')
  })

  it('YAML 이 깨졌거나 needs 가 없는 잡을 가리키면 실행이 바로 실패로 남는다', async () => {
    const t = await ready()
    await addWorkflow(t, 'name: CI\non: push\njobs:\n  a:\n    needs: b\n    steps:\n      - run: echo hi\n')
    await t.run('git push origin ci/setup')
    expect(await t.run('gh run view 1')).toContain("needs 'b' 가 없어요")
    await t.ws.disk.writeText(`${REPO_DIR}/.github/workflows/ci.yml`, 'jobs: [oops\n')
    await t.run('git commit -am "broken"')
    await t.run('git push origin ci/setup')
    expect(await t.run('gh run view 2')).toContain('YAML 문법 오류')
  })

  it('gh run rerun 은 같은 커밋으로 다시 돌린다', async () => {
    const t = await ready()
    await addWorkflow(t)
    await t.run('git push origin ci/setup')
    expect(await t.run('gh run rerun 1')).toContain('시도 2')
    expect((await readRuns(t.ws.disk))[0]!.attempt).toBe(2)
    expect(await t.run('gh run view 9 || echo 없음')).toContain('없음')
  })
})

describe('기초 교육: CI (edu-ci-basics, G-3b)', () => {
  it('연습 저장소의 이서준 브랜치는 빨강이고, --log-failed 는 번호 없이 최근 실행을 본다', async () => {
    const t = testWorkspace(freshDisk())
    await ciTraining.setup(t.ws.disk)
    const run = async (line: string) => {
      t.output.length = 0
      await t.shell.run(line)
      return plainText(t.output.join('')).replace(/\r/g, '')
    }
    await run('cd ~/ci-practice')
    await run(`git switch ${RED_BRANCH}`)
    expect(await run(`git push origin ${RED_BRANCH}`)).toContain('실패')
    const failed = await run('gh run view --log-failed')
    expect(failed).toContain('grade.normal.max=80')
    expect(failed).toContain('exit code 1')
    // Starting the lesson again forgets this repository's runs.
    await ciTraining.setup(t.ws.disk)
    expect((await readRuns(t.ws.disk)).filter((r) => r.dir === CI_REPO)).toEqual([])
  })

  it('주니어 API 업무들 앞 (ERD 업무 다음) 에 나온다', () => {
    const junior = rankTrack.junior!
    expect(junior.indexOf('edu-ci-basics')).toBe(junior.indexOf('erd-meeting-rooms') + 1)
    expect(junior.indexOf('edu-ci-basics')).toBeLessThan(junior.indexOf('api-contract-break'))
  })
})
