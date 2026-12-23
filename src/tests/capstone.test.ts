import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { capstoneThemes } from '../data/capstone'
import type { CapstoneTheme } from '../data/capstone'
import {
  cannotSubmit,
  capstone,
  closeCapstone,
  judgeFunction,
  kitBranch,
  modulePath,
  nextRound,
  openCapstone,
  prepareKit,
  qualityChecks,
  roundOn,
  submitCapstone,
  testPath,
  themeFor,
  useCapstoneWorkspace,
} from '../game/capstone'
import { startDay } from '../game/career'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'
import { isContestDay } from '../game/contest'
import { REPO_DIR } from '../terminal/fs'
import { seedCommuteApp } from '../terminal/seed'
import { freshDisk, testWorkspace } from './helpers'

const K = balance.capstone

/** The kit's tests plus one more assert per hidden case's function. */
const moreTests = (t: CapstoneTheme) => t.tests.replace("print('OK')", "assert True  # 경계값 추가\nprint('OK')")

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  setRandom(() => 0.99)
  capstone.phase = 'idle'
})

describe('캡스톤 일정', () => {
  it(`Day ${K.firstDay} 부터 ${K.everyDays}일마다 ${K.days}일간 열린다`, () => {
    expect(roundOn(K.firstDay - 1)).toBeNull()
    expect(roundOn(K.firstDay)).toBe(K.firstDay)
    expect(roundOn(K.firstDay + K.days - 1)).toBe(K.firstDay)
    expect(roundOn(K.firstDay + K.days)).toBeNull()
    expect(roundOn(K.firstDay + K.everyDays + 1)).toBe(K.firstDay + K.everyDays)
    expect(nextRound(1)).toBe(K.firstDay)
    expect(nextRound(K.firstDay + 1)).toBe(K.firstDay + K.everyDays)
  })

  it('코딩 대회 날과 겹치지 않는다 (3년치)', () => {
    for (let day = 1; day <= 3 * 365; day++)
      if (roundOn(day) !== null) expect(isContestDay(day), `Day ${day}`).toBe(false)
  })

  it('회차마다 주제가 돌아가며 나온다', () => {
    const seen = new Set([0, 1, 2, 3].map((k) => themeFor(K.firstDay + k * K.everyDays).id))
    expect(seen.size).toBe(capstoneThemes.length)
  })

  it('개발자 패널로 연 회차는 오늘부터', () => {
    store.career.day = 7
    store.capstone.forcedStart = 7
    expect(roundOn(8)).toBe(7)
    expect(roundOn(7 + K.days)).toBeNull()
  })
})

describe.each(capstoneThemes.map((t) => [t.id, t] as const))('주제 %s', { timeout: 60_000 }, (_, theme) => {
  it('모범 답안은 숨겨진 테스트를 모두 통과, 키트 그대로는 0개', async () => {
    const { ws } = testWorkspace(freshDisk())
    expect(await judgeFunction(ws, theme, theme.reference)).toEqual({
      passed: theme.hidden.length,
      total: theme.hidden.length,
    })
    expect((await judgeFunction(ws, theme, theme.template)).passed).toBe(0)
  })

  it('불러오다 죽는 코드는 0점과 에러를 남긴다', async () => {
    const { ws } = testWorkspace(freshDisk())
    const r = await judgeFunction(ws, theme, 'def broken(:\n')
    expect(r.passed).toBe(0)
    expect(r.error).toContain('SyntaxError')
  })

  it('코드 품질: 키트는 TODO 로 감점, 모범 답안 + 테스트 추가는 만점', () => {
    expect(qualityChecks(theme, theme.template, theme.tests).filter((c) => !c.ok).length).toBeGreaterThan(0)
    expect(qualityChecks(theme, theme.reference, moreTests(theme)).every((c) => c.ok)).toBe(true)
    const noisy = theme.reference.replace('\n\n\ndef', '\nprint("debug")\n\n\ndef')
    expect(qualityChecks(theme, noisy, moreTests(theme)).find((c) => c.label.includes('print'))?.ok).toBe(false)
  })
})

describe('캡스톤 참가 → 발표 → 시상', { timeout: 60_000 }, () => {
  it('키트를 받아 고치고 push, 발표까지 하면 대상', async () => {
    const disk = freshDisk()
    await seedCommuteApp(disk)
    const { ws, shell } = testWorkspace(disk)
    useCapstoneWorkspace(ws)
    store.career.rank = 'junior'
    startDay(K.firstDay)
    const theme = themeFor(K.firstDay)
    await prepareKit(disk, theme)
    expect(await cannotSubmit()).toContain('아직 올린 결과물이 없어요')

    await shell.run('cd ~/commute-app')
    await shell.run(`git switch ${kitBranch(theme)}`)
    await shell.run(`git switch -c capstone/my-${theme.id}`)
    await disk.writeText(`${REPO_DIR}/${modulePath(theme)}`, theme.reference)
    await disk.writeText(`${REPO_DIR}/${testPath(theme)}`, moreTests(theme))
    await shell.run(`python3 ${testPath(theme)}`)
    await shell.run('git add capstone')
    await shell.run('git commit -m "feat: 캡스톤 제출"')
    await shell.run(`git push origin capstone/my-${theme.id}`)
    expect(await cannotSubmit()).toBeNull()

    const cash = store.wallet.cash
    expect(await openCapstone()).toBeNull()
    expect(capstone.phase).toBe('present')
    expect(store.examOpen).toBe(true)
    capstone.answers = theme.presentation.map((q) => q.answer)
    await submitCapstone()
    expect(capstone.phase).toBe('result')
    expect(capstone.record).toMatchObject({ score: 100, rank: 1, prize: K.prizes[0] })
    expect(store.wallet.cash).toBe(cash + K.prizes[0]!)

    const clock = store.clock
    closeCapstone()
    expect(store.examOpen).toBe(false)
    expect(store.clock).toBeGreaterThanOrEqual(clock + K.gameMinutes) // boss lines take a few minutes too
    expect(await cannotSubmit()).toBe('이번 대회는 이미 제출했어요.')
    useCapstoneWorkspace(null)
  })

  it('저장소에 main 이 아직 없으면 키트를 깔지 않고 조용히 넘어간다', async () => {
    await expect(prepareKit(freshDisk(), capstoneThemes[0]!)).resolves.toBeUndefined()
  })

  it('인턴은 참가할 수 없고, 기간이 아니면 안내만', async () => {
    startDay(K.firstDay)
    expect(await cannotSubmit()).toContain('주니어부터')
    store.career.rank = 'junior'
    startDay(K.firstDay + K.days)
    expect(await cannotSubmit()).toContain('기간이 아니')
  })
})
