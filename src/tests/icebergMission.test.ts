import { describe, expect, it } from 'vitest'
import { dataPlatformMissions, rankTrack, trainingBefore } from '../data/campaign'
import { expertFor } from '../data/staff'
import { missionById } from '../missions'
import { TABLE, TRINO, bad, snaps, icebergRollback as job } from '../missions/icebergRollback'
import { EDU_SNAP, EDU_TABLE, icebergTraining } from '../missions/training/iceberg'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready(def: typeof job) {
  const t = testWorkspace(freshDisk())
  await def.setup(t.ws.disk)
  t.ws.cwd = HOME
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).trimEnd()
  }
  const q = (sql: string) => run(`${TRINO} --execute ${sql.includes("'") ? `"${sql}"` : `'${sql}'`}`)
  const stuck = (id: string) => def.steps.find((s) => s.id === id)!.stuck!(t.ws)
  return { ...t, run, q, stuck }
}

describe('Iceberg 교육 · 되돌리기 업무 (G-6e-2)', { timeout: 120_000 }, () => {
  it('자리: 교육이 업무 앞, 업무는 시니어 순번 · 데이터 플랫폼 일, 가르치는 사람은 김하늘', () => {
    expect(missionById[icebergTraining.id]).toBe(icebergTraining)
    expect(missionById[job.id]).toBe(job)
    expect(trainingBefore[job.id]).toEqual(['edu-iceberg-basics'])
    expect(rankTrack.senior).toContain(job.id)
    expect(dataPlatformMissions).toContain(job.id)
    expect(expertFor(icebergTraining.skill).id).toBe('haneul')
  })

  it('스냅샷 id 는 정해져 있어서 풀이 · 힌트와 맞는다', async () => {
    const t = await ready(job)
    const ids = (await t.q(`SELECT snapshot_id FROM "${TABLE}$snapshots" ORDER BY committed_at`)).replace(/"/g, '')
    expect(ids.split('\n')).toEqual(snaps())
    const tr = await ready(icebergTraining)
    expect(
      (await tr.run(`${TRINO} --execute 'SELECT snapshot_id FROM "${EDU_TABLE}$snapshots" ORDER BY committed_at'`))
        .replace(/"/g, '')
        .split('\n'),
    ).toEqual(EDU_SNAP.slice(0, 2))
  })

  it('되돌리기만 하면 3/6 이 빠졌다고, DELETE 로 맞추면 되돌리라고 알려 준다', async () => {
    const t = await ready(job)
    await t.q(`SELECT * FROM "${TABLE}$snapshots"`)
    await t.q(`SELECT count(*) FROM ${TABLE} FOR VERSION AS OF ${snaps()[1]}`)
    await t.run(`echo ${snaps()[1]} > ~/oncall/iceberg/cause.txt`)
    expect(await t.stuck('cause')).toContain('정상 커밋')
    await t.run(`echo ${bad()} > ~/oncall/iceberg/cause.txt`)

    // DELETE: the numbers are right but the bad commit is still in the line.
    await t.q("DELETE FROM store_sales WHERE load_id = 'L0305-retry'")
    expect(await t.stuck('fix')).toContain('rollback_to_snapshot')
    expect(await passedSteps(job, t.ws)).toBe(3)

    // Rollback only: the 03-06 rows are gone with it.
    await t.q(`CALL iceberg.system.rollback_to_snapshot('lake', '${TABLE}', ${snaps()[1]})`)
    expect(await t.stuck('fix')).toContain('3/6')
    await t.q(
      `INSERT INTO ${TABLE} SELECT * FROM ${TABLE} FOR VERSION AS OF ${snaps()[3]} WHERE dt = DATE '2026-03-06'`,
    )
    expect(await passedSteps(job, t.ws)).toBe(4)
  })
})
