import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { NOTES_MAX_CHARS, NOTES_MAX_COUNT, NOTES_REVIEW_CAP, noteTemplates, templateById } from '../data/notes'
import { emit } from '../game/events'
import {
  allTags,
  backlinks,
  createNote,
  dateLabel,
  deleteNote,
  exportFiles,
  fileNameOf,
  noteByTitle,
  noteMarkdown,
  notesReviewPoints,
  notesUsed,
  searchNotes,
  todaysLinks,
  updateNote,
} from '../game/notes'
import type { Note } from '../game/notes'
import { performance } from '../game/review'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'
import { missionById } from '../missions'
import { linksOf, parseInline, parseMarkdown, tagsOf, toggleTodo } from '../notes/markdown'
import { crc32, unzip, zip } from '../notes/zip'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null })
  setRandom(() => 0.99)
})

const make = (t: Parameters<typeof createNote>[0] = 'blank') => createNote(t) as Note

describe('마크다운', () => {
  it('인라인: 굵게 · 기울임 · 코드 · 링크 · 게임 링크 · 태그', () => {
    expect(parseInline('**굵게** 와 *기울임* `git log` [[회의록|지난 회의]] [[업무:first-commit]] #TIL')).toEqual([
      { t: 'b', text: '굵게' },
      { t: 'text', text: ' 와 ' },
      { t: 'i', text: '기울임' },
      { t: 'text', text: ' ' },
      { t: 'code', text: 'git log' },
      { t: 'text', text: ' ' },
      { t: 'wiki', target: '회의록', label: '지난 회의' },
      { t: 'text', text: ' ' },
      { t: 'game', kind: '업무', id: 'first-commit', label: 'first-commit' },
      { t: 'text', text: ' ' },
      { t: 'tag', tag: 'TIL' },
    ])
  })

  it('http(s) 주소만 링크가 되고, 낱말 속 #은 태그가 아니다', () => {
    expect(parseInline('[a](javascript:alert(1))')).toEqual([{ t: 'text', text: '[a](javascript:alert(1))' }])
    expect(parseInline('[문서](https://git-scm.com)')).toEqual([
      { t: 'url', text: '문서', href: 'https://git-scm.com' },
    ])
    expect(parseInline('C#과 issue#3')).toEqual([{ t: 'text', text: 'C#과 issue#3' }])
  })

  it('블록: 제목 · 목록 · 체크리스트 · 코드 · 표 · 인용 · 선', () => {
    const src = [
      '## 오늘',
      '- 하나',
      '- 둘',
      '1. 첫째',
      '- [ ] 할 일',
      '- [x] 한 일',
      '```bash',
      'git status',
      '# 주석',
      '```',
      '| 이름 | 값 |',
      '| --- | --- |',
      '| a | 1 |',
      '> 인용',
      '---',
      '그냥 글',
    ].join('\n')
    expect(parseMarkdown(src).map((b) => b.t)).toEqual(['h', 'ul', 'ol', 'todo', 'code', 'table', 'quote', 'hr', 'p'])
    const code = parseMarkdown(src)[4]
    expect(code).toEqual({ t: 'code', lang: 'bash', text: 'git status\n# 주석', from: 6 })
    // Each block knows its first line, for the side-by-side preview to follow the writing.
    expect(parseMarkdown(src).map((b) => b.from)).toEqual([0, 1, 3, 4, 6, 10, 13, 14, 15])
  })

  it('체크박스를 누르면 그 줄만 바뀐다', () => {
    const src = '# 할 일\n- [ ] 커밋\n- [x] 푸시'
    const todo = parseMarkdown(src)[1]
    expect(todo).toMatchObject({
      t: 'todo',
      items: [
        { done: false, line: 1 },
        { done: true, line: 2 },
      ],
    })
    expect(toggleTodo(src, 1)).toBe('# 할 일\n- [x] 커밋\n- [x] 푸시')
    expect(toggleTodo(src, 2)).toBe('# 할 일\n- [ ] 커밋\n- [ ] 푸시')
    expect(toggleTodo(src, 0)).toBe(src)
  })

  it('태그와 링크를 모은다 (코드 안은 빼고)', () => {
    const src = '#TIL 배움\n- [[Git 정리]]\n```\n#not-a-tag [[아님]]\n```\n| [[표 링크]] | #표 |\n|---|---|'
    expect(tagsOf(src)).toEqual(['til', '표'])
    expect(linksOf(src)).toEqual(['Git 정리', '표 링크'])
  })
})

describe('ZIP 내보내기', () => {
  it('CRC-32가 표준값과 같다', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926)
  })

  it('한글 이름과 내용이 그대로 돌아온다', () => {
    const files = [
      { name: '개발노트/첫 노트.md', text: '# 안녕\n본문' },
      { name: '개발노트/b.md', text: '' },
    ]
    expect(unzip(zip(files))).toEqual(files)
  })
})

