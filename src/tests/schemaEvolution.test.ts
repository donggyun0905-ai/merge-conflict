import { describe, expect, it } from 'vitest'
import { dataPlatformMissions, rankTrack } from '../data/campaign'
import { missionById } from '../missions'
import { AVSC, DIR, SR, SUBJECT, V2, V2_ASKED, schemaEvolution as job } from '../missions/schemaEvolution'
import { readRegistry } from '../registry/engine'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await job.setup(t.ws.disk)
  t.ws.cwd = DIR
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).trimEnd()
  }
  return { ...t, run }
}

const H = "-H 'Content-Type: application/vnd.schemaregistry.v1+json'"
const body = (s: object) => `'${JSON.stringify({ schema: JSON.stringify(s) })}'`

describe('업무 schema-evolution (G-11d-2)', { timeout: 120_000 }, () => {
  it('시니어 순번 · 데이터 플랫폼 일', () => {
    expect(missionById[job.id]).toBe(job)
    expect(rankTrack.senior).toContain(job.id)
    expect(dataPlatformMissions).toContain(job.id)
  })

  it('FULL 에서 기본값 없는 필드는 409, 기본값을 두면 등록, 보내고 옛 그룹으로 끝까지', async () => {
    const t = await ready()
    expect(await t.run(`curl -s ${SR}/subjects/${SUBJECT}/versions/latest | jq -r .version`)).toBe('1')
    expect(await passedSteps(job, t.ws)).toBe(1)
    await t.run(`curl -s -X PUT ${SR}/config/${SUBJECT} ${H} -d '{"compatibility": "FULL"}'`)
    expect(await passedSteps(job, t.ws)).toBe(2)

    // As the app team asked: refused.
    await t.ws.disk.writeText(AVSC, JSON.stringify(V2_ASKED, null, 2))
    const refused = await t.run(`curl -s -X POST ${SR}/subjects/${SUBJECT}/versions ${H} -d ${body(V2_ASKED)}`)
    expect(refused).toContain('READER_FIELD_MISSING_DEFAULT_VALUE')
    expect(refused).toContain("compatibility: 'FULL'")
    expect(await job.steps[2]!.stuck!(t.ws)).toContain('"default"')

    await t.ws.disk.writeText(AVSC, JSON.stringify(V2, null, 2))
    expect(
      await t.run(
        `curl -s -X POST '${SR}/compatibility/subjects/${SUBJECT}/versions/latest?verbose=true' ${H} -d "$(jq -c '{schema: tojson}' app_event.avsc)"`,
      ),
    ).toContain('"is_compatible":true')
    await t.run(
      `curl -s -X POST ${SR}/subjects/${SUBJECT}/versions ${H} -d "$(jq -c '{schema: tojson}' app_event.avsc)"`,
    )
    expect((await readRegistry(t.ws.disk)).subjects[SUBJECT]!.versions).toHaveLength(2)
    expect(await passedSteps(job, t.ws)).toBe(3)

    expect(await t.run('bash send_sample.sh')).toBe('')
    expect(await passedSteps(job, t.ws)).toBe(4)
    const read = await t.run('bash read_as_app_stats.sh')
    expect(read).toContain('"device":{"string":"ios"}')
    expect(read.split('\n').filter((l) => l.startsWith('{"user_id"'))).toHaveLength(31)
    expect(await passedSteps(job, t.ws)).toBe(5)
  })

  it('호환성을 NONE 으로 끄고 등록하면 멈추고 이유를 알려 준다', async () => {
    const t = await ready()
    await t.run(`curl -s ${SR}/subjects/${SUBJECT}/versions/latest`)
    await t.run(`curl -s -X PUT ${SR}/config/${SUBJECT} ${H} -d '{"compatibility": "NONE"}'`)
    await t.run(`curl -s -X POST ${SR}/subjects/${SUBJECT}/versions ${H} -d ${body(V2)}`)
    expect(await passedSteps(job, t.ws)).toBe(1)
    expect(await job.steps[2]!.stuck!(t.ws)).toContain('FULL')
  })
})
