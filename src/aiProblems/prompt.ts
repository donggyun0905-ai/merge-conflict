/**
 * What the AI is asked, and how its answer is read. One problem per request: shorter answers are
 * more often well-formed, and one broken problem never takes the others with it.
 */
import type { BankProblem } from '../data/bank/types'
import type { StackId } from '../data/stacks'

/** The stacks the bank runs (mastery stacks such as security have no problems). */
export const AI_STACKS = ['linux', 'git', 'sql', 'python', 'redis', 'mongo', 'kafka', 'duck'] as const
export type AiStack = (typeof AI_STACKS)[number]

const TOOLS: Record<AiStack, string> = {
  linux: 'the in-game Linux shell (ls cat head tail grep sort uniq wc cut awk sed find cp mv rm mkdir echo > >> |)',
  git: 'git in the in-game shell (status add commit branch checkout switch merge log diff reset revert tag stash cherry-pick)',
  sql: 'PostgreSQL through the {"sql": "..."} step (the DB console), on tables named daily_*',
  python: 'python3 scripts in the problem folder (files you provide), run with `python3 file.py`',
  redis: '`redis-cli` commands on keys starting with daily:',
  mongo: "`mongosh daily --eval '...'` on the database `daily`",
  kafka: 'kafka-topics.sh / kafka-configs.sh with --bootstrap-server localhost:9092, on topics starting with daily-',
  duck: '`duckdb -csv -c "..." > answer.txt` analysing CSV files in the problem folder',
}

/** Longest string an example keeps; longer ones (seed data, big files) are cut with "…". */
export const EXAMPLE_CUT = 300
/** Most items an example list keeps (Mongo seed documents); the rest become one "…" item. */
export const EXAMPLE_ITEMS = 4

/** Cuts every long string and list in a value, however deep (files, setup SQL, seed documents). */
function cutLong(v: unknown): unknown {
  if (typeof v === 'string') return v.length > EXAMPLE_CUT ? `${v.slice(0, EXAMPLE_CUT)}…` : v
  if (Array.isArray(v))
    return v.length > EXAMPLE_ITEMS ? [...v.slice(0, EXAMPLE_ITEMS).map(cutLong), '…'] : v.map(cutLong)
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, cutLong(x)]))
  return v
}

/**
 * A compact copy of a bank problem to show the shape. Seed data is cut: SQL and Mongo problems
 * carry long INSERTs, and whole examples made those prompts too big for Groq's free plan (413).
 * The solution stays whole, since it shows how a check is met.
 */
export function example(p: BankProblem): string {
  return JSON.stringify({ ...p, files: cutLong(p.files), setup: cutLong(p.setup), solve: p.solve })
}

export interface Ask {
  stack: AiStack
  level: 1 | 2 | 3
  /** Bank problems of the same stack, shown as the shape to follow. */
  examples: BankProblem[]
  /** Titles already used (the new problem must be about something else). */
  avoid: string[]
}

export function buildPrompt(a: Ask): { system: string; user: string } {
  const system = [
    'You write short practice problems for a Korean developer-office game. The player solves them in a simulated terminal.',
    'Answer with ONE JSON object only, exactly in the shape of the examples (fields: id, stack, level, title, text, hint, files?, setup?, check, solve).',
    'Rules:',
    '- title, text and hint are in natural Korean (해요체). text says what to do and where to put the result, never how. hint names the tool, not the full answer.',
    '- Everything happens inside the problem folder; file paths are relative and never start with / or contain "..".',
    '- SQL tables must be named daily_*, Redis keys daily:*, Mongo database daily, Kafka topics daily-*.',
    '- When the result is a value, the player writes it to answer.txt and the check is {"answer": "<value>"}.',
    '- check must be FALSE before solving and TRUE after running solve. Give exact expected values: compute them carefully from the data you wrote.',
    '- solve is a list of steps the game runs: {"sh": "<shell command>"}, {"sql": "<query>"} or {"edit": {"file", "find", "replace"}}.',
    '- About 5 minutes of work. Level 1 = one command, 2 = a short pipeline, 3 = a few steps.',
    '- Keep the data small: at most 15 rows or lines. Long values and lists in the examples are cut with "…"; write yours in full.',
    `- Tools available: ${TOOLS[a.stack]}.`,
  ].join('\n')
  const user = [
    `Stack: ${a.stack}. Level: ${a.level}.`,
    'Examples of the exact shape:',
    ...a.examples.map(example),
    a.avoid.length ? `Do not repeat these topics: ${a.avoid.slice(0, 40).join(' / ')}` : '',
    `Write one new ${a.stack} problem at level ${a.level}. Use "id": "ai-${a.stack}-new".`,
  ]
    .filter(Boolean)
    .join('\n')
  return { system, user }
}

/** The JSON object in a reply (a ```json fence or extra words around it are tolerated). */
export function parseReply(text: string): unknown {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(text)?.[1]
  const body = fenced ?? text
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    return JSON.parse(body.slice(start, end + 1))
  } catch {
    return null
  }
}

/**
 * Make a reply the problem we asked for: our id (stack · date · number), the stack and level we
 * asked for. Returns null when it isn't an object.
 */
export function adopt(raw: unknown, a: { stack: StackId; level: 1 | 2 | 3 }, id: string): BankProblem | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  return { ...(raw as BankProblem), id, stack: a.stack, level: a.level }
}

/** `ai-<stack>-<yyyymmdd>-<n>`: unique per day and stack, and readable in D1. */
export const aiId = (stack: StackId, date: Date, n: number) =>
  `ai-${stack}-${date.toISOString().slice(0, 10).replace(/-/g, '')}-${n}`

/** Which stack and level each of today's requests is for: every stack in turn, levels mixed. */
export function plan(count: number, date: Date): { stack: AiStack; level: 1 | 2 | 3 }[] {
  const day = Math.floor(date.getTime() / 86_400_000)
  return Array.from({ length: count }, (_, i) => ({
    stack: AI_STACKS[(day * count + i) % AI_STACKS.length]!,
    level: (((day + i) % 3) + 1) as 1 | 2 | 3,
  }))
}
