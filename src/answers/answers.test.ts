/**
 * 답지 생성기 검사. `npm run answers` sets ANSWERS_OUT and writes 답지.md · 답지.html there
 * (outside git: answers-out/ is ignored, the repository is public).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { ADMIN_LIMITS } from '../cloud/admin'
import { chapters } from '../data/textbook'
import { bankProblems } from '../data/bank'
import { bossByMission } from '../data/bosses'
import { blackPool } from '../data/campaign'
import { goldenEvents, hellEvents } from '../data/golden'
import { shape } from '../data/golden/types'
import { trialCases } from '../data/hellTrials'
import { ranks } from '../data/ranks'
import { hellCases, sideCases } from '../data/side'
import { swProblems } from '../data/swTest'
import { hellLessons, lessons } from '../data/teach'
import { forks, hellForks } from '../data/ways'
import { missionById, missions } from '../missions'
import type { MissionDef } from '../missions'
import { DEALS, deal } from '../missions/black/deal'
import { answersHtml, answersMarkdown } from './build'
import { differences, toldOf } from './deals'
import { inline, toMarkdown } from './doc'

describe('답지', () => {
  const md = answersMarkdown()

  it('업무는 하나도 빠지지 않고, 한 번씩만 나온다', () => {
    for (const m of missions) {
      const n = md.split(`\`${m.id}\` · `).length - 1
      expect(n, m.id).toBe(1)
    }
  })

  it('하드 업무와 보스는 지옥회사 부분에', () => {
    const at = md.indexOf('\n## 지옥회사 (하드) 업무')
    const end = md.indexOf('\n## 그 밖의 업무')
    expect(at).toBeGreaterThan(0)
    const hell = md.slice(at, end)
    const ids = [...ranks.flatMap((r) => blackPool(r.id)), ...Object.keys(bossByMission)]
    for (const id of ids) expect(hell, id).toContain(`\`${id}\` · `)
  })

  it('판마다 다른 답은 네 판 모두, 읽고 나면 원래 판으로', () => {
    const read = (m: MissionDef) => ({ steps: m.steps, solution: m.solution })
    deal.now = 2
    try {
      const all = toldOf(missionById['black-weekend-hotfix']!, read)
      expect(all).toHaveLength(DEALS)
      expect(deal.now).toBe(2)
      const others = differences(all)
      expect(others).toHaveLength(DEALS - 1)
      expect(others.some((d) => d.solution.length)).toBe(true)
    } finally {
      deal.now = 0
    }
    const vary = missions.filter((m) => differences(toldOf(m, read)).some((d) => d.solution.length)).length
    expect(vary).toBeGreaterThan(100)
    expect(md.split('번 판의 답 (다른 곳만)').length).toBeGreaterThan(vary)
  })

  it('업무 밖의 문제도 빠지지 않는다', () => {
    // Markdown keeps one empty line where the code has more.
    const has = (text: string) => md.includes(text.replace(/\n{3,}/g, '\n\n').trimEnd())
    for (const t of trialCases) expect(has(t.because), t.id).toBe(true)
    for (const c of [...sideCases, ...hellCases]) expect(has(c.truth), c.id).toBe(true)
    for (const e of [...goldenEvents, ...hellEvents])
      for (const p of e.problems) expect(has(`] ${p.title}**`), p.id).toBe(true)
    for (const l of [...lessons, ...hellLessons]) expect(has(l.why), l.id).toBe(true)
    for (const f of [...forks, ...hellForks]) expect(has(f.check.because), f.id).toBe(true)
    for (const p of bankProblems) expect(has(`] ${p.title}**`), p.id).toBe(true)
    for (const p of swProblems) expect(has(p.reference), p.id).toBe(true)
    expect(md).not.toMatch(/정답: \*\*undefined|\[object Object\]/)
  })

  it('표 설명은 numeric(4, 1) 의 쉼표에서 끊기지 않는다', () => {
    expect(shape({ name: 't', columns: 'id integer, worked numeric(4, 1), paid numeric(4, 1)', rows: [] })).toBe(
      't(id, worked, paid)',
    )
  })

  it('위키 확인 문제는 장마다 하나', () => {
    for (const c of chapters) expect(md, c.id).toContain(`(\`${c.id}\`): `)
  })

  it('HTML 은 스크립트 없이, 글자는 이스케이프', () => {
    const html = answersHtml()
    expect(html).not.toMatch(/<script/i)
    // /admin/upload takes the page in one request (src/cloud/admin.ts).
    expect(new TextEncoder().encode(html).length).toBeLessThan(ADMIN_LIMITS.docBytes)
    expect(inline('**굵은 `ls *.md` 명령** 뒤')).toBe('<b>굵은 <code>ls *.md</code> 명령</b> 뒤')
    expect(inline('a < b `x > 1` **굵게**')).toBe('a &lt; b <code>x &gt; 1</code> <b>굵게</b>')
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
