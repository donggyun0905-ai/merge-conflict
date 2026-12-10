import { describe, expect, it } from 'vitest'
import { trainingBefore } from '../data/campaign'
import { missionById } from '../missions'
import { readCsv } from '../missions/dataQuality'
import {
  HOT_USER,
  LATEST,
  duckWindowTraining as def,
  eventRows,
  latestEvents,
  userCounts,
} from '../missions/training/duckWindow'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await def.setup(t.ws.disk)
  return t
}

const said = (t: { output: string[] }, from: number) => t.output.slice(from).join('')

describe('2차 T2-6: DuckDB 윈도 함수 교육', { timeout: 60_000 }, () => {
  it('배치 쏠림 (batch-skew-salting) 앞에 온다', () => {
    expect(trainingBefore['batch-skew-salting']).toEqual([def.id])
    expect(missionById[def.id]).toBe(def)
  })

  it('연습 데이터: 한 사람에게 몰림, 최근 시각이 겹치지 않음, 큰 event_id 가 늘 최근은 아님', () => {
    const rows = eventRows()
    expect(rows.length).toBe(64)
    expect(new Set(rows.map((r) => r.event_id)).size).toBe(64)
    expect(userCounts().get(HOT_USER)).toBe(40)
    const latest = latestEvents()
    let byId = 0
    for (const [u, id] of latest) {
      const mine = rows.filter((r) => r.user_id === u)
      const maxTs = mine
        .map((r) => r.ts)
        .sort()
        .at(-1)!
      expect(mine.filter((r) => r.ts === maxTs).length, `user ${u}`).toBe(1)
      if (Math.max(...mine.map((r) => r.event_id)) === id) byId++
    }
    expect(byId).toBeLessThan(latest.size)
  })

  it('풀이대로 하면 단계마다 하나씩 통과한다', async () => {
    const t = await ready()
    expect(await passedSteps(def, t.ws)).toBe(0)
    for (const [i, s] of def.solution.entries()) {
      for (const c of s.commands ?? []) await t.shell.run(c)
      expect(await passedSteps(def, t.ws), s.title).toBe(i + 1)
    }
    const from = t.output.length
    await t.shell.run('cat ~/edu-window/counts.csv')
    expect(said(t, from).trim().split(/\r?\n/)[1]).toBe(`${HOT_USER},40`)
  })

  it('분석 SQL 앱 (노트북) 에서 친 SQL 로도 통과, QUALIFY 도 된다', async () => {
    const t = await ready()
    await t.shell.run('cd ~/edu-window')
    const cell = async (sql: string) => {
      await t.shell.run(`duckdb -c "${sql}"`)
      t.ws.commandLog!.pop()
      t.ws.onCommand!(sql, 'duck')
    }
    await cell("COPY (SELECT user_id, count(*) AS n FROM 'events.csv' GROUP BY ALL ORDER BY n DESC) TO 'counts.csv'")
    await cell(
      "SELECT user_id, count(*) AS n, count(*) / sum(count(*)) OVER () AS share FROM 'events.csv' GROUP BY ALL",
    )
    expect(await passedSteps(def, t.ws)).toBe(2)
    await cell(
      "COPY (SELECT user_id, event_id FROM 'events.csv' QUALIFY row_number() OVER (PARTITION BY user_id ORDER BY ts DESC) = 1) TO 'latest.csv'",
    )
    expect(await passedSteps(def, t.ws)).toBe(3)
  })

  it('막히면 이유를 알려 준다: rn = 1 빠짐, ORDER BY 방향', async () => {
    const t = await ready()
    for (const s of def.solution.slice(0, 2)) for (const c of s.commands!) await t.shell.run(c)
    await t.shell.run(
      `duckdb -c "COPY (SELECT user_id, event_id, row_number() OVER (PARTITION BY user_id ORDER BY ts DESC) AS rn FROM 'events.csv') TO 'latest.csv'"`,
    )
    expect(await def.steps[2]!.stuck!(t.ws)).toContain('rn = 1')
    await t.shell.run(
      `duckdb -c "COPY (SELECT user_id, event_id FROM 'events.csv' QUALIFY row_number() OVER (PARTITION BY user_id ORDER BY ts) = 1) TO 'latest.csv'"`,
    )
    expect(await passedSteps(def, t.ws)).toBe(2)
    expect(await def.steps[2]!.stuck!(t.ws)).toContain('ORDER BY ts DESC')
  })

  it('다시 받으면 처음부터 (결과 파일이 지워진다)', async () => {
    const t = await ready()
    for (const s of def.solution) for (const c of s.commands!) await t.shell.run(c)
    expect(readCsv((await t.ws.disk.readText(LATEST))!).length).toBe(7)
    await def.prepareWork!(t.ws.disk)
    expect(await t.ws.disk.exists(LATEST)).toBe(false)
    expect(await passedSteps(def, t.ws)).toBe(0)
  })
})
