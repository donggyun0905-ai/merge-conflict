import { PGlite } from '@electric-sql/pglite'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { D1Like, D1Stmt } from '../cloud/server'
import {
  LIMITS,
  RATE,
  cleanName,
  codeId,
  handleJoin,
  handleLoad,
  handleReport,
  handleSave,
  handleTop,
  normalizeCode,
  resetRate,
  scrub,
  standingOf,
} from '../cloud/server'

// The game side reaches save.ts, which boots the whole game on import; tests only need these two.
const saved = vi.hoisted(() => ({ current: null as unknown, imported: null as string | null }))
vi.mock('../game/save', () => ({
  currentSave: () => saved.current,
  importSave: (text: string) => {
    saved.imported = text
    return null
  },
}))
const { cloud, formatCode, joinBoard, loadFrom, newCode, upload } = await import('../game/cloud')

/** D1 on top of PGlite: the same SQL runs (the server only uses SQL both understand). */
function fakeD1(): D1Like {
  const pg = new PGlite()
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

const CODE = 'ABCDEFGHJKLMNPQR'
const post = (path: string, body: unknown, ip = '1.1.1.1') =>
  new Request(`https://x/api/${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip },
    body: JSON.stringify(body),
  })
const save = (rank: string, day: number, stars: number[]) => ({
  version: 5,
  diskId: 'd',
  savedAt: 0,
  progress: {
    career: { rank, day },
    records: Object.fromEntries(stars.map((s, i) => [`m${i}`, { stars: s }])),
  },
})

beforeEach(() => resetRate())

describe('저장 코드 · 이름', () => {
  it('코드는 헷갈리는 글자 없이 16자, 대소문자 · 대시는 상관없다', async () => {
    expect(normalizeCode('abcd-efgh-jklm-npqr')).toBe(CODE)
    expect(normalizeCode('ABCD EFGH JKLM NPQ0')).toBeNull() // 0 is not used
    expect(normalizeCode('ABCD')).toBeNull()
    const code = newCode()
    expect(normalizeCode(code)).toBe(code)
    expect(formatCode(code)).toMatch(/^[A-Z2-9]{4}(-[A-Z2-9]{4}){3}$/)
    // Only the hash is stored.
    expect(await codeId(CODE)).toMatch(/^[0-9a-f]{64}$/)
    expect(await codeId(CODE)).not.toContain(CODE)
  })

  it('이름은 2~12자 글자 · 숫자', () => {
    expect(cleanName('  김 개발  ')).toBe('김 개발')
    expect(cleanName('a')).toBeNull()
    expect(cleanName('<script>')).toBeNull()
    expect(cleanName('가'.repeat(13))).toBeNull()
  })

  it('랭킹 숫자는 세이브에서 읽고, 말이 안 되는 기록은 받지 않는다', () => {
    expect(standingOf(save('mid', 80, [3, 2, 1]))).toMatchObject({
      rank: 'mid',
      rankName: '미들',
      rankIndex: 2,
      day: 80,
      stars: 6,
      missions: 3,
      score: 200 + 6 * 3,
    })
    expect(standingOf(save('boss', 80, []))).toBeNull()
    expect(standingOf(save('mid', 80, [4]))).toBeNull()
    expect(standingOf(save('mid', -1, []))).toBeNull()
  })
})

describe('/api 클라우드', { timeout: 30_000 }, () => {
  it('DB 가 없으면 503', async () => {
    expect((await handleSave(post('save', { code: CODE, save: save('intern', 1, []) }), {})).status).toBe(503)
    expect((await handleTop({})).status).toBe(503)
  })

  it('올리고, 같은 코드로 내려받는다. 다른 코드로는 못 받는다', async () => {
    const env = { DB: fakeD1() }
    const s = save('junior', 20, [3, 3])
    const up = await handleSave(post('save', { code: CODE, save: s }), env)
    expect(up.status).toBe(200)
    // Lowercase with dashes is the same code.
    const down = await handleLoad(post('load', { code: 'abcd-efgh-jklm-npqr' }), env)
    expect(await down.json()).toMatchObject({ save: s })
    expect((await handleLoad(post('load', { code: 'ZZZZZZZZZZZZZZZZ' }), env)).status).toBe(404)
    // Saving again replaces it.
    await handleSave(post('save', { code: CODE, save: save('mid', 70, [3]) }), env)
    expect(
      ((await (await handleLoad(post('load', { code: CODE }), env)).json()) as { save: typeof s }).save.progress.career
        .rank,
    ).toBe('mid')
  })

  it('잘못된 요청 400 · 너무 큰 세이브 413 · 너무 잦으면 429', async () => {
    const env = { DB: fakeD1() }
    expect((await handleSave(post('save', { code: 'nope', save: save('intern', 1, []) }), env)).status).toBe(400)
    expect((await handleSave(post('save', { code: CODE, save: { progress: {} } }), env)).status).toBe(400)
    const huge = { ...save('intern', 1, []), pad: 'x'.repeat(LIMITS.saveChars) }
    expect((await handleSave(post('save', { code: CODE, save: huge }), env)).status).toBe(413)
    resetRate()
    for (let i = 0; i < RATE.max; i++) await handleLoad(post('load', { code: CODE }, '9.9.9.9'), env)
    expect((await handleLoad(post('load', { code: CODE }, '9.9.9.9'), env)).status).toBe(429)
  })

  it('랭킹: 이름을 올린 사람만, 커리어 점수 순, 다시 올리면 갱신, 내리면 빠진다', async () => {
    const env = { DB: fakeD1() }
    const codes = ['AAAAAAAAAAAAAAAA', 'BBBBBBBBBBBBBBBB', 'CCCCCCCCCCCCCCCC', 'DDDDDDDDDDDDDDDD']
    const games = [save('mid', 90, [3, 3]), save('mid', 70, [3, 3]), save('senior', 150, [1]), save('cto', 300, [])]
    for (const [i, c] of codes.entries()) await handleSave(post('save', { code: c, save: games[i] }), env)
    // The fourth never joins.
    for (const [i, c] of codes.slice(0, 3).entries()) {
      const r = await handleJoin(post('rank', { code: c, name: `플레이어${i + 1}` }), env)
      expect(r.status).toBe(200)
    }
    const top = async () =>
      ((await (await handleTop(env)).json()) as { top: { name: string }[] }).top.map((t) => t.name)
    expect(await top()).toEqual(['플레이어3', '플레이어2', '플레이어1'])

    // Player 1 is promoted and uploads: the board follows the save.
    const up = await handleSave(post('save', { code: codes[0], save: save('lead', 200, [3]) }), env)
    expect(await up.json()).toMatchObject({ place: 1 })
    expect(await top()).toEqual(['플레이어1', '플레이어3', '플레이어2'])

    await handleJoin(post('rank', { code: codes[2], name: null }), env)
    expect(await top()).toEqual(['플레이어1', '플레이어2'])
    // Bad names and games never saved are refused.
    expect((await handleJoin(post('rank', { code: codes[1], name: '<b>' }), env)).status).toBe(400)
    expect((await handleJoin(post('rank', { code: 'EEEEEEEEEEEEEEEE', name: '새 사람' }), env)).status).toBe(404)
  })
})

describe('게임에서', () => {
  const realFetch = globalThis.fetch
  afterEach(() => {
    globalThis.fetch = realFetch
  })

  /** Route the game's fetch calls to the handlers, with one fake D1 behind them. */
  function server() {
    const env = { DB: fakeD1() }
    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      const req = new Request(`https://x${url}`, init)
      if (url === '/api/save') return handleSave(req, env)
      if (url === '/api/load') return handleLoad(req, env)
      if (url.startsWith('/api/rank')) return req.method === 'GET' ? handleTop(env) : handleJoin(req, env)
      return new Response('', { status: 404 })
    }) as typeof fetch
  }

  it('처음 올리면 코드가 생기고, 그 코드로 다른 기기에서 불러온다', { timeout: 30_000 }, async () => {
    server()
    cloud.code = null
    saved.current = save('junior', 12, [3])
    expect(await upload()).toBe(true)
    const code = cloud.code!
    expect(normalizeCode(code)).toBe(code)
    expect(JSON.parse(localStorage.getItem('merge-conflict:cloud')!).code).toBe(code)

    // Another device: no code yet, types it in.
    cloud.code = null
    expect(await loadFrom(formatCode(code).toLowerCase())).toBe(true)
    expect(JSON.parse(saved.imported!).progress.career.rank).toBe('junior')
    expect(cloud.code).toBe(code)

    expect(await joinBoard('다티부스짱')).toBe(true)
    expect(cloud.place).toBe(1)
    expect(cloud.top.map((t) => t.name)).toEqual(['다티부스짱'])
  })

  it('서버에 DB 가 없으면 꺼짐으로 알고 게임은 계속된다', async () => {
    globalThis.fetch = (async () => Response.json({ error: 'off' }, { status: 503 })) as typeof fetch
    cloud.off = false
    saved.current = save('intern', 1, [])
    expect(await upload()).toBe(false)
    expect(cloud.off).toBe(true)
    expect(cloud.message).toContain('꺼져')
  })
})

