import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import type { D1Like, D1Stmt } from '../cloud/server'
import {
  NEWS_RUN,
  cleanQuiz,
  collectNews,
  handleNews,
  latestNews,
  newsDate,
  parseAtom,
  parsePicks,
  pickByWords,
  readFeeds,
  takeRun,
} from '../cloud/news'
import type { Headline } from '../cloud/news'
import { NEWS_LIMITS, fallbackNews, newsSender, newsTopics, topicOf } from '../data/news'
import { staffById } from '../data/staff'
import type { StaffId } from '../data/staff'
import { fallbackFor, keptNews, loadNews, usableNews } from '../game/news'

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

const ATOM = `<?xml version='1.0'?><feed>
<entry><title><![CDATA[DuckDB 2.0 출시: 더 빨라진 Parquet]]></title>
<link rel='alternate' href='https://news.hada.io/topic?id=1&amp;utm_source=geeknews&amp;utm_medium=rss' /></entry>
<entry><title>Kafka &amp; Flink 비교</title><link href="https://news.hada.io/topic?id=2" /></entry>
</feed>`

/** The five feeds and Groq, answered from memory. `fail` names feeds that break. */
function fakeWeb(opts: { fail?: string[]; groq?: unknown; calls?: string[] } = {}): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    opts.calls?.push(url)
    const host = new URL(url).host
    if (opts.fail?.some((f) => host.includes(f))) throw new Error('down')
    if (host === 'hn.algolia.com')
      return Response.json({
        hits: [
          { title: 'The Last Human Release of SQLite', url: 'https://example.com/sqlite', objectID: '1' },
          { title: 'Ask HN: what are you reading?', url: '', objectID: '2' },
          { title: 'Bad link', url: 'javascript:alert(1)', objectID: '3' },
        ],
      })
    if (host === 'api.github.com')
      return Response.json({
        items: [
          {
            full_name: 'acme/kraft',
            description: 'Kafka without ZooKeeper',
            html_url: 'https://github.com/acme/kraft',
          },
        ],
      })
    if (host === 'dev.to')
      return Response.json([{ title: 'React Server Components explained', url: 'https://dev.to/x/rsc' }])
    if (host === 'lobste.rs')
      return Response.json([
        { title: 'The Last Human Release of SQLite', url: 'https://example.com/sqlite' }, // same link as HN
        { title: 'A new Linux kernel scheduler', url: 'https://lobste.rs/s/abc' },
      ])
    if (host === 'news.hada.io') return new Response(ATOM)
    if (host === 'api.groq.com') {
      expect(String(init?.headers && (init.headers as Record<string, string>).authorization)).toBe('Bearer test-key')
      return Response.json({ choices: [{ message: { content: JSON.stringify(opts.groq) } }] })
    }
    return new Response('', { status: 404 })
  }) as typeof fetch
}

const NOW = Date.UTC(2026, 11, 7, 3, 0) // 12:00 in Seoul

describe('피드 읽기', () => {
  it('GeekNews Atom: CDATA · 엔티티 · utm 꼬리 정리', () => {
    expect(parseAtom(ATOM)).toEqual([
      { title: 'DuckDB 2.0 출시: 더 빨라진 Parquet', url: 'https://news.hada.io/topic?id=1' },
      { title: 'Kafka & Flink 비교', url: 'https://news.hada.io/topic?id=2' },
    ])
  })

  it('다섯 곳을 한꺼번에, 하나가 죽어도 나머지는 읽고, 같은 링크 · 이상한 링크는 뺀다', async () => {
    const all = await readFeeds(fakeWeb({ fail: ['dev.to'] }), NOW)
    expect(all.map((h) => h.source)).toEqual(['hn', 'hn', 'github', 'lobsters', 'geeknews', 'geeknews'])
    expect(all.filter((h) => h.url === 'https://example.com/sqlite')).toHaveLength(1)
    expect(all.some((h) => h.url.startsWith('javascript'))).toBe(false)
    expect(all.find((h) => h.title.startsWith('Ask HN'))!.url).toBe('https://news.ycombinator.com/item?id=2')
  })
})

