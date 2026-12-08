/**
 * 기술 소식 in the game: the server's latest news (GET /api/news), kept in the browser so the morning
 * still has something offline; with nothing at all, the prepared bundle (data/news.ts). Never throws:
 * news is a nice extra, never something the game waits on.
 */
import { reactive } from 'vue'
import { balance } from '../config/balance'
import type { CoworkerId } from '../data/bond'
import { NEWS_LIMITS, fallbackNews, newsSender, newsTopics, sourceNames } from '../data/news'
import type { NewsItem, NewsTopic } from '../data/news'
import { newsQuizBank, QUIZ_REPEAT_DAYS, quizOk } from '../data/newsQuiz'
import type { StackId } from '../data/stacks'
import { addMastery } from './mastery'
import { roomName } from '../data/staff'
import { addBond } from './bond'
import { on } from './events'
import { createNote, dateLabel, updateNote } from './notes'
import { voiceOf } from '../data/voices'
import { note, say, sayMine, stamp, store, voiced } from './store'

const KEY = 'merge-conflict:news'

/** Only well-formed items (the server checks too; this guards the browser's copy). */
export function usableNews(list: unknown): NewsItem[] {
  if (!Array.isArray(list)) return []
  return list.filter(
    (n): n is NewsItem =>
      !!n &&
      typeof n.id === 'string' &&
      typeof n.date === 'string' &&
      typeof n.title === 'string' &&
      n.title.length <= NEWS_LIMITS.title &&
      typeof n.url === 'string' &&
      /^https?:\/\//.test(n.url) &&
      newsTopics.includes(n.topic) &&
      n.source in sourceNames &&
      typeof n.tech === 'string' &&
      typeof n.summary === 'string',
  )
}

export function keptNews(): NewsItem[] {
  try {
    return usableNews(JSON.parse(localStorage.getItem(KEY) ?? '[]'))
  } catch {
    return []
  }
}

/** The prepared bundle, dated `date` (picked by day so mornings differ). */
export function fallbackFor(date: string, day: number, count = 4): NewsItem[] {
  const out: NewsItem[] = []
  for (let i = 0; i < Math.min(count, fallbackNews.length); i++) {
    const n = fallbackNews[(day * count + i) % fallbackNews.length]!
    out.push({ ...n, id: `fallback-${(day * count + i) % fallbackNews.length}`, date })
  }
  return out
}

/** Today's news if the server has it, else the last kept, else []. Resolves, never rejects. */
export async function loadNews(fetchFn: typeof fetch = fetch): Promise<{ items: NewsItem[]; fresh: boolean }> {
  try {
    const res = await fetchFn('/api/news', { signal: AbortSignal.timeout(5000) })
    if (res.ok) {
      const data = (await res.json()) as { items?: unknown; fresh?: boolean }
      const items = usableNews(data.items)
      if (items.length) {
        localStorage.setItem(KEY, JSON.stringify(items))
        return { items, fresh: !!data.fresh }
      }
    }
  } catch {
    // Offline, no server (local dev) or slow: fall back below.
  }
  return { items: keptNews(), fresh: false }
}

// ── In the game: the morning messages and the replies ──

/** What the game has to tell (the server's latest, or the kept copy). Filled at start-up. */
export const newsFeed = reactive({ items: keptNews(), fresh: false })

/** Fetch the latest at start-up (the game never waits on it). */
export async function startNews(fetchFn: typeof fetch = fetch) {
  const got = await loadNews(fetchFn)
  if (got.items.length) Object.assign(newsFeed, got)
}

export type NewsReply = 'like' | 'later'

/** The question asked after 관심 있어요 (8-12): the choices already in the order shown. */
export interface ShownQuiz {
  /** A bank question's id, or `item:<news id>` for the news' own question. */
  id: string
  q: string
  choices: string[]
  answer: number
  why: string
}

export interface DeliveredNews {
  item: NewsItem
  from: CoworkerId
  reply: NewsReply | null
  opened: boolean
  /** 8-12: the question for this news, and the choice picked (null until answered). */
  quiz?: ShownQuiz
  answered?: number | null
}

// ── 8-12: a question after 관심 있어요 ──

/** A number in [0, 1) from a string (the same string, the same number). */
function seeded(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h ^= h >>> 15
  return (h >>> 0) / 4294967296
}

