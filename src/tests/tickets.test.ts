import { beforeEach, describe, expect, it } from 'vitest'
import {
  TICKETS_FILE,
  closeTicket,
  commentTicket,
  moveTicket,
  openTicket,
  readTracker,
  setKeyRule,
  ticketFor,
} from '../tickets/tracker'
import { PRACTICE_KEY, TICKET_REPO, ticketTraining } from '../missions/training/tickets'
import { rankTrack } from '../data/campaign'
import { expertFor } from '../data/staff'
import { ticketAssigned, ticketCompleted } from '../game/tickets'
import { mainWorkspace } from '../game/workspaces'
import { initialProgress, store } from '../game/store'
import { readPrs } from '../pr/engine'
import { REPO_DIR } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { seedCommuteApp } from '../terminal/seed'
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

describe('이슈 트래커 엔진 (G-2d)', () => {
  it('업무마다 키가 하나씩 붙고, 같은 업무는 같은 티켓', async () => {
    const { ws } = ready()
    const a = await openTicket(ws.disk, { missionId: 'job-a', title: 'A', reporter: '한결' })
    const b = await openTicket(ws.disk, { missionId: 'job-b', title: 'B', reporter: '마도진' })
    expect(a.key).toBe('DTV-101')
    expect(b.key).toBe('DTV-102')
    expect((await openTicket(ws.disk, { missionId: 'job-a', title: 'A', reporter: '한결' })).key).toBe('DTV-101')
    expect(a.status).toBe('todo')
  })

  it('옮기기 · 댓글, 완료는 플레이어가 못 옮기고 게임이 닫는다', async () => {
    const { ws } = ready()
    await openTicket(ws.disk, { missionId: 'job-a', title: 'A', reporter: '한결' })
    expect((await moveTicket(ws.disk, 'dtv-101', 'doing')).ok).toBe(true)
    expect((await moveTicket(ws.disk, 'DTV-101', 'done')).ok).toBe(false)
    expect((await moveTicket(ws.disk, 'DTV-999', 'doing')).ok).toBe(false)
    expect((await commentTicket(ws.disk, 'DTV-101', '  ')).ok).toBe(false)
    expect((await commentTicket(ws.disk, 'DTV-101', '캐시 시간 수정')).ok).toBe(true)
    const before = await closeTicket(ws.disk, 'job-a')
    expect(before!.status).toBe('doing')
    const t = ticketFor(await readTracker(ws.disk), 'job-a')!
    expect(t.status).toBe('done')
    expect(t.history.map((h) => h.status)).toEqual(['todo', 'doing', 'done'])
    expect(t.comments[0]!.text).toBe('캐시 시간 수정')
    // 끝난 업무를 다시 받으면 새 티켓.
    expect((await openTicket(ws.disk, { missionId: 'job-a', title: 'A', reporter: '한결' })).key).toBe('DTV-102')
  })

  it('터미널 ticket 은 같은 보드를 본다', async () => {
    const t = ready()
    await openTicket(t.ws.disk, { missionId: 'job-a', title: '버스 캐시 시간', reporter: '한결' })
    expect(await t.run('ticket list')).toMatch(/DTV-101\s+할 일\s+보통\s+버스 캐시 시간/)
    expect(await t.run('ticket move DTV-101 진행 중')).toContain('DTV-101 → 진행 중')
    expect(await t.run('ticket move DTV-101 끝')).toContain("모르는 상태 '끝'")
    expect(await t.run("ticket comment DTV-101 '10초로 줄임'")).toContain('댓글을 달았어요')
    expect(await t.run('ticket move DTV-101 완료')).toContain('완료는 팀장이')
    const view = await t.run('ticket view DTV-101')
    expect(view).toContain('지나온 상태: 할 일 → 진행 중')
    expect(view).toContain('나: 10초로 줄임')
    expect(await t.run('ticket move DTV-101 리뷰 && echo ok')).toContain('ok')
    expect(await t.run('ticket view DTV-7 || echo 없음')).toContain('없음')
  })
})

