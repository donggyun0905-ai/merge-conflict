import { describe, expect, it } from 'vitest'
import { RUNS_FILE, readRuns, runSeed, type CiRun } from '../ci/engine'
import { rankTrack } from '../data/campaign'
import {
  FIXED,
  HISTORY,
  LEAK,
  RED_SEED,
  REPO,
  SETTINGS_TEST,
  ciFlakyTest,
  historyLog,
  putsBack,
  testOrder,
} from '../missions/ciFlakyTest'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await ciFlakyTest.setup(t.ws.disk)
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).replace(/\r/g, '')
  }
  await run('cd ~/dust-grade')
  return { ...t, run }
}

/** The "nodeid PASSED/FAILED" lines of a pytest -v log, in order. */
const results = (log: string) =>
  log
    .split('\n')
    .map((l) => /^(test_\S+::\S+) (PASSED|FAILED)/.exec(l.trim()))
    .filter((m) => m)
    .map((m) => `${m![1]} ${m![2]}`)

describe('가끔만 실패하는 CI 테스트 (G-3c)', () => {
  it('미들 순번에서 cherry-pick 다음', () => {
    const mid = rankTrack.mid!
    expect(mid.indexOf('ci-flaky-test')).toBe(mid.indexOf('cherry-pick-hotfix') + 1)
  })

  it('옛 실행 셋은 같은 테스트인데 초록 · 빨강 · 초록 (시드만 다르다)', async () => {
    expect(HISTORY.map(([s]) => historyLog(s).failed)).toEqual([false, true, false])
    expect(HISTORY[1]![0]).toBe(RED_SEED)
    const t = await ready()
    const runs = (await readRuns(t.ws.disk)).filter((r) => r.dir === REPO)
    expect(runs.map((r) => r.status)).toEqual(['success', 'failure', 'success'])
    expect(await t.run(`gh run view ${runs[1]!.id} --log`)).toContain(`Using --randomly-seed=${RED_SEED}`)
    expect(testOrder(RED_SEED)[0]).toMatch(/^test_settings/)
  })

  it('다른 저장소의 실행이 먼저 있어도 번호는 1 부터고, gh run 은 지금 저장소 것만 본다', async () => {
    const t = await ready()
    const runs = await readRuns(t.ws.disk)
    await t.ws.disk.writeText(RUNS_FILE, JSON.stringify(runs.map((r) => ({ ...r, dir: '/home/intern/ci-practice' }))))
    await ciFlakyTest.setup(t.ws.disk)
    const ids = (dir: string, all: CiRun[]) => all.filter((r) => r.dir === dir).map((r) => r.id)
    const now = await readRuns(t.ws.disk)
    expect(ids(REPO, now)).toEqual([1, 2, 3])
    expect(ids('/home/intern/ci-practice', now)).toEqual([1, 2, 3])
    for (const id of [1, 2, 3]) await t.run(`gh run view ${id} --log`)
    expect(await ciFlakyTest.steps[0]!.check(t.ws)).toBe(true)
    await t.run('cd ~')
    expect(await t.run('gh run list')).toContain('git 저장소가 아니에요')
  })

  it('같은 시드면 내 PC 의 pytest 도 로그와 같은 순서 · 같은 결과', async () => {
    const t = await ready()
    for (const [seed] of HISTORY) {
      const out = await t.run(`pytest -v -p randomly --randomly-seed=${seed}`)
      expect(out).toContain(`Using --randomly-seed=${seed}`)
      expect(results(out)).toEqual(results(historyLog(seed).log))
    }
    expect(await t.run('pytest -v -p no:randomly')).toContain('4 passed')
  }, 120_000)

  it('테스트를 끄면 고침 단계가 안 되고 이유를 알려 준다', async () => {
    const t = await ready()
    for (const id of [1, 2, 3]) await t.run(`gh run view ${id} --log`)
    await t.run(`pytest -p randomly --randomly-seed=${RED_SEED}`)
    expect(await passedSteps(ciFlakyTest, t.ws)).toBe(2)
    const path = `${REPO}/${SETTINGS_TEST}`
    const src = await t.ws.disk.readText(path)
    await t.ws.disk.writeText(
      path,
      src.replace(LEAK, `@pytest.mark.skip\n${LEAK}`).replace('import grades', 'import grades, pytest'),
    )
    await t.run(`pytest -p randomly --randomly-seed=${RED_SEED}`)
    expect(await passedSteps(ciFlakyTest, t.ws)).toBe(2)
    expect(await ciFlakyTest.steps[2]!.stuck!(t.ws)).toContain('테스트를 끄거나')
    await t.ws.disk.writeText(path, src.replace(LEAK, FIXED))
    await t.run(`pytest -p randomly --randomly-seed=${RED_SEED}`)
    expect(await passedSteps(ciFlakyTest, t.ws)).toBe(3)
  }, 120_000)

  it('되돌리기 판정: 직접 대입은 안 되고, monkeypatch · finally 는 된다', () => {
    expect(putsBack(LEAK)).toBe(false)
    expect(putsBack(FIXED)).toBe(true)
    expect(putsBack(`${LEAK}\n    try:\n        pass\n    finally:\n        grades.BOUNDARIES['normal'] = 80`)).toBe(
      true,
    )
  })

  it('CI 는 실행 · 시도마다 다른 시드를 준다', () => {
    expect(runSeed(4, 1)).not.toBe(runSeed(5, 1))
    expect(runSeed(4, 1)).not.toBe(runSeed(4, 2))
  })
})
