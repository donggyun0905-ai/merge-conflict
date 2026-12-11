import { describe, expect, it } from 'vitest'
import { dataPlatformMissions, rankTrack, trainingBefore } from '../data/campaign'
import { missionById } from '../missions'
import { readCsv } from '../missions/dataQuality'
import {
  CHANGED,
  DIM_V2,
  REPORT as GRADE_REPORT,
  changes,
  dimAfter,
  dimRows,
  dwGradeHistory as job,
  gradeRevenue,
} from '../missions/dwGradeHistory'
import { FACT, revenueByCategoryCity, dwStarTraining as edu } from '../missions/training/dwStar'
import type { MissionDef } from '../missions/types'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready(def: MissionDef) {
  const t = testWorkspace(freshDisk())
  await def.setup(t.ws.disk)
  return t
}

const Q = (sql: string) => `duckdb -c "${sql}"`

describe('빅데이터 3: 스타 스키마 교육', { timeout: 120_000 }, () => {
  it('SCD 업무 (dw-grade-history) 앞에 오고, 업무는 시니어 · 데이터 플랫폼 일이다', () => {
    expect(trainingBefore[job.id]).toEqual([edu.id])
    expect(missionById[edu.id]).toBe(edu)
    expect(rankTrack.senior).toContain(job.id)
    expect(dataPlatformMissions).toContain(job.id)
  })

  it('분류 · 도시 조합은 여러 개', () => {
    expect(revenueByCategoryCity().size).toBeGreaterThan(6)
  })

  it('사실 테이블에 설명 열이 섞이면 이유를 알려 준다', async () => {
    const t = await ready(edu)
    for (const c of edu.solution[0]!.commands!) await t.shell.run(c)
    expect(await passedSteps(edu, t.ws)).toBe(1)
    await t.shell.run(
      Q(
        "COPY (SELECT order_id, strftime(ordered_at, '%Y%m%d') AS date_key, customer_id, city, product_id, qty, price * qty AS amount FROM 'sales_raw.csv') TO 'fact_sales.csv'",
      ),
    )
    expect(await passedSteps(edu, t.ws)).toBe(1)
    expect(await edu.steps[1]!.stuck!(t.ws)).toContain('city')
    expect(readCsv(await t.ws.disk.readText(FACT)).length).toBe(60)
  })

  it('조인 없이 원본에서 바로 낸 보고서는 통과하지 않는다', async () => {
    const t = await ready(edu)
    for (const s of edu.solution.slice(0, 2)) for (const c of s.commands!) await t.shell.run(c)
    await t.shell.run(
      Q(
        "COPY (SELECT category, city, sum(price * qty) AS revenue FROM 'sales_raw.csv' GROUP BY ALL) TO 'by_category_city.csv'",
      ),
    )
    expect(await passedSteps(edu, t.ws)).toBe(2)
  })
})

describe('빅데이터 3: 회원 등급 이력 (SCD 2형) 업무', { timeout: 120_000 }, () => {
  it('데이터: 바뀐 회원 셋, 새 회원 하나, 그때 등급과 지금 등급의 매출이 다르다', () => {
    expect([...changes().keys()].sort()).toEqual([2, 3, 5])
    expect(dimAfter().length).toBe(dimRows().length + 4)
    const now = dimAfter().map((r) => ({ ...r, valid_from: '2000-01-01', valid_to: '9999-12-31' }))
    const current = gradeRevenue(now.filter((r) => r.is_current))
    expect(current).not.toEqual(gradeRevenue())
  })

  it('덮어쓴 차원 · 기간 없이 조인한 보고서는 통과하지 않고 이유를 알려 준다', async () => {
    const t = await ready(job)
    for (const c of job.solution[0]!.commands!) await t.shell.run(c)
    expect(await passedSteps(job, t.ws)).toBe(1)
    expect(readCsv(await t.ws.disk.readText(CHANGED)).length).toBe(3)
    // Overwrite (type 1): one row per member.
    await t.shell.run(
      Q(
        "COPY (SELECT member_id, grade, DATE '2025-01-01' AS valid_from, DATE '9999-12-31' AS valid_to, true AS is_current FROM 'members_0310.csv') TO 'dim_member_v2.csv'",
      ),
    )
    expect(await passedSteps(job, t.ws)).toBe(1)
    expect(await job.steps[1]!.stuck!(t.ws)).toContain('덮어쓰면')
    for (const c of job.solution[1]!.commands!) await t.shell.run(c)
    expect(await passedSteps(job, t.ws)).toBe(2)
    expect(readCsv(await t.ws.disk.readText(DIM_V2)).length).toBe(dimAfter().length)
    await t.shell.run(
      Q(
        "COPY (SELECT d.grade, sum(o.amount) AS revenue FROM 'orders.csv' o JOIN 'dim_member_v2.csv' d USING (member_id) GROUP BY d.grade) TO 'grade_revenue.csv'",
      ),
    )
    expect(await passedSteps(job, t.ws)).toBe(2)
    expect(await job.steps[2]!.stuck!(t.ws)).toContain('두 번')
    for (const c of job.solution[2]!.commands!) await t.shell.run(c)
    expect(await passedSteps(job, t.ws)).toBe(3)
    expect(readCsv(await t.ws.disk.readText(GRADE_REPORT)).length).toBe(gradeRevenue().size)
  })
})
