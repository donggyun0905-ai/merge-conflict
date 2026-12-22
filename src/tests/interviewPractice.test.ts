import { beforeEach, describe, expect, it } from 'vitest'
import { interviewTopics, practiceQuestions } from '../data/interview'
import type { InterviewTurn } from '../data/interview'
import { chapterById } from '../data/textbook'
import {
  answerPractice,
  answered,
  closePractice,
  nextFollowUp,
  nextPractice,
  percent,
  PRACTICE,
  question,
  readAnswer,
  session,
  startPractice,
  togglePoint,
  turn,
} from '../game/interviewPractice'
import { initialProgress, store } from '../game/store'

beforeEach(() => {
  closePractice()
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null, examOpen: false })
})

const turnsOf = (q: (typeof practiceQuestions)[number]): InterviewTurn[] => [q, ...q.followUps]

describe('면접 연습 질문', () => {
  it('주제마다 한 번 연습할 만큼 있고 id 는 하나씩', () => {
    for (const t of interviewTopics)
      expect(practiceQuestions.filter((q) => q.topic === t.id).length, t.id).toBeGreaterThanOrEqual(PRACTICE.perTopic)
    expect(new Set(practiceQuestions.map((q) => q.id)).size).toBe(practiceQuestions.length)
  })

  it.each(practiceQuestions.map((q) => [q.id, q] as const))('%s: 예시 답은 핵심을 모두 말한다', (_, q) => {
    for (const t of turnsOf(q)) {
      const missing = t.points.filter((_p, i) => !readAnswer(t, t.answer)[i]).map((p) => p.label)
      expect(missing, t.ask).toEqual([])
      // Repeating the question or saying nothing is not an answer.
      expect(readAnswer(t, '').some(Boolean), t.ask).toBe(false)
      expect(readAnswer(t, '잘 모르겠습니다').some(Boolean), t.ask).toBe(false)
      if (t.points.length > 1) expect(readAnswer(t, t.ask).every(Boolean), t.ask).toBe(false)
    }
  })

  it('꼬리질문은 어떤 답이 와도 두 개까지 나오고, 위키 장은 실제로 있다', () => {
    for (const q of practiceQuestions) {
      expect(q.followUps.filter((f) => f.ifMissed === undefined).length, q.id).toBeGreaterThanOrEqual(2)
      for (const f of q.followUps) if (f.ifMissed !== undefined) expect(q.points[f.ifMissed], q.id).toBeDefined()
      for (const id of q.chapters) expect(chapterById[id], `${q.id} ${id}`).toBeDefined()
    }
  })

  it('실제 기출이라고 하거나 회사 이름을 쓰지 않는다', () => {
    const all = JSON.stringify(practiceQuestions)
    expect(all).not.toMatch(/삼성|기출/)
  })
})

describe('면접 연습 진행', () => {
  it('빠진 것이 있으면 그것부터 묻고, 다 말했으면 깊은 질문으로 간다', () => {
    const q = practiceQuestions.find((x) => x.id === 'sql-slow-query')!
    const result = (said: string, spoken = false) => [
      { turn: q, followUp: false, said, spoken, hits: readAnswer(q, said) },
    ]
    expect(nextFollowUp(q, result('인덱스를 만듭니다'))?.ifMissed).toBe(0)
    expect(nextFollowUp(q, result(q.answer))?.ifMissed).toBeUndefined()
    expect(nextFollowUp(q, result('', true))?.ifMissed).toBeUndefined()
  })

  it('질문 → 꼬리질문 둘 → 돌아보기 → 결과, 시계는 멈추고 점수만 남는다', () => {
    expect(startPractice('sql')).toBe(true)
    expect(store.examOpen).toBe(true)
    expect(startPractice('sql')).toBe(false)
    for (let i = 0; i < PRACTICE.perTopic; i++) {
      for (let n = 0; n <= PRACTICE.followUps; n++) {
        expect(session.phase).toBe('question')
        answerPractice(turn.value!.answer)
      }
      expect(session.phase).toBe('feedback')
      expect(percent(answered.value)).toBe(100)
      nextPractice()
    }
    expect(session.phase).toBe('result')
    expect(store.interviewPractice.count).toBe(1)
    expect(Object.values(store.interviewPractice.best)).toEqual([100, 100, 100])
    expect(JSON.stringify(store.interviewPractice)).not.toMatch(/[가-힣]/)
    closePractice()
    expect(store.examOpen).toBe(false)
  })

  it('찾지 못한 핵심은 직접 고칠 수 있고, 최고 점수가 남는다', () => {
    startPractice('cs')
    const id = question.value!.id
    store.interviewPractice.best[id] = 5
    for (let n = 0; n <= PRACTICE.followUps; n++) answerPractice('', true)
    expect(percent(answered.value)).toBe(0)
    togglePoint(0, 0)
    expect(answered.value[0]!.hits[0]).toBe(true)
    const now = percent(answered.value)
    nextPractice()
    expect(store.interviewPractice.best[id]).toBe(Math.max(5, now))
  })

  it('모의 면접은 프로젝트 · 다른 기술 둘 · CS · 인성, 해 본 질문은 뒤로', () => {
    const seen = practiceQuestions.filter((q) => q.id !== 'project-hardest' && q.topic === 'project')
    for (const q of seen) store.interviewPractice.best[q.id] = 50
    startPractice(null)
    const topics = session.questions.map((q) => q.topic)
    expect(topics).toHaveLength(5)
    expect(new Set(topics).size).toBe(5)
    expect([topics[0], topics[3], topics[4]]).toEqual(['project', 'cs', 'people'])
    expect(session.questions[0]!.id).toBe('project-hardest')
  })

  it('긴급 장애 중에는 시작하지 않는다', () => {
    store.incident = { id: 'x' } as unknown as typeof store.incident
    expect(startPractice(null)).toBe(false)
    expect(store.examOpen).toBe(false)
  })
})
