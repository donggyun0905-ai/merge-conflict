import { afterEach, describe } from 'vitest'
import { missionById } from '../missions'
import { DEALS, deal } from '../missions/black/deal'
import { PACKS } from '../missions/deeper'
import { playWalkthrough } from './walkthrough'

/** 리드 · CTO 문서 업무 with their questions: solvable by their own walkthrough in the other deals too (missions.test.ts plays the first). */
afterEach(() => {
  deal.now = 0
})

for (const id of Object.keys(PACKS))
  for (let n = 1; n < DEALS; n++)
    describe(`${id} · 판 ${n + 1}`, { timeout: 40_000 }, () => {
      playWalkthrough(missionById[id]!, () => {
        deal.now = n
      })
    })
