import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clockRunning } from '../game/clock'
import { BOND_GAP_MINUTES, playNextCall } from '../game/discipline'
import { film } from '../game/film'
import { advance, choose, stage } from '../game/scene'
import { runSql } from '../sql/console'
import { explainSqlError } from '../sql/explain'
import { sqlRead } from '../missions/training/sql'
import { initialProgress, note, roomToRead, say, store } from '../game/store'
import { answerCheck, isLearned, isRead, learnedCount, openChapter } from '../game/textbook'
import { cloneCompany, firstRepo } from '../missions/onboarding'
import { setRandom, tryVisits } from '../game/visits'
import { missionById, missions } from '../missions'
import { handedInWrong } from '../game/naming'
import { releaseMerge } from '../missions/releaseMerge'
import { chapterById } from '../data/textbook'
import { closeApp, openApp } from '../os/windows'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { createShell } from '../terminal/shell'
import { freshDisk, testWorkspace } from './helpers'

const weekend = missionById['black-weekend-hotfix']!

// What a slow, human play-through of the first days ran into (2026-12-23).
beforeEach(() => {
  Object.assign(store, initialProgress(), {
    visit: null,
    view: 'computer',
    banner: null,
    examOpen: false,
    introSeen: true,
    title: false,
    paused: false,
  })
  film.playing = false
})

describe('0일차', () => {
  it('0일차에 익힌 장도 익힘으로 남는다', () => {
    store.career.day = 0
    openChapter('git-why')
    expect(isRead('git-why')).toBe(true)
    answerCheck('git-why', chapterById['git-why']!.check.answer)
    expect(isLearned('git-why')).toBe(true)
    expect(learnedCount.value).toBe(1)
  })
})

describe('엉뚱한 폴더에 만들면 알려 준다', () => {
  const run = async (from: string, commands: string[]) => {
    const { ws } = testWorkspace(freshDisk())
    await cloneCompany.setup(ws.disk)
    await ws.disk.mkdirp(`${HOME}/edu-terminal/practice`)
    const sh = createShell({ write: () => {}, clear: () => {} }, ws)
    await sh.run(`cd ${from}`)
    for (const c of commands) await sh.run(c)
    return ws
  }

  it('터미널 교육이 끝난 폴더에서 바로 git-practice 를 만들었을 때', async () => {
    const ws = await run('~/edu-terminal/practice', ['mkdir git-practice', 'cd git-practice', 'git init'])
    const step = firstRepo.steps[0]!
    expect(await step.check(ws)).toBe(false)
    expect(await step.stuck!(ws)).toContain('~/edu-terminal/practice/git-practice')
  })

  it('홈을 저장소로 만들었을 때, 알려 준 명령으로 되돌릴 수 있다', async () => {
    const ws = await run('~', ['git init'])
    expect(await firstRepo.steps[0]!.stuck!(ws)).toContain('rm -rf ~/.git')
    await createShell({ write: () => {}, clear: () => {} }, ws).run('rm -rf ~/.git')
    expect(await firstRepo.steps[0]!.stuck!(ws)).toBeNull()
  })

  it('아직 아무것도 안 만들었으면 조용하다', async () => {
    const ws = await run('~/edu-terminal/practice', ['ls'])
    expect(await firstRepo.steps[0]!.stuck!(ws)).toBeNull()
    expect(await cloneCompany.steps[0]!.stuck!(ws)).toBeNull()
  })
})

describe('메신저 알림', () => {
  it('종은 안 읽은 말이 있는 방을 연다 (호감도 쪽지만 있는 방은 아니다)', () => {
    store.messages = []
    store.seenByRoom = {}
    note('taesik', '오태식 책임 호감도 +2')
    expect(roomToRead()).toBeNull()
    say('angel', '다음 교육이에요')
    expect(roomToRead()).toBe('angel')
  })
})

describe('교육 영상', () => {
  it('위키를 앞에 두고 보는 동안만 회사 시계가 멈춘다', () => {
    openApp('wiki')
    expect(clockRunning()).toBe(true)
    film.playing = true
    expect(clockRunning()).toBe(false)
    openApp('terminal')
    expect(clockRunning()).toBe(true)
    closeApp('terminal')
    closeApp('wiki')
  })
})