describe('고르고 요약하기', () => {
  const heads: Headline[] = [
    { source: 'hn', title: 'The Last Human Release of SQLite', url: 'https://a' },
    { source: 'github', title: 'acme/kraft: Kafka without ZooKeeper', url: 'https://b' },
    { source: 'devto', title: 'Top 10 hiring tips', url: 'https://c' },
  ]

  it('Groq 답에서 모양이 맞는 것만 받는다', () => {
    const text = JSON.stringify({
      picks: [
        { index: 0, topic: 'sql', tech: 'SQLite', summary: 'SQLite의 마지막 사람 손 릴리스 이야기.' },
        { index: 0, topic: 'sql', tech: 'dup', summary: '같은 번호' },
        { index: 9, topic: 'sql', tech: 'x', summary: '없는 번호' },
        { index: 1, topic: 'nope', tech: 'x', summary: '없는 분야' },
        { index: 1, topic: 'stream', tech: 'Kafka', summary: '' },
        { index: 1, topic: 'stream', tech: 'Kafka KRaft', summary: 'ZooKeeper 없이 도는 Kafka.' },
      ],
    })
    expect(parsePicks(text, heads.length)).toEqual([
      { index: 0, topic: 'sql', tech: 'SQLite', summary: 'SQLite의 마지막 사람 손 릴리스 이야기.' },
      { index: 1, topic: 'stream', tech: 'Kafka KRaft', summary: 'ZooKeeper 없이 도는 Kafka.' },
    ])
    expect(parsePicks('not json', 3)).toEqual([])
    expect(parsePicks('{"picks":"x"}', 3)).toEqual([])
  })

  it('8-12: 소식마다 문제도 받는다. 모양이 틀린 문제는 버리고 소식은 남긴다', () => {
    const good = {
      q: 'SQLite 이야기의 주제는?',
      choices: ['릴리스', '채용', '광고'],
      answer: 0,
      why: '제목이 릴리스 이야기예요.',
    }
    const text = JSON.stringify({
      picks: [
        { index: 0, topic: 'sql', tech: 'SQLite', summary: 'SQLite 릴리스 이야기.', quiz: good },
        {
          index: 1,
          topic: 'stream',
          tech: 'Kafka',
          summary: 'ZooKeeper 없는 Kafka.',
          quiz: { q: '같은 보기', choices: ['a', 'a', 'b'], answer: 0, why: 'x' },
        },
      ],
    })
    const picks = parsePicks(text, heads.length)
    expect(picks[0]!.quiz).toEqual(good)
    expect(picks[1]).toEqual({ index: 1, topic: 'stream', tech: 'Kafka', summary: 'ZooKeeper 없는 Kafka.' })
    // Text is tidied like the summaries (no emoji, one space); lengths and the answer are checked.
    expect(cleanQuiz({ ...good, q: '  SQLite 🚀  이야기?  ' })!.q).toBe('SQLite 이야기?')
    expect(cleanQuiz({ ...good, answer: 3 })).toBeNull()
    expect(cleanQuiz({ ...good, why: 'x'.repeat(61) })).toBeNull()
    expect(cleanQuiz(null)).toBeNull()
  })

  it('Groq 없이도 낱말로 분야를 나눈다 (요약은 비움)', () => {
    expect(topicOf('Postgres 18 is out')).toBe('sql')
    expect(topicOf('Hiring tips')).toBeNull()
    expect(
      pickByWords([
        { source: 'github', title: 'wrong-nebula/forma: a Rust rewrite for AI agents', url: 'https://x' },
      ])[0]!.tech,
    ).toBe('wrong-nebula/forma')
    expect(pickByWords(heads)).toEqual([
      { index: 0, topic: 'sql', tech: 'The Last Human Release of SQLite', summary: '' },
      { index: 1, topic: 'stream', tech: 'acme/kraft', summary: '' },
    ])
  })
})

