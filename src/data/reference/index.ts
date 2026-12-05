import { gitEntries } from './git'
import { linuxEntries } from './linux'
import { pythonEntries } from './python'
import { sqlEntries } from './sql'
import type { RefBook, RefBookId, RefEntry } from './types'

export type { RefBook, RefBookId, RefEntry, RefExample, RefStep } from './types'

export const refBooks: RefBook[] = [
  {
    id: 'linux',
    title: 'Linux 셸',
    subtitle: '서버에서 매일 쓰는 명령',
    color: '#121417',
    ink: '#8fcdf0',
    entries: linuxEntries,
  },
  {
    id: 'git',
    title: 'Git',
    subtitle: '혼자 · 함께 코드 기록하기',
    color: '#2f8fd0',
    ink: '#ffffff',
    entries: gitEntries,
  },
  {
    id: 'sql',
    title: 'SQL',
    subtitle: 'PostgreSQL 로 데이터 다루기',
    color: '#8fcdf0',
    ink: '#121417',
    entries: sqlEntries,
  },
  {
    id: 'python',
    title: 'Python',
    subtitle: '문법 · 내장 함수 · 표준 모듈',
    color: '#ffffff',
    ink: '#121417',
    entries: pythonEntries,
  },
]

export const refBookById = Object.fromEntries(refBooks.map((b) => [b.id, b])) as Record<RefBookId, RefBook>

/** Every entry with the book it is in. */
export const refEntries: (RefEntry & { book: RefBookId })[] = refBooks.flatMap((b) =>
  b.entries.map((e) => ({ ...e, book: b.id })),
)
export const refEntryById = Object.fromEntries(refEntries.map((e) => [e.id, e]))
