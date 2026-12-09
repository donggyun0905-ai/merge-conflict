import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { balance } from '../config/balance'
import { voiceOf } from '../data/voices'
import { newsSender } from '../data/news'
import type { NewsItem } from '../data/news'
import { summaryPrompt } from '../cloud/news'
import { bondOf } from '../game/bond'
import { questionsFor } from '../game/colleagues'
import { emit } from '../game/events'
import {
  answerNewsQuiz,
  deliverNews,
  newsFeed,
  newsNoteBody,
  openNewsLink,
  pendingNews,
  pendingQuiz,
  replyToNews,
} from '../game/news'
import { installRules } from '../game/rules'
import { initialProgress, store } from '../game/store'
import { setRandom } from '../game/visits'
import { parseMarkdown } from '../notes/markdown'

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

describe('아침 소식', () => {
  it('그 분야 동료가 메신저로, 하루 몇 개만, 같은 사람 둘은 안 보낸다', () => {
    newsFeed.items = [item('a', 'sql'), item('b', 'sql'), item('c', 'security'), item('d', 'git')]
    store.career.day = 5
    emit('day.started', { day: 5 })
    expect(store.news.today.map((n) => [n.item.id, n.from])).toEqual([
      ['a', 'sungho'],
      ['c', 'bora'],
    ])
    expect(store.news.today).toHaveLength(balance.news.perDay)
    const msg = store.messages.filter((m) => m.from === 'sungho' && !m.system).at(-1)!
    expect(msg.text).toContain('「Title a」 (Hacker News)')
    expect(msg.text).toContain('Tech a: 요약 a')
    // The same day again changes nothing; the next day tells what was not told yet.
    deliverNews(5)
    expect(store.news.today).toHaveLength(2)
    store.career.day = 6
    deliverNews(6)
    expect(store.news.today.map((n) => n.item.id)).toEqual(['b', 'd'])
  })

  it('이모지는 빼고 전한다', () => {
    newsFeed.items = [item('e', 'front', { title: 'browser() — A React API 🎉', summary: '소개 ✨' })]
    store.career.day = 4
    deliverNews(4)
    expect(store.news.today[0]!.item).toMatchObject({ title: 'browser() — A React API', summary: '소개' })
  })

  it('서버 소식이 없으면 준비해 둔 묶음, 첫날은 조용히', () => {
    deliverNews(1)
    expect(store.news.today).toEqual([])
    store.career.day = 3
    deliverNews(3)
    expect(store.news.today.length).toBe(balance.news.perDay)
    expect(store.news.today.every((n) => n.item.id.startsWith('fallback-'))).toBe(true)
    for (const n of store.news.today) expect(newsSender[n.item.topic]).toBe(n.from)
  })

  it('답장 전에는 그 방의 다른 질문 대신 소식 답장이 뜬다', () => {
    newsFeed.items = [item('a', 'sql')]
    store.career.day = 4
    deliverNews(4)
    expect(pendingNews('sungho')?.item.id).toBe('a')
    expect(questionsFor('sungho')).toEqual([])
    expect(pendingNews('bora')).toBeNull()
  })
})

describe('답장', () => {
  beforeEach(() => {
    newsFeed.items = [item('a', 'sql', { summary: '' })]
    store.career.day = 4
    deliverNews(4)
  })

  it('관심 있어요 → 문제 하나 (8-12) → 맞히면 호감도가 오르고 개발 노트에 저장', async () => {
    const before = bondOf('sungho')
    const p = replyToNews('sungho', 'like')
    await wait(800)
    expect(await p).toBe(true)
    // The question comes first: nothing yet.
    expect(bondOf('sungho')).toBe(before)
    const n = pendingQuiz('sungho')!
    expect(n.quiz!.choices).toHaveLength(3)
    expect(questionsFor('sungho')).toEqual([])
    const a = answerNewsQuiz('sungho', n.quiz!.answer)
    await wait(800)
    expect(await a).toBe(true)
    expect(bondOf('sungho')).toBe(before + balance.bond.newsRight)
    const saved = store.notes.items[0]!
    expect(saved.title).toBe('소식: Tech a')
    expect(saved.body).toContain('[Hacker News](https://example.com/a)')
    expect(saved.body).toContain('#기술소식')
    expect(parseMarkdown(saved.body).some((b) => b.t === 'ul')).toBe(true)
    expect(pendingNews('sungho')).toBeNull()
    expect(await replyToNews('sungho', 'like')).toBe(false)
  })

  it('나중에: 호감도도 노트도 그대로', async () => {
    const before = bondOf('sungho')
    const p = replyToNews('sungho', 'later')
    await wait(800)
    await p
    expect(bondOf('sungho')).toBe(before)
    expect(store.notes.items).toEqual([])
    expect(store.messages.filter((m) => m.from === 'sungho' && !m.system).at(-1)!.text).toBe(voiceOf('sungho').later)
  })

  it('링크 열기: 새 탭으로, 처음 한 번만 조금 오르고, 답장은 그대로 기다린다', () => {
    const opened: string[] = []
    const before = bondOf('sungho')
    openNewsLink('sungho', (u) => opened.push(u))
    openNewsLink('sungho', (u) => opened.push(u))
    expect(opened).toEqual(['https://example.com/a', 'https://example.com/a'])
    expect(bondOf('sungho')).toBe(before + balance.bond.newsOpen)
    expect(pendingNews('sungho')?.opened).toBe(true)
  })

  it('노트 본문은 원문 없이 제목 · 링크 · 한 줄만', () => {
    const body = newsNoteBody(store.news.today[0]!)
    expect(body.split('\n')[0]).toBe('Title a') // no summary: the title stands in
    expect(body).toContain('알려 준 사람: 윤성호 책임')
  })

  it('다음 날이 되면 어제 소식에는 더 답할 수 없다', () => {
    store.career.day = 5
    expect(pendingNews('sungho')).toBeNull()
  })
})

describe('요약 프롬프트', () => {
  it('개수를 억지로 채우거나 분야를 억지로 나누지 않게 한다', () => {
    const { system } = summaryPrompt([])
    expect(system).not.toContain('겹치지 않게')
    expect(system).toContain('억지로 고르지 않는다')
    expect(system).toContain('같은 분야가 여러 개여도 된다')
    expect(system).toContain('stream(Kafka · 스트리밍 · 캐시)')
  })
})
