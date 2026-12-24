import { beforeAll, describe, expect, it } from 'vitest'
import { bankProblems } from '../data/bank'
import { bankProblem } from '../data/bank/run'
import { problemError } from '../data/bank/types'
import type { BankStep } from '../data/bank/types'
import { DAILY_DIR } from '../data/daily'
import { chapterById, chapters } from '../data/textbook'
import { clearDaily, layOut } from '../game/daily'
import { dailyById } from '../data/daily'
import { runSql } from '../sql/console'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

describe('문제 은행', () => {
  it('모든 문제가 형식에 맞고, id 가 겹치지 않으며, 그대로 JSON 이다', () => {
    expect(new Set(bankProblems.map((p) => p.id)).size).toBe(bankProblems.length)
    for (const p of bankProblems) {
      expect(problemError(p), p.id).toBeNull()
      expect(JSON.parse(JSON.stringify(p)), p.id).toEqual(p)
      expect(dailyById[p.id]?.bank, p.id).toBe(true)
    }
  })
})

describe('CS 이론 · 시스템 설계 문제', () => {
  it('이론 책의 모든 장에 손으로 푸는 문제가 있고, 적힌 장은 위키에 있다', () => {
    const used = new Set(bankProblems.flatMap((p) => p.chapter ?? []))
    for (const id of used) expect(chapterById[id], id).toBeTruthy()
    for (const c of chapters.filter((x) => ['cs', 'system-design'].includes(x.book.id)))
      expect(used.has(c.id), c.id).toBe(true)
  })
})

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

const stacks = [...new Set(bankProblems.map((p) => p.stack))]
for (const stack of stacks)
  describe(`문제 은행 실제 풀이: ${stack}`, () => {
    let t: T
    beforeAll(async () => {
      t = testWorkspace(freshDisk())
      if (stack === 'duck') await (await import('../duck/backend')).duckBackend()
    })
    for (const p of bankProblems.filter((x) => x.stack === stack))
      it(`${p.id} ${p.title}`, async () => {
        await clearDaily(t.ws, [p.stack])
        const prob = bankProblem(p)
        const tpl = dailyById[p.id]!
        await layOut(t.ws, tpl, prob)
        const c = { ws: t.ws, dir: `${DAILY_DIR}/${tpl.dir}` }
        expect(await prob.check(c), '풀기 전').toBe(false)
        t.ws.cwd = c.dir
        const out: string[] = []
        for (const s of p.solve) out.push(await step(t, s, c.dir))
        expect(await prob.check(c), `풀이 뒤\n${out.join('\n')}`).toBe(true)
      }, 60_000)
  })
