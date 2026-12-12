import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { campaign } from '../data/campaign'
import { startDay } from '../game/career'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'
import { missionById } from '../missions'
import { isTraining } from '../missions/onboarding'
import { EDU_TERMINAL_DIR, TERMINAL_HELLO, terminalBasics } from '../missions/training/terminal'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import type { Workspace } from '../terminal/workspace'
import { freshDisk, testWorkspace } from './helpers'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  setRandom(() => 0.99)
})

async function setup() {
  const disk = freshDisk()
  await terminalBasics.setup(disk)
  const t = testWorkspace(disk)
  const done: boolean[] = terminalBasics.steps.map(() => false)
  /** Steps stay done once passed, like the work PC (game/work.ts checkWork). */
  const passed = async (ws: Workspace) => {
    for (const [i, step] of terminalBasics.steps.entries()) {
      if (done[i]) continue
      if (!(await step.check(ws))) break
      done[i] = true
    }
    return done.filter(Boolean).length
  }
  const run = async (line: string) => {
    const from = t.output.length
    await t.shell.run(line)
    await passed(t.ws)
    return plainText(t.output.slice(from).join('')).trimEnd()
  }
  return { ...t, disk, run, passed }
}

const stuckAt = (id: string, ws: Workspace) => terminalBasics.steps.find((s) => s.id === id)!.stuck!(ws)

describe('입사 교육 0: 터미널 기초 (0일차, 첫날 행정 다음 · Git 교육 앞)', { timeout: 60_000 }, () => {
  it('0일차 첫날 행정 다음에 오고, 교육으로 센다', () => {
    expect(campaign.find((p) => p.day === 0)?.missions.slice(0, 2)).toEqual(['edu-first-day', terminalBasics.id])
    expect(missionById[terminalBasics.id]).toBe(terminalBasics)
    expect(isTraining(terminalBasics.id)).toBe(true)
    expect(terminalBasics.steps.length).toBeGreaterThanOrEqual(4)
    expect(terminalBasics.steps.length).toBeLessThanOrEqual(5)
  })

  it('0일차 아침: 첫날 행정 다음 터미널 교육, 그다음 Git 교육', () => {
    startDay(0)
    expect(store.work.current).toBe('edu-first-day')
    expect(store.work.queue.slice(0, 2)).toEqual([terminalBasics.id, 'onboard-git-setup'])
    expect(store.messages.some((m) => m.text.includes('0일차 오리엔테이션'))).toBe(true)
  })

  it('예전 세이브 (Day 1 에 시작) 의 다음 날에는 0일차 교육이 들어가지 않는다', () => {
    startDay(1)
    expect([store.work.current, ...store.work.queue]).not.toContain('edu-first-day')
    expect([store.work.current, ...store.work.queue]).not.toContain(terminalBasics.id)
  })

  it('예전 세이브 (Day 2 이후) 에는 들어가지 않는다', () => {
    startDay(2)
    expect([store.work.current, ...store.work.queue]).not.toContain(terminalBasics.id)
  })

  it('풀이대로 치면 5단계 모두 통과한다', async () => {
    const { ws, run, passed } = await setup()
    expect(await passed(ws)).toBe(0)
    for (const s of terminalBasics.solution) for (const c of s.commands ?? []) await run(c)
    expect(await passed(ws)).toBe(terminalBasics.steps.length)
    expect(ws.cwd).toBe(HOME)
  })

  it('명령 출력이 힌트와 맞는다 (ls 와 ls -a 의 차이, cat)', async () => {
    const { run } = await setup()
    expect(await run('pwd')).toBe(HOME)
    expect(await run('ls')).toContain('edu-terminal')
    await run('cd edu-terminal')
    expect(await run('pwd')).toBe(EDU_TERMINAL_DIR)
    expect(await run('ls')).not.toContain('.memo.txt')
    expect(await run('ls -a')).toContain('.memo.txt')
    await run('mkdir practice')
    await run('cd practice')
    await run('cd ..')
    expect(await run('pwd')).toBe(EDU_TERMINAL_DIR)
    await run('cd ~')
    await run('echo "안녕 터미널" > ~/edu-terminal/practice/hello.txt')
    expect(await run('cat ~/edu-terminal/practice/hello.txt')).toBe('안녕 터미널')
  })

  it('폴더를 만들었어도 홈으로 돌아와야 넘어간다', async () => {
    const { ws, run } = await setup()
    for (const c of ['pwd', 'cd edu-terminal', 'ls -a', 'mkdir practice']) await run(c)
    expect(await stuckAt('mkdir', ws)).toContain('cd ~')
    await run('cd ~')
    expect(await stuckAt('mkdir', ws)).toBeNull()
  })

  it('pwd 를 건너뛰고 뒤 단계를 하면 막힘 안내가 pwd 를 알려 주고, pwd 한 번에 한꺼번에 넘어간다', async () => {
    const { ws, run, passed } = await setup()
    expect(await stuckAt('pwd', ws)).toBeNull()
    for (const c of ['cd edu-terminal', 'ls -a', 'mkdir practice', 'cd ~']) await run(c)
    expect(await passed(ws)).toBe(0)
    expect(await stuckAt('pwd', ws)).toContain('`pwd`')
    await run('pwd')
    expect(await passed(ws)).toBe(4)
  })

  it('practice 를 홈에 만들면 막힘 안내가 알려 준다', async () => {
    const { ws, run } = await setup()
    for (const c of ['pwd', 'cd edu-terminal', 'ls -a', 'cd ~', 'mkdir practice']) await run(c)
    expect(await stuckAt('mkdir', ws)).toContain('~/practice')
  })

  it('hello.txt 를 다른 폴더에 만들면 막힘 안내가 알려 준다', async () => {
    const { ws, run, passed } = await setup()
    for (const c of ['pwd', 'cd edu-terminal', 'ls -a', 'mkdir practice', 'cd ~']) await run(c)
    expect(await passed(ws)).toBe(4)
    await run('echo "안녕 터미널" > hello.txt')
    await run('cat hello.txt')
    expect(await passed(ws)).toBe(4)
    expect(await stuckAt('file', ws)).toContain('`~/hello.txt`')
    await run('echo "안녕 터미널" > ~/edu-terminal/practice/hello.txt')
    await run('cat ~/edu-terminal/practice/hello.txt')
    expect(await passed(ws)).toBe(5)
  })

  it('다시 받아도 내가 만든 것은 그대로다', async () => {
    const { disk, run } = await setup()
    for (const s of terminalBasics.solution) for (const c of s.commands ?? []) await run(c)
    await terminalBasics.prepareWork!(disk)
    expect(await disk.readText(TERMINAL_HELLO)).toContain('안녕 터미널')
  })
})
