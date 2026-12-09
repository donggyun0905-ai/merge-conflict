import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { newsTopics } from '../data/news'
import type { NewsItem } from '../data/news'
import { newsQuizBank, QUIZ_LIMITS, QUIZ_REPEAT_DAYS, quizOk } from '../data/newsQuiz'
import { bondOf } from '../game/bond'
import {
  answerNewsQuiz,
  deliverNews,
  newsFeed,
  pendingQuiz,
  pickBankQuiz,
  quizFor,
  quizStack,
  replyToNews,
} from '../game/news'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'

beforeAll(() => installRules())
beforeEach(() => {
  Object.assign(store, initialProgress(), { visit: null, view: 'office', banner: null })
  store.bond.seeded = true
  setRandom(() => 0.99)
  newsFeed.items = []
})

const item = (id: string, topic: NewsItem['topic'], o: Partial<NewsItem> = {}): NewsItem => ({
  id,
  date: '2026-12-07',
  source: 'hn',
  title: `Title ${id}`,
  url: `https://example.com/${id}`,
  topic,
  tech: `Tech ${id}`,
  summary: `요약 ${id}`,
  ...o,
})
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Today's news from `room`, 관심 있어요 already said (the question waiting). */
async function liked(room: string) {
  const p = replyToNews(room, 'like')
  await wait(800)
  await p
  return pendingQuiz(room)!
}
async function answer(room: string, i: number) {
  const p = answerNewsQuiz(room, i)
  await wait(800)
  return p
}

describe('문제 은행', () => {
  it('분야 8개마다 6문제 이상, 모두 형식이 맞고 id 가 겹치지 않아요', () => {
    for (const t of newsTopics) expect(newsQuizBank.filter((q) => q.topic === t).length, t).toBeGreaterThanOrEqual(6)
    for (const q of newsQuizBank) {
      expect(quizOk(q), q.id).toBe(true)
      expect(q.why.length, q.id).toBeLessThanOrEqual(QUIZ_LIMITS.why)
    }
    expect(new Set(newsQuizBank.map((q) => q.id)).size).toBe(newsQuizBank.length)
  })

  it('형식 검사 (서버 문제도 이걸로): 보기 3개 서로 다름, 답 0~2, 설명 60자 이내', () => {
    const ok = { q: '질문?', choices: ['가', '나', '다'], answer: 2, why: '이유' }
    expect(quizOk(ok)).toBe(true)
    expect(quizOk({ ...ok, choices: ['가', '나'] })).toBe(false)
    expect(quizOk({ ...ok, choices: ['가', '가', '다'] })).toBe(false)
    expect(quizOk({ ...ok, answer: 3 })).toBe(false)
    expect(quizOk({ ...ok, why: 'x'.repeat(61) })).toBe(false)
    expect(quizOk({ ...ok, q: '' })).toBe(false)
    expect(quizOk(null)).toBe(false)
  })
})

describe('문제 고르기', () => {
  it('30일 안에는 같은 은행 문제를 다시 안 내고, 다 봤으면 가장 오래전 것', () => {
    const seen: Record<string, number> = {}
    const asked: string[] = []
    for (let day = 1; day <= 6; day++) {
      const q = pickBankQuiz('sql', day, seen)
      asked.push(q.id)
      seen[q.id] = day
    }
    expect(new Set(asked).size).toBe(6)
    expect(pickBankQuiz('sql', 7, seen).id).toBe(asked[0])
    expect(pickBankQuiz('sql', 1 + QUIZ_REPEAT_DAYS, { [asked[0]!]: 1 }).topic).toBe('sql')
  })

  it('보기는 섞여도 답은 같은 글, 답 자리가 늘 첫째는 아니에요', () => {
    const places = new Set<number>()
    for (let day = 1; day <= 40; day++) {
      const shown = quizFor(item('a', 'git'), day)
      const bank = newsQuizBank.find((q) => q.id === shown.id)!
      expect(shown.choices[shown.answer]).toBe(bank.choices[bank.answer])
      expect([...shown.choices].sort()).toEqual([...bank.choices].sort())
      places.add(shown.answer)
    }
    expect(places.size).toBeGreaterThan(1)
  })

  it('소식에 맞는 문제가 있으면 그걸, 형식이 틀리면 은행 문제', () => {
    const own = { q: '이 소식의 도구는?', choices: ['A', 'B', 'C'], answer: 1, why: '요약에 나와요.' }
    const a = quizFor(item('x', 'sql', { quiz: own }), 3)
    expect(a.id).toBe('item:x')
    expect(a.choices[a.answer]).toBe('B')
    const b = quizFor(item('y', 'sql', { quiz: { ...own, answer: 7 } }), 3)
    expect(b.id).toMatch(/^sql-/)
  })
})

describe('답하기', () => {
  beforeEach(() => {
    newsFeed.items = [item('a', 'sql'), item('f', 'front')]
    store.career.day = 4
    deliverNews(4)
  })

  it('틀려도 호감도 +1, 동료가 정답을 알려 주고 노트에 문제 · 정답 저장', async () => {
    const before = bondOf('sungho')
    const n = await liked('sungho')
    const wrong = (n.quiz!.answer + 1) % 3
    expect(await answer('sungho', wrong)).toBe(true)
    expect(bondOf('sungho')).toBe(before + balance.bond.newsWrong)
    const last = store.messages.filter((m) => m.from === 'sungho' && !m.mine && !m.system).at(-1)!
    expect(last.text).toContain(`답은 「${n.quiz!.choices[n.quiz!.answer]}」`)
    const body = store.notes.items[0]!.body
    expect(body).toContain('## 문제')
    expect(body).toContain(`정답: ${n.quiz!.choices[n.quiz!.answer]}`)
    expect(pendingQuiz('sungho')).toBeNull()
    expect(await answer('sungho', 0)).toBe(false)
    expect(store.news.quizSeen[n.quiz!.id]).toBe(4)
  })

  it('맞히면 그 분야 숙련도 (하루 2번까지), 스택 없는 분야는 호감도만', async () => {
    expect(quizStack.sql).toBe('sql')
    expect(quizStack.front).toBeNull()
    const sql0 = store.mastery.level.sql ?? 0
    const n = await liked('sungho')
    await answer('sungho', n.quiz!.answer)
    expect(store.mastery.level.sql ?? 0).toBeGreaterThan(sql0)
    // The day's cap.
    store.news.quizGain = { day: 4, n: balance.news.quizPerDay }
    const level = { ...store.mastery.level }
    const f = await liked('seojun')
    await answer('seojun', f.quiz!.answer)
    expect(store.mastery.level).toEqual(level)
  })

  it('예전 세이브 (문제 기록 칸 없음) 에서도 답할 수 있어요', async () => {
    const news = store.news as Partial<typeof store.news>
    delete news.quizSeen
    delete news.quizGain
    const n = await liked('sungho')
    expect(await answer('sungho', n.quiz!.answer)).toBe(true)
  })

  it('8-12 전에 받은 소식 (문제 없음) 은 예전처럼 바로 호감도 +3', async () => {
    const n = store.news.today.find((x) => x.from === 'sungho')!
    delete n.quiz
    const before = bondOf('sungho')
    const p = replyToNews('sungho', 'like')
    await wait(800)
    await p
    expect(bondOf('sungho')).toBe(before + balance.bond.newsLike)
    expect(pendingQuiz('sungho')).toBeNull()
  })
})
