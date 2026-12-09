/**
 * The body of POST /api/chat (functions/api/chat.ts only routes to it).
 * Colleagues in the messenger answer through Groq (free tier, OpenAI-compatible). The API key lives
 * only on the server, as the Cloudflare Pages secret GROQ_API_KEY; the browser never sees it. With no key set it answers 503 and
 * the game falls back to scripted replies.
 */
import { LIMITS, cleanReply, parseRequest, systemPrompt } from './persona'

export interface ChatEnv {
  GROQ_API_KEY?: string
  /** Optional: another Groq model id. */
  GROQ_MODEL?: string
}

/** A production model on Groq's free plan that handles Korean well enough for short replies. */
export const DEFAULT_MODEL = 'openai/gpt-oss-120b'
const ENDPOINT = 'https://api.groq.com/openai/v1/chat/completions'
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

/** The request to Groq. gpt-oss models think before answering, so they get a little room and are told to keep it short. */
export function groqRequest(model: string, req: NonNullable<ReturnType<typeof parseRequest>>) {
  const thinks = model.startsWith('openai/gpt-oss')
  return {
    model,
    max_completion_tokens: thinks ? LIMITS.maxTokens + LIMITS.thinkTokens : LIMITS.maxTokens,
    temperature: 0.8,
    ...(thinks ? { reasoning_effort: 'low' } : {}),
    messages: [{ role: 'system', content: systemPrompt(req) }, ...req.messages],
  }
}

export async function handleChat(request: Request, env: ChatEnv): Promise<Response> {
  if (!env.GROQ_API_KEY) return json({ error: 'off' }, 503)
  if ((Number(request.headers.get('content-length')) || 0) > 8000) return json({ error: 'bad' }, 413)

  let body: unknown
  try {
    // Without content-length (chunked) the size is checked on the text itself.
    const text = await request.text()
    if (text.length > 8000) return json({ error: 'bad' }, 413)
    body = JSON.parse(text)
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
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.GROQ_API_KEY}` },
      body: JSON.stringify(groqRequest(env.GROQ_MODEL || DEFAULT_MODEL, req)),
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