describe('터미널에서 막히던 것', () => {
  const terminal = async (commands: string[]) => {
    const { ws } = testWorkspace(freshDisk())
    let out = ''
    const sh = createShell({ write: (t: string) => void (out += t), clear: () => {} }, ws)
    for (const c of commands) {
      out = ''
      await sh.run(c)
    }
    return { ws, out: plainText(out) }
  }
  const repo = [
    'mkdir -p r',
    'cd r',
    'git init',
    'echo one > a.txt',
    'echo two > b.txt',
    'git add .',
    'git commit -m "a"',
  ]

  it('code 로 없는 파일을 열면 새 파일을 만든다 (폴더가 없으면 알려 준다)', async () => {
    const none = await terminal(['mkdir -p r', 'cd r', 'code test/A.java'])
    expect(none.out).toContain('mkdir -p')
    const made = await terminal(['mkdir -p r/test', 'cd r', 'code test/A.java'])
    expect(await made.ws.disk.readText(`${HOME}/r/test/A.java`)).toBe('')
    expect(made.ws.openFilePath).toBe(`${HOME}/r/test/A.java`)
  })

  it('git diff --staged 는 새 파일과 지운 파일도 보여 준다', async () => {
    const { out } = await terminal([
      ...repo,
      'echo hi > new.txt',
      'git add new.txt',
      'git rm b.txt',
      'git diff --staged',
    ])
    expect(out).toContain('+++ b/new.txt')
    expect(out).toContain('+hi')
    expect(out).toContain('-two')
  })

  it('스테이징한 뒤 또 고치면 git diff 는 그 뒤의 것만 보여 준다', async () => {
    const twice = [...repo, 'echo mid > a.txt', 'git add a.txt', 'echo last > a.txt']
    const later = await terminal([...twice, 'git diff'])
    expect(later.out).toContain('-mid')
    expect(later.out).toContain('+last')
    const staged = await terminal([...twice, 'git diff --staged'])
    expect(staged.out).toContain('-one')
    expect(staged.out).toContain('+mid')
  })
})

describe('DB 와 장면', () => {
  it('자주 나는 SQL 오류를 한국어로 풀어 준다', () => {
    expect(explainSqlError('relation "members_backup" does not exist')).toContain('members_backup')
    expect(explainSqlError('null value in column "joined_at" of relation "members" violates not-null')).toContain(
      'joined_at',
    )
    expect(explainSqlError('column "x" of relation "members" does not exist')).toContain('members')
    expect(explainSqlError('could not connect')).toBeNull()
  })

  it("DB 교육: 'vip' 로 세어 0 이 나오면 통과가 아니라 이유를 알려 준다", async () => {
    const step = sqlRead.steps.find((s) => s.id === 'filter')!
    const { ws } = testWorkspace(freshDisk())
    ws.sqlHistory.push("SELECT count(*) FROM members WHERE grade = 'vip';")
    expect(await step.check(ws)).toBe(false)
    expect(await step.stuck!(ws)).toContain('대소문자')
    ws.sqlHistory.push("select COUNT(*) from members where grade = 'VIP'")
    expect(await step.check(ws)).toBe(true)
  })

  it('인연 장면은 연달아 나오지 않고, 칭찬은 먼저 나온다', async () => {
    const play = async () => {
      let on = true
      const run = playNextCall({ delay: () => Promise.resolve() }).finally(() => (on = false))
      while (on) {
        if (stage.choices) choose(0)
        else if (stage.line) advance()
        await new Promise((r) => setTimeout(r))
      }
      return run
    }
    store.career.day = 4
    store.clock = 600
    store.discipline.queue.push(
      { type: 'cut', id: 'bond-sungho-50' },
      { type: 'cut', id: 'bond-devil-50' },
      { type: 'praise', work: '장애', minutes: 10 },
    )
    expect(await play()).toBe(true)
    expect(store.discipline.praised).toBe(1)
    expect(await play()).toBe(true)
    expect(await play()).toBe(false)
    expect(store.discipline.queue).toHaveLength(1)
    store.clock += BOND_GAP_MINUTES
    expect(await play()).toBe(true)
  })
})

