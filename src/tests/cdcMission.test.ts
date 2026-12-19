import { describe, expect, it } from 'vitest'
import { dataPlatformMissions, rankTrack, trainingBefore } from '../data/campaign'
import { missionById } from '../missions'
import { CONFIG, CONNECTOR, DIR, cdcReplaceBatch as job } from '../missions/cdcReplaceBatch'
import { cdcTraining } from '../missions/training/cdc'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready(def: typeof job) {
  const t = testWorkspace(freshDisk())
  await def.setup(t.ws.disk)
  await def.setupDb?.(t.ws.db)
  t.ws.cwd = HOME
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).trimEnd()
  }
  return { ...t, run }
}

const C = 'http://connect:8083'
const J = "-H 'Content-Type: application/json'"
const create = (config: object) =>
  `curl -s -X POST ${C}/connectors ${J} -d '${JSON.stringify({ name: CONNECTOR, config })}'`

describe('CDC 교육 · 업무 (G-6c-2)', { timeout: 120_000 }, () => {
  it('자리: 교육이 업무 앞, 업무는 시니어 순번 · 데이터 플랫폼 일', () => {
    expect(missionById[cdcTraining.id]).toBe(cdcTraining)
    expect(missionById[job.id]).toBe(job)
    expect(trainingBefore[job.id]).toEqual(['edu-cdc-basics'])
    expect(rankTrack.senior).toContain(job.id)
    expect(dataPlatformMissions).toContain(job.id)
  })

  it('email 을 내보내면 멈추고 이유를 알려 준다, 다시 만들면 통과', async () => {
    const t = await ready(job)
    await t.run(`cat ${DIR}/README.md`)
    await t.run('psql -c "ALTER TABLE members REPLICA IDENTITY FULL"')
    expect(await passedSteps(job, t.ws)).toBe(2)
    const leaky: Record<string, string> = { ...CONFIG }
    delete leaky['column.exclude.list']
    await t.run(create(leaky))
    expect(await passedSteps(job, t.ws)).toBe(2)
    expect(await job.steps[2]!.stuck!(t.ws)).toContain('column.exclude.list')
    await t.run(`curl -s -X DELETE ${C}/connectors/${CONNECTOR}`)
    await t.run('kafka-topics --bootstrap-server localhost:9092 --delete --topic dtv.public.members')
    await t.run(create(CONFIG))
    expect(await passedSteps(job, t.ws)).toBe(3)
    await t.run(`psql -c "UPDATE members SET grade = 'VIP' WHERE id = 7"`)
    expect(await passedSteps(job, t.ws)).toBe(4)
    expect(await t.run('crontab -l')).toContain('members-dump/dump.sh')
    await t.run('crontab -l | grep -v members-dump | crontab -')
    expect(await passedSteps(job, t.ws)).toBe(5)
  })

  it('REPLICA IDENTITY 를 안 바꾸면 u 의 before 가 null 이라고 알려 준다', async () => {
    const t = await ready(job)
    await t.run(create(CONFIG))
    await t.run(`psql -c "UPDATE members SET grade = 'VIP' WHERE id = 7"`)
    expect(await job.steps[3]!.stuck!(t.ws)).toContain('REPLICA IDENTITY FULL')
  })
})
