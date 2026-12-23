import { computed, reactive } from 'vue'
import { examQuestionById } from '../data/exam'
import type { ChoiceQuestion, ExamQuestion } from '../data/exam'
import { books, chapterById, chapters } from '../data/textbook'
import { missionById } from '../missions'
import type { MissionDef } from '../missions'
import { openApp } from '../os/windows'
import { emit, on } from './events'
import { note, store } from './store'
import { addWeak, easeWeak } from './weak'

/** Which chapter the wiki window shows (other systems open it at a chapter). */
export const wiki = reactive({
  chapter: books[0]!.chapters[0]!.id,
  /** Set by `openChapter(id, true)`: the wiki scrolls to the chapter's first diagram, then clears it. */
  toDiagram: false,
})

// The records hold the day, and the first day is Day 0: ask whether there is one, not whether it is truthy.
export const isRead = (id: string) => store.textbook.read[id] !== undefined
export const isLearned = (id: string) => store.textbook.learned[id] !== undefined

export const learnedCount = computed(() => chapters.filter((c) => isLearned(c.id)).length)

export function markRead(id: string) {
  if (chapterById[id] && !isRead(id)) store.textbook.read[id] = store.career.day
}

/** Open the wiki at a chapter; with `toDiagram`, scrolled to the chapter's first diagram. */
export function openChapter(id: string, toDiagram = false) {
  if (!chapterById[id]) return
  wiki.chapter = id
  if (toDiagram) wiki.toDiagram = true
  markRead(id)
  openApp('wiki')
}

/**
 * Answer a chapter's check question. The first right answer marks it learned:
 * +1 study (counts in the quarterly review) and the hints of its missions open.
 */
export function answerCheck(id: string, choice: number): boolean {
  const c = chapterById[id]
  if (!c) return false
  const right = choice === c.check.answer
  if (right && !isLearned(id)) {
    store.textbook.learned[id] = store.career.day
    store.textbook.read[id] ??= store.career.day
    store.stats.study += 1
    emit('textbook.learned', { chapterId: id })
  }
  if (right) easeWeak(id)
  else addWeak(id, 'check')
  return right
}

/** Step hints at work open once the mission's chapter is learned. */
export const hintsOpen = (m: MissionDef | null | undefined) => !!m && isLearned(m.chapter)

/** Check questions of learned chapters, as exam questions. */
export function learnedQuestions(): ChoiceQuestion[] {
  return chapters.filter((c) => isLearned(c.id)).map((c) => questionById(`tb-${c.id}`) as ChoiceQuestion)
}

export function installTextbookRules() {
  // The angel points at the chapter that teaches new work (until it is learned).
  on('mission.assigned', ({ missionId }) => {
    const c = chapterById[missionById[missionId]?.chapter ?? '']
    if (!c || isLearned(c.id)) return
    note(
      'angel',
      `추천 교과서: 사내 위키 「${c.book.title} › ${c.title}」 — 확인 문제를 풀면 포털에서 단계별 힌트가 열려요.`,
    )
  })
}

/** An exam question by id: the exam's own, or a textbook chapter's (`tb-<chapter>`). */
export function questionById(id: string): ExamQuestion | undefined {
  if (examQuestionById[id]) return examQuestionById[id]
  const c = id.startsWith('tb-') ? chapterById[id.slice(3)] : undefined
  return c && { kind: 'choice', id, skill: c.book.skill, ...c.check }
}
