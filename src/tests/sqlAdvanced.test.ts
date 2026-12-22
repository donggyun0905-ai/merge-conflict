import { describe, expect, it } from 'vitest'
import { sqlAdvancedBook } from '../data/sqlAdvanced'
import { runSql } from '../sql/console'
import { freshDisk, testWorkspace } from './helpers'

const code = (chapter: string, n: number) => {
  const blocks = sqlAdvancedBook.chapters.find((c) => c.id === chapter)!.blocks.filter((b) => 'code' in b)
  return (blocks[n] as { code: string }).code
}

/** The book's queries on the company's own tables run as written and give what the text promises. */
describe('SQL 심화 책의 쿼리', () => {
  it('회사 표를 쓰는 예시는 그대로 돌아가요', async () => {
    const { ws } = testWorkspace(freshDisk())
    const top = await runSql(ws, code('sql-window', 0))
    expect(top.error).toBeNull()
    expect(top.results[0]!.rows).toHaveLength(5)

    const bad = await runSql(ws, code('sql-cte', 0))
    expect(bad.error).toBeNull()
    expect(bad.results[0]!.rows.length).toBeGreaterThan(0)

    const days = await runSql(ws, code('sql-cte', 1))
    expect(days.error).toBeNull()
    expect(days.results[0]!.rows).toHaveLength(7)
  }, 20_000)

  it('본문이 말하는 오류와 동점 누적이 진짜예요', async () => {
    const { ws } = testWorkspace(freshDisk())
    const where = await runSql(ws, 'SELECT id FROM members WHERE row_number() OVER (ORDER BY id) = 1')
    expect(where.error).toContain('window functions are not allowed in WHERE')
    const tie = await runSql(ws, 'SELECT sum(x) OVER (ORDER BY x) AS s FROM (VALUES (80), (80)) v(x)')
    expect(tie.results[0]!.rows.map((r) => Number(r.s))).toEqual([160, 160])
  }, 20_000)
})
