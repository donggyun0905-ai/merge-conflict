import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { campaign, rankTrack, trainingBefore } from '../data/campaign'
import { startDay } from '../game/career'
import { installRules } from '../game/rules'
import type { MissionRecord } from '../game/store'
import type { RankId } from '../data/ranks'
import { setRandom } from '../game/visits'
import { missionById } from '../missions'
import { ranCommand } from '../terminal/workspace'
import { initialProgress, store } from '../game/store'
import { assign } from '../game/work'
import { isTraining } from '../missions/onboarding'
import { MEMO, sqlRead, sqlWrite } from '../missions/training/sql'
import { runSql } from '../sql/console'
import { MEMBER_COUNT, countRows } from '../sql/seed'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  setRandom(() => 0.99)
})

describe('기초 교육: SQL (Day 3)', { timeout: 60_000 }, () => {
  it('Day 3 업무 다음, Day 4 DB 사고 전에 나온다', () => {
    expect(campaign.find((p) => p.day === 3)?.missions).toEqual(['stray-debug-changes', sqlRead.id, sqlWrite.id])
    expect(isTraining(sqlRead.id) && isTraining(sqlWrite.id)).toBe(true)
  })

  it('교육을 받으면 DB 클라이언트가 열린다', () => {
    expect(store.flags.dbAccess).toBe(false)
    assign(sqlRead.id)
    expect(store.flags.dbAccess).toBe(true)
  })

  it('읽기 교육은 회사 표를 바꾸지 않는다', async () => {
    const { ws } = testWorkspace(freshDisk())
    for (const s of sqlRead.solution) for (const q of s.sql ?? []) expect((await runSql(ws, q)).error).toBeNull()
    expect(await passedSteps(sqlRead, ws)).toBe(4)
    expect(await countRows(ws.db, 'members')).toBe(MEMBER_COUNT)
  })

  it('WHERE 없는 UPDATE 는 통과하지 못한다', async () => {
    const { ws } = testWorkspace(freshDisk())
    await sqlWrite.setupDb!(ws.db)
    for (const s of sqlWrite.solution.slice(0, 2)) for (const q of s.sql ?? []) await runSql(ws, q)
    await runSql(ws, `UPDATE ${MEMO} SET done = true;`)
    expect(await passedSteps(sqlWrite, ws)).toBe(2)
    await runSql(ws, `UPDATE ${MEMO} SET done = false WHERE id <> 2;`)
    expect(await passedSteps(sqlWrite, ws)).toBe(3)
  })

  it('ROLLBACK 없이 지우면 마지막 단계가 열리지 않는다', async () => {
    const { ws } = testWorkspace(freshDisk())
    await sqlWrite.setupDb!(ws.db)
    for (const s of sqlWrite.solution.slice(0, 3)) for (const q of s.sql ?? []) await runSql(ws, q)
    await runSql(ws, `DELETE FROM ${MEMO};`)
    await runSql(ws, 'ROLLBACK;')
    expect(await passedSteps(sqlWrite, ws)).toBe(1)
    expect(await countRows(ws.db, 'members')).toBe(MEMBER_COUNT)
  })

  it('다시 받으면 연습 표가 새로 시작된다', async () => {
    const { ws } = testWorkspace(freshDisk())
    await sqlWrite.setupDb!(ws.db)
    for (const s of sqlWrite.solution) for (const q of s.sql ?? []) await runSql(ws, q)
    expect(await passedSteps(sqlWrite, ws)).toBe(4)
    await sqlWrite.setupDb!(ws.db)
    expect(await passedSteps(sqlWrite, ws)).toBe(0)
  })
})

const done = (): MissionRecord => ({ doneAt: 'Day 1 10:00', runs: 0, stars: 0, bestSeconds: null, bestCommands: null })

/** The rank whose track hands out `job`. */
const rankOf = (job: string) => (Object.keys(rankTrack) as RankId[]).find((r) => rankTrack[r]!.includes(job))!

/** Someone at `job`'s rank whose campaign and rank-track work before `job` is finished. */
function juniorBefore(job: string) {
  for (const p of campaign) for (const id of p.missions) store.records[id] = done()
  store.career.rank = rankOf(job)
  const track = rankTrack[rankOf(job)]!
  for (const id of track.slice(0, track.indexOf(job))) store.records[id] = done()
}

describe('기초 교육: 도구 첫 업무 앞', { timeout: 60_000 }, () => {
  it('교육은 모두 실제 업무이고, 앞에 오는 업무는 직급 순번에 있다', () => {
    for (const [job, ids] of Object.entries(trainingBefore)) {
      expect(rankOf(job), job).toBeTruthy()
      for (const id of ids) {
        expect(missionById[id], id).toBeTruthy()
        expect(isTraining(id), id).toBe(true)
        expect(missionById[id]!.from).toBe('angel')
      }
    }
  })

  it('도구 첫 업무가 오는 아침에 교육이 먼저 온다', () => {
    for (const [job, ids] of Object.entries(trainingBefore)) {
      Object.assign(store, initialProgress())
      juniorBefore(job)
      startDay(30)
      expect([store.work.current, ...store.work.queue], job).toEqual([...ids, job])
    }
    expect(Object.keys(trainingBefore)).toEqual(expect.arrayContaining(['daily-stats-batch-crash', 'engram-outbox']))
  })

  it('교육을 이미 마쳤으면 업무만 온다', () => {
    juniorBefore('cache-ttl-stale')
    store.records['edu-redis-basics'] = done()
    startDay(30)
    expect([store.work.current, ...store.work.queue]).toEqual(['cache-ttl-stale'])
  })

  it('그 업무를 이미 했으면 (예전 세이브) 교육도 오지 않는다', () => {
    juniorBefore('orders-quality-check')
    store.records['orders-quality-check'] = done()
    startDay(30)
    expect(store.work.current).not.toBe('edu-duckdb-basics')
    expect(store.work.queue).not.toContain('edu-duckdb-basics')
  })

  it('명령 기록: 터미널과 콘솔 앱에서 친 것이 남는다', async () => {
    const { ws, shell } = testWorkspace(freshDisk())
    await shell.run('redis-cli PING')
    ws.onCommand!('PING', 'redis')
    expect(ranCommand(ws, ['shell'], /redis-cli PING/)).toBe(true)
    expect(ranCommand(ws, ['redis'], /^PING$/)).toBe(true)
    expect(ranCommand(ws, ['mongo'], /PING/)).toBe(false)
  })

  it('Redis 교육은 내 키만 지운다 (다른 키는 그대로)', async () => {
    const def = missionById['edu-redis-basics']!
    const t = testWorkspace(freshDisk())
    await t.shell.run('redis-cli SET session:u1 keep')
    await def.setup(t.ws.disk)
    for (const s of def.solution) for (const c of s.commands ?? []) await t.shell.run(c)
    expect(await passedSteps(def, t.ws)).toBe(def.steps.length)
    const from = t.output.length
    await t.shell.run('redis-cli GET session:u1')
    expect(t.output.slice(from).join('')).toContain('keep')
  })
})