describe('노트', () => {
  it('템플릿마다 제목과 본문이 있고, 개발일지에는 오늘 한 일이 링크로 들어간다', () => {
    expect(new Set(noteTemplates.map((t) => t.id)).size).toBe(noteTemplates.length)
    const [id] = Object.keys(missionById)
    store.career.day = 3
    store.records[id!] = { doneAt: 'Day 3 10:20' } as (typeof store.records)[string]
    const links = todaysLinks(3)
    expect(links[0]).toBe(`- [[업무:${id}|${missionById[id!]!.title.trim()}]] 끝냄`)
    const n = make('devlog')
    expect(n.title).toBe(`${dateLabel(3)} 개발일지`)
    expect(n.body).toContain(links[0])
    expect(tagsOf(n.body)).toEqual(['개발일지'])
    expect(parseMarkdown(templateById.adr.body({ date: 'x', day: 1, links: [] })).some((b) => b.t === 'table')).toBe(
      true,
    )
  })

  it('만들고 · 고치고 · 찾고 · 지운다', () => {
    const a = make()
    updateNote(a.id, { title: 'Git 정리', body: 'rebase와 merge 차이 #git' })
    const b = make()
    updateNote(b.id, { title: '회고', body: '오늘 [[git 정리]]를 다시 봤다 #회고' })
    expect(store.notes.items[0]!.id).toBe(b.id) // newest first
    expect(noteByTitle('git 정리')?.id).toBe(a.id)
    expect(backlinks(a).map((n) => n.id)).toEqual([b.id])
    expect(searchNotes('rebase').map((n) => n.id)).toEqual([a.id])
    expect(searchNotes('', 'git').map((n) => n.id)).toEqual([a.id])
    expect(allTags.value.map((t) => t.tag).sort()).toEqual(['git', '회고'])
    deleteNote(a.id)
    expect(store.notes.items.map((n) => n.id)).toEqual([b.id])
  })

  it('저장 공간과 개수를 넘으면 받지 않는다', () => {
    const a = make()
    expect(updateNote(a.id, { body: 'x'.repeat(NOTES_MAX_CHARS) })).toMatch(/꽉 찼/)
    expect(a.body).toBe('')
    expect(updateNote(a.id, { body: 'x'.repeat(NOTES_MAX_CHARS - a.title.length) })).toBeNull()
    expect(notesUsed.value).toBe(NOTES_MAX_CHARS)
    expect(createNote('devlog')).toMatch(/꽉 찼/)
    expect(updateNote(a.id, { body: 'x' })).toBeNull() // getting smaller is always fine
    store.notes.items = []
    for (let i = 0; i < NOTES_MAX_COUNT; i++) make()
    expect(createNote()).toMatch(`${NOTES_MAX_COUNT}개까지`)
  })

  it('옵시디언용 파일: 앞머리 · 게임 링크는 글로 · 이름 겹치면 번호', () => {
    const a = make()
    updateNote(a.id, { title: 'a/b: c?', body: '[[업무:first-commit|첫 커밋]] 함 [[다른 노트]] #TIL' })
    const b = make()
    updateNote(b.id, { title: 'a b c' })
    expect(fileNameOf('a/b: c?')).toBe('a b c')
    const md = noteMarkdown(a)
    expect(md).toMatch(/^---\ncreated: \d{4}-\d{2}-\d{2}\nday: 1\ntags: \[til\]\n---\n/)
    expect(md).toContain('업무: 첫 커밋 함 [[다른 노트]] #TIL')
    expect(exportFiles().map((f) => f.name)).toEqual(['개발노트/a b c.md', '개발노트/a b c 2.md'])
    expect(unzip(zip(exportFiles()))[1]!.text).toBe(md)
  })
})

describe('게임 안에서', () => {
  it('개발일지 · ADR을 쓴 날마다 분기 평가에 1점, 상한까지', () => {
    store.review.quarter.startDay = 5
    store.career.day = 4
    make('devlog') // last quarter
    for (let d = 5; d < 5 + NOTES_REVIEW_CAP + 2; d++) {
      store.career.day = d
      make(d % 2 ? 'devlog' : 'adr')
      make('devlog') // same day counts once
      make('til') // doesn't count
    }
    expect(notesReviewPoints()).toBe(NOTES_REVIEW_CAP)
    expect(performance().notes).toBe(NOTES_REVIEW_CAP)
  })

  it('첫 개발일지 · 첫 ADR에는 상사가 한마디 (한 번만)', () => {
    store.career.day = 2
    make('devlog')
    make('adr')
    const aboutNotes = () => store.messages.filter((m) => m.text.includes('개발일지') || m.text.includes('ADR'))
    emit('day.ended', { day: 2, unfinished: null })
    expect(aboutNotes().map((m) => m.from)).toEqual(['angel', 'devil'])
    emit('day.ended', { day: 2, unfinished: null })
    expect(aboutNotes()).toHaveLength(2)
    expect(store.notes.said).toEqual(['devlog-1', 'adr-1'])
  })
})
