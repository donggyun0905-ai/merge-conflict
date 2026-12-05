import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { accidentDefs } from '../data/accidents'
import { checkDb, checkDisk, restoreDb, restoreFiles, snapshotDb, useAccidentWorkspace } from '../game/accidents'
import { emit, on } from '../game/events'
import { optionsFor } from '../game/replies'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { runSql } from '../sql/console'
import { MEMBER_COUNT, countRows } from '../sql/seed'
import { REPO_DIR } from '../terminal/fs'
import { seedCommuteApp } from '../terminal/seed'
import { freshDisk, testWorkspace } from './helpers'

let t = testWorkspace(freshDisk())
const happened: string[] = []

beforeAll(() => {
  installRules()
  on('accident.happened', ({ kind, target }) => happened.push(`${kind}:${target}`))
})
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, incident: null })
  happened.length = 0
  // Like the work PC: watched, not practice.
  t = testWorkspace(freshDisk())
  t.ws.practice = false
  t.ws.beforeSql = () => snapshotDb(t.ws)
  t.ws.afterSql = () => checkDb(t.ws)
  useAccidentWorkspace(t.ws)
})

const sql = (text: string) => runSql(t.ws, text)
const lastFrom = (room: string) => store.messages.filter((m) => m.from === room && !m.system).at(-1)?.text ?? ''

describe('DB 사고', { timeout: 60_000 }, () => {
  it('WHERE 없는 DELETE 는 사고: 백업이 남고, 실장 · 성호 · 팀장이 말하고, 복구를 묻는다', async () => {
    await sql('DELETE FROM members;')
    expect(happened).toEqual(['db-wipe:members'])
    expect(store.accidents.pendingDb).toEqual(['members'])
    expect(await countRows(t.ws.db, 'backup.members')).toBe(MEMBER_COUNT)
    expect(lastFrom('devil')).toContain('members')
    expect(lastFrom('sungho')).toContain('0행')
    expect(store.pending.angel).toBe('accident-restore-db')
    expect(optionsFor('angel').length).toBe(2)
    // The same thing again the same day is not told twice.
    await sql('SELECT 1;')
    expect(happened).toHaveLength(1)
  })

  it('BEGIN 안에서는 판단하지 않는다: ROLLBACK 하면 사고가 아니고, COMMIT 하면 사고', async () => {
    await sql('BEGIN;')
    await sql('DELETE FROM members;')
    expect(happened).toEqual([])
    await sql('ROLLBACK;')
    expect(happened).toEqual([])
    expect(await countRows(t.ws.db, 'members')).toBe(MEMBER_COUNT)
    await sql('BEGIN; DELETE FROM members;')
    await sql('COMMIT;')
    expect(happened).toEqual(['db-wipe:members'])
  })

  it('WHERE 없는 UPDATE 는 대량 변경 사고, 조건이 있으면 괜찮다', async () => {
    await sql("UPDATE members SET grade = 'VIP' WHERE id = 1;")
    await sql('DELETE FROM commute_reports WHERE id <= 20;')
    expect(happened).toEqual([])
    await sql("UPDATE members SET grade = 'VIP';")
    expect(happened).toEqual(['db-mass-change:members'])
    expect(accidentDefs['db-mass-change'].weight).toBe('big')
  })

  it('지금 맡은 업무가 그 테이블을 바꾸는 일이면 사고가 아니다', async () => {
    store.work.current = 'vip-upgrade-reporters'
    await sql("UPDATE members SET grade = 'VIP';")
    expect(happened).toEqual([])
    // Emptying a table is never the job.
    await sql('DELETE FROM members;')
    expect(happened).toEqual(['db-wipe:members'])
  })

  it('DROP TABLE 도 사고: 백업 복구를 고르면 1시간 30분 뒤 그대로 돌아온다', async () => {
    store.clock = 10 * 60
    await sql('DROP TABLE commute_reports;')
    expect(happened).toEqual(['db-drop:commute_reports'])
    const clock = store.clock
    emit('reply.sent', { room: 'angel', promptId: 'accident-restore-db', index: 0 })
    await vi.waitFor(() => expect(store.accidents.pendingDb).toEqual([]), { timeout: 20_000 })
    expect(await countRows(t.ws.db, 'commute_reports')).toBe(300)
    expect(store.clock).toBe(clock + 90)
    // The id sequence goes on after the restored rows.
    const [row] = await t.ws.db.query<{ id: number }>(
      "INSERT INTO commute_reports (member_id, station, pm10, reported_at) VALUES (1, '강남', 30, now()) RETURNING id",
    )
    expect(row!.id).toBe(301)
  })

  it('백업에서 직접 되돌리면 칭찬받고, 그 뒤로는 다시 지켜본다', async () => {
    await sql('DELETE FROM signup_log;')
    await sql('INSERT INTO signup_log SELECT * FROM backup.signup_log;')
    expect(store.accidents.pendingDb).toEqual([])
    expect(lastFrom('angel')).toContain('직접 되돌렸네요')
    await sql('DELETE FROM signup_log;')
    // Told once a day: recorded, but not said again.
    expect(happened).toEqual(['db-wipe:signup_log'])
    expect(store.accidents.pendingDb).toEqual(['signup_log'])
  })

  it('연습(기록실)에서는 아무것도 세지 않는다', async () => {
    t.ws.practice = true
    await sql('DROP TABLE members;')
    expect(happened).toEqual([])
    expect(store.accidents.log).toEqual([])
  })

  it('복구는 열린 트랜잭션을 끝내고 한다', async () => {
    await sql('DELETE FROM members;')
    await sql('BEGIN;')
    expect(await restoreDb(t.ws)).toEqual(['members'])
    expect(await countRows(t.ws.db, 'members')).toBe(MEMBER_COUNT)
  })
})

