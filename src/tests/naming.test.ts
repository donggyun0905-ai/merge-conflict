import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { HOME } from '../terminal/fs'
import { installRules } from '../game/rules'
import { namingLine, namingNote } from '../game/naming'
import { initialProgress, store } from '../game/store'
import { assign } from '../game/work'
import { missions } from '../missions'
import { busCache } from '../missions/busCache'
import { commuteDust } from '../missions/commuteDust'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
})

const said = (m: (typeof missions)[number]) =>
  [...m.story.assign.map((l) => l.text), m.steps.map((s) => `${s.label} ${s.hint}`).join(' ')].join(' ')

describe('정해진 이름은 업무를 줄 때 알려 준다', () => {
  it('names 에 적힌 이름은 모두 그 업무의 단계 · 힌트에 실제로 나온다 (빈말이 아니다)', () => {
    for (const m of missions)
      for (const n of m.names ?? []) {
        // A document is named by its file inside the work folder (e.g. RUNBOOK.md in ~/dativus-chatbot).
        const forms = [n, n.replace(/^~\//, `${HOME}/`), n.split('/').at(-1)!]
        expect(
          forms.some((f) => said(m).includes(f)),
          `${m.id}: ${n}`,
        ).toBe(true)
      }
  })

  it('보고서 · 뷰 · 기존 브랜치를 쓰는 업무는 이름을 정해 둔다', () => {
    const withNames = missions.filter((m) => m.names?.length).map((m) => m.id)
    for (const id of [
      'gateway-rate-limit',
      'analytics-masked-view',
      'login-brute-force',
      'cherry-pick-hotfix',
      'lead-dora-metrics',
      'cto-build-vs-buy',
    ])
      expect(withNames).toContain(id)
    // 새 브랜치만 따면 되는 업무는 정해진 이름이 없다.
    expect(busCache.names).toBeUndefined()
    expect(commuteDust.names).toBeUndefined()
  })

  it('업무를 받으면 상사가 그 이름들을 메신저로 짚어 준다', () => {
    const rate = missions.find((m) => m.id === 'gateway-rate-limit')!
    assign(rate.id)
    const line = namingLine(rate)!
    expect(line).toContain('`~/limiter-report.csv`')
    expect(store.messages.some((m) => m.from === rate.from && m.text === line)).toBe(true)
  })

  it('Git 업무 카드에는 "새 브랜치 이름은 자유" 가 붙는다', () => {
    expect(namingNote(busCache)).toEqual({ fixed: [], free: '새 작업 브랜치 이름은 자유예요' })
    const view = missions.find((m) => m.id === 'analytics-masked-view')!
    expect(namingNote(view)).toEqual({ fixed: ['members_for_analytics'], free: null })
  })
})

describe('브랜치 이름은 자유: bus 도 된다', { timeout: 60_000 }, () => {
  /** Day 1 done (dust fix pushed on its branch), then the bus-cache work on the same PC. */
  async function afterDust() {
    const disk = freshDisk()
    await commuteDust.setup(disk)
    const t = testWorkspace(disk)
    const run = (line: string) => t.shell.run(line)
    await run('cd commute-app')
    await run('git switch -c fix/dust-grade')
    const fix = commuteDust.solution.find((s) => s.edit)!.edit!
    await disk.writeText(fix.file, (await disk.readText(fix.file)).replace(fix.find, fix.replace))
    await run('git commit -am "fix: 미세먼지 등급 기준 수정"')
    await run('git push origin fix/dust-grade')
    return { ...t, disk, run }
  }
  const editBus = async (disk: Awaited<ReturnType<typeof afterDust>>['disk']) => {
    const e = busCache.solution.find((s) => s.edit)!.edit!
    await disk.writeText(e.file, (await disk.readText(e.file)).replace(e.find, e.replace))
  }

  it('main 에서 딴 bus 브랜치로 네 단계 모두 통과', async () => {
    const { ws, disk, run } = await afterDust()
    expect(await busCache.steps[0]!.stuck!(ws)).toBeNull() // still on yesterday's (pushed) branch: nothing to say yet
    await run('git switch main')
    await run('git switch -c bus')
    await editBus(disk)
    await run('git commit -am "fix: 버스 캐시 10초"')
    await run('git push origin bus')
    expect(await passedSteps(busCache, ws)).toBe(4)
  })

  it('어제 브랜치 위에서 따면 이름 탓이 아니라 출발점 탓이라고 알려 준다', async () => {
    const { ws, run } = await afterDust()
    await run('git switch -c bus')
    expect(await passedSteps(busCache, ws)).toBe(0)
    const why = await busCache.steps[0]!.stuck!(ws)
    expect(why).toContain('브랜치 이름(bus)은 괜찮아요')
    expect(why).toContain('git switch main')
  })
})
