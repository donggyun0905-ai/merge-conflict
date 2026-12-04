/**
 * The body of POST /api/chat (functions/api/chat.ts only routes to it).
 * Colleagues in the messenger answer through Grok (xAI). The API key lives only on the server, as the
 * Cloudflare Pages secret XAI_API_KEY; the browser never sees it. With no key set it answers 503 and
 * the game falls back to scripted replies.
 */
import { LIMITS, cleanReply, parseRequest, systemPrompt } from './persona'

export interface ChatEnv {
  XAI_API_KEY?: string
  /** Optional: another xAI model id. */
  XAI_MODEL?: string
}

export const DEFAULT_MODEL = 'grok-4.20-0309-non-reasoning'
const ENDPOINT = 'https://api.x.ai/v1/chat/completions'
const TIMEOUT_MS = 8000

/** Per visitor: this many requests in a window. Kept in memory, so it holds per server instance. */
export const RATE = { max: 12, windowMs: 10 * 60_000 }
const seen = new Map<string, number[]>()

export function allow(ip: string, now = Date.now()): boolean {
  const recent = (seen.get(ip) ?? []).filter((t) => now - t < RATE.windowMs)
  const ok = recent.length < RATE.max
  if (ok) recent.push(now)
  if (seen.size > 5000) seen.clear()
  seen.set(ip, recent)
  return ok
}

export function resetRate() {
  seen.clear()
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })

export async function handleChat(request: Request, env: ChatEnv): Promise<Response> {
  if (!env.XAI_API_KEY) return json({ error: 'off' }, 503)
  if ((Number(request.headers.get('content-length')) || 0) > 8000) return json({ error: 'bad' }, 413)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json({ error: 'bad' }, 400)
  }
  const req = parseRequest(body)
  if (!req) return json({ error: 'bad' }, 400)

  const ip = request.headers.get('cf-connecting-ip') ?? 'local'
  if (!allow(ip)) return json({ error: 'limited' }, 429)

  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(ENDPOINT, {
      method: 'POST',
      signal: abort.signal,
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.XAI_API_KEY}` },
      body: JSON.stringify({
        model: env.XAI_MODEL || DEFAULT_MODEL,
        max_tokens: LIMITS.maxTokens,
        temperature: 0.8,
        messages: [{ role: 'system', content: systemPrompt(req) }, ...req.messages],
      }),
    })
    if (!res.ok) return json({ error: 'upstream' }, 502)
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
    const reply = cleanReply(data.choices?.[0]?.message?.content ?? '')
    if (!reply) return json({ error: 'upstream' }, 502)
    return json({ reply })
  } catch {
    return json({ error: 'upstream' }, 502)
  } finally {
    clearTimeout(timer)
  }
}
