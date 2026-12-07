/**
 * POST /api/judge (functions/api/judge.ts): the founder's AI review and AI pair for players without
 * their own key, through our Groq key (the Pages secret GROQ_API_KEY). Per device and day: one
 * review, five pair questions. Counted in D1 when there is one (else in memory for this instance).
 * Only the project text comes in; nothing is kept but the counts.
 */
import { DEFAULT_MODEL } from '../ai/server'
import { AI, PAIR, combineRuns, judgeMessages, pairMessages, parseJudgeReply } from '../founder/rubric'
import type { ChatMessage, Material } from '../founder/rubric'
import { allow } from './server'
import type { D1Like } from './server'

export interface JudgeEnv {
  DB?: D1Like
  GROQ_API_KEY?: string
  GROQ_MODEL?: string
}

export const JUDGE_LIMITS = { judge: 1, pair: 5, bodyChars: 40_000, field: 20_000, adrs: 10 }
/** The server sends less than a player's own key may: Groq's free plan counts tokens per minute. */
export const SERVER_MAX_CHARS = 6_000

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'
const DEVICE = /^[a-z0-9-]{8,64}$/

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  })

const str = (v: unknown, max: number) => (typeof v === 'string' && v.length <= max ? v : null)

/** The project as the client sent it, or null if it isn't one. */
export function cleanMaterial(v: unknown): Material | null {
  const m = v as Record<string, unknown> | null
  if (!m || typeof m !== 'object') return null
  const f = JUDGE_LIMITS.field
  const title = str(m.title, 100)
  const spec = str(m.spec, f)
  const code = str(m.code, f)
  const codeFile = str(m.codeFile, 100)
  const readme = str(m.readme, f)
  if (title === null || spec === null || code === null || codeFile === null || readme === null) return null
  if (!Array.isArray(m.adrs) || m.adrs.length > JUDGE_LIMITS.adrs) return null
  const adrs = m.adrs.map((a) => str(a, 5_000))
  if (adrs.some((a) => a === null)) return null
  return { title, spec, code, codeFile, readme, adrs: adrs as string[] }
}

/** The material cut to what the server sends. */
export function serverCut(m: Material): Material {
  let left = SERVER_MAX_CHARS
  const take = (s: string) => {
    const t = s.slice(0, Math.max(0, left))
    left -= t.length
    return t
  }
  return {
    ...m,
    spec: take(m.spec),
    readme: take(m.readme),
    code: take(m.code),
    adrs: m.adrs.map(take).filter(Boolean),
  }
}

// ── 사용 횟수 ──

const memory = new Map<string, number>()
export function resetJudgeUses() {
  memory.clear()
}
const today = () => Math.floor(Date.now() / 86_400_000)
const ready = new WeakSet<D1Like>()

