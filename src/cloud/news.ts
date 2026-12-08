/**
 * 기술 소식 behind functions/api/news.ts (the project02 way: no scheduled job).
 *
 * GET always answers at once with what D1 holds (today's news, or the latest day's). When today's has
 * not been collected yet, the answer goes out first and the collecting starts after it
 * (`waitUntil`): five public feeds are read, Groq picks the ones worth telling and writes one Korean
 * line each, and they are kept in D1 for everyone. One collecting run a day (a lock row per try,
 * a failed try may be retried after an hour, at most three a day). Nothing here may break the game:
 * a feed that fails is skipped, no Groq key means titles sorted by keywords, no D1 means 503.
 *
 * 8-12: Groq also writes one three-choice question per pick from the title and summary only. A
 * question that fails `quizOk` is dropped (the game then asks one from its field's bank).
 */
import { DEFAULT_MODEL } from '../ai/server'
import { NEWS_LIMITS, newsTopics, topicNames, topicOf } from '../data/news'
import type { NewsItem, NewsSource, NewsTopic } from '../data/news'
import { QUIZ_LIMITS, quizOk } from '../data/newsQuiz'
import type { CloudEnv, D1Like } from './server'

export interface NewsEnv extends CloudEnv {
  GROQ_API_KEY?: string
  GROQ_MODEL?: string
}

/** A headline read from a feed, before it is sorted and summarised. */
export interface Headline {
  source: NewsSource
  title: string
  url: string
}

export const NEWS_RUN = { tries: 3, retryAfterMs: 60 * 60_000, feedTimeoutMs: 8_000, perSource: 12 }

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'
const UA = 'merge-conflict-game-news/1.0 (+https://merge-conflict.pages.dev)'

/** Korean date (UTC+9) of a moment: the news day turns over at midnight in Seoul. */
export const newsDate = (now = Date.now()) => new Date(now + 9 * 3600_000).toISOString().slice(0, 10)

const json = (body: unknown, status = 200, cache = 'no-store') =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
  })

const clip = (s: unknown, max: number) =>
  typeof s === 'string'
    ? s
        .replace(/\p{Cc}/gu, ' ') // control characters
        .replace(/\p{Extended_Pictographic}️?/gu, '') // the game shows no emoji
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
    : ''

const httpUrl = (u: unknown): string | null => {
  if (typeof u !== 'string' || u.length > NEWS_LIMITS.url) return null
  try {
    const url = new URL(u)
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null
  } catch {
    return null
  }
}

// ── Reading the feeds ──

type Fetch = typeof fetch

async function get(fetchFn: Fetch, url: string): Promise<Response> {
  const res = await fetchFn(url, {
    headers: { 'user-agent': UA, accept: 'application/json, application/atom+xml, */*' },
    signal: AbortSignal.timeout(NEWS_RUN.feedTimeoutMs),
  })
  if (!res.ok) throw new Error(`${url} ${res.status}`)
  return res
}

const decodeXml = (s: string) =>
  s
    .replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')

