import { describe, expect, it } from 'vitest'
import { trainingBefore } from '../data/campaign'
import { EDU_COUNTER, runningCounters } from '../kafka/eduCounter'
import { withKafka } from '../kafka/engine'
import { missionById } from '../missions'
import { DESCRIBE, kafkaOffsetsTraining as def } from '../missions/training/kafkaOffsets'
import { services } from '../terminal/serverView'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

async function ready() {
  const t = testWorkspace(freshDisk())
  await def.setup(t.ws.disk)
  return t
}

const said = (t: { output: string[] }, from: number) => t.output.slice(from).join('')
const members = (t: Awaited<ReturnType<typeof ready>>) =>
  withKafka(t.ws.disk, (k) => k.groupView(EDU_COUNTER).members.map((m) => m.assigned.length))

describe('2차 T2-6: Kafka 그룹 나눠 읽기와 오프셋 되감기 교육', { timeout: 60_000 }, () => {
  it('리밸런스 폭풍 (rebalance-storm) 앞에 온다', () => {
    expect(trainingBefore['rebalance-storm']).toEqual([def.id])
    expect(missionById[def.id]).toBe(def)
  })

  it('처음엔 컨슈머 1대가 파티션 4개, 2번을 켜면 2개씩', async () => {
    const t = await ready()
    expect(await members(t)).toEqual([4])
    let from = t.output.length
    await t.shell.run(DESCRIBE)
    expect(said(t, from)).toContain(`${EDU_COUNTER}-1`)
    await t.shell.run(`systemctl start ${EDU_COUNTER}@2`)
    expect(await members(t)).toEqual([2, 2])
    from = t.output.length
    await t.shell.run(`systemctl status ${EDU_COUNTER}@2`)
    expect(said(t, from)).toContain('active (running)')
    await t.shell.run(`systemctl stop ${EDU_COUNTER}@1 ${EDU_COUNTER}@2`)
    expect(await runningCounters(t.ws.disk)).toEqual([])
  })

  it('풀이대로 하면 단계마다 하나씩 통과하고 LAG 이 12 가 된다', async () => {
    const t = await ready()
    expect(await passedSteps(def, t.ws)).toBe(0)
    for (const [i, s] of def.solution.entries()) {
      for (const c of s.commands ?? []) await t.shell.run(c)
      expect(await passedSteps(def, t.ws), s.title).toBe(i + 1)
    }
    expect(await withKafka(t.ws.disk, (k) => k.groupView(EDU_COUNTER).lag)).toBe(12)
  })

  it('돌고 있는데 되감으면 거부되고 이유를 알려 준다, dry-run 만 해도 알려 준다', async () => {
    const t = await ready()
    for (const s of def.solution.slice(0, 2)) for (const c of s.commands!) await t.shell.run(c)
    const reset =
      'kafka-consumer-groups.sh --bootstrap-server localhost:9092 --group edu-counter --reset-offsets --topic edu-orders --to-earliest'
    const from = t.output.length
    await t.shell.run(`${reset} --execute`)
    expect(said(t, from)).toContain('inactive')
    expect(await def.steps[2]!.stuck!(t.ws)).toContain('systemctl stop')
    await t.shell.run(`systemctl stop 'edu-counter@*'`)
    await t.shell.run(`${reset} --dry-run`)
    expect(await def.steps[2]!.stuck!(t.ws)).toContain('--execute')
    expect(await passedSteps(def, t.ws)).toBe(2)
  })

  it('Kafka UI · 서버 관리 앱으로도: 그룹 페이지 기록, 서비스 목록의 시작 · 중지 버튼', async () => {
    const t = await ready()
    // The Kafka UI group page logs this line when opened.
    t.ws.onCommand!(
      `kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group ${EDU_COUNTER}`,
      'kafka',
    )
    expect(await passedSteps(def, t.ws)).toBe(1)
    const units = await services(t.ws)
    expect(units.find((u) => u.unit === `${EDU_COUNTER}@2`)?.status).toBe('inactive')
    // The server app's 시작 button runs `systemctl restart <unit>`.
    await t.shell.run(`systemctl restart ${EDU_COUNTER}@2`)
    expect(await passedSteps(def, t.ws)).toBe(2)
    await t.shell.run(`systemctl stop ${EDU_COUNTER}@1`)
    await t.shell.run(`systemctl stop ${EDU_COUNTER}@2`)
    // The Kafka UI's reset form applies the plan through the engine, like --execute.
    await withKafka(t.ws.disk, (k) => {
      const plan = k.planReset(EDU_COUNTER, [{ topic: 'edu-orders' }], { to: 'earliest' })
      k.applyReset(EDU_COUNTER, plan)
    })
    expect(await passedSteps(def, t.ws)).toBe(3)
  })

  it('번호 없는 이름은 없는 유닛, 다시 받으면 처음부터', async () => {
    const t = await ready()
    const from = t.output.length
    await t.shell.run(`systemctl start ${EDU_COUNTER}`)
    expect(said(t, from)).toContain(`${EDU_COUNTER}@1`)
    for (const s of def.solution) for (const c of s.commands!) await t.shell.run(c)
    await def.prepareWork!(t.ws.disk)
    expect(await members(t)).toEqual([4])
    expect(await withKafka(t.ws.disk, (k) => k.groupView(EDU_COUNTER).lag)).toBe(0)
    expect(await def.steps[2]!.check(t.ws)).toBe(false)
  })
})