describe('커밋 메시지의 티켓 키 (PR 리뷰 규칙)', () => {
  async function pr(keyRule: boolean, message: string) {
    const t = ready()
    await seedCommuteApp(t.ws.disk)
    t.ws.cwd = REPO_DIR
    await openTicket(t.ws.disk, { missionId: 'job-a', title: 'A', reporter: '한결' })
    await setKeyRule(t.ws.disk, keyRule)
    await t.run('git switch -c docs/readme')
    await t.ws.disk.writeText(`${REPO_DIR}/README.md`, '# 맑은 출근길\n')
    await t.run(`git commit -am "${message}"`)
    await t.run('git push origin docs/readme')
    return { t, out: await t.run('gh pr create --fill') }
  }

  it('인턴 때는 키가 없어도 승인 (안내만)', async () => {
    expect((await pr(false, 'docs: README 줄이기')).out).toContain('박지훈 승인')
  })

  it('주니어부터는 키가 없으면 최유나가 변경 요청, 넣으면 승인', async () => {
    const { t, out } = await pr(true, 'docs: README 줄이기')
    expect(out).toContain('최유나 변경 요청')
    expect(await t.run('gh pr view --comments')).toContain("git commit --amend -m 'docs: DTV-101 README 줄이기'")
    await t.run("git commit --amend -m 'docs: DTV-101 README 줄이기'")
    expect(await t.run('git push --force-with-lease origin docs/readme')).toContain('최유나 승인')
    expect((await readPrs(t.ws.disk))[0]!.state).toBe('approved')
  })

  it('처음부터 키가 있으면 바로 승인', async () => {
    expect((await pr(true, 'docs: DTV-101 README 줄이기')).out).toContain('박지훈 승인')
  })
})

describe('업무가 티켓이 된다 (게임)', () => {
  beforeEach(async () => {
    Object.assign(store, initialProgress())
    if (await mainWorkspace.disk.exists(TICKETS_FILE)) await mainWorkspace.disk.pfs.unlink(TICKETS_FILE)
  })

  it('배정하면 할 일, 끝나면 완료. 주니어가 리뷰를 건너뛰면 한 번 알려 준다', async () => {
    store.career.rank = 'junior'
    await ticketAssigned('vip-upgrade-reporters')
    const s = await readTracker(mainWorkspace.disk)
    expect(s.keyRule).toBe(true)
    const t = ticketFor(s, 'vip-upgrade-reporters')!
    expect(t.key).toBe('DTV-101')
    expect(t.status).toBe('todo')
    const before = store.messages.length
    await ticketCompleted('vip-upgrade-reporters')
    expect(ticketFor(await readTracker(mainWorkspace.disk), 'vip-upgrade-reporters')!.status).toBe('done')
    expect(store.messages.slice(before).some((m) => m.text.includes('ticket move DTV-101 리뷰'))).toBe(true)
  })

  it('인턴은 규칙이 꺼져 있고, 교육은 티켓을 만들지 않는다', async () => {
    store.career.rank = 'intern'
    await ticketAssigned('edu-terminal-basics')
    const s = await readTracker(mainWorkspace.disk)
    expect(s.keyRule).toBe(false)
    expect(s.tickets).toHaveLength(0)
  })
})

describe('기초 교육: 이슈 트래커 (edu-ticket-basics)', () => {
  it('주니어 첫 업무, 최유나가 가르친다', () => {
    expect(rankTrack.junior![0]).toBe('edu-ticket-basics')
    expect(expertFor(ticketTraining.skill)?.id).toBe('yuna')
  })

  it('진행 중 → 키가 든 커밋 → 댓글 → 리뷰, 키를 빼면 알려 준다', async () => {
    const t = ready()
    await ticketTraining.setup!(t.ws.disk)
    expect(await passedSteps(ticketTraining, t.ws)).toBe(0)
    await t.run(`ticket move ${PRACTICE_KEY} 진행중`)
    expect(await passedSteps(ticketTraining, t.ws)).toBe(1)
    t.ws.cwd = TICKET_REPO
    const readme = await t.ws.disk.readText(`${TICKET_REPO}/README.md`)
    await t.ws.disk.writeText(`${TICKET_REPO}/README.md`, readme.replace('등굽', '등급'))
    await t.run('git commit -am "fix: README 오타"')
    expect(await passedSteps(ticketTraining, t.ws)).toBe(1)
    expect(await ticketTraining.steps[1]!.stuck!(t.ws)).toContain('--amend')
    await t.run(`git commit --amend -m "fix: ${PRACTICE_KEY} README 오타 수정"`)
    expect(await passedSteps(ticketTraining, t.ws)).toBe(2)
    await t.run(`ticket comment ${PRACTICE_KEY} 'README 오타 수정'`)
    await t.run(`ticket move ${PRACTICE_KEY} 리뷰`)
    expect(await passedSteps(ticketTraining, t.ws)).toBe(4)
  })
})
