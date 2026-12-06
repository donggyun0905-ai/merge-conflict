import { PGlite } from '@electric-sql/pglite'
import { nextTick } from 'vue'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { resetRate } from '../cloud/server'
import type { D1Like, D1Stmt } from '../cloud/server'
import { STAT_LIMITS, cleanStat, handleStatsGet, handleStatsPost } from '../cloud/stats'
import type { PlayStat } from '../cloud/stats'
import { balance } from '../config/balance'
import { emit } from '../game/events'
import { FLUSH_AT, flushStats, gameMinutes, playStats } from '../game/playStats'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'

function fakeD1(pg = new PGlite()): D1Like {
  const stmt = (sql: string, values: unknown[] = []): D1Stmt => {
    let i = 0
    const text = sql.replace(/\?/g, () => `$${++i}`)
    return {
      bind: (...v) => stmt(sql, v),
      run: () => pg.query(text, values),
      first: async <T>() => ((await pg.query(text, values)).rows[0] as T) ?? null,
      all: async <T>() => ({ results: (await pg.query(text, values)).rows as T[] }),
    }
  }
  return { prepare: (sql) => stmt(sql) }
}

const stat = (o: Partial<PlayStat> = {}): PlayStat => ({
  mission: 'first-commit',
  minutes: 30,
  tries: 1,
  hints: 0,
  revealed: false,
  failed: false,
  ...o,
})
const post = (body: unknown) =>
  new Request('https://x/api/stats', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '2.2.2.2' },
    body: JSON.stringify(body),
  })

describe('/api/stats 서버', { timeout: 30_000 }, () => {
  beforeEach(() => resetRate())

  it('기록 하나의 모양을 엄격하게 본다', () => {
    expect(cleanStat(stat())).toEqual(stat())
    expect(cleanStat(stat({ minutes: null }))).toEqual(stat({ minutes: null }))
    expect(cleanStat({ ...stat(), name: '하늘' })).toEqual(stat()) // extra fields are dropped
    expect(cleanStat(stat({ mission: 'DROP TABLE' }))).toBeNull()
    expect(cleanStat(stat({ tries: -1 }))).toBeNull()
    expect(cleanStat(stat({ hints: STAT_LIMITS.hints + 1 }))).toBeNull()
    expect(cleanStat({ ...stat(), failed: 'yes' })).toBeNull()
  })

  it('모아 두고, 업무별 합계만 보여 준다 (어려운 순)', async () => {
    const env = { DB: fakeD1() }
    expect((await handleStatsPost(post({ events: [stat()] }), {})).status).toBe(503)
    const events = [
      stat({ mission: 'a', tries: 0, minutes: 20 }),
      stat({ mission: 'a', tries: 2, minutes: 40, hints: 1 }),
      stat({ mission: 'b', tries: 9, revealed: true, minutes: 90 }),
      stat({ mission: 'b', tries: 3, minutes: 60 }),
      { mission: 'junk' },
    ]
    const res = await handleStatsPost(post({ events, build: 'abc1234<script>' }), env)
    expect(await res.json()).toEqual({ kept: 4 })
    const { missions } = (await (await handleStatsGet(env)).json()) as { missions: Record<string, unknown>[] }
    expect(missions).toEqual([
      { mission: 'b', plays: 2, failRate: 0.5, avgMinutes: 75, avgTries: 6, avgHints: 0 },
      { mission: 'a', plays: 2, failRate: 0, avgMinutes: 30, avgTries: 1, avgHints: 0.5 },
    ])
  })

  it('너무 많거나 이상한 요청은 받지 않고, 누가 보냈는지는 남기지 않는다', async () => {
    const pg = new PGlite()
    const env = { DB: fakeD1(pg) }
    const many = Array.from({ length: STAT_LIMITS.perRequest + 1 }, () => stat())
    expect((await handleStatsPost(post({ events: many }), env)).status).toBe(400)
    expect((await handleStatsPost(post({ events: 'x' }), env)).status).toBe(400)
    await handleStatsPost(post({ events: [stat()], build: 'abc' }), env)
    const cols = (
      await pg.query<{ column_name: string }>(
        "SELECT column_name FROM information_schema.columns WHERE table_name = 'play_stats' ORDER BY ordinal_position",
      )
    ).rows.map((r) => r.column_name)
    expect(cols).toEqual(['day', 'build', 'mission', 'minutes', 'tries', 'hints', 'revealed', 'failed'])
  })
})

