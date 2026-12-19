import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { trainingBefore } from '../data/campaign'
import { dayOfDate } from '../data/calendar'
import { expertFor } from '../data/staff'
import { startDay } from '../game/career'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'
import { mainWorkspace } from '../game/workspaces'
import { changeProblem, deployAllowed, freezeOn, readChanges, requestChange, setToday } from '../groupware/change'
import { HOTFIX, IMPACT, ROLLBACK, WHAT, changeTraining } from '../missions/training/change'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

function ready() {
  const t = testWorkspace(freshDisk())
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).replace(/\r/g, '')
  }
  return { ...t, run }
}

const ok = { what: WHAT, impact: IMPACT, rollback: ROLLBACK, hotfix: false }

describe('변경 요청서 · 코드 프리즈 (G-2e-2)', () => {
  it('마도진 규칙: 무엇 · 영향 · 구체적인 되돌리기, 프리즈에는 장애 핫픽스만', () => {
    expect(changeProblem(ok, null)).toBeNull()
    expect(changeProblem({ ...ok, what: '수정' }, null)).toContain('무엇을')
    expect(changeProblem({ ...ok, impact: '' }, null)).toContain('영향')
    expect(changeProblem({ ...ok, rollback: '' }, null)).toContain('되돌리기 방법이 없어요')
    expect(changeProblem({ ...ok, rollback: '문제 생기면 알아서 할게요' }, null)).toContain('구체적이지')
    const f = freezeOn('2026-11-24')!
    expect(f.why).toContain('블랙프라이데이')
    expect(freezeOn('2026-11-30')).toBeNull()
    expect(changeProblem(ok, f)).toContain('핫픽스만')
    expect(changeProblem({ ...ok, hotfix: true }, f)).toContain('장애 · 버그')
    expect(changeProblem({ ...ok, what: HOTFIX, hotfix: true }, f)).toBeNull()
  })

  it('배포해도 되는지: 오늘 승인된 요청, 프리즈에는 핫픽스', async () => {
    const { ws } = ready()
    await setToday(ws.disk, '2026-11-24')
    expect(deployAllowed(await readChanges(ws.disk)).ok).toBe(false)
    expect((await requestChange(ws.disk, ok)).ok).toBe(false)
    expect((await requestChange(ws.disk, { ...ok, what: HOTFIX, hotfix: true })).ok).toBe(true)
    expect(deployAllowed(await readChanges(ws.disk))).toEqual({ ok: true, why: 'CHG-002 승인됨' })
    await setToday(ws.disk, '2026-11-30')
    expect(deployAllowed(await readChanges(ws.disk)).why).toContain('오늘 승인된')
  })

  it('터미널 gw change · gw freeze', async () => {
    const t = ready()
    expect(await t.run('gw freeze')).toContain('2026-11-23 ~ 2026-11-27')
    expect(await t.run("gw change request --what '버스 캐시 시간 조정입니다'")).toContain('--rollback')
    expect(
      await t.run(`gw change request --what '${WHAT}' --impact '${IMPACT}' --rollback '그냥 다시 할게요'`),
    ).toContain('반려')
    expect(
      await t.run(`gw change request --what '${WHAT}' --impact '${IMPACT}' --rollback '${ROLLBACK}' && echo ok`),
    ).toContain('ok')
    const list = await t.run('gw change')
    expect(list).toContain('CHG-002  승인')
    expect(list).toContain('마도진 실장 반려')
  })
})

describe('게임이 오늘 날짜와 프리즈를 알려 준다', () => {
  beforeAll(() => installRules())
  beforeEach(() => {
    Object.assign(store, initialProgress())
    setRandom(() => 0.99)
  })
  it('프리즈 첫날 아침 마도진이 알리고, 파일에 프리즈가 적힌다', async () => {
    const day = dayOfDate('2026-11-23')!
    store.career.rank = 'mid'
    startDay(day)
    await new Promise((r) => setTimeout(r, 50))
    const s = await readChanges(mainWorkspace.disk)
    expect(s.today).toBe('2026-11-23')
    expect(s.freeze?.to).toBe('2026-11-27')
    expect(store.messages.some((m) => m.text.includes('코드 프리즈입니다'))).toBe(true)
  })
})

describe('기초 교육: 배포 승인 (edu-change-request)', () => {
  it('미들 첫 핫픽스 업무 앞, 최유나가 가르친다', () => {
    expect(trainingBefore['cherry-pick-hotfix']).toEqual(['edu-change-request'])
    expect(expertFor(changeTraining.skill).id).toBe('yuna')
  })
  it('프리즈 확인 → 요청 승인 → 핫픽스 승인, 반려되면 이유를 알려 준다', async () => {
    const t = ready()
    await changeTraining.setup!(t.ws.disk)
    expect(await passedSteps(changeTraining, t.ws)).toBe(0)
    await t.run('gw freeze')
    expect(await passedSteps(changeTraining, t.ws)).toBe(1)
    await t.run(`gw change request --what '${WHAT}' --impact '${IMPACT}' --rollback '알아서'`)
    expect(await changeTraining.steps[1]!.stuck!(t.ws)).toContain('구체적이지')
    await t.run(`gw change request --what '${WHAT}' --impact '${IMPACT}' --rollback '${ROLLBACK}'`)
    expect(await passedSteps(changeTraining, t.ws)).toBe(2)
    await t.run(`gw change request --hotfix --what '${HOTFIX}' --impact '${IMPACT}' --rollback '${ROLLBACK}'`)
    expect(await passedSteps(changeTraining, t.ws)).toBe(3)
  })
})
