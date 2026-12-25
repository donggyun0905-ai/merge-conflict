import { afterEach, describe, expect, it } from 'vitest'
import { missionById } from '../missions'
import { DEALS, deal } from '../missions/black/deal'
import { playWalkthrough } from './walkthrough'

/**
 * 일반 업무도 판마다 숫자가 달라요: every 미들 · 시니어 job whose answer could be remembered from the last game
 * must be solvable by its own walkthrough in the other deals too (the first deal is played by the usual tests).
 */
const FILES = {
  mid: [
    'daily-stats-batch-crash',
    'file-gate-script',
    'slow-endpoint-report',
    'orphan-reports-join',
    'walk-weekly-ranking',
    'member-schema-migration',
    'batch-skew-salting',
    'mart-backfill-idempotent',
    'hive-partition-scan',
    'csv-to-parquet',
  ],
  senior: [
    'gateway-rate-limit',
    'api-502-logsearch',
    'dw-grade-history',
    'airflow-night-settlement',
    'spc-yield-rootcause',
    'cloud-log-lifecycle',
    'coupon-redis-lock',
    'payment-exactly-once',
    'iceberg-rollback',
    'late-events-watermark',
  ],
}

afterEach(() => {
  deal.now = 0
})

for (const [rank, ids] of Object.entries(FILES))
  for (const id of ids)
    for (let n = 1; n < DEALS; n++)
      // The first one that runs Python also loads it.
      describe(`${rank} ${id} · 판 ${n + 1}`, { timeout: 20_000 }, () => {
        // The jobs read the deal in play, so it is set before each part of the walkthrough.
        playWalkthrough(missionById[id]!, () => {
          deal.now = n
        })
      })

it('글에 나오는 숫자도 그 판의 것이다', () => {
  const said = (id: string) => {
    const m = missionById[id]!
    return JSON.stringify([m.title, m.steps.map((s) => [s.label, s.hint]), m.solution, m.story])
  }
  const told = ['daily-stats-batch-crash', 'csv-to-parquet', 'airflow-night-settlement']
  for (const id of [...FILES.mid, ...FILES.senior].filter((x) => !told.includes(x))) {
    const all = Array.from({ length: DEALS }, (_, n) => {
      deal.now = n
      return said(id)
    })
    expect(new Set(all).size, id).toBe(DEALS)
  }
})