describe('게임에서 세기', () => {
  const realFetch = globalThis.fetch
  beforeAll(() => installRules())
  beforeEach(async () => {
    Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null })
    setRandom(() => 0.99)
    playStats.on = true
    playStats.off = false
    playStats.queue = []
    await nextTick()
  })
  afterEach(() => {
    globalThis.fetch = realFetch
  })

  it('게임 시간은 근무 시간(9~18시)으로 이어서 센다', () => {
    expect(gameMinutes({ day: 1, clock: 600 }, { day: 1, clock: 645 })).toBe(45)
    const workday = balance.workEnd - balance.workStart
    expect(gameMinutes({ day: 1, clock: 1020 }, { day: 2, clock: 600 })).toBe(workday - 420)
  })

  it('업무를 받고 끝낼 때까지 헛손질 · 힌트 · 답 공개를 센다', () => {
    store.clock = 600
    emit('mission.assigned', { missionId: 'first-commit' })
    emit('mission.tried', { missionId: 'first-commit' })
    emit('mission.tried', { missionId: 'first-commit' })
    emit('mission.hinted', { missionId: 'first-commit' })
    emit('mission.tried', { missionId: 'other' }) // not being timed
    store.clock = 650
    emit('mission.completed', { missionId: 'first-commit' })
    expect(playStats.queue).toEqual([stat({ minutes: 50, tries: 2, hints: 1 })])
    expect(store.statsRun).toEqual({})
    expect(JSON.parse(localStorage.getItem('merge-conflict:stats-queue')!)).toHaveLength(1)
  })

  it('놓친 장애는 실패로', () => {
    emit('mission.assigned', { missionId: 'login-down' })
    emit('mission.revealed', { missionId: 'login-down' })
    emit('incident.failed', { incidentId: 'x', missionId: 'login-down' })
    expect(playStats.queue[0]).toMatchObject({ mission: 'login-down', revealed: true, failed: true })
  })

  it('끄면 세지도 보내지도 않고, 기다리던 것도 지운다', async () => {
    playStats.queue = [stat()]
    emit('mission.assigned', { missionId: 'first-commit' })
    playStats.on = false
    await nextTick()
    expect(playStats.queue).toEqual([])
    expect(store.statsRun).toEqual({})
    emit('mission.assigned', { missionId: 'first-commit' })
    emit('mission.completed', { missionId: 'first-commit' })
    expect(playStats.queue).toEqual([])
    expect(JSON.parse(localStorage.getItem('merge-conflict:stats')!)).toEqual({ on: false })
    let called = false
    globalThis.fetch = (async () => ((called = true), Response.json({}))) as typeof fetch
    expect(await flushStats()).toBe(0)
    expect(called).toBe(false)
  })

  it('쌓이면 보내고, 서버에 통계가 없으면 이번 접속 동안 멈춘다', async () => {
    const bodies: unknown[] = []
    globalThis.fetch = (async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)))
      return Response.json({ kept: 1 })
    }) as typeof fetch
    playStats.queue = Array.from({ length: FLUSH_AT - 1 }, () => stat())
    emit('mission.assigned', { missionId: 'first-commit' })
    emit('mission.completed', { missionId: 'first-commit' })
    await new Promise((r) => setTimeout(r, 0))
    expect(bodies).toHaveLength(1)
    expect((bodies[0] as { events: unknown[] }).events).toHaveLength(FLUSH_AT)
    expect(JSON.stringify(bodies[0])).not.toMatch(/name|code|profile/)
    expect(playStats.queue).toEqual([])

    globalThis.fetch = (async () => new Response('', { status: 503 })) as typeof fetch
    playStats.queue = [stat()]
    expect(await flushStats()).toBe(0)
    expect(playStats.off).toBe(true)
    expect(playStats.queue).toHaveLength(1)
  })
})
