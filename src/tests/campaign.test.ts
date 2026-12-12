import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { campaign } from '../data/campaign'
import { startDay } from '../game/career'
import { installRules, nextTrackMission } from '../game/rules'
import { initialProgress, store } from '../game/store'
import type { MissionRecord } from '../game/store'
import { setRandom } from '../game/visits'
import { missionById } from '../missions'
import { releaseMerge } from '../missions/releaseMerge'
import { REPO_DIR } from '../terminal/fs'
import { seedCommuteApp } from '../terminal/seed'
import { freshDisk, testWorkspace } from './helpers'

/** Pretend every campaign mission before `day` was finished. */
function finishedBefore(day: number) {
  for (const p of campaign) if (p.day < day) for (const id of p.missions) store.records[id] = done()
}
const done = (): MissionRecord => ({ doneAt: 'Day 1 10:00', runs: 0, stars: 0, bestSeconds: null, bestCommands: null })

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  setRandom(() => 0.99)
})

describe('업무 캠페인', { timeout: 30_000 }, () => {
  it('캠페인의 모든 업무가 실제로 있다', () => {
    for (const plan of campaign) for (const id of plan.missions) expect(missionById[id], id).toBeTruthy()
  })

  it('정해진 날 아침에 그날 업무가 배정된다', () => {
    for (const plan of campaign) {
      Object.assign(store, initialProgress())
      finishedBefore(plan.day)
      startDay(plan.day)
      expect(store.work.current, `Day ${plan.day}`).toBe(plan.missions[0])
    }
  })

  it('주니어가 되면 다음 날부터 주니어 업무가 하나씩 온다', () => {
    store.career.rank = 'junior'
    finishedBefore(30)
    startDay(30)
    // 이슈 트래커 교육 (G-2d) 이 주니어 첫 아침이에요.
    expect(store.work.current).toBe('edu-ticket-basics')
    store.records['edu-ticket-basics'] = done()
    store.work.completed = true
    startDay(31)
    expect(store.work.current).toBe('vip-upgrade-reporters')
    store.records['vip-upgrade-reporters'] = done()
    store.work.completed = true
    startDay(32)
    expect(store.work.current).toBe('signup-dedupe')
  })

  it('인턴에겐 주니어 업무가 오지 않는다', () => {
    finishedBefore(30)
    startDay(30)
    expect(nextTrackMission()).toBeNull()
    expect(store.work.current).toBeNull()
  })

  it('진급 심사 대상인 날엔 순번 업무 대신 진급 과제가 온다', () => {
    store.records['commute-dust-grade'] = { ...done(), stars: 3 }
    store.affinity = { angel: 70, devil: 50 }
    finishedBefore(12)
    store.records['commute-dust-grade'] = { ...done(), stars: 3 }
    startDay(12)
    expect(store.work.current).toBe('junior-daily-report')
  })
})

describe('동료 브랜치 준비', { timeout: 30_000 }, () => {
  it('업무 준비는 내 작업 파일을 건드리지 않고 브랜치만 만든다', async () => {
    const disk = freshDisk()
    await seedCommuteApp(disk)
    await disk.writeText(`${REPO_DIR}/README.md`, '내가 쓰던 중')
    await releaseMerge.prepareWork!(disk)
    await releaseMerge.prepareWork!(disk) // twice is fine
    const { shell, output } = testWorkspace(disk)
    await shell.run('cd commute-app')
    await shell.run('git branch')
    expect(output.join('')).toContain('release/1.4')
    expect(output.join('')).toContain('feat/dust-emoji')
    expect(await disk.readText(`${REPO_DIR}/README.md`)).toBe('내가 쓰던 중')
  })
})

describe('git merge · revert', { timeout: 30_000 }, () => {
  async function conflicted() {
    const disk = freshDisk()
    await releaseMerge.setup(disk)
    const t = testWorkspace(disk)
    for (const c of ['cd commute-app', 'git switch release/1.4', 'git merge feat/dust-emoji']) await t.shell.run(c)
    return { disk, ...t }
  }

  it('충돌 표시가 남아 있으면 커밋이 거절된다', async () => {
    const { shell, output } = await conflicted()
    await shell.run('git add .')
    await shell.run('git commit -m "merge"')
    expect(output.join('')).toContain('충돌 표시')
  })

  it('merge --abort 하면 합치기 전으로 돌아간다', async () => {
    const { disk, shell, output } = await conflicted()
    await shell.run('git merge --abort')
    await shell.run('git status')
    expect(output.join('')).toContain('working tree clean')
    expect(await disk.readText(`${REPO_DIR}/src/DustGrade.java`)).not.toContain('<<<<<<<')
  })

  it('없는 커밋은 revert 할 수 없다', async () => {
    const disk = freshDisk()
    await seedCommuteApp(disk)
    const { shell, output } = testWorkspace(disk)
    await shell.run('cd commute-app')
    await shell.run('git revert abcdef0')
    expect(output.join('')).toContain('bad revision')
  })
})

describe('예전 세이브', { timeout: 30_000 }, () => {
  it('이미 지난 날짜의 업무는 다음 아침에 대기열로 들어온다', () => {
    store.records['commute-dust-grade'] = done()
    startDay(10)
    expect([store.work.current, ...store.work.queue]).toEqual([
      'bus-cache-timeout',
      'stray-debug-changes',
      'release-merge-conflict',
      'revert-test-server',
    ])
  })
})
