import { PGlite } from '@electric-sql/pglite'
import { afterEach, describe, expect, it } from 'vitest'
import { handleProblems, syncBank } from '../cloud/problems'
import type { D1Like, D1Stmt } from '../cloud/server'
import { BANK_VERSION, bankProblems } from '../data/bank'
import type { BankProblem } from '../data/bank'
import { dailyById } from '../data/daily'
import { loadRemoteProblems } from '../game/problems'

/** D1 on top of PGlite, counting statements (D1 allows only so many per request). */
function fakeD1() {
  const pg = new PGlite()
  const count = { n: 0 }
  const stmt = (sql: string, values: unknown[] = []): D1Stmt => {
    let i = 0
    const text = sql.replace(/\?/g, () => `$${++i}`)
    const q = () => {
      count.n++
      return pg.query(text, values)
    }
    return {
      bind: (...v) => stmt(sql, v),
      run: q,
      first: async <T>() => ((await q()).rows[0] as T) ?? null,
      all: async <T>() => ({ results: (await q()).rows as T[] }),
    }
  }
  const db: D1Like = { prepare: (sql) => stmt(sql) }
  return { db, pg, count }
}

const ai = (n: number): BankProblem => ({
  id: `ai-linux-test-${n}`,
  stack: 'linux',
  level: 1,
  title: `AI 문제 ${n}`,
  text: '줄 수를 answer.txt 에 적어 주세요.',
  hint: 'wc -l',
  files: { 'a.txt': 'x\ny\n' },
  check: [{ answer: '2' }],
  solve: [{ sh: 'cat a.txt | wc -l > answer.txt' }],
})

async function addAi(pg: PGlite, p: unknown, at: number) {
  const id = (p as { id?: string }).id ?? `bad-${at}`
  await pg.query("INSERT INTO problems (id, source, data, version, added_at) VALUES ($1, 'ai', $2, 'x', $3)", [
    id,
    JSON.stringify(p),
    at,
  ])
}

describe('문제 은행 D1 동기화', { timeout: 60_000 }, () => {
  it('배포 뒤 첫 요청에 번들 문제를 모두 올리고, 같은 버전이면 건너뛴다', async () => {
    const { db, pg, count } = fakeD1()
    expect(await syncBank(db)).toBe(true)
    const rows = await pg.query<{ n: number }>("SELECT count(*)::int AS n FROM problems WHERE source = 'bank'")
    expect(rows.rows[0]!.n).toBe(bankProblems.length)
    // Cloudflare's free plan allows 50 D1 statements per request.
    expect(count.n).toBeLessThan(50)
    expect(await syncBank(db)).toBe(false)
  })

  it('저장소에서 빠진 문제는 지우고, 바뀐 문제는 고친다', async () => {
    const { db, pg } = fakeD1()
    await syncBank(db, bankProblems.slice(0, 5), 'v1')
    const changed = { ...bankProblems[1]!, title: '고친 제목' }
    await syncBank(db, [bankProblems[0]!, changed], 'v2')
    const rows = await pg.query<{ id: string; data: string }>('SELECT id, data FROM problems ORDER BY id')
    expect(rows.rows.map((r) => r.id)).toEqual([bankProblems[0]!.id, bankProblems[1]!.id])
    expect(JSON.parse(rows.rows[1]!.data).title).toBe('고친 제목')
  })

  it('GET 은 번들에 없는 문제만, 형식이 맞는 것만 돌려준다', async () => {
    const { db, pg } = fakeD1()
    await syncBank(db)
    await addAi(pg, ai(1), 10)
    await addAi(pg, ai(2), 20)
    await addAi(pg, { id: 'ai-linux-broken', stack: 'linux' }, 30)
    const res = await handleProblems({ DB: db })
    expect(res.status).toBe(200)
    const body = (await res.json()) as { version: string; problems: BankProblem[] }
    expect(body.version).toBe(BANK_VERSION)
    expect(body.problems.map((p) => p.id)).toEqual(['ai-linux-test-2', 'ai-linux-test-1'])
  })

  it('D1 이 없으면 503', async () => {
    expect((await handleProblems({})).status).toBe(503)
  })
})

describe('게임 쪽: 서버 문제를 오늘의 문제 후보에 넣기', { timeout: 60_000 }, () => {
  const realFetch = globalThis.fetch
  afterEach(() => {
    globalThis.fetch = realFetch
    localStorage.removeItem('merge-conflict:problems')
  })

  it('받은 문제를 후보에 넣고 브라우저에 남겨 두어, 서버가 꺼져도 다시 쓴다', async () => {
    const { db, pg } = fakeD1()
    await syncBank(db)
    await addAi(pg, ai(7), 10)
    globalThis.fetch = (async () => handleProblems({ DB: db })) as unknown as typeof fetch
    expect(await loadRemoteProblems()).toBe(1)
    expect(dailyById['ai-linux-test-7']?.bank).toBe(true)

    delete dailyById['ai-linux-test-7']
    globalThis.fetch = (async () => {
      throw new Error('offline')
    }) as unknown as typeof fetch
    expect(await loadRemoteProblems()).toBe(1)
    expect(dailyById['ai-linux-test-7']).toBeDefined()
  })

  it('형식이 틀린 문제는 받지 않는다', async () => {
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ problems: [{ id: 'ai-linux-x' }, 'nope', null] }))) as unknown as typeof fetch
    expect(await loadRemoteProblems()).toBe(0)
  })
})
