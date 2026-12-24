import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { blackTrackUpTo } from '../data/campaign'
import { rankById } from '../data/ranks'
import { askToReturn, EXIT_MISSION, returnBlocker, startBlack as begin } from '../game/black'
import { gallery } from '../game/gallery'
import { cannotEnter, onPath } from '../game/path'
import { installRules, nextTrackMission } from '../game/rules'
import { advance, choose, stage } from '../game/scene'
import { initialProgress, store } from '../game/store'
import { missionById } from '../missions'
import { FILLED, interviewProblem } from '../missions/blackExit'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  gallery.scenes = {}
})

const record = (id: string) =>
  (store.records[id] = { doneAt: 'Day 9', runs: 0, stars: 2, bestSeconds: null, bestCommands: null })
const tick = () => new Promise((r) => setTimeout(r, 0))
const instant = () => Promise.resolve()

async function drive<T>(run: Promise<T>, picks: number[]): Promise<T> {
  let done = false
  void run.then(() => (done = true))
  for (let i = 0; i < 2000 && !done; i++) {
    await tick()
    if (stage.choices) choose(picks.shift() ?? 0)
    else if (stage.line) advance()
  }
  expect(done).toBe(true)
  return run
}

/** A senior at the subsidiary with all the black work so far done. */
/** Without the draw of a new game: the first list, in its order. */
function startBlack() {
  begin()
  store.black.drawn = {}
}

function blackSenior() {
  startBlack()
  store.career.rank = 'senior'
  store.career.day = 120
  for (const id of blackTrackUpTo('senior')) record(id)
}

describe('블랙기업에서 본사로 (G-9e-3)', () => {
  it('면접 답변: 실제 업무 · 숫자 · 험담 없는 이유', () => {
    expect(missionById[EXIT_MISSION]?.path).toBe('black')
    expect(interviewProblem(FILLED)).toBeNull()
    expect(interviewProblem(FILLED.replace('12건', '여러 건').replace('2주', '얼마 전'))).toContain('숫자')
    expect(interviewProblem(FILLED + '\n솔직히 블랙기업이라 탈출하고 싶어요.\n')).toContain('탓하는')
    expect(interviewProblem(FILLED.replace('더 큰 데이터와 팀으로 배우고 싶어요', '그냥요'))).toBeTruthy()
    expect(interviewProblem(null)).toContain('없어요')
  })

  it('시니어 블랙 업무를 다 하면 면접 업무가 오고, 그 전에는 오지 않는다', () => {
    startBlack()
    store.career.rank = 'mid'
    for (const id of blackTrackUpTo('mid')) record(id)
    expect(nextTrackMission()).not.toBe(EXIT_MISSION)
    blackSenior()
    expect(nextTrackMission()).toBe(EXIT_MISSION)
    record(EXIT_MISSION)
    expect(nextTrackMission() ?? '').not.toMatch(/^black-/)
  })

  it('CTO 루트에서는 면접 업무도 제안도 없다', () => {
    store.career.rank = 'senior'
    expect(nextTrackMission()).not.toBe(EXIT_MISSION)
    expect(returnBlocker()).toContain('지옥회사')
  })

  it('남기로 하면 한동안 다시 묻지 않고, 가기로 하면 CTO 루트로 돌아와 다시는 보내지지 않는다', async () => {
    blackSenior()
    expect(returnBlocker()).toContain('면접')
    record(EXIT_MISSION)
    expect(returnBlocker()).toBeNull()
    const pay = store.wallet.salary
    // 남는다
    expect(await drive(askToReturn({ delay: instant }), [1])).toBe(false)
    expect(onPath('black')).toBe(true)
    expect(returnBlocker()).toContain('남기로')
    expect(gallery.scenes['black-return']).toBeTruthy()
    store.career.day += 20
    // 간다 → 확정
    expect(await drive(askToReturn({ delay: instant }), [0, 0])).toBe(true)
    expect(onPath('cto')).toBe(true)
    expect(store.path.how).toBe('return')
    expect(store.wallet.salary).toBeGreaterThan(pay)
    expect(store.wallet.salary).toBeGreaterThanOrEqual(rankById.senior.salary)
    expect(cannotEnter('black')).toContain('본사로 돌아온')
    expect(nextTrackMission() ?? '').not.toMatch(/^black-/)
  })
})
