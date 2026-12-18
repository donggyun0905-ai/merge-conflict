import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { campaign, rankTrack, trainingBefore, movedDown } from '../data/campaign'
import { startDay } from '../game/career'
import { installRules } from '../game/rules'
import type { MissionRecord } from '../game/store'
import type { RankId } from '../data/ranks'
import { setRandom } from '../game/visits'
import { missionById } from '../missions'
import { logCommand, ranCommand } from '../terminal/workspace'
import type { CommandKind } from '../terminal/workspace'
import { HELLO_PY } from '../missions/training/python'
import { initialProgress, store } from '../game/store'
import { assign } from '../game/work'
import { isTraining } from '../missions/onboarding'
import { terminalBasics } from '../missions/training/terminal'
import { MEMO, sqlRead, sqlWrite } from '../missions/training/sql'
import { runSql } from '../sql/console'
import { MEMBER_COUNT, countRows } from '../sql/seed'
import { freshDisk, passedSteps, testWorkspace } from './helpers'
import { balance } from '../config/balance'
import { isCoworker, stackExpert } from '../data/bond'
import { cast } from '../data/blackCast'
import { blackCast } from '../data/blackCast'
import { expertFor, headOfficeStaff } from '../data/staff'
import { voiced } from '../game/store'
import { bondOf, expertOfMission } from '../game/bond'
import { emit } from '../game/events'
import { missionStacks } from '../game/mastery'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  setRandom(() => 0.99)
})

