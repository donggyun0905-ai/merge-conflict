import { describe, expect, it } from 'vitest'
import { CONFIG, KAFKA_PY, PARTITIONS, POISON, START, consumerLag } from '../missions/consumerLag'
import { engramOutbox } from '../missions/engramOutbox'
import { assign, lagHistory, messageAt, readCluster, recordLag } from '../game/kafkaView'
import { appsFor } from '../os/windows'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

describe('이벤트 콘솔 (Kafka 뷰어)', { timeout: 60_000 }, () => {
  it('시니어부터 바탕화면에 깔린다', () => {
    expect(appsFor('mid').map((a) => a.id)).not.toContain('kafka')
    expect(appsFor('senior').map((a) => a.id)).toContain('kafka')
    expect(appsFor('cto').map((a) => a.id)).toContain('kafka')
  })

  it('시뮬레이션 파일이 없으면 아무것도 보이지 않는다', async () => {
    const c = await readCluster(freshDisk())
    expect(c).toEqual({ broker: null, groups: [], logs: [] })
  })

  it('kafka.py 의 Python 코드는 예전 그대로다 (상수를 TS 로 옮겨도)', () => {
    expect(KAFKA_PY).toContain('INCOMING = 60  #')
    expect(KAFKA_PY).toContain("CHANNELS = ['app', 'web', 'kakao']")
    expect(KAFKA_PY).toContain("TEXTS = [\n    '2호선 지연 언제 풀려요?',\n")
    expect(KAFKA_PY).toContain("    '앱이 자꾸 꺼져요',\n]")
  })

  it('컨슈머 수에 따른 파티션 배정은 consume.py 와 같다', () => {
    expect(assign(1)).toEqual([[0, 1, 2, 3]])
    expect(assign(2)).toEqual([
      [0, 2],
      [1, 3],
    ])
    expect(assign(6).filter((p) => p.length === 0)).toHaveLength(2)
    expect(assign(0)).toEqual([])
  })

  it('아침 상태: 파티션 2 가 밀려 있고, 컨슈머 하나로는 못 따라간다', async () => {
    const disk = freshDisk()
    await consumerLag.setup(disk)
    const g = (await readCluster(disk)).groups[0]!
    expect(g.partitions.map((p) => p.lag)).toEqual(START.end.map((e, p) => e - START.committed[p]!))
    expect(g.partitions.every((p) => p.consumer === 0)).toBe(true)
    expect(g.consumers).toBe(1)
    expect(g.capacity).toBeLessThan(g.incoming)
    expect(g.dlq).toEqual([])
  })

  it('Python 이 실제로 돌린 결과를 그대로 읽는다: 고치고 늘리고 따라잡기', async () => {
    const disk = freshDisk()
    await consumerLag.setup(disk)
    const fix = consumerLag.solution.find((s) => s.edit?.file.endsWith('consume.py'))!.edit!
    await disk.writeText(fix.file, (await disk.readText(fix.file)).replace(fix.find, fix.replace))
    await disk.writeText(CONFIG, `{\n  "consumers": ${PARTITIONS}\n}\n`)
    const { shell } = testWorkspace(disk)
    await shell.run('cd ~/engram-classifier')
    for (let i = 0; i < 3; i++) await shell.run('python3 consume.py')

    const g = (await readCluster(disk)).groups[0]!
    expect(g.totalLag).toBe(0)
    expect(g.idle).toBe(0)
    expect(g.partitions.map((p) => p.consumer)).toEqual([0, 1, 2, 3])
    expect(g.capacity).toBeGreaterThanOrEqual(g.incoming)
    expect(g.dlq.map((m) => m.id)).toEqual([POISON.id])
  })

  it('메시지 내용은 kafka.py 가 만드는 것과 같다', async () => {
    const disk = freshDisk()
    await consumerLag.setup(disk)
    const { shell, output } = testWorkspace(disk)
    await shell.run('cd ~/engram-classifier')
    await shell.run(
      `python3 -c "import kafka, json; print(json.dumps([kafka.message(p, o) for p, o in [(0, 0), (1, 5), (2, 37), (3, 99)]], ensure_ascii=False))"`,
    )
    const printed = JSON.parse(plainText(output.join('')).trim().split('\n').at(-1)!)
    const ours = [
      [0, 0],
      [1, 5],
      [2, 37],
      [3, 99],
    ].map(([p, o]) => {
      const m = messageAt(p!, o!)
      return { id: m.id, channel: m.channel, text: m.text }
    })
    expect(ours).toEqual(printed)
  })

  it('Outbox 업무: 발행된 이벤트와 미발행 outbox 를 보여 준다', async () => {
    const disk = freshDisk()
    await engramOutbox.setup(disk)
    const c = await readCluster(disk)
    expect(c.broker).not.toBeNull()
    expect(c.logs).toHaveLength(1)
    expect(c.logs[0]!.topic).toBe('conversation.created')
  })

  it('Lag 추이는 값이 바뀔 때만 쌓이고 오래된 건 버린다', () => {
    lagHistory.splice(0)
    recordLag(10)
    recordLag(10)
    recordLag(5)
    expect([...lagHistory]).toEqual([10, 5])
    for (let i = 0; i < 40; i++) recordLag(i)
    expect(lagHistory.length).toBe(24)
    expect(lagHistory.at(-1)).toBe(39)
  })
})
