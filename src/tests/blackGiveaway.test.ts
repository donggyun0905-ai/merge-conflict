import { afterEach, describe, expect, it } from 'vitest'
import { blackSpecs } from '../missions/black'
import { deal, inPlay } from '../missions/black/deal'
import { bossSpecs } from '../missions/boss'
import { difficulty, worded } from '../missions/difficulty'

/**
 * On 기본 a player works the answers out. All the step labels show from the start, so a later one that names an
 * earlier answer (or the 실장 saying it out loud) gives it away. Words a job cannot help using are listed here.
 */
const KNOWN = [
  // One of the few words the label itself offers, or a name the whole story is about.
  'black-since-when 2',
  'black-vendor-review 4',
  'black-bus-factor 1',
  'black-bus-factor 4',
  'black-error-budget 2',
  'black-data-contract 3',
  'black-cut-servers 4',
  'black-first-week 1',
  'black-where-from 4',
  'black-promised-date 3',
  'black-kafka-nodoc 1',
  // The files being asked about are known by name; where they are is the question.
  'black-image-secret 6',
  'black-image-diet 1',
  'black-which-config 2',
  // The number in the title is the 실장's round one, or an example day that a deal happens to share.
  'black-alert-diet 1',
  'black-promised-date 4',
  'black-three-crons 1',
]

afterEach(() => {
  deal.now = 0
})

describe('하드 업무의 답', () => {
  it('뒤 단계의 이름이나 실장의 말이 앞 단계의 답을 알려 주지 않는다', () => {
    expect(difficulty.now).toBe('normal')
    const told = new Set<string>()
    for (const now of [0, 1, 2, 3]) {
      deal.now = now
      for (const s of [...blackSpecs, ...bossSpecs].map(inPlay)) {
        // The first two ranks are led by the hand.
        if (s.rank === 'intern' || s.rank === 'junior') continue
        const seen = [s.title, s.summary, s.order, s.advice, ...(s.names ?? []), ...s.steps.map((x) => x.label)]
          .map((t) => worded(t))
          .join('\n')
        for (const [i, step] of s.steps.entries())
          for (const c of step.check) {
            const answers = 'answer' in c ? [c.answer].flat() : 'lines' in c ? c.lines.equals : []
            for (const a of answers.map(String)) {
              // Short numbers turn up by chance.
              if (/^\d{1,2}$/.test(a)) continue
              const word = new RegExp(`(^|[^\\w.])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\w.]|$)`)
              const at = `${s.id} ${i + 1}`
              if (word.test(seen) && !KNOWN.includes(at)) told.add(`${at}: ${a}`)
            }
          }
      }
    }
    expect([...told]).toEqual([])
  })
})
