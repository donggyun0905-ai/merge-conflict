import { PGlite } from '@electric-sql/pglite'
import { describe, expect, it } from 'vitest'
import { GROQ_MAX_TOKENS, GROQ_URL, groqAsk, insertStatements, runPipeline, uploadToD1 } from '../aiProblems/pipeline'
import { AI_STACKS, EXAMPLE_CUT, adopt, aiId, buildPrompt, example, parseReply, plan } from '../aiProblems/prompt'
import { verifyProblem } from '../aiProblems/verify'
import { handleProblems } from '../cloud/problems'
import { bankProblems } from '../data/bank'
import type { BankProblem } from '../data/bank/types'

const bank = (stack: string, level?: number) =>
  bankProblems.find((p) => p.stack === stack && (level === undefined || p.level === level))!
const asAi = (p: BankProblem, n = 1): BankProblem => ({ ...p, id: `ai-${p.stack}-20261206-${n}` })
/** A day on which plan(2, day) asks for linux, then git. */
const DAY = new Date(20_000 * 86_400_000)

describe('AI 에게 묻는 법', () => {
  it('예시 · 규칙 · 이미 있는 주제를 넣는다', () => {
    const ex = bank('redis')
    const { system, user } = buildPrompt({ stack: 'redis', level: 2, examples: [ex], avoid: ['캐시 만료'] })
    expect(system).toContain('daily:*')
    expect(system).toContain('answer.txt')
    expect(user).toContain(ex.title)
    expect(user).toContain('캐시 만료')
    expect(user).toContain('ai-redis-new')
  })

  it('예시의 긴 데이터는 잘라서, 어느 스택이든 묻는 글이 작다 (Groq 무료 한도 413)', () => {
    for (const stack of AI_STACKS)
      for (const level of [1, 2, 3] as const) {
        const own = bankProblems.filter((p) => p.stack === stack)
        const examples = [...own.filter((p) => p.level === level), ...own.filter((p) => p.level !== level)].slice(0, 2)
        const { system, user } = buildPrompt({ stack, level, examples, avoid: own.map((p) => p.title) })
        expect(system.length + user.length, `${stack} ${level}`).toBeLessThan(6500)
      }
    const sql = bankProblems.find((p) => p.stack === 'sql' && JSON.stringify(p.setup).length > 1000)!
    const shown = JSON.parse(example(sql)) as BankProblem
    expect(JSON.stringify(shown.setup)).toContain('…')
    for (const s of shown.setup ?? [])
      for (const v of Object.values(s)) if (typeof v === 'string') expect(v.length).toBeLessThanOrEqual(EXAMPLE_CUT + 1)
    expect(shown.solve).toEqual(sql.solve)
  })

  it('답에서 JSON 을 꺼내고, 우리가 정한 id · 스택 · 난이도로 바꾼다', () => {
    expect(parseReply('여기요:\n```json\n{"a": 1}\n```')).toEqual({ a: 1 })
    expect(parseReply('{"a": {"b": 2}} 끝')).toEqual({ a: { b: 2 } })
    expect(parseReply('없어요')).toBeNull()
    expect(parseReply('{broken')).toBeNull()
    const p = adopt(
      { ...bank('git'), id: 'whatever', stack: 'sql', level: 3 },
      { stack: 'git', level: 1 },
      'ai-git-x-1',
    )
    expect(p).toMatchObject({ id: 'ai-git-x-1', stack: 'git', level: 1 })
    expect(adopt([1, 2], { stack: 'git', level: 1 }, 'x')).toBeNull()
  })

  it('날마다 스택을 돌아가며, id 는 날짜와 번호', () => {
    expect(plan(2, DAY).map((x) => x.stack)).toEqual(['linux', 'git'])
    const week = Array.from({ length: 4 }, (_, d) => plan(2, new Date(DAY.getTime() + d * 86_400_000)))
    expect(new Set(week.flat().map((x) => x.stack)).size).toBe(AI_STACKS.length)
    expect(aiId('sql', new Date('2026-12-06T05:00:00Z'), 3)).toBe('ai-sql-20261206-3')
  })
})

describe('실행 검증', { timeout: 120_000 }, () => {
  it('제대로 된 문제는 통과 (리눅스 · SQL · Git)', async () => {
    for (const s of ['linux', 'sql', 'git']) expect(await verifyProblem(asAi(bank(s))), s).toEqual({ ok: true })
  })

  it('모범 답안이 못 푸는 문제, 이미 풀려 있는 문제, 형식이 틀린 문제는 탈락', async () => {
    const p = asAi(bank('linux'))
    const unsolved = await verifyProblem({ ...p, solve: [{ sh: 'ls' }] })
    expect(unsolved.ok === false && unsolved.reason).toMatch(/^모범 답안으로 풀리지 않아요/)

    const done = await verifyProblem({ ...p, files: { 'answer.txt': '42\n' }, check: [{ answer: '42' }] })
    expect(done.ok === false && done.reason).toBe('풀기 전에 이미 맞아요')

    const sql = asAi(bank('sql'))
    const outside = await verifyProblem({ ...sql, setup: [{ sql: 'CREATE TABLE users (id int);' }] })
    expect(outside.ok === false && outside.reason).toMatch(/^형식: .*daily_/)
    expect((await verifyProblem({ ...p, id: 'bad id' })).ok).toBe(false)
  })

  it('끝나지 않는 풀이는 시간 초과로 탈락', async () => {
    const v = await verifyProblem(asAi(bank('linux')), 1)
    expect(v.ok === false && v.reason).toMatch(/초 넘게 걸려요/)
  })
})

