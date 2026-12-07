/**
 * The daily run of the AI problem pipeline (.github/workflows/ai-problems.yml → npm run ai:problems).
 * It lives in the test runner because that is where the game's engine runs in Node; in ordinary
 * test runs it is skipped (AI_PIPELINE is not set).
 *
 * Environment: GROQ_API_KEY (required), AI_COUNT (default 6), GROQ_MODEL, and for the upload
 * CLOUDFLARE_API_TOKEN · CLOUDFLARE_ACCOUNT_ID · D1_DATABASE_ID (without them it only reports).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { GROQ_MODEL, groqAsk, runPipeline, uploadToD1 } from './pipeline'

const env = process.env

describe.skipIf(!env.AI_PIPELINE)('AI 출제 (매일)', () => {
  it('만들고, 실행해 보고, 통과한 것만 올린다', { timeout: 30 * 60_000 }, async () => {
    if (!env.GROQ_API_KEY) throw new Error('GROQ_API_KEY 가 없어요')
    const date = new Date()
    const result = await runPipeline({
      count: Math.min(20, Number(env.AI_COUNT) || 6),
      date,
      ask: groqAsk(env.GROQ_API_KEY, env.GROQ_MODEL || GROQ_MODEL),
      log: (line) => console.log(line),
    })

    let uploaded = 0
    const target =
      env.CLOUDFLARE_API_TOKEN && env.CLOUDFLARE_ACCOUNT_ID && env.D1_DATABASE_ID
        ? { token: env.CLOUDFLARE_API_TOKEN, accountId: env.CLOUDFLARE_ACCOUNT_ID, databaseId: env.D1_DATABASE_ID }
        : null
    if (target && result.accepted.length) uploaded = await uploadToD1(result.accepted, target)

    mkdirSync('out', { recursive: true })
    writeFileSync('out/ai-problems.json', JSON.stringify({ date: date.toISOString(), uploaded, ...result }, null, 2))
    console.log(
      `통과 ${result.accepted.length} · 탈락 ${result.rejected.length} · D1 ${target ? `${uploaded}개 올림` : '설정 없음 (올리지 않음)'}`,
    )
    // A day with nothing usable is not an error of the pipeline itself; the report shows why.
    expect(result.accepted.length + result.rejected.length).toBeGreaterThan(0)
    // But Groq itself not answering at all (a retired model, a bad key) is: the run goes red.
    const unreachable = result.rejected.filter((r) => r.reason.startsWith('요청 실패'))
    if (!result.accepted.length && unreachable.length === result.rejected.length)
      throw new Error(`Groq에 닿지 않았어요: ${unreachable[0]?.reason}`)
  })
})