/** Entries of an Atom feed (GeekNews). */
export function parseAtom(xml: string): { title: string; url: string }[] {
  const out: { title: string; url: string }[] = []
  for (const m of xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)) {
    const title = /<title[^>]*>([\s\S]*?)<\/title>/.exec(m[1]!)?.[1]
    const href = /<link[^>]*href=['"]([^'"]+)['"]/.exec(m[1]!)?.[1]
    if (title && href) out.push({ title: decodeXml(title.trim()), url: decodeXml(href).replace(/[?&]utm_[^#]*$/, '') })
  }
  return out
}

/** Each source: where it is and how to read its headlines. */
export const feeds: Record<NewsSource, (fetchFn: Fetch, now: number) => Promise<{ title: string; url: string }[]>> = {
  hn: async (f) => {
    const data = (await (
      await get(f, 'https://hn.algolia.com/api/v1/search?tags=front_page&hitsPerPage=30')
    ).json()) as { hits?: { title?: string; url?: string; objectID?: string }[] }
    return (data.hits ?? []).map((h) => ({
      title: h.title ?? '',
      url: h.url || `https://news.ycombinator.com/item?id=${h.objectID}`,
    }))
  },
  github: async (f, now) => {
    const since = new Date(now - 7 * 86400_000).toISOString().slice(0, 10)
    const data = (await (
      await get(f, `https://api.github.com/search/repositories?q=created:>${since}&sort=stars&order=desc&per_page=15`)
    ).json()) as { items?: { full_name?: string; description?: string | null; html_url?: string }[] }
    return (data.items ?? []).map((r) => ({
      title: r.description ? `${r.full_name}: ${r.description}` : (r.full_name ?? ''),
      url: r.html_url ?? '',
    }))
  },
  devto: async (f) => {
    const data = (await (await get(f, 'https://dev.to/api/articles?top=1&per_page=20')).json()) as {
      title?: string
      url?: string
    }[]
    return data.map((a) => ({ title: a.title ?? '', url: a.url ?? '' }))
  },
  lobsters: async (f) => {
    const data = (await (await get(f, 'https://lobste.rs/hottest.json')).json()) as {
      title?: string
      url?: string
      comments_url?: string
    }[]
    return data.map((s) => ({ title: s.title ?? '', url: s.url || s.comments_url || '' }))
  },
  geeknews: async (f) => parseAtom(await (await get(f, 'https://news.hada.io/rss/news')).text()),
}

/** Every feed at once; one failing (or slow) does not stop the others. Duplicate links are dropped. */
export async function readFeeds(fetchFn: Fetch = fetch, now = Date.now()): Promise<Headline[]> {
  const sources = Object.keys(feeds) as NewsSource[]
  const got = await Promise.allSettled(sources.map((s) => feeds[s](fetchFn, now)))
  const seen = new Set<string>()
  const out: Headline[] = []
  got.forEach((r, i) => {
    if (r.status !== 'fulfilled') return
    for (const h of r.value.slice(0, NEWS_RUN.perSource)) {
      const url = httpUrl(h.url)
      const title = clip(h.title, NEWS_LIMITS.title)
      if (!url || !title || seen.has(url)) continue
      seen.add(url)
      out.push({ source: sources[i]!, title, url })
    }
  })
  return out
}

// ── Picking and summarising ──

export type NewsItemQuiz = NonNullable<NewsItem['quiz']>

export interface Picked {
  index: number
  topic: NewsTopic
  tech: string
  summary: string
  quiz?: NewsItemQuiz
}

/** A question from Groq, trimmed to its four fields, or null when it is not well formed. */
export function cleanQuiz(x: unknown): NewsItemQuiz | null {
  if (!quizOk(x)) return null
  const trim = (v: string) => clip(v, Infinity) // no emoji or control characters; lengths are checked below
  const quiz = { q: trim(x.q), choices: x.choices.map(trim), answer: x.answer, why: trim(x.why) }
  return quizOk(quiz) ? quiz : null
}

export function summaryPrompt(headlines: Headline[]): { system: string; user: string } {
  return {
    system: [
      '너는 한국 IT 회사의 시니어 개발자다. 오늘의 기술 뉴스 제목 목록에서 주니어 개발자에게 알려 줄 만한 것을 고른다.',
      `최대 ${NEWS_LIMITS.perDay}개까지 고른다. 개수를 채우려고 억지로 고르지 않는다. 같은 분야가 여러 개여도 된다.`,
      '광고, 채용, 정치, 개발과 무관한 글, 아래 분야 어디에도 딱 맞지 않는 글은 고르지 않는다.',
      `분야: ${newsTopics.map((t) => `${t}(${topicNames[t]})`).join(', ')}.`,
      '각 항목: index(목록 번호), topic(위 분야 id 하나), tech(기술 이름, 20자 이내),',
      'summary(제목에 적힌 사실만으로 쓴 한국어 한 문장, 60자 이내. 제목보다 크게 말하거나 짐작해서 덧붙이지 않는다),',
      `quiz(그 소식으로 동료가 내는 한국어 3지선다 문제: q ${QUIZ_LIMITS.q}자 이내, choices 보기 3개 (서로 다르고 각 ${QUIZ_LIMITS.choice}자 이내),`,
      `answer 정답 번호 0~2, why 정답 이유 ${QUIZ_LIMITS.why}자 이내).`,
      '문제는 제목과 summary 에 적힌 사실만으로 답할 수 있어야 한다. 적히지 않은 숫자 · 날짜 · 버전을 지어내지 않는다.',
      '정답이 아닌 보기도 그럴듯하지만 제목 · summary 를 읽으면 틀린 것을 알 수 있게 한다.',
      'JSON으로만 답한다: {"picks":[{"index":0,"topic":"sql","tech":"SQLite","summary":"...","quiz":{"q":"...","choices":["...","...","..."],"answer":1,"why":"..."}}]}',
    ].join('\n'),
    user: headlines.map((h, i) => `${i}. [${h.source}] ${h.title}`).join('\n'),
  }
}

/** Groq's answer, kept only where it is well formed (unknown topics and indexes are dropped). */
export function parsePicks(text: string, count: number): Picked[] {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    return []
  }
  const picks = (data as { picks?: unknown })?.picks
  if (!Array.isArray(picks)) return []
  const out: Picked[] = []
  const used = new Set<number>()
  for (const p of picks as Record<string, unknown>[]) {
    const index = Number(p?.index)
    const topic = p?.topic as NewsTopic
    if (!Number.isInteger(index) || index < 0 || index >= count || used.has(index)) continue
    if (!newsTopics.includes(topic)) continue
    const tech = clip(p.tech, NEWS_LIMITS.tech)
    const summary = clip(p.summary, NEWS_LIMITS.summary)
    if (!tech || !summary) continue
    used.add(index)
    const quiz = cleanQuiz(p.quiz)
    out.push(quiz ? { index, topic, tech, summary, quiz } : { index, topic, tech, summary })
    if (out.length >= NEWS_LIMITS.perDay) break
  }
  return out
}

/** Without Groq: the first headlines whose words place them in a field, one or two per field. */
export function pickByWords(headlines: Headline[]): Picked[] {
  const perTopic = new Map<NewsTopic, number>()
  const out: Picked[] = []
  headlines.forEach((h, index) => {
    if (out.length >= NEWS_LIMITS.perDay) return
    const topic = topicOf(h.title)
    if (!topic || (perTopic.get(topic) ?? 0) >= 2) return
    perTopic.set(topic, (perTopic.get(topic) ?? 0) + 1)
    out.push({ index, topic, tech: clip(h.title.split(/:\s| [—–-] /)[0], NEWS_LIMITS.tech), summary: '' })
  })
  return out
}

async function askGroq(env: NewsEnv, headlines: Headline[], fetchFn: Fetch): Promise<Picked[]> {
  const { system, user } = summaryPrompt(headlines)
  const res = await fetchFn(GROQ_URL, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.GROQ_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({
      model: env.GROQ_MODEL || DEFAULT_MODEL,
      temperature: 0.3,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: user },
      ],
    }),
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) throw new Error(`Groq ${res.status}`)
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
  return parsePicks(data.choices?.[0]?.message?.content ?? '', headlines.length)
}

