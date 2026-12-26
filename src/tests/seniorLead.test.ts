import { describe, expect, it } from 'vitest'
import { rankTrack } from '../data/campaign'
import { missionById } from '../missions'
import { effort } from '../missions/effort'
import { doraMetrics, expected, reportOk } from '../missions/doraMetrics'
import { VIEW, maskedView } from '../missions/maskedView'
import { expectedReport } from '../missions/rateLimiter'
import { choose, proposalOk } from '../missions/techDebt'
import { runSql } from '../sql/console'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

describe('시니어 · 리드 순번 업무', () => {
  it('시니어 아홉 개(Redis 락 · 리밸런스 · 등급 이력 · 정산 배치 포함), 리드는 관리 업무와 개발 업무를 번갈아', () => {
    expect(rankTrack.senior).toEqual([
      'engram-outbox',
      'review-seojun-pr',
      'gateway-rate-limit',
      'cd-staging-first',
      'alert-noise',
      'api-502-logsearch',
      'support-agent-graph',
      'analytics-masked-view',
      'dw-grade-history',
      'airflow-night-settlement',
      'spark-slow-join',
      'ceo-ops-dashboard',
      'k8s-cronjob-deploy',
      'spc-yield-rootcause',
      'cloud-log-lifecycle',
      'coupon-redis-lock',
      'payment-exactly-once',
      'rebalance-storm',
      'iceberg-rollback',
      'late-events-watermark',
      'schema-evolution',
      'cdc-replace-batch',
      'terraform-handmade-bucket',
      'airflow-holiday-branch',
      'senior-fan-out',
      'senior-reconcile',
      'senior-sessions',
      'senior-incremental',
      'senior-dead-letter',
      'senior-weekly-retention',
    ])
    expect(rankTrack.lead).toEqual([
      'lead-sprint-plan',
      'lead-build-live-sales',
      'lead-dora-metrics',
      'lead-build-daily-pipeline',
      'lead-one-on-one',
      'lead-build-star-dbt',
      'lead-hiring',
      'lead-build-ship-service',
      'lead-postmortem',
      'lead-build-ranking',
      'lead-okr',
      'lead-build-member-history',
      'lead-appraisal',
      'lead-build-quality-gate',
      'lead-onboarding-plan',
      'lead-build-coupon-once',
      'lead-tech-debt',
      'lead-build-slo-alert',
      'lead-realtime-dashboard',
      'lead-build-late-data',
    ])
  })
})

describe('시니어에서 리드로', () => {
  const size = (id: string) => effort(missionById[id]!)
  it('시니어의 마지막 여덟은 갈수록 커져서, 리드의 첫 업무가 갑자기 크지 않다', () => {
    const last = rankTrack.senior!.slice(-8).map(size)
    expect(last).toEqual([...last].sort((a, b) => a - b))
    const lead = rankTrack.lead!.slice(0, 4).map(size)
    expect(lead.reduce((a, b) => a + b) / lead.length / last.at(-1)!).toBeLessThan(1.1)
  })
})

describe('고객사별 요청 제한', () => {
  it('폭주한 고객사만 많이 막히고, 나머지는 거의 다 통과한다', () => {
    const r = Object.fromEntries(expectedReport().map((x) => [x.key, x]))
    // 120 in 30 s: the first 5 plus 2 a second get through, the rest wait.
    expect(r['kb-insure']).toEqual({ key: 'kb-insure', allowed: 64, blocked: 56 })
    expect(r['hana-card']!.blocked).toBe(0)
    expect(r['dativus-web']!.blocked).toBeLessThanOrEqual(2)
  })
})

describe('분석팀 마스킹 뷰', { timeout: 60_000 }, () => {
  async function setup() {
    const { ws } = testWorkspace(freshDisk())
    await maskedView.setupDb!(ws.db)
    return ws
  }

  it('이메일을 그대로 두거나 이름을 남기면 통과가 아니다', async () => {
    const ws = await setup()
    await runSql(ws, `CREATE VIEW ${VIEW} AS SELECT id, grade, joined_at, email FROM members;`)
    expect(await passedSteps(maskedView, ws)).toBe(1)
    await runSql(ws, `DROP VIEW ${VIEW};`)
    await runSql(
      ws,
      `CREATE VIEW ${VIEW} AS SELECT id, name, grade, joined_at, '***@' || split_part(email, '@', 2) AS email FROM members;`,
    )
    expect(await passedSteps(maskedView, ws)).toBe(1)
  })

  it('앞 글자 하나만 남기는 방식도 된다 (도메인은 남겨야)', async () => {
    const ws = await setup()
    await runSql(
      ws,
      `CREATE VIEW ${VIEW} AS SELECT id, grade, joined_at, left(email, 1) || '***@' || split_part(email, '@', 2) AS email FROM members;`,
    )
    expect(await passedSteps(maskedView, ws)).toBe(2)
    await runSql(ws, `DROP VIEW ${VIEW};`)
    await runSql(ws, `CREATE VIEW ${VIEW} AS SELECT id, grade, joined_at, '***' AS email FROM members;`)
    expect(await passedSteps(maskedView, ws)).toBe(1)
  })
})

describe('리드 보고서', () => {
  const report = (numbers: string, why = '변경 실패율이 가장 나빠요', next = '실패율 15% 아래로') =>
    `# 보고\n\n## 숫자\n${numbers}\n\n## 해석\n${why}\n\n## 다음 달 한 가지\n${next}\n`

  it('DORA: 숫자 네 개 · 실패율 해석 · 확인할 숫자가 있어야 한다', () => {
    const e = expected()
    // As dora.py prints them.
    const all = ['3.2', '49.0', '23.1', '3.3'].join('\n')
    expect(e.leadHours).toBe(49)
    expect(e.failureRate).toBeCloseTo(23.08, 1)
    expect(reportOk(report(all))).toBe(true)
    expect(reportOk(report(all, '배포가 잦아요'))).toBe(false)
    expect(reportOk(report(all, undefined, '테스트를 더 쓴다'))).toBe(false)
    expect(reportOk(report(all.split('\n').slice(0, 3).join('\n')))).toBe(false)
    expect(doraMetrics.steps).toHaveLength(3)
  })

  it('기술 부채: 효율 순으로 고른 것 · TD-2 를 미루는 이유 · 아끼는 시간', () => {
    expect(choose().picked).toEqual(['TD-1', 'TD-3', 'TD-4'])
    const doc = (picked: string, later: string, gain: string) =>
      `# 제안\n\n## 고른 것\n${picked}\n\n## 미루는 것\n${later}\n\n## 기대 효과\n${gain}\n`
    expect(proposalOk(doc('TD-1, TD-3, TD-4', 'TD-2 는 40일이라 손해', '월 70시간'))).toBe(true)
    expect(proposalOk(doc('TD-2', 'TD-1', '월 30시간'))).toBe(false)
    expect(proposalOk(doc('TD-1, TD-3, TD-4', '나중에', '월 70시간'))).toBe(false)
    expect(proposalOk(doc('TD-1, TD-3, TD-4', 'TD-2 는 나중에', '많이 아낌'))).toBe(false)
  })
})
