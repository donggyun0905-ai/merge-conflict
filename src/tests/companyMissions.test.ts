import { describe, expect, it } from 'vitest'
import { companyMissions } from '../data/hard/company'
import { hardCtx, layOutHard, stepHolds } from '../data/hard/run'
import type { BankStep } from '../data/bank/types'
import { runSql } from '../sql/console'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

type T = ReturnType<typeof testWorkspace>
async function step(t: T, s: BankStep, dir: string): Promise<string> {
  if ('sh' in s) {
    const from = t.output.length
    await t.shell.run(s.sh)
    return plainText(t.output.slice(from).join(''))
  }
  if ('sql' in s) return (await runSql(t.ws, s.sql)).error ?? ''
  const path = `${dir}/${s.edit.file}`
  const text = await t.ws.disk.readText(path)
  expect(text, path).toContain(s.edit.find)
  await t.ws.disk.writeText(
    path,
    text.replace(s.edit.find, () => s.edit.replace),
  )
  return ''
}

describe('인수한 회사 업무 (8-11)', () => {
  it('id 가 co- 로 시작하고 겹치지 않으며, 3~5 단계다', () => {
    expect(new Set(companyMissions.map((m) => m.id)).size).toBe(companyMissions.length)
    for (const m of companyMissions) {
      expect(m.id).toMatch(/^co-[a-z0-9-]+$/)
      expect(m.company, m.id).toBeTruthy()
      expect(m.steps.length, m.id).toBeGreaterThanOrEqual(3)
      expect(m.steps.length, m.id).toBeLessThanOrEqual(5)
    }
  })

  for (const m of companyMissions)
    it(`${m.id} 단계마다: 풀기 전엔 아니고, 풀면 되며, 앞 단계도 그대로다`, async () => {
      const t = testWorkspace(freshDisk())
      if (m.stack === 'duck' || m.steps.some((s) => s.solve.some((x) => 'sh' in x && x.sh.startsWith('duckdb'))))
        await (await import('../duck/backend')).duckBackend()
      await layOutHard(t.ws, m)
      const dir = hardCtx(t.ws, m).dir
      t.ws.cwd = dir
      for (const [i, s] of m.steps.entries()) {
        expect(await stepHolds(t.ws, m, i), `${i + 1}단계 풀기 전`).toBe(false)
        const out: string[] = []
        for (const x of s.solve) out.push(await step(t, x, dir))
        expect(await stepHolds(t.ws, m, i), `${i + 1}단계 풀이 뒤: ${s.label}\n${out.join('\n')}`).toBe(true)
        for (let j = 0; j < i; j++) expect(await stepHolds(t.ws, m, j), `${j + 1}단계가 깨짐`).toBe(true)
      }
    }, 120_000)
})
