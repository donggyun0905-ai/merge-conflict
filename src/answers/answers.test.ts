/**
 * 답지 생성기 검사. `npm run answers` sets ANSWERS_OUT and writes 답지.md · 답지.html there
 * (outside git: answers-out/ is ignored, the repository is public).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ADMIN_LIMITS } from '../cloud/admin'
import { chapters } from '../data/textbook'
import { missions } from '../missions'
import { answersHtml, answersMarkdown } from './build'
import { inline, toMarkdown } from './doc'

describe('답지', () => {
  const md = answersMarkdown()

  it('업무는 하나도 빠지지 않고, 한 번씩만 나온다', () => {
    for (const m of missions) {
      const n = md.split(`\`${m.id}\` · `).length - 1
      expect(n, m.id).toBe(1)
    }
  })

  it('위키 확인 문제는 장마다 하나', () => {
    for (const c of chapters) expect(md, c.id).toContain(`(\`${c.id}\`): `)
  })

  it('HTML 은 스크립트 없이, 글자는 이스케이프', () => {
    const html = answersHtml()
    expect(html).not.toMatch(/<script/i)
    // /admin/upload takes the page in one request (src/cloud/admin.ts).
    expect(new TextEncoder().encode(html).length).toBeLessThan(ADMIN_LIMITS.docBytes)
    expect(inline('a < b `x > 1` **굵게**')).toBe('a &lt; b <code>x &gt; 1</code> <strong>굵게</strong>')
  })

  it('목록 안 코드 블록은 들여 쓴다', () => {
    expect(toMarkdown([{ list: [{ text: '하나', blocks: [{ code: 'ls', lang: 'bash' }] }], ordered: true }])).toBe(
      '1. 하나\n\n   ```bash\n   ls\n   ```\n',
    )
  })

  it.runIf(process.env.ANSWERS_OUT)('파일로 쓰기', () => {
    const dir = process.env.ANSWERS_OUT!
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(dir, 'Merge_Conflict_답지.md'), md)
    writeFileSync(join(dir, 'Merge_Conflict_답지.html'), answersHtml())
  })
})