// ── D1 ──

const ready = new WeakSet<D1Like>()
async function tables(db: D1Like) {
  if (ready.has(db)) return
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS news (
        id TEXT PRIMARY KEY, date TEXT NOT NULL, source TEXT NOT NULL, title TEXT NOT NULL, url TEXT NOT NULL,
        topic TEXT NOT NULL, tech TEXT NOT NULL, summary TEXT NOT NULL, added_at INTEGER NOT NULL)`,
    )
    .run()
  await db.prepare('CREATE INDEX IF NOT EXISTS news_date ON news (date)').run()
  await db.prepare('CREATE TABLE IF NOT EXISTS news_runs (key TEXT PRIMARY KEY, at BIGINT NOT NULL)').run()
  await migrateQuiz(db)
  ready.add(db)
}

/** 8-12: the `quiz` column (JSON, migrations/0005_news_quiz.sql), added on first use. */
async function migrateQuiz(db: D1Like) {
  try {
    await db.prepare('SELECT quiz FROM news LIMIT 1').first()
    return
  } catch {
    // Not there yet.
  }
  try {
    await db.prepare('ALTER TABLE news ADD COLUMN quiz TEXT').run()
  } catch {
    // Added by an earlier, interrupted run.
  }
}

/** A stored question read back (bad or missing JSON means none). */
function readQuiz(text: unknown): NewsItemQuiz | null {
  if (typeof text !== 'string' || !text) return null
  try {
    return cleanQuiz(JSON.parse(text))
  } catch {
    return null
  }
}

/** The news of the latest day that has any (today's once collected). */
export async function latestNews(db: D1Like): Promise<NewsItem[]> {
  await tables(db)
  const last = await db.prepare('SELECT MAX(date) AS date FROM news').first<{ date: string | null }>()
  if (!last?.date) return []
  const { results } = await db
    .prepare('SELECT id, date, source, title, url, topic, tech, summary, quiz FROM news WHERE date = ? ORDER BY id')
    .bind(last.date)
    .all<Omit<NewsItem, 'quiz'> & { quiz: string | null }>()
  return results.map(({ quiz, ...item }) => {
    const q = readQuiz(quiz)
    return q ? { ...item, quiz: q } : item
  })
}

/**
 * Take today's next collecting try, if one is due: none has run, or the last started over an hour
 * ago and failed, and fewer than three ran today. Two requests at once cannot both take the same try.
 */
export async function takeRun(db: D1Like, date: string, now = Date.now()): Promise<number | null> {
  await tables(db)
  const has = await db.prepare('SELECT COUNT(*) AS n FROM news WHERE date = ?').bind(date).first<{ n: number }>()
  if (Number(has?.n ?? 0) > 0) return null
  const { results } = await db
    .prepare('SELECT key, at FROM news_runs WHERE key LIKE ? ORDER BY at DESC')
    .bind(`${date}#%`)
    .all<{ key: string; at: number }>()
  if (results.length >= NEWS_RUN.tries) return null
  const lastAt = Number(results[0]?.at ?? 0)
  if (results.length && now - lastAt < NEWS_RUN.retryAfterMs) return null
  const n = results.length + 1
  const got = await db
    .prepare('INSERT INTO news_runs (key, at) VALUES (?, ?) ON CONFLICT (key) DO NOTHING RETURNING key')
    .bind(`${date}#${n}`, now)
    .first<{ key: string }>()
  return got ? n : null
}

