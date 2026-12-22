import lessons from './lessons.json'
import { books } from './textbook'

/**
 * The shelf of narrated films (교육 영상 모음): open from the start, whatever the player has reached.
 * The interview films stand on their own; the others follow the order of the wiki books.
 */
export interface LessonFilm {
  id: string
  title: string
  seconds: number
  v: string
  /** The wiki book it is in. */
  book?: string
}

export interface LessonGroup {
  id: string
  title: string
  about?: string
  films: LessonFilm[]
}

const manifest = lessons as Record<string, Omit<LessonFilm, 'id' | 'book'>>
const film = (id: string): LessonFilm[] => (manifest[id] ? [{ id, ...manifest[id] }] : [])

/** Common questions for a junior data engineer, not the past questions of any one company. */
export const interviewShelf: { title: string; ids: string[] }[] = [
  { title: '면접 공부 · 내 프로젝트', ids: ['iv-minute', 'iv-choose', 'iv-trouble', 'iv-scale'] },
  { title: '면접 공부 · 데이터 기술', ids: ['iv-index', 'iv-slow-query', 'iv-skew', 'iv-duplicate', 'iv-rerun'] },
  { title: '면접 공부 · CS 기초', ids: ['iv-process', 'iv-transaction', 'iv-tcp-http', 'iv-hash-tree'] },
  { title: '면접 공부 · 인성', ids: ['iv-why-us', 'iv-conflict'] },
]

export const lessonGroups: LessonGroup[] = [
  ...interviewShelf.map((g, i) => ({
    id: `interview-${i}`,
    title: g.title,
    about: i === 0 ? '신입 데이터 엔지니어 면접에서 흔한 질문이에요. 특정 회사의 기출은 아니에요.' : undefined,
    films: g.ids.flatMap(film),
  })),
  {
    id: 'wiki',
    title: '사내 위키',
    about: '위키 장마다 붙어 있는 영상이에요. 글과 그림은 위키에 있어요.',
    films: books.flatMap((b) =>
      b.chapters.flatMap((c) =>
        c.blocks.flatMap((x) => ('video' in x ? film(x.video).map((f) => ({ ...f, book: b.title })) : [])),
      ),
    ),
  },
].filter((g) => g.films.length)

export const lessonCount = lessonGroups.reduce((n, g) => n + g.films.length, 0)

/** 65 → "1분 5초". */
export const filmLength = (s: number) => (s < 60 ? `${s}초` : `${Math.floor(s / 60)}분 ${s % 60}초`)