/** The mastery a field's question trains (fields without a stack give 호감도 only). */
export const quizStack: Record<NewsTopic, StackId | null> = {
  stream: 'kafka',
  sql: 'sql',
  data: 'python',
  linux: 'linux',
  security: 'security',
  git: 'git',
  front: null,
  arch: null,
}

/** A bank question for `topic` on `day`: one not asked in the last 30 days (else the longest ago). */
export function pickBankQuiz(topic: NewsTopic, day: number, seen: Record<string, number> = {}) {
  const list = newsQuizBank.filter((q) => q.topic === topic)
  const fresh = list.filter((q) => seen[q.id] === undefined || day - seen[q.id]! >= QUIZ_REPEAT_DAYS)
  const pool = fresh.length ? fresh : [...list].sort((a, b) => (seen[a.id] ?? 0) - (seen[b.id] ?? 0)).slice(0, 1)
  return pool[Math.floor(seeded(`quiz:${day}:${topic}`) * pool.length)]!
}

/** The question shown for a news item: its own (when well formed), else the bank's. Choices shuffled by seed. */
export function quizFor(item: NewsItem, day: number, seen: Record<string, number> = {}): ShownQuiz {
  const own = item.quiz && quizOk(item.quiz) ? { ...item.quiz, id: `item:${item.id}` } : null
  const q = own ?? pickBankQuiz(item.topic, day, seen)
  const order = [0, 1, 2].sort((a, b) => seeded(`order:${day}:${q.id}:${a}`) - seeded(`order:${day}:${q.id}:${b}`))
  return { id: q.id, q: q.q, choices: order.map((i) => q.choices[i]!), answer: order.indexOf(q.answer), why: q.why }
}

/** The question waiting for an answer in this colleague's room (today only). */
export function pendingQuiz(room: string): DeliveredNews | null {
  if (store.news.day !== store.career.day) return null
  return store.news.today.find((n) => n.from === room && n.reply === 'like' && n.quiz && n.answered == null) ?? null
}

/** Today's news waiting for your reply in this colleague's room. */
export function pendingNews(room: string): DeliveredNews | null {
  if (store.news.day !== store.career.day) return null
  return store.news.today.find((n) => n.from === room && !n.reply) ?? null
}

/**
 * The morning: a few pieces of news, each from the colleague who knows the field (never two from
 * the same person, never one already told). Server news first, then the prepared bundle.
 */
export function deliverNews(day: number) {
  if (day < balance.news.fromDay || store.news.day === day) return
  store.news.day = day
  store.news.today = []
  const date = dateLabel(day).slice(0, 10)
  const pool = [...newsFeed.items, ...fallbackFor(date, day, fallbackNews.length)]
  const used = new Set<string>()
  for (let item of pool) {
    if (store.news.today.length >= balance.news.perDay) break
    const from = newsSender[item.topic] as CoworkerId
    if (store.news.seen.includes(item.id) || used.has(from)) continue
    used.add(from)
    store.news.seen.push(item.id)
    // The game shows no emoji (older kept copies may still have them).
    const plain = (t: string) =>
      t
        .replace(/\p{Extended_Pictographic}️?/gu, '')
        .replace(/\s+/g, ' ')
        .trim()
    item = { ...item, title: plain(item.title), tech: plain(item.tech), summary: plain(item.summary) }
    const quiz = quizFor(item, day, store.news.quizSeen ?? {})
    store.news.today.push({ item, from, reply: null, opened: false, quiz, answered: null })
    const intros = voiceOf(from).news
    const intro = intros[day % intros.length]!
    const text = [
      `${intro} 「${item.title}」 (${sourceNames[item.source]})`,
      item.summary ? `${item.tech}: ${item.summary}` : `${item.tech} 이야기예요.`,
    ].join('\n')
    // Arrives with the morning: no reading time taken until the player opens it.
    store.messages.push({ from, time: stamp(), text: voiced(from, text) })
  }
  if (store.news.seen.length > balance.news.keepSeen)
    store.news.seen.splice(0, store.news.seen.length - balance.news.keepSeen)
}

