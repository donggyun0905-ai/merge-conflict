import { describe, expect, it } from 'vitest'
import { dataPlatformMissions, rankTrack, trainingBefore } from '../data/campaign'
import { expertFor } from '../data/staff'
import { missionById } from '../missions'
import { DIR, RENAME, martLineageImpact as job } from '../missions/martLineageImpact'
import { EDU_DIR, MART, STG, dbtTraining } from '../missions/training/dbt'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready(def: typeof job, cwd: string) {
  const t = testWorkspace(freshDisk())
  await def.setup(t.ws.disk)
  await def.setupDb?.(t.ws.db)
  t.ws.cwd = cwd
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).trimEnd()
  }
  const stuck = (id: string) => def.steps.find((s) => s.id === id)!.stuck!(t.ws)
  return { ...t, run, stuck }
}

describe('dbt 교육 · 리니지 업무 (G-6d-2)', { timeout: 120_000 }, () => {
  it('자리: 교육이 업무 앞, 업무는 미들 순번 · 데이터 플랫폼 일, 가르치는 사람은 김하늘', () => {
    expect(missionById[dbtTraining.id]).toBe(dbtTraining)
    // With its questions put in (missions/deeper), so not the very same object.
    expect(missionById[job.id]).toMatchObject({ title: job.title, rank: job.rank })
    expect(trainingBefore[job.id]).toEqual(['edu-dbt-basics'])
    expect(rankTrack.mid).toContain(job.id)
    expect(dataPlatformMissions).toContain(job.id)
    expect(expertFor(dbtTraining.skill).id).toBe('haneul')
  })

  it('교육: 표 이름을 직접 쓰면 ref 를 쓰라고 알려 준다', async () => {
    const t = await ready(dbtTraining, EDU_DIR)
    await t.run('dbt debug')
    await t.run('dbt run')
    await t.run(
      `echo "select order_date, count(*) as orders from analytics.${STG} group by order_date" > models/marts/${MART}.sql`,
    )
    await t.run('dbt run')
    expect(await t.stuck('mart')).toContain('ref(')
    expect(await passedSteps(dbtTraining, t.ws)).toBe(2)
  })

  it('업무: 거리 안 쓰는 대시보드를 빠뜨리면 이유를 알려 주고, 마트 열 이름을 바꾸면 막는다', async () => {
    const t = await ready(job, DIR)
    const ls = await t.run('dbt ls -s source:app.trip_logs+ --resource-type exposure')
    expect(ls.split('\n')).toEqual(['exposure:dativus.station_ops_dashboard', 'exposure:dativus.walk_kpi_dashboard'])
    await t.run("echo 'walk_kpi_dashboard' > impact.md")
    expect(await t.stuck('impact')).toContain('station_ops_dashboard')

    // Before the model is fixed, the rename breaks stg_trips and skips both marts on it.
    await t.run(`psql -c "${RENAME}"`)
    const broken = await t.run('dbt build')
    expect(broken).toContain('Database Error in model stg_trips')
    expect(broken).toContain('SKIP relation analytics.fct_station_trips')

    // Renaming all the way down: the build is green, but the dashboard's column is gone.
    const stg = `${DIR}/models/staging/stg_trips.sql`
    await t.ws.disk.writeText(stg, (await t.ws.disk.readText(stg)).replace('dist_m,', 'distance_m,'))
    const fct = `${DIR}/models/marts/fct_daily_distance.sql`
    await t.ws.disk.writeText(
      fct,
      (await t.ws.disk.readText(fct)).replace('sum(dist_m) as total_dist_m', 'sum(distance_m) as total_distance_m'),
    )
    expect(await t.stuck('fix')).toContain('distance_m as dist_m')
    expect(await t.run('dbt build')).toContain('ERROR=0')
    expect(await t.stuck('build')).toContain('total_dist_m')
    expect(await passedSteps(job, t.ws)).toBe(1)
  })
})
