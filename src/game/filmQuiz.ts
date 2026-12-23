import { chapters } from '../data/textbook'
import { store } from './store'
import { addWeak, easeWeak } from './weak'

/** 영상 확인 문제 (data/lessonQuiz.ts): what the player answered counts toward 약한 곳. */

/** The interview films are in no chapter; these teach the same thing. */
const interviewChapters: Record<string, string> = {
  'iv-index': 'sql-index',
  'iv-slow-query': 'sql-index',
  'iv-skew': 'batch-skew',
  'iv-duplicate': 'exactly-once',
  'iv-rerun': 'backfill',
  'iv-process': 'cs-process',
  'iv-tcp-http': 'cs-tcp',
  'iv-transaction': 'cs-race',
  'iv-hash-tree': 'algo-hash',
}

const wikiChapters: Record<string, string> = Object.fromEntries(
  chapters.flatMap((c) => c.blocks.flatMap((b) => ('video' in b ? [[b.video, c.id]] : []))),
)
export const chapterOfFilm = (id: string): string | undefined => wikiChapters[id] ?? interviewChapters[id]

export const filmPassed = (id: string) => !!store.filmQuiz[id]

// The shelf is also open on the title screen, before any game: nothing is written down there.
export function slipFilm(id: string) {
  if (!store.title) addWeak(chapterOfFilm(id), 'film')
}
export function passFilm(id: string, clean: boolean) {
  if (store.title) return
  store.filmQuiz[id] = true
  if (clean) easeWeak(chapterOfFilm(id), 1)
}
