import git from 'isomorphic-git'
import { beforeEach, describe, expect, it } from 'vitest'
import { teamProjects } from '../data/team'
import { bookLending } from '../data/team/bookLending'
import { founderTeam } from '../data/team/founderTeam'
import { menuVote } from '../data/team/menuVote'
import { MY_BRANCH, roomBooking } from '../data/team/roomBooking'
import type { TeamProject, TeamSolve } from '../data/team/types'
import {
  activeTeam,
  cardsOf,
  checkTeam,
  finishDemo,
  quitTeam,
  runBoard,
  startTeam,
  teamFolder,
  teamReady,
  teamState,
  teamStepHolds,
  teamStepIndex,
} from '../game/team'
import { initialProgress, store } from '../game/store'
import { runSql } from '../sql/console'
import { freshDisk, testWorkspace } from './helpers'

beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
})

function setup() {
  const t = testWorkspace(freshDisk())
  t.ws.board = (args, io) => runBoard(t.ws, args, io)
  t.ws.afterChange = () => checkTeam(t.ws)
  store.career.rank = 'junior'
  return t
}

async function solve(t: ReturnType<typeof setup>, p: TeamProject, s: TeamSolve) {
  const dir = teamFolder(p)
  if ('sh' in s) return t.shell.run(s.sh)
  if ('edit' in s) {
    const path = `${dir}/${s.edit.file}`
    const text = await t.ws.disk.readText(path)
    expect(text, path).toContain(s.edit.find)
    await t.ws.disk.writeText(
      path,
      text.replace(s.edit.find, () => s.edit.replace),
    )
    return t.ws.afterChange()
  }
  if ('write' in s) {
    await t.ws.disk.writeText(`${dir}/${s.write.file}`, s.write.text)
    return t.ws.afterChange()
  }
  if ('demo' in s)
    return void (await finishDemo(
      t.ws,
      p.demo.map((q) => q.answer),
    ))
  const r = await runSql(t.ws, s.sql)
  expect(r.error ?? null, s.sql).toBeNull()
  return t.ws.afterChange()
}

