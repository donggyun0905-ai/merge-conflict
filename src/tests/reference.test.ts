import { describe, expect, it } from 'vitest'
import { chapterById } from '../data/textbook'
import { refBooks, refEntries, refEntryById } from '../data/reference'
import { missionsUsing, prepareExample, searchEntries } from '../game/reference'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

/** Commit hashes and dates change with every run; the rest must match the book exactly. */
const normalize = (s: string) =>
  s
    .replace(/\b[0-9a-f]{40}\b/g, '<oid>')
    .replace(/\b[0-9a-f]{7}\b/g, '<hash>')
    .replace(/^((?:\|\s*)*)Date: .*$/gm, '$1Date: <date>')

describe('레퍼런스 책 구성', () => {
  it('1단계: Linux · Git 핵심 15개씩, SQL · Python 은 준비 중', () => {
    expect(refBooks.map((b) => [b.id, b.entries.length, !!b.soon])).toEqual([
      ['linux', 15, false],
      ['git', 15, false],
      ['sql', 0, true],
      ['python', 0, true],
    ])
  })

  it('항목 id 는 겹치지 않고, 연결된 위키 장 · 관련 항목은 실제로 있다', () => {
    expect(new Set(refEntries.map((e) => e.id)).size).toBe(refEntries.length)
    for (const e of refEntries) {
      expect(e.syntax.length, e.id).toBeGreaterThan(0)
      expect(e.examples.length, e.id).toBeGreaterThan(0)
      for (const c of e.chapters) expect(chapterById[c], `${e.id} → ${c}`).toBeTruthy()
      for (const s of e.seeAlso) expect(refEntryById[s], `${e.id} → ${s}`).toBeTruthy()
    }
  })

  it('이 명령을 쓰는 업무를 풀이에서 찾는다', () => {
    expect(missionsUsing(refEntryById['git-commit']!).length).toBeGreaterThan(3)
    expect(missionsUsing(refEntryById['grep']!).map((m) => m.id)).toContain('api-timeout-logs')
    // `git` 은 `git status` 가 아니고, 파이프 뒤의 명령도 센다
    expect(missionsUsing(refEntryById['wc']!).length).toBeGreaterThan(0)
  })

  it('검색은 이름 · 한 줄 설명 · 본문에서', () => {
    expect(searchEntries('linux', '정렬').map((e) => e.id)).toContain('sort')
    expect(searchEntries('git', 'STASH').map((e) => e.id)).toEqual(['git-stash'])
    expect(searchEntries('linux', '').length).toBe(15)
  })
})

describe('예시는 실제로 실행해서 책과 같은 결과가 나온다', () => {
  for (const e of refEntries) {
    for (const [i, ex] of e.examples.entries()) {
      if (ex.readOnly) continue
      it(`${e.name} — ${ex.title}`, async () => {
        const t = testWorkspace(freshDisk())
        await prepareExample(t.ws, ex, (l) => t.shell.run(l))
        for (const step of ex.steps) {
          const from = t.output.length
          await t.shell.run(step.cmd)
          const got = plainText(t.output.slice(from).join('')).trimEnd()
          expect(normalize(got), `${e.id} 예시 ${i + 1}: ${step.cmd}`).toBe(normalize(step.out))
        }
      })
    }
  }

  it('읽기 전용 예시는 이 PC에서 실제로 실행되지 않는 명령이다', async () => {
    const readOnly = refEntries.flatMap((e) => e.examples.filter((x) => x.readOnly).map((x) => ({ e, x })))
    expect(readOnly.length).toBeGreaterThan(0)
    for (const { x } of readOnly) {
      const t = testWorkspace(freshDisk())
      await prepareExample(t.ws, x, (l) => t.shell.run(l))
      const from = t.output.length
      await t.shell.run(x.steps[0]!.cmd)
      expect(plainText(t.output.slice(from).join(''))).toMatch(/hint|지원하지|이 PC/)
    }
  })
})