describe('하루치 실행', { timeout: 120_000 }, () => {
  it('잘못된 답은 이유를 붙여 다시 묻고, 끝내 틀리면 버린다', async () => {
    const asked: string[] = []
    const replies = [
      '모르겠어요', // linux, try 1: not JSON
      JSON.stringify(bank('linux')), // linux, try 2: good
      JSON.stringify({ ...bank('git'), solve: [{ sh: 'git status' }] }), // git: never solved
      JSON.stringify({ ...bank('git'), solve: [{ sh: 'git status' }] }),
    ]
    const r = await runPipeline({
      count: 2,
      date: DAY,
      ask: async ({ user }) => {
        asked.push(user)
        return replies.shift()!
      },
    })
    expect(r.accepted.map((p) => p.id)).toEqual([aiId('linux', DAY, 1)])
    expect(r.rejected).toHaveLength(1)
    expect(r.rejected[0]!.id).toBe(aiId('git', DAY, 2))
    expect(r.rejected[0]!.reason).toMatch(/모범 답안/)
    expect(asked[1]).toContain('JSON 이 아니에요')
    expect(asked[3]).toContain('모범 답안')
  })

  it('Groq 요청: 키는 헤더로, JSON 으로 답하게', async () => {
    let seen: { url: string; init: RequestInit } | null = null
    const ask = groqAsk('test-key', 'some-model', (async (url: string, init: RequestInit) => {
      seen = { url, init }
      return Response.json({ choices: [{ message: { content: '{"ok":1}' } }] })
    }) as typeof fetch)
    expect(await ask({ system: 's', user: 'u' })).toBe('{"ok":1}')
    expect(seen!.url).toBe(GROQ_URL)
    expect((seen!.init.headers as Record<string, string>).authorization).toBe('Bearer test-key')
    const body = JSON.parse(String(seen!.init.body))
    expect(body).toMatchObject({
      model: 'some-model',
      response_format: { type: 'json_object' },
      max_completion_tokens: GROQ_MAX_TOKENS,
    })
    const waits: number[] = []
    const nap = async (ms: number) => void waits.push(ms)
    const busy = (async () =>
      new Response('', { status: 429, headers: { 'retry-after': '12' } })) as unknown as typeof fetch
    await expect(groqAsk('k', 'm', busy, nap)({ system: '', user: '' })).rejects.toThrow('Groq 429')
    expect(waits).toEqual([12_000, 12_000, 12_000]) // three more tries, as long as Groq asked
  })

  it('Groq가 거절하면 그 이유도 남긴다', async () => {
    const refuse = (async () =>
      Response.json(
        { error: { code: 'json_validate_failed', message: 'Failed to generate JSON.\n Please adjust your prompt.' } },
        { status: 400 },
      )) as unknown as typeof fetch
    await expect(groqAsk('k', 'm', refuse)({ system: '', user: '' })).rejects.toThrow(
      'Groq 400 · json_validate_failed: Failed to generate JSON. Please adjust your prompt.',
    )
    const bare = (async () => new Response('nope', { status: 500 })) as unknown as typeof fetch
    await expect(groqAsk('k', 'm', bare)({ system: '', user: '' })).rejects.toThrow(/^Groq 500$/)
  })

  it('Groq가 잠깐 바쁘면(429) 기다렸다 다시 묻는다', async () => {
    let calls = 0
    const waits: number[] = []
    const fetchFn = (async () =>
      ++calls < 3
        ? new Response('', { status: 429 })
        : Response.json({ choices: [{ message: { content: '{"ok":2}' } }] })) as unknown as typeof fetch
    expect(await groqAsk('k', 'm', fetchFn, async (ms) => void waits.push(ms))({ system: '', user: '' })).toBe(
      '{"ok":2}',
    )
    expect(waits).toEqual([5_000, 5_000]) // no retry-after: the shortest wait
  })

  it('D1 에 올린 문제는 /api/problems 로 나간다', async () => {
    const pg = new PGlite()
    const db = {
      prepare(sql: string) {
        const stmt = (values: unknown[]) => {
          let i = 0
          const text = sql.replace(/\?/g, () => `$${++i}`)
          return {
            bind: (...v: unknown[]) => stmt(v),
            run: () => pg.query(text, values),
            first: async <T>() => ((await pg.query(text, values)).rows[0] as T) ?? null,
            all: async <T>() => ({ results: (await pg.query(text, values)).rows as T[] }),
          }
        }
        return stmt([])
      },
    }
    // The REST API, played by PGlite.
    const calls: string[] = []
    const fetchFn = (async (url: string, init: RequestInit) => {
      calls.push(url)
      const { sql, params } = JSON.parse(String(init.body)) as { sql: string; params: unknown[] }
      await db
        .prepare(sql)
        .bind(...params)
        .run()
      return Response.json({ success: true, result: [] })
    }) as typeof fetch
    const p = asAi(bank('sql'))
    await uploadToD1([p], { accountId: 'acc', databaseId: 'db1', token: 't' }, fetchFn, 100)
    // Uploading the same id again changes nothing.
    await uploadToD1([{ ...p, title: '바뀐 제목' }], { accountId: 'acc', databaseId: 'db1', token: 't' }, fetchFn, 200)
    expect(calls[0]).toBe('https://api.cloudflare.com/client/v4/accounts/acc/d1/database/db1/query')
    expect(insertStatements([p], 1)).toHaveLength(2)

    const res = await handleProblems({ DB: db })
    const list = ((await res.json()) as { problems: BankProblem[] }).problems
    expect(list).toEqual([p])
  })
})
