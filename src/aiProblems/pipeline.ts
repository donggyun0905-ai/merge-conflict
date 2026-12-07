/**
 * The AI problem pipeline (GitHub Actions, once a day): ask Groq for a few problems, play each in
 * the game's engine, and put only the ones that pass into D1's `problems` table, where
 * GET /api/problems hands them to players. Network calls are passed in, so the tests run it all
 * with fakes.
 */
import { DEFAULT_MODEL } from '../ai/server'
import { bankProblems } from '../data/bank'
import type { BankProblem } from '../data/bank/types'
import { adopt, aiId, buildPrompt, parseReply, plan } from './prompt'
import type { AiStack } from './prompt'
import { verifyProblem } from './verify'
import type { Verdict } from './verify'

export type AskFn = (prompt: { system: string; user: string }) => Promise<string>

export interface PipelineOptions {
  count: number
  date: Date
  ask: AskFn
  /** Tries per problem (a failed one is asked again, with the reason). */
  tries?: number
  verify?: (p: BankProblem) => Promise<Verdict>
  log?: (line: string) => void
}

export interface PipelineResult {
  accepted: BankProblem[]
  rejected: { id: string; reason: string }[]
}

function examplesFor(stack: AiStack, level: number, n: number): BankProblem[] {
  const own = bankProblems.filter((p) => p.stack === stack)
  const same = own.filter((p) => p.level === level)
  return [...same, ...own.filter((p) => p.level !== level)].slice(0, n)
}

export async function runPipeline(o: PipelineOptions): Promise<PipelineResult> {
  const log = o.log ?? (() => {})
  const verify = o.verify ?? verifyProblem
  const accepted: BankProblem[] = []
  const rejected: { id: string; reason: string }[] = []
  for (const [i, want] of plan(o.count, o.date).entries()) {
    const id = aiId(want.stack, o.date, i + 1)
    const avoid = [...bankProblems, ...accepted].filter((p) => p.stack === want.stack).map((p) => p.title)
    const prompt = buildPrompt({ ...want, examples: examplesFor(want.stack, want.level, 2), avoid })
    let reason = ''
    for (let t = 0; t < (o.tries ?? 2); t++) {
      const user = reason ? `${prompt.user}\nThe last answer was rejected: ${reason}. Fix it.` : prompt.user
      let reply: string
      try {
        reply = await o.ask({ system: prompt.system, user })
      } catch (e) {
        reason = `요청 실패: ${(e as Error).message}`
        continue
      }
      const p = adopt(parseReply(reply), want, id)
      if (!p) {
        reason = 'JSON 이 아니에요'
        continue
      }
      const v = await verify(p)
      if (v.ok) {
        accepted.push(p)
        reason = ''
        log(`통과 ${id} ${p.title}`)
        break
      }
      reason = v.reason
    }
    if (reason) {
      rejected.push({ id, reason })
      log(`탈락 ${id}: ${reason}`)
    }
  }
  return { accepted, rejected }
}

// ── Groq ──

export const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'
/** The same model the chat and the news use (llama-3.3-70b-versatile was retired: Groq answered 404). */
export const GROQ_MODEL = DEFAULT_MODEL

/** Waits after Groq's 429 (too many requests): its retry-after, within these bounds, a few times. */
export const GROQ_RETRY = { times: 3, minMs: 5_000, maxMs: 60_000 }

/** Room for the model's reasoning and one problem (a problem is about 1–2k tokens). */
export const GROQ_MAX_TOKENS = 4096

/** Groq's own words for a refusal (" · json_validate_failed: ..."), short, for the run log. */
async function groqReason(res: Response): Promise<string> {
  const data = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null
  const e = data?.error
  if (!e) return ''
  const text = [e.code, e.message].filter(Boolean).join(': ').replace(/\s+/g, ' ')
  return text ? ` · ${text.slice(0, 200)}` : ''
}

/** A Groq chat call that answers in JSON. On 429 it waits and tries again (the free plan's limit). */
export function groqAsk(
  key: string,
  model = GROQ_MODEL,
  fetchFn: typeof fetch = fetch,
  sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)),
): AskFn {
  return async ({ system, user }) => {
    let res = await call()
    for (let i = 0; i < GROQ_RETRY.times && res.status === 429; i++) {
      const after = Number(res.headers.get('retry-after')) * 1000
      await sleep(Math.min(GROQ_RETRY.maxMs, Math.max(GROQ_RETRY.minMs, after || 0)))
      res = await call()
    }
    if (!res.ok) throw new Error(`Groq ${res.status}${await groqReason(res)}`)
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] }
    return data.choices?.[0]?.message?.content ?? ''

    function call() {
      return fetchFn(GROQ_URL, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model,
          temperature: 0.7,
          // Counted against the free plan's tokens per minute along with the prompt.
          max_completion_tokens: GROQ_MAX_TOKENS,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
      })
    }
  }
}

// ── D1 (Cloudflare REST API) ──

export interface D1Target {
  accountId: string
  databaseId: string
  token: string
}

/** Statements that put `problems` into D1 (new ids only; a problem already there is left alone). */
export function insertStatements(problems: BankProblem[], at: number): { sql: string; params: unknown[] }[] {
  return [
    {
      sql: `CREATE TABLE IF NOT EXISTS problems (
        id TEXT PRIMARY KEY, source TEXT NOT NULL, data TEXT NOT NULL, version TEXT NOT NULL, added_at INTEGER NOT NULL)`,
      params: [],
    },
    ...problems.map((p) => ({
      sql: "INSERT INTO problems (id, source, data, version, added_at) VALUES (?, 'ai', ?, 'ai', ?) ON CONFLICT (id) DO NOTHING",
      params: [p.id, JSON.stringify(p), at],
    })),
  ]
}

export async function uploadToD1(
  problems: BankProblem[],
  to: D1Target,
  fetchFn: typeof fetch = fetch,
  at = Math.floor(Date.now() / 1000),
): Promise<number> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${to.accountId}/d1/database/${to.databaseId}/query`
  for (const s of insertStatements(problems, at)) {
    const res = await fetchFn(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${to.token}`, 'content-type': 'application/json' },
      body: JSON.stringify(s),
    })
    const data = (await res.json().catch(() => ({}))) as { success?: boolean; errors?: { message?: string }[] }
    if (!res.ok || data.success === false)
      throw new Error(`D1 ${res.status}: ${data.errors?.map((e) => e.message).join(', ') ?? ''}`)
  }
  return problems.length
}
