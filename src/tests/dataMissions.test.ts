import { describe, expect, it } from 'vitest'
import { dataPlatformMissions, rankTrack } from '../data/campaign'
import { incidentById } from '../data/incidents'
import { promotions } from '../data/promotions'
import { HOT_USER } from '../duck/lake'
import { withKafka } from '../kafka/engine'
import { missionById } from '../missions'
import { TASKS, events } from '../missions/batchSkew'
import { DEBUG_TOPIC, recoverKafkaDisk } from '../missions/kafkaDisk'
import { PARTITIONS, adrOk } from '../missions/leadRealtime'
import { rebalanceStorm } from '../missions/rebalanceStorm'
import { POINT_APP, POINT_CONF } from '../kafka/apps'
import { recoverRedisOom } from '../missions/redisOom'
import { withRedis } from '../redis/cli'
import { plainText } from '../terminal/io'
import { freshDisk, passedSteps, testWorkspace } from './helpers'

describe('데이터 플랫폼 업무 2차', () => {
  it('업무 목록은 모두 실제 업무, 시니어 진급에 데이터 업무 4개가 필요', () => {
    for (const id of dataPlatformMissions) expect(missionById[id], id).toBeTruthy()
    const req = promotions.find((p) => p.from === 'mid')!.requirements.map((r) => r.label)
    expect(req).toContain('데이터 플랫폼 업무 4개 이상 완료')
    // The mid track alone has eight data missions (Spark, Docker · HDFS since G-9b, Parquet since G-11a, dbt since G-6d-2), so finishing it is enough.
    expect(rankTrack.mid!.filter((id) => dataPlatformMissions.includes(id))).toHaveLength(9)
  })

  it('쏠림은 진짜: 소금 없이 나누면 가장 큰 태스크가 평균의 2배를 넘는다', () => {
    const ev = events()
    const hot = ev.filter((e) => e.user === HOT_USER).length
    expect(hot / ev.length).toBeGreaterThan(0.3)
    // Whatever task the hot user lands in holds at least all of the hot user's events.
    expect(hot).toBeGreaterThan((ev.length / TASKS) * 2)
  })

  it('Redis 장애: 준비하면 새 세션 쓰기가 OOM, 시간이 다 되면 정리된다', async () => {
    const t = testWorkspace(freshDisk())
    await missionById['redis-oom-sessions']!.prepareWork!(t.ws.disk)
    const before = await withRedis(t.ws.disk, (r) => r.run(['SET', 'session:new', 'x', 'EX', '60']))
    expect(before.t).toBe('error')
    await recoverRedisOom(t.ws.disk)
    const after = await withRedis(t.ws.disk, (r) => r.run(['SET', 'session:new', 'x', 'EX', '60']))
    expect(after.t).not.toBe('error')
    expect(incidentById['redis-oom']!.recover).toBe(recoverRedisOom)
  })

  it('Kafka 장애: clicks 는 영원히 보존, 복사 토픽이 있다. 시간이 다 되면 정리된다', async () => {
    const t = testWorkspace(freshDisk())
    await missionById['kafka-disk-retention']!.prepareWork!(t.ws.disk)
    expect(await withKafka(t.ws.disk, (k) => k.config('clicks', 'retention.ms'))).toBe('-1')
    expect(await withKafka(t.ws.disk, (k) => k.topicNames().includes(DEBUG_TOPIC))).toBe(true)
    await recoverKafkaDisk(t.ws.disk)
    expect(await withKafka(t.ws.disk, (k) => k.config('clicks', 'retention.ms'))).toBe('86400000')
    expect(await withKafka(t.ws.disk, (k) => k.topicNames().includes(DEBUG_TOPIC))).toBe(false)
  })

  it('실시간 ADR: 전부 스트리밍으로 정하거나 숫자가 빠지면 통과하지 않는다', () => {
    expect(PARTITIONS).toBe(6)
    const doc = (decision: string, evidence: string) =>
      `# ADR\n\n## 상황\n요청\n\n## 결정\n${decision}\n\n## 근거\n${evidence}\n\n## 대가\n당직\n\n## 재검토 조건\n초당 9,000건\n`
    const numbers = '초당 5,400건, 파티션 6개, 스트리밍 월 3,200,000원, 배치 월 400,000원'
    expect(adrOk(doc('지연 알림은 Kafka 스트리밍, 매출은 배치', numbers))).toBe(true)
    expect(adrOk(doc('전부 Kafka 스트리밍', numbers))).toBe(false)
    expect(adrOk(doc('지연 알림은 Kafka, 매출은 DuckDB 배치', '스트리밍이 비싸다'))).toBe(false)
  })

  it('리밸런스 폭주: 설정을 고치고 재시작해야 멈추고, poll 간격만 크게 늘리면 통과하지 않는다', async () => {
    const t = testWorkspace(freshDisk())
    await rebalanceStorm.prepareWork!(t.ws.disk)
    const run = async (line: string) => {
      const from = t.output.length
      await t.shell.run(line)
      return plainText(t.output.slice(from).join(''))
    }
    expect(
      await run(`kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group ${POINT_APP} --state`),
    ).toContain('PreparingRebalance')
    expect(await run(`systemctl status ${POINT_APP}`)).toContain('500초 걸림')
    expect(await passedSteps(rebalanceStorm, t.ws)).toBe(0)

    // Stretching the interval stops the storm but hides dead consumers: not accepted.
    await run(`sed -i 's/max.poll.interval.ms=300000/max.poll.interval.ms=3600000/' ${POINT_CONF}`)
    await run(`systemctl restart ${POINT_APP}`)
    expect(await passedSteps(rebalanceStorm, t.ws)).toBe(0)
    expect(await rebalanceStorm.steps[0]!.stuck!(t.ws)).toContain('10분')

    await run(`sed -i 's/max.poll.interval.ms=3600000/max.poll.interval.ms=300000/' ${POINT_CONF}`)
    await run(`sed -i 's/max.poll.records=500/max.poll.records=100/' ${POINT_CONF}`)
    await run(`systemctl restart ${POINT_APP}`)
    expect(
      await run(`kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group ${POINT_APP} --state`),
    ).toContain('Stable')
    expect(await passedSteps(rebalanceStorm, t.ws)).toBe(1)

    await run(`sed -i 's/RangeAssignor/CooperativeStickyAssignor/' ${POINT_CONF}`)
    await run(`systemctl restart ${POINT_APP}`)
    expect(await passedSteps(rebalanceStorm, t.ws)).toBe(2)
  })
})