async function used(env: JudgeEnv, device: string, kind: 'judge' | 'pair'): Promise<number> {
  const day = today()
  if (!env.DB) return memory.get(`${day}:${device}:${kind}`) ?? 0
  if (!ready.has(env.DB)) {
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS ai_uses (day INTEGER NOT NULL, device TEXT NOT NULL, kind TEXT NOT NULL,
        n INTEGER NOT NULL, PRIMARY KEY (day, device, kind))`,
    ).run()
    ready.add(env.DB)
  }
  const row = await env.DB.prepare('SELECT n FROM ai_uses WHERE day = ? AND device = ? AND kind = ?')
    .bind(day, device, kind)
    .first<{ n: number }>()
  return Number(row?.n ?? 0)
}

async function count(env: JudgeEnv, device: string, kind: 'judge' | 'pair') {
  const day = today()
  if (!env.DB) {
    const k = `${day}:${device}:${kind}`
    if (memory.size > 10_000) memory.clear()
    memory.set(k, (memory.get(k) ?? 0) + 1)
    return
  }
  await env.DB.prepare(
    `INSERT INTO ai_uses (day, device, kind, n) VALUES (?, ?, ?, 1)
     ON CONFLICT (day, device, kind) DO UPDATE SET n = ai_uses.n + 1`,
  )
    .bind(day, device, kind)
    .run()
}

// ── Groq ──

/** One Groq call; waits once after a 429 if Groq says how long. Null when no answer came. */
export async function askGroq(
  env: JudgeEnv,
  messages: ChatMessage[],
  o: { json: boolean; maxTokens: number },
  fetchFn: typeof fetch = fetch,
  wait = (ms: number) => new Promise((r) => setTimeout(r, ms)),
): Promise<string | null> {
  const model = env.GROQ_MODEL || DEFAULT_MODEL
  const thinks = model.startsWith('openai/gpt-oss')
  const body = JSON.stringify({
    model,
    messages,
    max_completion_tokens: thinks ? o.maxTokens + 1500 : o.maxTokens,
    ...(thinks ? { reasoning_effort: 'low' } : {}),
    ...(o.json ? { response_format: { type: 'json_object' } } : {}),
  })
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await fetchFn(GROQ_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.GROQ_API_KEY}` },
      body,
    }).catch(() => null)
    if (!res) return null
    if (res.status === 429 && attempt === 0) {
      const after = Number(res.headers.get('retry-after')) * 1000
      if (!(after > 0 && after <= 20_000)) return null
      await wait(after)
      continue
    }
    if (!res.ok) return null
    const data = (await res.json().catch(() => null)) as { choices?: { message?: { content?: string } }[] } | null
    return data?.choices?.[0]?.message?.content ?? null
  }
  return null
}

/** POST /api/judge { device, kind: 'judge', material } | { device, kind: 'pair', material, history, question } */
export async function handleJudge(
  request: Request,
  env: JudgeEnv,
  fetchFn: typeof fetch = fetch,
  wait?: (ms: number) => Promise<unknown>,
): Promise<Response> {
  if (!env.GROQ_API_KEY) return json({ error: 'off' }, 503)
  if (!allow(request.headers.get('cf-connecting-ip') ?? 'local')) return json({ error: 'slow' }, 429)
  let b: Record<string, unknown>
  try {
    const text = await request.text()
    if (text.length > JUDGE_LIMITS.bodyChars) return json({ error: 'big' }, 413)
    b = JSON.parse(text)
  } catch {
    return json({ error: 'bad' }, 400)
  }
  const device = typeof b?.device === 'string' && DEVICE.test(b.device) ? b.device : null
  const kind = b?.kind === 'judge' || b?.kind === 'pair' ? b.kind : null
  const material = cleanMaterial(b?.material)
  if (!device || !kind || !material) return json({ error: 'bad' }, 400)
  const limit = JUDGE_LIMITS[kind]
  const n = await used(env, device, kind)
  if (n >= limit) return json({ error: 'used', limit }, 429)
  const m = serverCut(material)

  if (kind === 'pair') {
    const question = str(b.question, PAIR.questionMax)
    const history = Array.isArray(b.history) ? b.history : []
    const turns: ChatMessage[] = []
    for (const h of history.slice(-PAIR.historyTurns * 2) as { role?: unknown; content?: unknown }[]) {
      const content = str(h?.content, 2_000)
      if ((h?.role === 'user' || h?.role === 'assistant') && content !== null) turns.push({ role: h.role, content })
    }
    if (!question?.trim()) return json({ error: 'bad' }, 400)
    const answer = await askGroq(
      env,
      pairMessages(m, turns, question),
      { json: false, maxTokens: PAIR.answerTokens },
      fetchFn,
      wait,
    )
    if (!answer) return json({ error: 'upstream' }, 502)
    await count(env, device, 'pair')
    return json({ answer: answer.trim(), left: limit - n - 1 })
  }

  const runs = []
  for (let i = 0; i < AI.runs; i++) {
    const text = await askGroq(env, judgeMessages(m), { json: true, maxTokens: 800 }, fetchFn, wait)
    if (text) runs.push(parseJudgeReply(text))
  }
  if (!runs.length) return json({ error: 'upstream' }, 502)
  await count(env, device, 'judge')
  return json({ review: combineRuns(runs), left: limit - n - 1 })
}
