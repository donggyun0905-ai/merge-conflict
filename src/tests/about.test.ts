import { describe, expect, it } from 'vitest'
import { numbers } from '../about/facts'
import { contestProblems } from '../data/contest'
import { incidents } from '../data/incidents'
import { ranks } from '../data/ranks'
import { staff } from '../data/staff'
import { books } from '../data/textbook'
import { missions } from '../missions'

describe('소개 페이지', () => {
  it('숫자는 게임 데이터와 같다', () => {
    expect(numbers).toEqual({
      missions: missions.length,
      incidents: incidents.length,
      books: books.length,
      chapters: books.reduce((n, b) => n + b.chapters.length, 0),
      contestProblems: contestProblems.length,
      ranks: ranks.length,
      staff: staff.length,
    })
  })
})
