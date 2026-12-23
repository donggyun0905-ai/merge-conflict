import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { incidentById } from '../data/incidents'
import { startDay } from '../game/career'
import { tickMinute } from '../game/clock'
import { checkIncident, failIncident, startIncident, useIncidentWorkspace } from '../game/incidents'
import { installRules } from '../game/rules'
import { initialProgress, store, unreadIn } from '../game/store'
import { requestClockOut, setRandom } from '../game/visits'
import { missionById } from '../missions'
import { runSql } from '../sql/console'
import { MEMBER_COUNT, countRows } from '../sql/seed'
import { freshDisk, testWorkspace } from './helpers'

const DB_DELETE = incidentById['db-delete']!
const mission = missionById[DB_DELETE.missionId]!

let ws = testWorkspace(freshDisk()).ws

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null })
  setRandom(() => 0.99)
  // A fresh company database per test; checks after each query, like at work.
  ws = testWorkspace(freshDisk()).ws
  ws.afterChange = checkIncident
  useIncidentWorkspace(ws)
})

/** The incident's day, just before it breaks out. */
function morningOfDay2() {
  startDay(DB_DELETE.minDay)
  store.work.completed = true
  store.clock = DB_DELETE.startAt - 1
}

describe('긴급 이벤트: DB 삭제 사고', { timeout: 30_000 }, () => {
  it('Day 4 10:30에 터지고, 회원 테이블이 비며, DB 권한이 열린다', async () => {
    expect(DB_DELETE.minDay).toBe(4)
    morningOfDay2()
    tickMinute()
    await vi.waitFor(() => expect(store.incident?.id).toBe('db-delete'), { timeout: 20_000 })
    expect(await countRows(ws.db, 'members')).toBe(0)
    expect(store.flags.dbAccess).toBe(true)
    expect(store.incident!.deadline).toBe(DB_DELETE.startAt + DB_DELETE.limitMinutes)
    expect(store.banner?.kicker).toContain('긴급')
  })

  it('처음 사흘(혼자 Git 업무를 익히는 동안)에는 일어나지 않는다', () => {
    for (const day of [1, 2, 3]) {
      Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null })
      startDay(day)
      store.clock = DB_DELETE.startAt - 1
      tickMinute()
      expect(store.incident, `Day ${day}`).toBeNull()
    }
  })

  it('풀이대로 복구하면 해결: 수당, 호감도, 기록실 등록', async () => {
    morningOfDay2()
    await startIncident('db-delete')
    const cash = store.wallet.cash
    for (const step of mission.solution) for (const sql of step.sql ?? []) await runSql(ws, sql)
    expect(store.incident).toBeNull()
    expect(store.incidentLog['db-delete']).toBe('resolved')
    expect(store.wallet.cash).toBe(cash + DB_DELETE.reward)
    expect(store.affinity.devil).toBe(50 + DB_DELETE.success.devil!)
    expect(store.records[mission.id]).toBeTruthy()
    expect(await countRows(ws.db, 'members')).toBe(MEMBER_COUNT + 3)
  })

  it('확인하는 사이에 시간이 끝나도 오류 없이 지나가고, 다음 긴급 상황도 그대로 확인된다', async () => {
    morningOfDay2()
    await startIncident('db-delete')
    const checking = runSql(ws, 'SELECT count(*) FROM members_backup_1203;')
    await failIncident()
    await checking
    expect(store.incident).toBeNull()
    delete store.incidentLog['db-delete']
    await startIncident('db-delete')
    for (const step of mission.solution) for (const sql of step.sql ?? []) await runSql(ws, sql)
    expect(store.incidentLog['db-delete']).toBe('resolved')
  })

  it('백업만 되돌리면 아직 해결이 아니다', async () => {
    morningOfDay2()
    await startIncident('db-delete')
    await runSql(ws, 'SELECT count(*) FROM members_backup_1203;')
    await runSql(ws, 'INSERT INTO members SELECT * FROM members_backup_1203;')
    expect(store.incident?.done).toEqual([true, true, false])
  })

  it('시간이 다 되면 실패: 실장 호감도 하락, 인프라팀이 대신 복구', async () => {
    morningOfDay2()
    await startIncident('db-delete')
    store.clock = store.incident!.deadline - 1
    tickMinute()
    await vi.waitFor(() => expect(store.incidentLog['db-delete']).toBe('failed'), { timeout: 20_000 })
    await vi.waitFor(async () => expect(await countRows(ws.db, 'members')).toBe(MEMBER_COUNT + 3))
    expect(store.incident).toBeNull()
    expect(store.affinity.devil).toBe(50 + DB_DELETE.failure.devil!)
  })

  it('끝나고 나면 담당 DBA가 메신저로 풀이를 보내 준다', async () => {
    morningOfDay2()
    await startIncident('db-delete')
    // Only what comes after the incident (the morning may already have brought news from them).
    const from = store.messages.length
    const sungho = () => store.messages.slice(from).filter((m) => m.from === 'sungho' && !m.system)
    expect(sungho()).toEqual([])
    const unreadBefore = unreadIn('sungho')
    await failIncident()
    const sent = sungho()
    expect(sent.length).toBe(1)
    for (const step of mission.solution) expect(sent[0]!.text).toContain(step.title)
    expect(sent[0]!.text).toContain('`INSERT INTO members SELECT * FROM members_backup_1203;`')
    expect(unreadIn('sungho')).toBe(unreadBefore + 1)
  })

  it('한 번 끝난 사고는 다시 일어나지 않는다', async () => {
    morningOfDay2()
    store.incidentLog['db-delete'] = 'failed'
    tickMinute()
    expect(store.incident).toBeNull()
  })

  it('사고 중에 퇴근하려 하면 실장이 붙잡는다', async () => {
    morningOfDay2()
    await startIncident('db-delete')
    requestClockOut()
    expect(store.visit?.id).toBe('devil-leave-unfinished')
    await failIncident()
  })
})

describe('모니터링이 먼저 알려 주는 장애 (G-5b)', { timeout: 30_000 }, () => {
  it('서버 다운은 오태식 방의 Alertmanager 알림 한 줄로 시작하고, DB 삭제 사고는 알림이 없다', async () => {
    await startIncident('server-down')
    const page = store.messages.find((m) => m.from === 'taesik' && m.text.startsWith('[FIRING:1] ApiDown'))
    expect(page?.text).toContain('Alertmanager → oncall-pager')
    Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null })
    await startIncident('db-delete')
    expect(store.messages.some((m) => m.text.startsWith('[FIRING'))).toBe(false)
  })
})
