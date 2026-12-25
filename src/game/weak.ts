import { computed } from 'vue'
import { chapterById } from '../data/textbook'
import type { ExamQuestion } from '../data/exam'
import { missionById } from '../missions'
import { on } from './events'
import { store } from './store'

/**
 * 약한 곳: wiki chapters worth another look. Wrong answers, daily problems left unsolved and help
 * taken at work add points to the chapter that teaches it; getting it right takes them away again.
 * One slip is not a weakness, so a chapter shows only from `SHOW_FROM` points.
 */
export type WeakReason = 'check' | 'film' | 'exam' | 'interview' | 'daily' | 'golden' | 'hint' | 'reveal'

const POINTS: Record<WeakReason, number> = {
  check: 2,
  film: 1,
  exam: 2,
  interview: 2,
  daily: 1,
  golden: 1,
  hint: 1,
  reveal: 2,
}
const WORDS: Record<WeakReason, string> = {
  check: '확인 문제를 틀림',
  film: '영상 확인 문제를 틀림',
  exam: '평가 시험에서 틀림',
  interview: '면접 연습에서 핵심을 놓침',
  daily: '오늘의 문제를 못 풀고 넘어감',
  golden: '골든 타임에서 못 풂',
  hint: '업무에서 힌트를 봄',
  reveal: '업무에서 풀이를 봄',
}
export const SHOW_FROM = 2
/** Points stop here, so a rough week can be made up in a few right answers. */
const MOST = 8
/** What one right answer (or solved problem) takes away. */
const RELIEF = 3

export function addWeak(chapter: string | undefined, why: WeakReason) {
  if (!chapter || !chapterById[chapter]) return
  const w = (store.weak[chapter] ??= { points: 0, why: {}, day: 0 })
  w.points = Math.min(MOST, w.points + POINTS[why])
  w.why[why] = (w.why[why] ?? 0) + 1
  w.day = store.career.day
}

export function easeWeak(chapter: string | undefined, by = RELIEF) {
  const w = chapter ? store.weak[chapter] : undefined
  if (!w) return
  w.points -= by
  if (w.points <= 0) delete store.weak[chapter!]
}

/** The chapters to look at again, weakest first (then the most recent). */
export const weakSpots = computed(() =>
  Object.entries(store.weak)
    .filter(([id, w]) => chapterById[id] && w.points >= SHOW_FROM)
    .sort(([, a], [, b]) => b.points - a.points || b.day - a.day)
    .map(([id, w]) => ({
      chapter: chapterById[id]!,
      points: w.points,
      why: (Object.keys(WORDS) as WeakReason[])
        .filter((k) => w.why[k])
        .map((k) => (w.why[k]! > 1 ? `${WORDS[k]} ${w.why[k]}번` : WORDS[k]))
        .join(' · '),
    })),
)

/** The chapter behind an exam question: a wiki check itself, or the mission it is about. */
export function chapterOfQuestion(q: ExamQuestion): string | undefined {
  return q.id.startsWith('tb-') ? q.id.slice(3) : missionById[q.missionId ?? '']?.chapter
}

export function installWeakRules() {
  on('mission.hinted', ({ missionId }) => addWeak(missionById[missionId]?.chapter, 'hint'))
  on('mission.revealed', ({ missionId }) => addWeak(missionById[missionId]?.chapter, 'reveal'))
  on('textbook.learned', ({ chapterId }) => easeWeak(chapterId))
}