/** Read the feeds, pick and summarise, keep today's news. Returns how many were kept. */
export async function collectNews(env: NewsEnv, now = Date.now(), fetchFn: Fetch = fetch): Promise<number> {
  const db = env.DB
  if (!db) return 0
  await tables(db)
  const date = newsDate(now)
  const headlines = await readFeeds(fetchFn, now)
  if (!headlines.length) return 0
  let picks: Picked[] = []
  if (env.GROQ_API_KEY) picks = await askGroq(env, headlines, fetchFn).catch(() => [])
  if (!picks.length) picks = pickByWords(headlines)
  if (!picks.length) return 0
  const rows: NewsItem[] = picks.map((p, i) => ({
    id: `${date}-${i + 1}`,
    date,
    source: headlines[p.index]!.source,
    title: headlines[p.index]!.title,
    url: headlines[p.index]!.url,
    topic: p.topic,
    tech: p.tech,
    summary: p.summary,
    ...(p.quiz ? { quiz: p.quiz } : {}),
  }))
  const at = Math.floor(now / 1000)
  await db
    .prepare(
      `INSERT INTO news (id, date, source, title, url, topic, tech, summary, quiz, added_at) VALUES ${rows
        .map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .join(', ')} ON CONFLICT (id) DO NOTHING`,
    )
    .bind(
      ...rows.flatMap((r) => [
        r.id,
        r.date,
        r.source,
        r.title,
        r.url,
        r.topic,
        r.tech,
        r.summary,
        r.quiz ? JSON.stringify(r.quiz) : null,
        at,
      ]),
    )
    .run()
  return rows.length
}

/**
 * GET /api/news: what D1 has, right away; `fresh` says whether it is today's. When a collecting try
 * is due, it runs after the answer (`waitUntil`; without it, the run is simply not awaited).
 */
export async function handleNews(
  env: NewsEnv,
  waitUntil: (p: Promise<unknown>) => void = () => {},
  now = Date.now(),
  fetchFn: Fetch = fetch,
): Promise<Response> {
  if (!env.DB) return json({ error: 'off' }, 503)
  try {
    const date = newsDate(now)
    const items = await latestNews(env.DB)
    const fresh = items[0]?.date === date
    if (!fresh && (await takeRun(env.DB, date, now)) !== null) waitUntil(collectNews(env, now, fetchFn).catch(() => 0))
    return json({ date, fresh, items }, 200, fresh ? 'public, max-age=600' : 'no-store')
  } catch {
    return json({ error: 'failed' }, 500)
  }
}