describe('/api/news', { timeout: 30_000 }, () => {
  const groq = {
    picks: [
      { index: 0, topic: 'sql', tech: 'SQLite', summary: 'SQLite 이야기.' },
      { index: 2, topic: 'stream', tech: 'Kafka', summary: 'ZooKeeper 없는 Kafka.' },
    ],
  }

  it('D1이 없으면 503', async () => {
    expect((await handleNews({})).status).toBe(503)
  })

  it('바로 답하고, 수집은 답 뒤에 하루 한 번', async () => {
    const env = { DB: fakeD1(), GROQ_API_KEY: 'test-key' }
    const later: Promise<unknown>[] = []
    const calls: string[] = []
    const web = fakeWeb({ groq, calls })
    const first = await handleNews(env, (p) => later.push(p), NOW, web)
    expect(await first.json()).toEqual({ date: '2026-12-07', fresh: false, items: [] })
    expect(later).toHaveLength(1)
    expect(await later[0]).toBe(2)

    const second = (await (await handleNews(env, (p) => later.push(p), NOW + 60_000, web)).json()) as {
      fresh: boolean
      items: { id: string; tech: string; source: string }[]
    }
    expect(second.fresh).toBe(true)
    expect(second.items.map((n) => [n.id, n.tech, n.source])).toEqual([
      ['2026-12-07-1', 'SQLite', 'hn'],
      ['2026-12-07-2', 'Kafka', 'github'],
    ])
    expect(later).toHaveLength(1) // no second collecting
    expect(calls.filter((u) => u.includes('groq'))).toHaveLength(1)

    // The next day: yesterday's news answers at once, today's collecting starts.
    const tomorrow = NOW + 86400_000
    const next = (await (await handleNews(env, (p) => later.push(p), tomorrow, web)).json()) as {
      date: string
      fresh: boolean
      items: unknown[]
    }
    expect(next).toMatchObject({ date: '2026-12-08', fresh: false })
    expect(next.items).toHaveLength(2)
    expect(later).toHaveLength(2)
  })

  it('동시에 두 요청이 와도 수집은 한 번', async () => {
    const db = fakeD1()
    const runs = await Promise.all([takeRun(db, '2026-12-07', NOW), takeRun(db, '2026-12-07', NOW)])
    expect(runs.filter((r) => r !== null)).toHaveLength(1)
  })

  it('실패하면 한 시간 뒤 다시, 하루 세 번까지. 게임에는 빈 목록만 간다', async () => {
    const env = { DB: fakeD1(), GROQ_API_KEY: 'test-key' }
    const down = fakeWeb({ fail: ['hn', 'github', 'dev.to', 'lobste', 'hada'] })
    const later: Promise<unknown>[] = []
    const ask = async (t: number) => {
      const res = await handleNews(env, (p) => later.push(p), t, down)
      expect(res.status).toBe(200)
      await Promise.all(later)
    }
    await ask(NOW)
    expect(later).toHaveLength(1)
    await ask(NOW + 10 * 60_000) // too soon
    expect(later).toHaveLength(1)
    for (let i = 1; i <= 4; i++) await ask(NOW + i * NEWS_RUN.retryAfterMs + 1)
    expect(later).toHaveLength(NEWS_RUN.tries)
    expect(await latestNews(env.DB)).toEqual([])
  })

  it('Groq 키가 없거나 Groq가 실패하면 제목만으로 고른다', async () => {
    const db = fakeD1()
    expect(await collectNews({ DB: db }, NOW, fakeWeb())).toBeGreaterThan(0)
    const items = await latestNews(db)
    expect(items.every((n) => n.summary === '' && newsTopics.includes(n.topic))).toBe(true)
    expect(items.length).toBeLessThanOrEqual(NEWS_LIMITS.perDay)

    const db2 = fakeD1()
    const broken = fakeWeb({ groq: 'nonsense' })
    expect(await collectNews({ DB: db2, GROQ_API_KEY: 'test-key' }, NOW, broken)).toBeGreaterThan(0)
  })

  it('8-12: 받은 문제는 D1 quiz 열에 두고 소식과 같이 내준다', async () => {
    const quiz = {
      q: 'SQLite 소식은 무엇에 대한 것?',
      choices: ['릴리스', '채용', '보안 사고'],
      answer: 0,
      why: '제목에 릴리스라고 적혀 있어요.',
    }
    const db = fakeD1()
    const withQuiz = { picks: [{ ...groq.picks[0], quiz }, groq.picks[1]] }
    expect(await collectNews({ DB: db, GROQ_API_KEY: 'test-key' }, NOW, fakeWeb({ groq: withQuiz }))).toBe(2)
    const items = await latestNews(db)
    expect(items[0]!.quiz).toEqual(quiz)
    expect('quiz' in items[1]!).toBe(false)
  })

  it('8-12: quiz 열이 없는 예전 news 표는 처음 쓸 때 더한다', async () => {
    const pg = new PGlite()
    const db = fakeD1(pg)
    await pg.query(`CREATE TABLE news (
        id TEXT PRIMARY KEY, date TEXT NOT NULL, source TEXT NOT NULL, title TEXT NOT NULL, url TEXT NOT NULL,
        topic TEXT NOT NULL, tech TEXT NOT NULL, summary TEXT NOT NULL, added_at INTEGER NOT NULL)`)
    await pg.query(
      "INSERT INTO news VALUES ('2026-12-06-1', '2026-12-06', 'hn', '옛 소식', 'https://a', 'sql', 'SQL', '옛 요약', 1)",
    )
    const old = await latestNews(db)
    expect(old.map((n) => n.title)).toEqual(['옛 소식'])
    expect(old[0]!.quiz).toBeUndefined()
    const cols = await pg.query("SELECT column_name FROM information_schema.columns WHERE table_name = 'news'")
    expect(cols.rows.map((r) => (r as { column_name: string }).column_name)).toContain('quiz')
  })

  it('8-12: 문제 SQL 파일은 서버가 더하는 열과 같다', () => {
    const sql = readFileSync('migrations/0005_news_quiz.sql', 'utf8')
    expect([...sql.matchAll(/ALTER TABLE (\w+) ADD COLUMN (\w+) (\w+)/g)].map((m) => m.slice(1).join(' '))).toEqual([
      'news quiz TEXT',
    ])
  })

  it('서울 자정에 날짜가 바뀐다', () => {
    expect(newsDate(Date.UTC(2026, 11, 7, 14, 59))).toBe('2026-12-07')
    expect(newsDate(Date.UTC(2026, 11, 7, 15, 0))).toBe('2026-12-08')
  })
})