describe('파일 · 커밋 사고', { timeout: 60_000 }, () => {
  const run = async (line: string) => {
    await t.shell.run(line)
    await checkDisk(t.ws, line)
  }
  beforeEach(async () => {
    await seedCommuteApp(t.ws.disk)
    t.ws.cwd = REPO_DIR
  })

  it('회사 코드를 지우면 사고: 백업 복구를 고르면 1시간 뒤 돌아온다', async () => {
    store.clock = 10 * 60
    await run('rm src/BusService.java')
    expect(happened).toEqual(['file-delete:src/BusService.java'])
    expect(store.pending.angel).toBe('accident-restore-file')
    const clock = store.clock
    expect(await restoreFiles(t.ws)).toEqual(['src/BusService.java'])
    expect(await t.ws.disk.exists(`${REPO_DIR}/src/BusService.java`)).toBe(true)
    expect(store.clock).toBe(clock + 60)
    await run('git status')
    expect(t.output.join('')).not.toContain('deleted')
  })

  it('git restore 로 직접 살리면 칭찬, 업무에 필요한 삭제는 사고가 아니다', async () => {
    await run('rm src/BusService.java')
    await run('git restore src/BusService.java')
    expect(store.accidents.pendingFiles).toEqual([])
    expect(lastFrom('angel')).toContain('살렸네요')
    // A mission whose solution removes this file.
    store.work.current = 'stray-debug-changes'
    await run('touch debug.log')
    await run('rm debug.log')
    expect(happened).toEqual(['file-delete:src/BusService.java'])
  })

  it('비밀값을 커밋하면 사고 (동료 커밋은 플레이어 탓이 아니다)', async () => {
    await run('git switch -c feat/push')
    await t.ws.disk.writeText(`${REPO_DIR}/push.env`, 'PUSH_API_KEY=dtv_live_FAKE_abcdef123456\n')
    await run('git add push.env')
    await run('git commit -m "feat: 푸시 알림 설정 추가"')
    expect(happened).toEqual(['secret-commit:push.env'])
    expect(lastFrom('bora')).toContain('push.env')
  })

  it('의미 없는 커밋 메시지는 두 번째부터 한마디', async () => {
    await run('git switch -c fix/bus')
    for (const [i, msg] of ['fix', 'asdf', 'fix: 버스 도착 시간 반올림 수정'].entries()) {
      await t.ws.disk.writeText(`${REPO_DIR}/note${i}.txt`, `${i}\n`)
      await run(`git add note${i}.txt`)
      await run(`git commit -m "${msg}"`)
    }
    expect(happened).toEqual(['bad-commit-msg:asdf'])
    expect(store.accidents.badCommits).toBe(2)
  })
})

describe('그 밖의 사고', () => {
  it('main 직접 push: 처음엔 답장할 거리를 주고, 하루 한 번만, 다음 날엔 더 세게', () => {
    emit('push.rejected', { branch: 'main' })
    emit('push.rejected', { branch: 'main' })
    expect(happened).toEqual(['main-push:main'])
    expect(store.pending.devil).toBe('d-mainpush')
    store.career.day = 2
    emit('push.rejected', { branch: 'main' })
    expect(lastFrom('devil')).toContain('또 main')
  })

  it('예전 저장(경고를 이미 들음)은 처음부터 두 번째 대사', () => {
    store.flags.warnedMain = true
    emit('push.rejected', { branch: 'main' })
    expect(lastFrom('devil')).toContain('또 main')
  })

  it('장애 중에 퇴근하면 사고', () => {
    store.incident = { id: 'db-delete', startedAt: 630, deadline: 700, done: [] }
    emit('day.ended', { day: 1, unfinished: null })
    expect(happened).toEqual(['left-incident:장애'])
  })

  it('맡은 업무를 이틀 동안 손도 안 대면 한 번 말한다', () => {
    store.work.current = 'vip-upgrade-reporters'
    store.work.done = [false, false]
    store.accidents.assignedDay['vip-upgrade-reporters'] = 1
    store.career.day = 2
    emit('day.started', { day: 2 })
    expect(happened).toEqual([])
    store.career.day = 3
    emit('day.started', { day: 3 })
    store.career.day = 4
    emit('day.started', { day: 4 })
    expect(happened.filter((h) => h.startsWith('ignored-task'))).toHaveLength(1)
  })
})
