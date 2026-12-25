import { afterEach, expect, it } from 'vitest'
import { missions } from '../missions'
import { deal } from '../missions/black/deal'

afterEach(() => void (deal.now = 0))

/** Numbers (with the letter after them: `2월`, `30%`) and code words. */
const words = (s: string) => new Set(s.match(/\d[\d.,:]*[\p{L}%]?|[A-Za-z][\w-]+/gu) ?? [])

it('판마다 값이 바뀌는 업무는 제목 · 설명도 그 판의 값을 말해요', () => {
  const wrong: string[] = []
  for (const { id } of missions) {
    const byDeal = [0, 1, 2, 3].map((n) => {
      deal.now = n
      const { steps, names, title, summary } = missions.find((m) => m.id === id)!
      const shown = steps.map((s) => [s.label, s.hint, s.gui])
      return { told: words(`${title}\n${summary}`), asked: words(JSON.stringify([shown, names])) }
    })
    byDeal.forEach(({ told, asked }, n) => {
      for (const word of told)
        if (!asked.has(word) && byDeal.some((d) => d.asked.has(word))) wrong.push(`${id} 판 ${n}: ${word}`)
    })
  }
  expect(wrong).toEqual([])
})
