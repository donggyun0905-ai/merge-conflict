import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { MASTERY_CAP, SCORE, readCareer, stackIds } from '../cloud/score'
import { BOARD_COLUMNS, boardQuery, handleJoin, handleSave, handleTop, resetRate, titleOf } from '../cloud/server'
import type { BoardRow, D1Like, D1Stmt } from '../cloud/server'
import { balance } from '../config/balance'
import { endDay, startDay } from '../game/career'
import { careerRecord, countCommand, longestMission } from '../game/record'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'
import { missions } from '../missions'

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

const post = (path: string, body: unknown) =>
  new Request(`https://x/api/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': '1.1.1.1' },
    body: JSON.stringify(body),
  })
const get = (board: string) => new Request(`https://x/api/rank?board=${encodeURIComponent(board)}`)

interface Opts {
  rank?: string
  day?: number
  stars?: number[]
  mastery?: Record<string, number>
  hard?: number
  incidents?: number
  best?: number
  promoted?: [string, number][]
  ending?: boolean
  title?: unknown
}
const game = (o: Opts = {}) => ({
  version: 5,
  progress: {
    career: { rank: o.rank ?? 'mid', day: o.day ?? 100 },
    records: Object.fromEntries((o.stars ?? []).map((s, i) => [`m${i}`, { stars: s }])),
    mastery: { level: o.mastery ?? {} },
    hard: { cleared: Object.fromEntries(Array.from({ length: o.hard ?? 0 }, (_, i) => [`h${i}`, 5])) },
    incidentLog: Object.fromEntries(Array.from({ length: o.incidents ?? 0 }, (_, i) => [`i${i}`, 'resolved'])),
    daily: { best: o.best ?? 0 },
    promotion: { history: (o.promoted ?? []).map(([to, day]) => ({ to, day, passed: true, score: 80 })) },
    ending: { seen: o.ending ?? false },
    titleWorn: o.title ?? null,
  },
})

describe('커리어 점수', () => {
  it('직급 + 숙련도 × 2 + 별 × 3 + 하드 × 20 + 장애 × 10 + 엔딩', () => {
    const c = readCareer(
      game({ rank: 'senior', day: 200, stars: [3, 2], mastery: { linux: 40.4, sql: 30 }, hard: 2, incidents: 3 })
        .progress,
    )!
    expect(c.masterySum).toBe(70)
    expect(c.score).toBe(300 + 70 * SCORE.mastery + 5 * SCORE.star + 2 * SCORE.hard + 3 * SCORE.incident)
    const cto = readCareer(game({ rank: 'cto', day: 400, ending: true }).progress)!
    expect(cto.score).toBe(500 + SCORE.ending)
  })

  it('승진한 날을 직급마다 기억한다', () => {
    const c = readCareer(
      game({
        rank: 'mid',
        promoted: [
          ['junior', 30],
          ['mid', 70],
        ],
      }).progress,
    )!
    expect(c.reached).toEqual({ junior: 30, mid: 70 })
    // A promotion above the current rank is ignored.
    expect(readCareer(game({ rank: 'junior', promoted: [['lead', 50]] }).progress)!.reached).toEqual({})
  })

  it('말이 안 되는 세이브는 거절: 직급 대비 숙련도, 하루 업무 수, 연속 일수, 엔딩', () => {
    const full = Object.fromEntries(stackIds.map((s) => [s, 100]))
    expect(readCareer(game({ rank: 'intern', day: 10, mastery: full }).progress)).toBeNull()
    expect(readCareer(game({ rank: 'lead', day: 500, mastery: full }).progress)).not.toBeNull()
    expect(MASTERY_CAP.intern).toBeLessThan(MASTERY_CAP.cto)
    expect(readCareer(game({ day: 2, stars: Array(30).fill(3) }).progress)).toBeNull()
    expect(readCareer(game({ day: 5, best: 9 }).progress)).toBeNull()
    expect(readCareer(game({ rank: 'mid', ending: true }).progress)).toBeNull()
    expect(readCareer(game({ mastery: { linux: 140 } }).progress)).toBeNull()
  })
})

describe('랭킹 보드', { timeout: 60_000 }, () => {
  beforeEach(() => resetRate())

  const codes = ['AAAAAAAAAAAAAAAA', 'BBBBBBBBBBBBBBBB', 'CCCCCCCCCCCCCCCC']
  async function board(env: { DB: D1Like }, id: string) {
    const res = await handleTop(env, get(id))
    return ((await res.json()) as { top: BoardRow[] }).top
  }

  it('보드마다 다른 기준', async () => {
    const env = { DB: fakeD1() }
    const games = [
      game({
        rank: 'senior',
        day: 200,
        mastery: { linux: 80 },
        best: 3,
        promoted: [
          ['junior', 40],
          ['mid', 90],
          ['senior', 160],
        ],
      }),
      game({
        rank: 'mid',
        day: 90,
        stars: [3, 3, 3],
        hard: 2,
        mastery: { sql: 60 },
        best: 20,
        promoted: [
          ['junior', 20],
          ['mid', 60],
        ],
      }),
      game({ rank: 'junior', day: 30, mastery: { linux: 20 }, promoted: [['junior', 12]] }),
    ]
    for (const [i, c] of codes.entries()) {
      await handleSave(post('save', { code: c, save: games[i] }), env)
      await handleJoin(post('rank', { code: c, name: `p${i + 1}` }), env)
    }
    const names = async (id: string) => (await board(env, id)).map((r) => r.name)
    expect(await names('total')).toEqual(['p1', 'p2', 'p3'])
    expect(await names('speed:junior')).toEqual(['p3', 'p2', 'p1'])
    expect(await names('speed:senior')).toEqual(['p1'])
    expect(await names('craft')).toEqual(['p2'])
    expect(await names('stack:linux')).toEqual(['p1', 'p3'])
    expect(await names('streak')).toEqual(['p2', 'p1'])
    expect((await board(env, 'speed:junior'))[0]!.value).toBe(12)
    // Only known boards: anything else in the query string is refused.
    expect((await handleTop(env, get('stack:linux; --'))).status).toBe(400)
    expect(boardQuery('speed:intern')).toBeNull()
  })

  it('예전 랭킹 표는 처음 쓸 때 열을 더하고 세이브로 채운다', async () => {
    const pg = new PGlite()
    const db = fakeD1(pg)
    // The table as stage 1 left it, with one player on it.
    await pg.query('CREATE TABLE saves (id TEXT PRIMARY KEY, data TEXT NOT NULL, saved_at INTEGER NOT NULL)')
    await pg.query(`CREATE TABLE ranks (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, rank TEXT NOT NULL, rank_index INTEGER NOT NULL,
        day INTEGER NOT NULL, stars INTEGER NOT NULL, missions INTEGER NOT NULL, updated_at INTEGER NOT NULL)`)
    const g = game({ rank: 'mid', day: 80, mastery: { git: 30 }, hard: 1 })
    await pg.query("INSERT INTO saves VALUES ('x', $1, 1)", [JSON.stringify(g)])
    await pg.query("INSERT INTO ranks VALUES ('x', '옛사람', '미들', 2, 80, 0, 0, 1)")
    const top = await board({ DB: db }, 'total')
    expect(top).toHaveLength(1)
    expect(top[0]).toMatchObject({ name: '옛사람', hard: 1, score: 200 + 30 * SCORE.mastery + SCORE.hard })
    expect((await board({ DB: db }, 'stack:git'))[0]!.value).toBe(30)
  })

  it('8-8: 단 칭호가 이름 아래에 (세이브에서 읽고, 모르는 모양은 버림)', async () => {
    const env = { DB: fakeD1() }
    const [a, b] = codes
    await handleSave(post('save', { code: a, save: game({ title: 't-push-20' }) }), env)
    await handleJoin(post('rank', { code: a, name: '칭호' }), env)
    await handleSave(post('save', { code: b, save: game({ day: 120, title: '<b>운영자</b>' }) }), env)
    await handleJoin(post('rank', { code: b, name: '이상한' }), env)
    const titleOfName = async (n: string) => (await board(env, 'total')).find((r) => r.name === n)?.title
    expect(await titleOfName('칭호')).toBe('t-push-20')
    expect(await titleOfName('이상한')).toBeNull()
    // Taking the title off and saving again clears it on the board.
    await handleSave(post('save', { code: a, save: game() }), env)
    expect(await titleOfName('칭호')).toBeNull()
    expect(titleOf({ progress: { titleWorn: 't-bond-cto' } })).toBe('t-bond-cto')
    expect(titleOf({ progress: { titleWorn: 7 } })).toBeNull()
  })

  it('8-8: 칭호 열이 없는 랭킹 표는 처음 쓸 때 더하고 세이브로 채운다', async () => {
    const pg = new PGlite()
    const db = fakeD1(pg)
    await pg.query('CREATE TABLE saves (id TEXT PRIMARY KEY, data TEXT NOT NULL, saved_at INTEGER NOT NULL)')
    await pg.query(`CREATE TABLE ranks (
        id TEXT PRIMARY KEY, name TEXT NOT NULL, rank TEXT NOT NULL, rank_index INTEGER NOT NULL,
        day INTEGER NOT NULL, stars INTEGER NOT NULL, missions INTEGER NOT NULL, updated_at INTEGER NOT NULL)`)
    await pg.query("INSERT INTO saves VALUES ('x', $1, 1)", [JSON.stringify(game({ title: 't-heir-2' }))])
    await pg.query("INSERT INTO ranks VALUES ('x', '옛사람', '미들', 2, 100, 0, 0, 1)")
    expect((await board({ DB: db }, 'total'))[0]!.title).toBe('t-heir-2')
  })

  it('8-8: 칭호 SQL 파일은 서버가 더하는 열과 같다', () => {
    const sql = readFileSync('migrations/0004_rank_title.sql', 'utf8')
    expect([...sql.matchAll(/ADD COLUMN (\w+) (\w+)/g)].map((m) => `${m[1]} ${m[2]}`)).toEqual(['title TEXT'])
  })

  it('이전 SQL 파일은 서버가 더하는 열과 같다', () => {
    const sql = readFileSync('migrations/0002_ranking_boards.sql', 'utf8')
    const cols = [...sql.matchAll(/ADD COLUMN (\w+)/g)].map((m) => m[1])
    expect(cols).toEqual(BOARD_COLUMNS.map((c) => c.name))
  })
})

describe('내 커리어 기록', () => {
  beforeAll(() => installRules())
  beforeEach(() => {
    Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null })
    setRandom(() => 0.99)
    startDay(1)
  })

  it('명령 · 커밋을 센다', () => {
    countCommand('ls -la', 'shell')
    countCommand('git add . && git commit -m "fix"', 'shell')
    countCommand('SELECT 1', 'sql')
    expect(store.log).toMatchObject({ commands: 3, commits: 1 })
  })

  it('30분 넘게 늦게 퇴근하면 야근한 날', () => {
    store.work.completed = true
    store.clock = balance.workEnd + 10
    endDay()
    expect(store.log.lateDays).toBe(0)
    store.work.completed = true
    store.clock = balance.workEnd + 120
    endDay()
    expect(store.log.lateDays).toBe(1)
  })

  it('가장 오래 걸린 업무와 커리어 점수', () => {
    expect(longestMission()).toBeNull()
    const [a, b] = missions
    const rec = (doneAt: string, stars: number) => ({ doneAt, runs: 0, stars, bestSeconds: null, bestCommands: null })
    store.records = { [a!.id]: rec('Day 3 10:00', 2), [b!.id]: rec('Day 4 11:00', 1) }
    store.accidents.assignedDay = { [a!.id]: 1, [b!.id]: 4 }
    expect(longestMission()).toEqual({ id: a!.id, title: a!.title, days: 3 })
    expect(careerRecord.value.career?.stars).toBe(3)
    expect(careerRecord.value.missions).toBe(2)
  })
})