/** A news note: the line, the link, who told it (the article itself is never copied). */
export function newsNoteBody(n: DeliveredNews): string {
  const lines = [
    n.item.summary || n.item.title,
    '',
    `- 원제: ${n.item.title}`,
    `- 출처: [${sourceNames[n.item.source]}](${n.item.url})`,
    `- 알려 준 사람: ${roomName(n.from)}`,
    `- 받은 날: Day ${store.career.day}`,
    '',
    ...(n.quiz && n.answered != null
      ? [
          '## 문제',
          `- ${n.quiz.q}`,
          `- 내 답: ${n.quiz.choices[n.answered]}${n.answered === n.quiz.answer ? ' (맞음)' : ''}`,
          `- 정답: ${n.quiz.choices[n.quiz.answer]}`,
          `- ${n.quiz.why}`,
          '',
        ]
      : []),
    '## 내 생각',
    '- ',
    '',
    '#기술소식',
  ]
  return lines.join('\n')
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** 관심 있어요 (closer, and saved to 개발 노트) or 나중에 볼게요. */
export async function replyToNews(room: string, reply: NewsReply): Promise<boolean> {
  const n = pendingNews(room)
  if (!n || store.typing) return false
  n.reply = reply
  sayMine(n.from, reply === 'like' ? '관심 있어요! 노트에 적어 둘게요.' : '지금은 바빠서, 나중에 볼게요.')
  store.typing = n.from
  await sleep(700)
  store.typing = null
  if (reply === 'later') {
    say(n.from, voiceOf(n.from).later)
    return true
  }
  say(n.from, voiceOf(n.from).liked(n.item.tech))
  // 8-12: 관심 있어요 is checked with one question; 호감도 and the note come with the answer.
  if (n.quiz) {
    say(n.from, `그럼 하나만 물어볼게요. ${n.quiz.q}`)
    return true
  }
  addBond(n.from, balance.bond.newsLike)
  saveNewsNote(n)
  return true
}

function saveNewsNote(n: DeliveredNews) {
  const made = createNote('blank')
  if (typeof made === 'string') note(n.from, `노트에 저장하지 못했어요 · ${made}`)
  else {
    updateNote(made.id, { title: `소식: ${n.item.tech}`, body: newsNoteBody(n) })
    note(n.from, `개발 노트에 저장했어요 · 소식: ${n.item.tech}`)
  }
}

/** Mastery for a right answer, a few a day. */
function quizMastery(topic: NewsTopic): number {
  const stack = quizStack[topic]
  if (!stack) return 0
  const today = store.career.day
  const g = (store.news.quizGain ??= { day: 0, n: 0 })
  if (g.day !== today) Object.assign(g, { day: today, n: 0 })
  if (g.n >= balance.news.quizPerDay) return 0
  g.n++
  return addMastery(stack, balance.news.quizPoints)
}

/** Answer the colleague's question with choice `i`: right +3, wrong +1 (and the answer explained), saved to the notes. */
export async function answerNewsQuiz(room: string, i: number): Promise<boolean> {
  const n = pendingQuiz(room)
  const quiz = n?.quiz
  if (!n || !quiz || store.typing || !(i >= 0 && i < quiz.choices.length)) return false
  n.answered = i
  ;(store.news.quizSeen ??= {})[quiz.id] = store.career.day
  sayMine(n.from, quiz.choices[i]!)
  store.typing = n.from
  await sleep(700)
  store.typing = null
  const right = i === quiz.answer
  say(n.from, right ? `맞아요. ${quiz.why}` : `아쉬워요. 답은 「${quiz.choices[quiz.answer]}」 예요. ${quiz.why}`)
  addBond(n.from, right ? balance.bond.newsRight : balance.bond.newsWrong)
  if (right && quizMastery(n.item.topic) > 0) note(n.from, `숙련도 · ${n.item.tech} 소식 문제`)
  saveNewsNote(n)
  return true
}

/** 링크 열기: the article in a new tab (a little closer, the first time). The reply stays open. */
export function openNewsLink(
  room: string,
  open: (url: string) => void = (u) => window.open(u, '_blank', 'noopener,noreferrer'),
) {
  // While the question waits too: reading the article first makes it easier (8-12).
  const n = pendingNews(room) ?? pendingQuiz(room)
  if (!n) return false
  open(n.item.url)
  if (!n.opened) {
    n.opened = true
    addBond(n.from, balance.bond.newsOpen, false)
  }
  return true
}

export function installNewsRules() {
  on('day.started', ({ day }) => deliverNews(day))
}