describe('팀 프로젝트', { timeout: 120_000 }, () => {
  it('주니어부터, 한 번에 하나', () => {
    store.career.rank = 'intern'
    expect(teamState(roomBooking)).toBe('rank')
    store.career.rank = 'junior'
    expect(teamState(roomBooking)).toBe('open')
  })

  it('모든 단계에 터미널 힌트 · 앱 힌트 · 가르치는 말 · 풀이가 있다', () => {
    for (const p of teamProjects)
      for (const s of [...p.steps, ...(p.roles ?? []).flatMap((r) => r.steps)]) {
        expect(s.hint.length, s.label).toBeGreaterThan(5)
        expect(s.gui.length, s.label).toBeGreaterThan(5)
        expect(s.teach.length, s.label).toBeGreaterThan(20)
        expect(s.solve.length, s.label).toBeGreaterThan(0)
      }
  })

  const plays = teamProjects.flatMap((base) =>
    base.roles ? base.roles.map((r) => ({ base, role: r.card as string | null })) : [{ base, role: null }],
  )
  for (const { base, role } of plays)
    it(`${base.title}${role ? ` (${role})` : ''}: 풀이대로 하면 단계가 차례로 통과하고, 처음엔 아무 단계도 통과하지 않는다`, async () => {
      const t = setup()
      store.career.rank = base.rank
      if (base.founder) {
        store.path = { id: 'founder', since: 1, how: 'resign' }
        store.founder.fund = 22_000_000
      }
      expect(startTeam(t.ws, base.id, role)).toBe(true)
      await teamReady()
      const p = activeTeam.value!
      t.ws.cwd = teamFolder(p)
      for (let i = 0; i < p.steps.length; i++) expect(await teamStepHolds(t.ws, p, i), `처음 ${i}`).toBe(false)
      const cash = store.wallet.cash
      const fund = store.founder.fund

      for (const [i, step] of p.steps.entries()) {
        expect(teamStepIndex.value, step.label).toBe(i)
        for (const s of step.solve) await solve(t, p, s)
        await checkTeam(t.ws)
        expect(
          store.team.done[i] ?? store.team.cleared[p.id] !== undefined,
          `${i + 1}. ${step.label}\n${t.output.join('')}`,
        ).toBe(true)
      }
      expect(activeTeam.value).toBeNull()
      expect(store.team.cleared[p.id]).toBe(store.career.day)
      // 창업 팀의 상금은 월급이 아니라 창업 자금 (시드 투자) 으로 들어가요 (채용비를 빼고도 늘어요).
      if (base.founder) expect(store.founder.fund).toBeGreaterThan(fund - 10_500_000)
      else expect(store.wallet.cash).toBeGreaterThan(cash)
    })

  it('늦게 온 PR 은 충돌로 막히고, main 을 받아 풀어야 머지된다', async () => {
    const t = setup()
    const p = roomBooking
    startTeam(t.ws, p.id)
    await teamReady()
    t.ws.cwd = teamFolder(p)
    // Up to the first push and PR.
    for (const step of p.steps.slice(0, 6)) for (const s of step.solve) await solve(t, p, s)
    expect(cardsOf(p).find((c) => c.id === 'T-2')!.state).toBe('review')
    expect(cardsOf(p).find((c) => c.id === 'T-3')!.state).toBe('done')

    t.output.length = 0
    await t.shell.run('board merge T-2')
    expect(t.output.join('')).toContain('conflicts')
    expect(cardsOf(p).find((c) => c.id === 'T-2')!.state).toBe('review')

    // A real conflict in app.py.
    t.output.length = 0
    await t.shell.run('git merge main')
    expect(t.output.join('')).toMatch(/CONFLICT|충돌/)
    expect(await t.ws.disk.readText(`${teamFolder(p)}/app.py`)).toContain('<<<<<<<')
  })

  it('스탠드업은 내 카드 번호를 넣어야 하고, 동료들은 자기 카드 이야기를 한다', async () => {
    const t = setup()
    startTeam(t.ws, roomBooking.id)
    await teamReady()
    t.ws.cwd = teamFolder(roomBooking)
    await t.shell.run('board standup')
    expect(t.output.join('')).toContain('T-3')
    await t.shell.run('board standup "오늘 열심히"')
    expect(store.team.standup).toBeNull()
    await t.shell.run('board standup "오늘 t-2 시작"')
    expect(store.team.standup).toBe('오늘 t-2 시작')
  })

  it('리뷰 변경 요청이 열려 있으면 머지가 막히고, 고쳐서 push 하면 승인된다', async () => {
    const t = setup()
    const base = bookLending
    startTeam(t.ws, base.id, 'L-4')
    await teamReady()
    const p = activeTeam.value!
    t.ws.cwd = teamFolder(p)
    const pr = p.steps.findIndex((s) => s.then?.some((e) => 'review' in e))
    for (const step of p.steps.slice(0, pr + 1)) for (const s of step.solve) await solve(t, p, s)
    expect(store.team.reviews['L-4']?.from).toBe('taesik')
    t.output.length = 0
    await t.shell.run('board merge L-4')
    expect(t.output.join('')).toContain('변경 요청')
    expect(cardsOf(p).find((c) => c.id === 'L-4')!.state).toBe('review')
    for (const s of p.steps[pr + 1]!.solve) await solve(t, p, s)
    expect(store.team.reviews['L-4']).toBeUndefined()
  })

  it('늦은 동료가 급하게 머지하면 main 의 통합 테스트가 깨지고, 새 요청은 다음 스프린트 카드가 된다', async () => {
    const t = setup()
    startTeam(t.ws, bookLending.id, 'L-2')
    await teamReady()
    const p = activeTeam.value!
    t.ws.cwd = teamFolder(p)
    const scope = p.steps.findIndex((s) => s.check.some((k) => 'added' in k && k.added.kind === 'backlog'))
    for (const step of p.steps.slice(0, scope + 1)) for (const s of step.solve) await solve(t, p, s)
    expect(cardsOf(p).find((c) => c.id === 'L-5')).toMatchObject({ state: 'todo', owner: null, mine: false })
    t.output.length = 0
    await t.shell.run('board take L-5')
    expect(t.output.join('')).toContain('다음 스프린트')
    await t.shell.run('git switch main')
    t.output.length = 0
    await t.shell.run('python3 test_integration.py')
    expect(t.output.join('')).toContain('L-4')
    const log = await git.log({ fs: t.ws.disk.fs, dir: teamFolder(p), ref: 'main', depth: 3 })
    expect(log.some((c) => c.commit.author.name === '오태식')).toBe(true)
  })

  it('PM: 빨간 CI 는 승인이 막히고, 맞지 않는 사람에게 맡기면 단계가 기다린다', async () => {
    const t = setup()
    store.career.rank = 'junior'
    expect(teamState(menuVote)).toBe('rank')
    store.career.rank = 'lead'
    startTeam(t.ws, menuVote.id)
    await teamReady()
    const p = activeTeam.value!
    t.ws.cwd = teamFolder(p)
    await solve(t, p, p.steps[0]!.solve[1]!)
    t.output.length = 0
    await t.shell.run('board assign M-2 김하늘')
    expect(t.output.join('')).toContain('박지훈')
    for (const s of p.steps[1]!.solve.filter((x) => 'sh' in x && !x.sh.includes('M-2'))) await solve(t, p, s)
    expect(store.team.done[1]).toBe(false)
    await t.shell.run('board assign M-2 박지훈')
    expect(store.team.done[1]).toBe(true)
    for (const s of p.steps[2]!.solve) await solve(t, p, s)
    t.output.length = 0
    await t.shell.run('board approve M-2')
    expect(t.output.join('')).toContain('CI')
    expect(cardsOf(p).find((c) => c.id === 'M-2')!.state).toBe('review')
    await t.shell.run('board take M-1')
    expect(t.output.join('')).toContain('PM')
  })

  it('창업 팀: 창업 루트에서만 열리고, 채용은 창업 자금에서 나가고, 뽑은 사람에게만 맡긴다', async () => {
    const t = setup()
    store.career.rank = 'lead'
    expect(teamState(founderTeam)).toBe('company')
    expect(teamState(menuVote)).toBe('open')
    store.path = { id: 'founder', since: 1, how: 'resign' }
    store.founder.fund = 22_000_000
    expect(teamState(menuVote)).toBe('founder')
    expect(teamState(founderTeam)).toBe('open')
    expect(startTeam(t.ws, founderTeam.id)).toBe(true)
    await teamReady()
    const p = activeTeam.value!
    t.ws.cwd = teamFolder(p)
    for (const s of p.steps[0]!.solve) await solve(t, p, s)
    await t.shell.run('board hire 박지훈')
    expect(store.founder.fund).toBe(22_000_000 - 4_500_000)
    await t.shell.run('board assign F-2 이서준')
    expect(t.output.join('')).toContain('아직 우리 팀이 아니에요')
    expect(cardsOf(p).find((c) => c.id === 'F-2')!.owner).toBeNull()
    await t.shell.run('board hire 김하늘')
    expect(t.output.join('')).toContain('인건비만 나가요')
    await checkTeam(t.ws)
    expect(teamStepIndex.value).toBe(1)
    for (const s of p.steps[1]!.solve) await solve(t, p, s)
    await checkTeam(t.ws)
    expect(teamStepIndex.value).toBe(2)
    expect(store.founder.fund).toBe(22_000_000 - 4_500_000 - 4_000_000 - 2_500_000 - 3_500_000)
  })

  it('kafka-console-consumer 의 Processed 줄은 화면에만 나오고 > 파일에는 들어가지 않는다 (stderr)', async () => {
    const t = setup()
    await t.ws.disk.mkdirp(t.ws.cwd)
    await t.shell.run('kafka-topics.sh --bootstrap-server localhost:9092 --create --topic tp-x --partitions 1')
    await t.shell.run('echo hi | kafka-console-producer.sh --bootstrap-server localhost:9092 --topic tp-x')
    t.output.length = 0
    await t.shell.run(
      'kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic tp-x --from-beginning > got.txt',
    )
    expect(t.output.join('')).toContain('Processed a total of 1 messages')
    expect(await t.ws.disk.readText(`${t.ws.cwd}/got.txt`)).toBe('hi\n')
  })

  it('남의 카드는 가져올 수 없고, push 없이 PR 을 열 수 없다', async () => {
    const t = setup()
    startTeam(t.ws, roomBooking.id)
    await teamReady()
    t.ws.cwd = teamFolder(roomBooking)
    await t.shell.run('board take T-3')
    expect(t.output.join('')).toContain('김하늘')
    await t.shell.run('board take T-2')
    await t.shell.run(`git switch -c ${MY_BRANCH}`)
    t.output.length = 0
    await t.shell.run('board pr T-2')
    expect(t.output.join('')).toContain(`git push origin ${MY_BRANCH}`)
  })

  it('동료 커밋은 동료 이름으로 남는다', async () => {
    const t = setup()
    startTeam(t.ws, roomBooking.id)
    await teamReady()
    const log = await git.log({ fs: t.ws.disk.fs, dir: teamFolder(roomBooking), ref: 'feature/T-3-report' })
    expect(log[0]!.commit.author.name).toBe('김하늘')
  })

  it('내려놓으면 다시 시작할 수 있고, 진행 중엔 다른 프로젝트가 막힌다', async () => {
    const t = setup()
    startTeam(t.ws, roomBooking.id)
    expect(teamState(roomBooking)).toBe('active')
    quitTeam()
    expect(teamState(roomBooking)).toBe('open')
  })
})
