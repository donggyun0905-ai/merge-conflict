/**
 * 기술 소식 in the game: the server's latest news (GET /api/news), kept in the browser so the morning
 * still has something offline; with nothing at all, the prepared bundle (data/news.ts). Never throws:
 * news is a nice extra, never something the game waits on.
 */
import { NEWS_LIMITS, fallbackNews, newsTopics, sourceNames } from '../data/news'
import type { NewsItem } from '../data/news'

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
