import { beforeEach, describe, expect, it } from 'vitest'
import { hardById } from '../data/hard'
import { hardCtx } from '../data/hard/run'
import { validLook } from '../data/looks'
import { gallery, resetGallery } from '../game/gallery'
import {
  activeHard,
  checkHard,
  earnedBadges,
  hardReady,
  hardState,
  quitHard,
  restartHard,
  startHard,
  wearBadge,
} from '../game/hard'
import { initialProgress, store } from '../game/store'
import { freshDisk, testWorkspace } from './helpers'

beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  resetGallery()
})

const night = hardById['night-outage']!

async function solveAll(t: ReturnType<typeof testWorkspace>) {
  t.ws.cwd = hardCtx(t.ws, night).dir
  for (const s of night.steps) for (const x of s.solve) if ('sh' in x) await t.shell.run(x.sh)
}

describe('하드 업무 게시판', { timeout: 60_000 }, () => {
  it('직급과 숙련도가 모자라면 잠겨 있다', () => {
    expect(hardState(hardById['settlement-mismatch']!)).toBe('rank')
    store.mastery.level.linux = 5
    expect(hardState(night)).toBe('mastery')
    store.mastery.level.linux = night.minMastery
    expect(hardState(night)).toBe('open')
  })

  it('한 번에 하나만, 도전하면 동료가 설명하고 폴더가 깔린다', async () => {
    const t = testWorkspace(freshDisk())
    store.mastery.level.linux = 20
    store.career.rank = 'junior'
    store.mastery.level.sql = 30
    expect(startHard(t.ws, night.id)).toBe(true)
    expect(hardState(hardById['settlement-mismatch']!)).toBe('busy')
    expect(startHard(t.ws, 'settlement-mismatch')).toBe(false)
    expect(store.messages.at(-1)!.text).toContain('하드 업무 · ')
    await hardReady()
    expect(await t.ws.disk.exists(`${hardCtx(t.ws, night).dir}/logs/access-0302.log`)).toBe(true)
  })

  it('단계를 차례로 채우고, 끝내면 상금 · 숙련도 · 칭호 · 도감 · 옷', async () => {
    const t = testWorkspace(freshDisk())
    store.mastery.level.linux = 20
    startHard(t.ws, night.id)
    await hardReady()
    t.ws.cwd = hardCtx(t.ws, night).dir
    await t.shell.run((night.steps[0]!.solve[0] as { sh: string }).sh)
    await checkHard(t.ws)
    expect(store.hard.done.filter(Boolean)).toHaveLength(1)

    const cash = store.wallet.cash
    await solveAll(t)
    await checkHard(t.ws)
    expect(activeHard.value).toBeNull()
    expect(store.hard.cleared[night.id]).toBe(store.career.day)
    expect(store.wallet.cash).toBe(cash + night.prize)
    expect(store.mastery.level.linux).toBeGreaterThan(20)
    expect(earnedBadges.value).toEqual([night.badge])
    expect(store.hard.badge).toBe(night.badge)
    expect(gallery.hard[night.id]).toBeTruthy()
    expect(hardState(night)).toBe('cleared')
    expect(validLook({ outfit: 'zipup' }, 'intern', 1).outfit).toBe('zipup')
    expect(validLook({ outfit: 'zipup' }, 'intern', 0).outfit).not.toBe('zipup')
    expect(store.messages.some((m) => m.text.includes('하드 집업'))).toBe(true)

    wearBadge('없는 칭호')
    expect(store.hard.badge).toBe(night.badge)
    wearBadge(null)
    expect(store.hard.badge).toBeNull()
  })

  it('처음부터 다시 하면 폴더가 새로 깔리고, 내려놓으면 다시 도전할 수 있다', async () => {
    const t = testWorkspace(freshDisk())
    store.mastery.level.linux = 20
    startHard(t.ws, night.id)
    await hardReady()
    await solveAll(t)
    // Only the first steps: check after the second step's work, then start over.
    store.hard.done = night.steps.map((_, i) => i < 2)
    restartHard(t.ws)
    await hardReady()
    expect(store.hard.done.every((d) => !d)).toBe(true)
    expect(await t.ws.disk.exists(`${hardCtx(t.ws, night).dir}/incident.log`)).toBe(false)
    quitHard()
    expect(activeHard.value).toBeNull()
    expect(hardState(night)).toBe('open')
  })
})