describe('뒤쪽 업무', () => {
  it('답 파일이 틀리면 읽었다고 알려 주되 답은 말하지 않는다 (블랙기업 업무)', async () => {
    const { ws } = testWorkspace(freshDisk())
    await weekend.setup(ws.disk)
    const sh = createShell({ write: () => {}, clear: () => {} }, ws)
    const many = weekend.steps[0]!
    expect(await many.stuck!(ws)).toBeNull()
    await sh.run('cd ~/black/black-weekend-hotfix')
    await sh.run('echo 99 > answers/many.txt')
    expect(await many.check(ws)).toBe(false)
    expect(await many.stuck!(ws)).toContain('99')
    await sh.run('echo A1,1 > answers/refunds.csv')
    expect(await weekend.steps[4]!.stuck!(ws)).toMatch(/아닌 줄이 1개, 빠진 줄이 \d+개/)
    const report = weekend.steps.at(-1)!
    expect(await report.stuck!(ws)).toBeNull()
    for (const c of ['echo "원인: 새 키" > postmortem.md', 'git add postmortem.md', 'git commit -m "docs: 회고"'])
      await sh.run(c)
    expect(await report.stuck!(ws)).toContain('영향:')
  })

  it('충돌을 잘못 합치고 커밋해도 이유를 알려 주고, 다시 고쳐 커밋하면 이어진다', async () => {
    const { ws } = testWorkspace(freshDisk())
    await releaseMerge.setup(ws.disk)
    const sh = createShell({ write: () => {}, clear: () => {} }, ws)
    const file = `${HOME}/commute-app/src/DustGrade.java`
    for (const c of ['cd ~/commute-app', 'git switch release/1.4', 'git merge feat/dust-emoji']) await sh.run(c)
    const theirs = (await ws.disk.readText(file)).replace(/<<<<<<<[\s\S]*?=======\n/, '').replace(/>>>>>>> .*\n/, '')
    await ws.disk.writeText(file, theirs)
    await sh.run('git add .')
    await sh.run('git commit -m "merge"')
    const [, , resolve, commit] = releaseMerge.steps
    expect(await resolve!.check(ws)).toBe(false)
    expect(await resolve!.stuck!(ws)).toContain('80')
    await ws.disk.writeText(file, theirs.replace('<= 80) return "좋음', '<= 30) return "좋음'))
    await sh.run('git commit -am "fix: 기준 30"')
    expect(await resolve!.check(ws)).toBe(true)
    expect(await commit!.check(ws)).toBe(true)
  })

  it('이름이 정해진 파일을 틀리게 내면 어느 업무든 말해 주고, 처음부터 있던 파일로는 말하지 않는다', async () => {
    const early: string[] = []
    for (const def of missions) {
      const { ws } = testWorkspace(freshDisk())
      await def.setup(ws.disk)
      for (const i of def.steps.keys()) if (await handedInWrong(def, i, ws)) early.push(`${def.id} ${i}`)
    }
    expect(early).toEqual([])
    const pay = missionById['payment-exactly-once']!
    const { ws } = testWorkspace(freshDisk())
    await pay.setup(ws.disk)
    await ws.disk.writeText(`${HOME}/payments/refunds.csv`, 'payment_id,amount\n1,2\n')
    expect(await handedInWrong(pay, 0, ws)).toContain('지금 2줄')
    expect(await handedInWrong(pay, 1, ws)).toBeNull()
  }, 20_000)

  it('쉬지 않고 파일을 써도 폴더 구조가 2초 안에 저장된다', async () => {
    const disk = freshDisk()
    await disk.writeText('/a.txt', 'a')
    const flush = vi.spyOn(disk.pfs, 'flush')
    const until = Date.now() + 2600
    while (Date.now() < until) {
      await disk.writeText('/a.txt', 'a')
      await new Promise((r) => setTimeout(r, 50))
    }
    expect(flush).toHaveBeenCalled()
  })

  it('등급 사고는 두 번 준비돼도 되돌릴 수 있고, 긴급 상황에는 점심 초대가 오지 않는다', async () => {
    const def = missionById['grade-update-accident']!
    const { ws } = testWorkspace(freshDisk())
    await def.setupDb!(ws.db)
    await def.setupDb!(ws.db)
    for (const s of def.solution) for (const q of s.sql ?? []) await runSql(ws, q)
    for (const step of def.steps) expect(await step.check(ws), step.id).toBe(true)

    store.career.day = 4
    store.clock = 12 * 60
    store.visit = null
    store.visitsToday = []
    store.incident = { id: 'db-delete', startedAt: 700, deadline: 900, done: [false] }
    expect(tryVisits('tick')).toBe(false)
    store.incident = null
    setRandom(() => 0)
    expect(tryVisits('tick')).toBe(true)
    setRandom(Math.random)
    store.visit = null
  }, 20_000)

  it('BEGIN 뒤에 게임이 없는 테이블을 조회해도 플레이어의 트랜잭션은 깨지지 않는다', async () => {
    const { ws } = testWorkspace(freshDisk())
    ws.afterChange = async () => {
      await ws.db.query('SELECT 1 FROM daily_not_made_yet').catch(() => {})
    }
    expect((await runSql(ws, 'BEGIN;')).error).toBeNull()
    expect((await runSql(ws, "UPDATE members SET grade = 'X' WHERE id = 1;")).error).toBeNull()
    expect((await runSql(ws, 'COMMIT;')).error).toBeNull()
    expect(await ws.db.query('SELECT grade FROM members WHERE id = 1')).toEqual([{ grade: 'X' }])
    // The player's own mistake still aborts it, as in PostgreSQL.
    await runSql(ws, 'BEGIN;')
    await runSql(ws, 'SELECT * FROM nowhere;')
    expect((await runSql(ws, 'SELECT 1;')).error).toMatch(/aborted/)
    await runSql(ws, 'ROLLBACK;')
  }, 20_000)
})
