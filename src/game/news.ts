/**
 * 기술 소식 in the game: the server's latest news (GET /api/news), kept in the browser so the morning
 * still has something offline; with nothing at all, the prepared bundle (data/news.ts). Never throws:
 * news is a nice extra, never something the game waits on.
 */
import { reactive } from 'vue'
import { balance } from '../config/balance'
import type { CoworkerId } from '../data/bond'
import { NEWS_LIMITS, fallbackNews, newsSender, newsTopics, sourceNames } from '../data/news'
import type { NewsItem } from '../data/news'
import { roomName } from '../data/staff'
import { addBond } from './bond'
import { on } from './events'
import { createNote, dateLabel, updateNote } from './notes'
import { note, say, sayMine, stamp, store } from './store'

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

export interface DeliveredNews {
  item: NewsItem
  from: CoworkerId
  reply: NewsReply | null
  opened: boolean
}

/** Today's news waiting for your reply in this colleague's room. */
export function pendingNews(room: string): DeliveredNews | null {
  if (store.news.day !== store.career.day) return null
  return store.news.today.find((n) => n.from === room && !n.reply) ?? null
}

const intros = [
  '아침에 본 소식인데 같이 봐요.',
  '이거 우리 일이랑 관련 있어 보여서 공유해요.',
  '오늘 눈에 띈 소식 하나요.',
  '출근길에 읽은 건데, 한번 보세요.',
]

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
    store.news.today.push({ item, from, reply: null, opened: false })
    const intro = intros[(day + store.news.today.length) % intros.length]!
    const text = [
      `${intro} 「${item.title}」 (${sourceNames[item.source]})`,
      item.summary ? `${item.tech}: ${item.summary}` : `${item.tech} 이야기예요.`,
    ].join('\n')
    // Arrives with the morning: no reading time taken until the player opens it.
    store.messages.push({ from, time: stamp(), text })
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
    say(n.from, '네, 시간 날 때 봐요.')
    return true
  }
  say(n.from, `그쵸? ${n.item.tech} 얘기는 나중에 같이 해요.`)
  addBond(n.from, balance.bond.newsLike)
  const made = createNote('blank')
  if (typeof made === 'string') note(n.from, `노트에 저장하지 못했어요 · ${made}`)
  else {
    updateNote(made.id, { title: `소식: ${n.item.tech}`, body: newsNoteBody(n) })
    note(n.from, `개발 노트에 저장했어요 · 소식: ${n.item.tech}`)
  }
  return true
}

/** 링크 열기: the article in a new tab (a little closer, the first time). The reply stays open. */
export function openNewsLink(
  room: string,
  open: (url: string) => void = (u) => window.open(u, '_blank', 'noopener,noreferrer'),
) {
  const n = pendingNews(room)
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
