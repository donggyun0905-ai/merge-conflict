import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { examQuestions } from '../data/exam'
import { chapterById, chapters } from '../data/textbook'
import { emit } from '../game/events'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import {
  answerCheck,
  hintsOpen,
  isLearned,
  learnedCount,
  learnedQuestions,
  openChapter,
  questionById,
  wiki,
} from '../game/textbook'
import { setRandom } from '../game/visits'
import { missionById, missions } from '../missions'

const notes = () => store.messages.filter((m) => m.system).map((m) => m.text)

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
  setRandom(() => 0.99)
})

describe('교과서 내용', () => {
  it('장 id는 겹치지 않고, 확인 문제 정답은 보기 안에 있다', () => {
    expect(new Set(chapters.map((c) => c.id)).size).toBe(chapters.length)
    for (const c of chapters) {
      expect(c.blocks.length, c.id).toBeGreaterThan(0)
      expect(c.check.choices[c.check.answer], c.id).toBeTruthy()
    }
  })

  it('모든 업무가 실제 있는 교과서 장을 가리킨다', () => {
    for (const m of missions) expect(chapterById[m.chapter], m.id).toBeTruthy()
  })

  it('교과서 문제 id는 시험 문제 id와 겹치지 않는다', () => {
    const ids = new Set(examQuestions.map((q) => q.id))
    for (const c of chapters) expect(ids.has(`tb-${c.id}`)).toBe(false)
  })
})

describe('읽고 익히기', () => {
  const c = chapters[0]!

  it('틀리면 익히지 않고, 맞히면 익힘 · 공부 +1 (한 번만)', () => {
    const wrong = (c.check.answer + 1) % c.check.choices.length
    expect(answerCheck(c.id, wrong)).toBe(false)
    expect(isLearned(c.id)).toBe(false)
    expect(answerCheck(c.id, c.check.answer)).toBe(true)
    expect(isLearned(c.id)).toBe(true)
    expect(store.stats.study).toBe(1)
    answerCheck(c.id, c.check.answer)
    expect(store.stats.study).toBe(1)
    expect(learnedCount.value).toBe(1)
  })

  it('장을 열면 읽음으로 기록된다', () => {
    openChapter('sql-index')
    expect(wiki.chapter).toBe('sql-index')
    expect(store.textbook.read['sql-index']).toBe(store.career.day)
  })

  it('업무의 장을 익히면 그 업무의 힌트가 열린다', () => {
    const m = missionById['revert-test-server']!
    expect(hintsOpen(m)).toBe(false)
    answerCheck(m.chapter, chapterById[m.chapter]!.check.answer)
    expect(hintsOpen(m)).toBe(true)
  })

  it('업무가 오면 아직 안 익힌 장을 팀장님이 추천한다', () => {
    emit('mission.assigned', { missionId: 'bus-cache-timeout' })
    expect(notes().some((t) => t.includes('커밋 메시지 규칙'))).toBe(true)
    store.messages = []
    answerCheck('collab-message', chapterById['collab-message']!.check.answer)
    emit('mission.assigned', { missionId: 'bus-cache-timeout' })
    expect(notes().some((t) => t.includes('추천 교과서'))).toBe(false)
  })

  it('익힌 장의 확인 문제는 분기 시험 문제가 된다', () => {
    expect(learnedQuestions()).toEqual([])
    for (const ch of chapters) answerCheck(ch.id, ch.check.answer)
    expect(learnedQuestions()).toHaveLength(chapters.length)
    const q = questionById('tb-sql-index')
    expect(q?.kind).toBe('choice')
    expect(q?.kind === 'choice' && q.choices[q.answer]).toContain('표 전체')
    expect(questionById('git-branch-why')?.id).toBe('git-branch-why')
  })
})
