import { describe, expect, it } from 'vitest'
import { preciseDecimal, readConnect } from '../cdc/engine'
import { withKafka } from '../kafka/engine'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

/** CDC (G-6c-1): Kafka Connect + Debezium on the company DB. */

async function setup() {
  const disk = freshDisk()
  const t = testWorkspace(disk)
  t.ws.cwd = HOME
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).trimEnd()
  }
  return { ...t, disk, run }
}

const C = 'http://connect:8083'
const J = "-H 'Content-Type: application/json'"
const config = (extra: Record<string, string> = {}) =>
  `'${JSON.stringify({
    name: 'members-cdc',
    config: {
      'connector.class': 'io.debezium.connector.postgresql.PostgresConnector',
      'database.hostname': 'db-01',
      'database.port': '5432',
      'database.user': 'debezium',
      'database.password': 'x',
      'database.dbname': 'postgres',
      'topic.prefix': 'dtv',
      'table.include.list': 'public.members',
      ...extra,
    },
  })}'`

const values = (disk: ReturnType<typeof freshDisk>, topic: string) =>
  withKafka(disk, (k) => k.d.topics[topic]!.parts.flatMap((p) => p.recs.map((r) => ({ key: r.k, ...JSON.parse(r.v) }))))

describe('CDC (연습용 Debezium)', { timeout: 120_000 }, () => {
  it('설정 오류는 400, 만들면 스냅샷 (op r), 바꾸면 c · u · d', async () => {
    const { run, disk } = await setup()
    const bad = await run(
      `curl -s -X POST ${C}/connectors ${J} -d '{"name":"x","config":{"connector.class":"io.debezium.connector.postgresql.PostgresConnector","database.hostname":"db-02"}}'`,
    )
    expect(bad).toContain('"error_code":400')
    expect(bad).toContain("The 'topic.prefix' value is invalid: A value is required")
    expect(await run(`curl -s -X POST ${C}/connectors ${J} -d ${config()}`)).toContain('"name":"members-cdc"')
    expect(await run(`curl -s ${C}/connectors/members-cdc/status | jq -r '.tasks[0].state'`)).toBe('RUNNING')

    const snap = await values(disk, 'dtv.public.members')
    expect(snap).toHaveLength(120)
    expect(snap[0]).toMatchObject({ key: '{"id":1}', op: 'r', before: null, after: { id: 1, grade: 'BASIC' } })
    expect(snap[0].after.joined_at).toBe(Date.parse('2024-01-06T09:00:00Z') * 1000)
    expect(snap.at(-1).source.snapshot).toBe('last')

    await run(`psql -c "INSERT INTO members VALUES (121, '새사람', 'new@mail.example', 'BASIC', '2026-03-02 09:00')"`)
    await run(`psql -c "UPDATE members SET grade = 'VIP' WHERE id = 7"`)
    await run(`psql -c "DELETE FROM members WHERE id = 121"`)
    // Not in the include list: nothing.
    await run(`psql -c "UPDATE commute_reports SET pm10 = 1 WHERE id = 1"`)
    const live = (await values(disk, 'dtv.public.members')).slice(120)
    expect(live.map((e) => e.op)).toEqual(['c', 'u', 'd'])
    expect(live[1]).toMatchObject({ before: null, after: { id: 7, grade: 'VIP' } })
    expect(live[2].before).toMatchObject({ id: 121, name: null })
    expect(live[2].after).toBeNull()

    // REPLICA IDENTITY FULL: the old row comes with updates and deletes.
    await run(`psql -c "ALTER TABLE members REPLICA IDENTITY FULL"`)
    await run(`psql -c "UPDATE members SET grade = 'BASIC' WHERE id = 7"`)
    const [full] = (await values(disk, 'dtv.public.members')).slice(123)
    expect(full).toMatchObject({ op: 'u', before: { id: 7, grade: 'VIP' }, after: { grade: 'BASIC' } })

    // Paused: changes wait in the slot, then all come on resume.
    await run(`curl -s -X PUT ${C}/connectors/members-cdc/pause`)
    await run(`psql -c "UPDATE members SET grade = 'VIP' WHERE id IN (1, 2)"`)
    expect(await values(disk, 'dtv.public.members')).toHaveLength(124)
    await run(`curl -s -X PUT ${C}/connectors/members-cdc/resume`)
    await run('true')
    expect(await values(disk, 'dtv.public.members')).toHaveLength(126)
    expect(await run(`curl -s ${C}/connectors`)).toBe('["members-cdc"]')
    await run(`curl -s -X DELETE ${C}/connectors/members-cdc`)
    expect((await readConnect(disk)).connectors).toEqual({})
  })

  it('Avro 변환기: 스키마 레지스트리에 Envelope 를 등록하고 Avro 컨슈머로 읽힌다', async () => {
    const { run } = await setup()
    await run(
      `curl -s -X POST ${C}/connectors ${J} -d ${config({
        'value.converter': 'io.confluent.connect.avro.AvroConverter',
        'value.converter.schema.registry.url': 'http://schema-registry:8081',
        'table.include.list': 'public.commute_reports',
        'snapshot.mode': 'no_data',
      })}`,
    )
    await run(`psql -c "UPDATE commute_reports SET pm10 = 5 WHERE id = 3"`)
    expect(await run('curl -s http://schema-registry:8081/subjects')).toContain('dtv.public.commute_reports-value')
    const read = await run(
      'kafka-avro-console-consumer --bootstrap-server localhost:9092 --topic dtv.public.commute_reports --from-beginning --property schema.registry.url=http://schema-registry:8081',
    )
    expect(read).toContain('"op":"u"')
    expect(read).toContain('"pm10":5')
  })

  it('numeric 은 decimal.handling.mode=precise 면 base64 바이트', () => {
    expect(preciseDecimal('123.45', 2)).toBe(btoa(String.fromCharCode(0x30, 0x39)))
    expect(preciseDecimal('-1', 0)).toBe(btoa(String.fromCharCode(0xff)))
    expect(preciseDecimal('128', 0)).toBe(btoa(String.fromCharCode(0x00, 0x80)))
  })
})