describe('게임 쪽', () => {
  beforeEach(() => localStorage.removeItem('merge-conflict:news'))

  const item = {
    id: '2026-12-07-1',
    date: '2026-12-07',
    source: 'hn',
    title: 'SQLite',
    url: 'https://a',
    topic: 'sql',
    tech: 'SQLite',
    summary: '',
  }

  it('모양이 이상한 소식은 버린다', () => {
    expect(usableNews([item, { ...item, url: 'javascript:alert(1)' }, { ...item, topic: 'x' }, null])).toEqual([item])
    expect(usableNews('x')).toEqual([])
  })

  it('받은 소식은 남겨 두고, 서버가 안 되면 남겨 둔 걸 쓴다 (멈추지 않는다)', async () => {
    const ok = (async () => Response.json({ fresh: true, items: [item] })) as unknown as typeof fetch
    expect(await loadNews(ok)).toEqual({ items: [item], fresh: true })
    expect(keptNews()).toEqual([item])
    const down = (async () => {
      throw new Error('offline')
    }) as typeof fetch
    expect(await loadNews(down)).toEqual({ items: [item], fresh: false })
    const off = (async () => new Response('', { status: 503 })) as unknown as typeof fetch
    localStorage.removeItem('merge-conflict:news')
    expect(await loadNews(off)).toEqual({ items: [], fresh: false })
  })

  it('준비해 둔 소식 묶음: 분야마다 보낼 동료가 있고, 날마다 다르게', () => {
    for (const t of newsTopics) expect(staffById[newsSender[t] as StaffId], t).toBeTruthy()
    expect(usableNews(fallbackFor('2026-12-07', 1))).toHaveLength(4)
    expect(fallbackFor('d', 1).map((n) => n.id)).not.toEqual(fallbackFor('d', 2).map((n) => n.id))
    for (const n of fallbackNews) expect(n.summary.length).toBeLessThanOrEqual(NEWS_LIMITS.summary)
  })
})
