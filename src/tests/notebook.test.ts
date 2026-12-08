import { beforeEach, describe, expect, it } from 'vitest'
import { NOTEBOOK_KEY, mergeNotes, readNotebook } from '../game/notebook'
import { createNote, deleteNote, installNotebook, notesReviewPoints } from '../game/notes'
import type { Note } from '../game/notes'
import { initialProgress, store } from '../game/store'

const note = (id: string, more: Partial<Note> = {}): Note => ({
  id,
  title: id,
  body: '',
  template: 'devlog',
  created: 1,
  updated: 1,
  ...more,
})

describe('개발 노트 보관함 (게임 기록과 따로)', () => {
  beforeEach(() => {
    localStorage.clear()
    Object.assign(store, initialProgress())
  })

  it('다른 슬롯의 같은 id 노트는 새 id 로, 같은 노트는 더 새 것으로 합친다', () => {
    const book = { items: [note('n1', { run: 'a', body: 'old', editedAt: 100 })], seq: 1, removed: ['n9'] }
    const merged = mergeNotes(
      book,
      [note('n1', { run: 'a', body: 'new', editedAt: 200 }), note('n1', { run: 'b', created: 5 }), note('n9')],
      'b',
    )
    expect(merged.items.map((n) => [n.id, n.run, n.body])).toEqual([
      ['n2', 'b', ''],
      ['n1', 'a', 'new'],
    ])
    expect(merged.seq).toBe(2)
  })

  it('새 게임을 해도 노트는 남고, 분기 점수는 이번 게임 노트만 센다', () => {
    installNotebook()
    const first = createNote('devlog') as Note
    store.notes.items.find((n) => n.id === first.id)!.body = '1회차'
    // 새 게임: 슬롯이 비고 (initialProgress) 페이지가 다시 열려요.
    installNotebook() // pagehide 대신: 지금 노트를 한 번 더 써 둠
    Object.assign(store, initialProgress())
    installNotebook()
    expect(store.notes.items.map((n) => n.body)).toEqual(['1회차'])
    expect(notesReviewPoints()).toBe(0)
    const second = createNote('devlog') as Note
    expect(second.id).not.toBe(first.id)
    expect(notesReviewPoints()).toBe(1)
  })

  it('지운 노트는 보관함에서도 지워지고 돌아오지 않는다', () => {
    installNotebook()
    const n = createNote('blank') as Note
    deleteNote(n.id)
    installNotebook()
    expect(readNotebook().removed).toContain(n.id)
    const old = mergeNotes(readNotebook(), [n], store.notes.run)
    expect(old.items.find((x) => x.id === n.id)).toBeUndefined()
    expect(localStorage.getItem(NOTEBOOK_KEY)).not.toBeNull()
  })
})