describe('기초 교육: SQL (Day 3)', { timeout: 60_000 }, () => {
  it('Day 3 업무 다음, Day 4 DB 사고 전에 나온다', () => {
    expect(campaign.find((p) => p.day === 3)?.missions).toEqual([
      'stray-debug-changes',
      'edu-db-access', // 권한 신청 1 (G-2b): the grant comes first
      sqlRead.id,
      sqlWrite.id,
    ])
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
  // Work moved down a rank (G-9b) was done at the lower rank.
  for (const id of movedDown[rankOf(job)] ?? []) store.records[id] = done()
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

  it('어제 업무가 남아 있으면 교육과 그 업무는 다음 아침으로 미뤄진다 (2차 T2-7)', () => {
    juniorBefore('cache-ttl-stale')
    const yesterday = rankTrack.junior![rankTrack.junior!.indexOf('cache-ttl-stale') - 1]!
    delete store.records[yesterday]
    assign(yesterday) // handed out yesterday, not finished
    startDay(30)
    expect([store.work.current, ...store.work.queue]).toEqual([yesterday])
    // Finished today: the next morning brings the training, then the job.
    store.records[yesterday] = done()
    store.work.completed = true
    startDay(31)
    expect([store.work.current, ...store.work.queue]).toEqual(['edu-redis-basics', 'cache-ttl-stale'])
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

describe('2차 T2-1: 담당 동료가 가르친다', () => {
  // 터미널 기초 is part of Day 1's 입사 교육: the team lead teaches it, like the Git lessons.
  const edu = Object.values(missionById).filter((m) => m.id.startsWith('edu-') && m.id !== terminalBasics.id)

  it('교육 대사는 그 도구 담당 동료가, 한결 팀장은 첫 줄만', () => {
    expect(edu.length).toBeGreaterThanOrEqual(9)
    for (const m of edu) {
      const teacher = expertOfMission(m.id)
      // The colleague the skill names (HTTP · API → 박지훈) teaches, else the main stack's expert.
      const named = expertFor(m.skill).id
      expect(teacher, m.id).toBe(isCoworker(named) ? named : stackExpert[missionStacks(m)[0]!])
      const story = m.story!
      const lines = [...story.assign, ...Object.values(story.steps ?? {}).flat(), ...(story.complete ?? [])]
      const boss = lines.filter((l) => l.from === 'angel')
      // The second SQL training follows the first on the same morning: no second introduction.
      expect(boss.length, m.id).toBe(m.id === sqlWrite.id ? 0 : 1)
      if (boss.length) {
        expect(story.assign[0]!.from).toBe('angel')
        expect(story.assign[0]!.text).toContain(`{{${teacher}}}`)
      }
      for (const l of lines.filter((x) => x.from !== 'angel')) expect(l.from, m.id).toBe(teacher)
    }
  })

  it('팀장이 부르는 이름은 그 자리의 사람 (블랙기업 루트면 자회사 사람)', () => {
    const line = '오늘 교육은 {{sungho}} 님이 해 줄 거예요.'
    expect(voiced('angel', line)).toContain(`${headOfficeStaff.sungho.name} 님이`)
    cast.black = true
    try {
      expect(voiced('angel', line)).toContain(`${blackCast.sungho!.name} 님이`)
    } finally {
      cast.black = false
    }
  })

  it('입사 교육 (터미널 · Git) 은 첫날이라 한결 팀장 그대로', () => {
    const day1 = Object.values(missionById).filter((x) => x.id.startsWith('onboard-') || x.id === terminalBasics.id)
    expect(day1.length).toBe(5)
    for (const m of day1) for (const l of m.story!.assign) expect(l.from).toBe('angel')
  })

  it(`교육을 끝내면 담당 동료 호감도 +${balance.bond.training} (업무 +${balance.bond.mission} 보다 작게)`, () => {
    expect(balance.bond.training).toBeLessThan(balance.bond.mission)
    for (const m of edu) {
      const who = expertOfMission(m.id)!
      const before = bondOf(who)
      emit('mission.completed', { missionId: m.id })
      expect(bondOf(who) - before, m.id).toBe(balance.bond.training)
    }
    const before = bondOf('jaehyun')
    emit('mission.completed', { missionId: 'cache-ttl-stale' })
    expect(bondOf('jaehyun') - before).toBe(balance.bond.mission)
  })
})

describe('2차 T2-7: 데스크톱 앱 (GUI) 으로도 통과한다', () => {
  /** What the apps leave in the command log (see tools/video/training.mjs for the real clicks). */
  const logged = (lines: [string, CommandKind][]) => {
    const { ws } = testWorkspace(freshDisk())
    for (const [input, kind] of lines) logCommand(ws, input, kind)
    return ws
  }

  it('Redis 키 브라우저: 접속 PING, 키 열기 (TYPE · TTL · GET), 한 번에 여러 명령인 줄', async () => {
    const def = missionById['edu-redis-basics']!
    const ws = logged([
      ['PING', 'redis'],
      ['SET edu:hello 안녕', 'redis'],
      ['TYPE edu:hello', 'redis'],
      ['TTL edu:hello', 'redis'],
      ['GET edu:hello', 'redis'],
      ['SET other:key 1; EXPIRE edu:hello 600', 'redis'],
      ['DEL edu:hello', 'redis'],
    ])
    expect(await passedSteps(def, ws)).toBe(def.steps.length)
  })

  it('분석 SQL 앱: SELECT version() 이 설치 확인', async () => {
    const def = missionById['edu-duckdb-basics']!
    expect(await passedSteps(def, logged([['SELECT version();', 'duck']]))).toBe(1)
    expect(await passedSteps(def, logged([['SELECT 1;', 'duck']]))).toBe(0)
  })

  it('Python 앱 python3 탭: sys.version 이 설치 확인, 고치지 않은 파일을 모두 실행하면 그 파일 실행', async () => {
    const def = missionById['edu-python-basics']!
    const ws = logged([['import sys; sys.version', 'python']])
    await def.setup(ws.disk)
    expect(await passedSteps(def, ws)).toBe(1)
    ws.pythonRuns.push({ script: HELLO_PY, exitCode: 0 })
    expect(await passedSteps(def, ws)).toBe(2)
  })

  it('Mongo 탐색기 · Kafka UI 가 남기는 줄도 CLI 와 같은 판정을 지난다', async () => {
    const mongo = missionById['edu-mongo-basics']!
    const kafka = missionById['edu-kafka-basics']!
    expect(await passedSteps(mongo, logged([['db.runCommand({ ping: 1 })', 'mongo']]))).toBe(1)
    const k = logged([
      ['kafka-topics.sh --version', 'kafka'],
      ['kafka-topics.sh --bootstrap-server localhost:9092 --list', 'kafka'],
    ])
    expect(await passedSteps(kafka, k)).toBe(1)
  })
})