describe('/api/report 오류 보고', { timeout: 30_000 }, () => {
  it('개인 정보처럼 보이는 것은 지운다', () => {
    expect(scrub('user7@mail.example 로그인 실패', 100)).toBe('<email> 로그인 실패')
    expect(scrub('at f (https://merge-conflict.pages.dev/assets/index-abc.js?v=1:12:5)', 200)).toBe(
      'at f (/assets/index-abc.js:12:5)',
    )
    expect(scrub('chrome-extension://abcdef/x.js', 100)).toBe('/x.js')
    expect(scrub('주문 1234567890 실패, 뭐지? 다시', 100)).toBe('주문 <number> 실패, 뭐지? 다시')
    expect(scrub('x'.repeat(50), 10)).toBe('x'.repeat(10))
    expect(scrub(42, 10)).toBe('')
  })

  it('오류 · 버전 · 화면만 저장하고, 내용이 없으면 400 · DB 가 없으면 503', async () => {
    const db = fakeD1()
    const env = { DB: db }
    const ok = await handleReport(
      post('report', {
        message: 'TypeError: x is undefined',
        stack: 'at a (/assets/i.js:1:2)',
        build: 'abc1234',
        place: 'office',
        save: { secret: 1 },
      }),
      env,
    )
    expect(ok.status).toBe(200)
    const { results } = await db.prepare('SELECT build, place, message, stack FROM reports').all()
    expect(results).toEqual([
      { build: 'abc1234', place: 'office', message: 'TypeError: x is undefined', stack: 'at a (/assets/i.js:1:2)' },
    ])
    expect((await handleReport(post('report', { stack: 'x' }), env)).status).toBe(400)
    expect((await handleReport(post('report', { message: 'x' }), {})).status).toBe(503)
  })

  it('너무 잦으면 429', async () => {
    const env = { DB: fakeD1() }
    for (let i = 0; i < RATE.max; i++) await handleReport(post('report', { message: 'e' }, '9.9.9.9'), env)
    expect((await handleReport(post('report', { message: 'e' }, '9.9.9.9'), env)).status).toBe(429)
  })
})
