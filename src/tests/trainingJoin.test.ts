import { describe, expect, it } from 'vitest'
import { trainingBefore } from '../data/campaign'
import { missionById } from '../missions'
import {
  CROSS_ROWS,
  EDU_PEOPLE,
  EDU_TEAMS,
  NO_TEAM,
  PEOPLE,
  sqlJoinTraining as def,
} from '../missions/training/sqlJoin'
import { runSql } from '../sql/console'
import { MEMBER_COUNT, countRows } from '../sql/seed'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready() {
  const { ws } = testWorkspace(freshDisk())
  await def.setupDb!(ws.db)
  return ws
}
type Ws = Awaited<ReturnType<typeof ready>>

async function rows(ws: Ws, sql: string) {
  const { results, error } = await runSql(ws, sql)
  expect(error).toBeNull()
  return results.at(-1)!.rows as Record<string, unknown>[]
}
const sol = (i: number) => def.solution[i]!.sql![0]!

describe('2차 T2-4: SQL 3 교육 (JOIN · GROUP BY)', { timeout: 60_000 }, () => {
  it('탈퇴 회원 제보 정리 (orphan-reports-join) 앞에 온다', () => {
    expect(trainingBefore['orphan-reports-join']).toEqual([def.id, 'edu-prod-write'])
    expect(missionById[def.id]).toBe(def)
  })

  it('풀이대로 하면 모든 단계를 통과하고, 회사 표는 그대로다', async () => {
    const ws = await ready()
    expect(await passedSteps(def, ws)).toBe(0)
    for (const s of def.solution) for (const q of s.sql ?? []) expect((await runSql(ws, q)).error).toBeNull()
    expect(await passedSteps(def, ws)).toBe(def.steps.length)
    expect(await countRows(ws.db, 'members')).toBe(MEMBER_COUNT)
  })

  it('풀이의 결과가 설명과 맞는다', async () => {
    const ws = await ready()
    expect(await rows(ws, sol(0))).toHaveLength(PEOPLE.length - NO_TEAM.length)
    expect((await rows(ws, sol(1))).map((r) => r.name)).toEqual(NO_TEAM)
    expect((await rows(ws, sol(2))).map((r) => [r.name, Number(r.people)])).toEqual([
      ['백엔드', 3],
      ['데이터', 2],
      ['인프라', 1],
    ])
    expect((await rows(ws, sol(3))).map((r) => r.name)).toEqual(['백엔드', '데이터'])
  })

  it('ON 을 빼면 줄이 곱해졌다고 알려 준다 (카티션 곱)', async () => {
    const ws = await ready()
    expect(await def.steps[0]!.stuck!(ws)).toBeNull()
    expect(await rows(ws, `SELECT * FROM ${EDU_PEOPLE}, ${EDU_TEAMS};`)).toHaveLength(CROSS_ROWS)
    expect(await passedSteps(def, ws)).toBe(0)
    expect(await def.steps[0]!.stuck!(ws)).toContain('ON')
    await runSql(ws, `SELECT * FROM ${EDU_PEOPLE} p CROSS JOIN ${EDU_TEAMS} t;`)
    expect(await passedSteps(def, ws)).toBe(0)
  })

  it('그냥 JOIN 에 IS NULL 을 붙이면 LEFT JOIN 을 알려 준다', async () => {
    const ws = await ready()
    await runSql(ws, sol(0))
    const plain = `SELECT p.name FROM ${EDU_PEOPLE} p JOIN ${EDU_TEAMS} t ON t.id = p.team_id WHERE t.id IS NULL;`
    expect(await rows(ws, plain)).toHaveLength(0)
    expect(await passedSteps(def, ws)).toBe(1)
    expect(await def.steps[1]!.stuck!(ws)).toContain('LEFT JOIN')
  })

  it('집계를 WHERE 에 쓰면 HAVING 을 알려 준다', async () => {
    const ws = await ready()
    for (const i of [0, 1, 2]) await runSql(ws, sol(i))
    await runSql(
      ws,
      `SELECT t.name, count(*) FROM ${EDU_PEOPLE} p JOIN ${EDU_TEAMS} t ON t.id = p.team_id WHERE count(*) >= 2 GROUP BY t.name;`,
    )
    expect(await passedSteps(def, ws)).toBe(3)
    expect(await def.steps[3]!.stuck!(ws)).toContain('HAVING')
  })

  it('다시 받으면 연습 표가 처음 상태로 돌아온다', async () => {
    const ws = await ready()
    await runSql(ws, `DELETE FROM ${EDU_PEOPLE} WHERE team_id = 9;`)
    await def.setupDb!(ws.db)
    expect(await countRows(ws.db, EDU_PEOPLE)).toBe(PEOPLE.length)
  })
})
