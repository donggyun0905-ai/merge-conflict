import { describe, expect, it } from 'vitest'
import { blockAt, caretLine } from '../notes/follow'
import { parseMarkdown } from '../notes/markdown'

describe('개발 노트 나란히: 미리보기가 쓰는 곳을 따라간다', () => {
  const src = '# 제목\n\n첫 문단\n\n- 하나\n- 둘\n\n```\ncode\n```\n끝'
  const starts = parseMarkdown(src).map((b) => b.from!)

  it('커서가 있는 줄의 블록을 찾는다', () => {
    expect(starts).toEqual([0, 2, 4, 7, 10])
    expect(blockAt(starts, caretLine(src, 0))).toBe(0)
    expect(blockAt(starts, caretLine(src, src.indexOf('둘')))).toBe(2)
    expect(blockAt(starts, caretLine(src, src.indexOf('code')))).toBe(3)
    expect(blockAt(starts, caretLine(src, src.length))).toBe(4)
    // A blank line between blocks counts with the block above.
    expect(blockAt(starts, 3)).toBe(1)
  })
})
