import { describe, expect, it } from 'vitest'
import { canRead, decode, encode, fromJson, parseSchema, resolve, toJson } from '../registry/avro'
import { readRegistry } from '../registry/engine'
import { HOME } from '../terminal/fs'
import { plainText } from '../terminal/io'
import { freshDisk, testWorkspace } from './helpers'

/** Schema Registry · Avro (G-11d-1): schemas, compatibility, REST, the Avro console tools. */

const V1 = {
  type: 'record',
  name: 'AppEvent',
  namespace: 'com.dativus.app',
  fields: [
    { name: 'user_id', type: 'long' },
    { name: 'event', type: 'string' },
    { name: 'ts', type: 'long' },
  ],
}
const withField = (f: object) => ({ ...V1, fields: [...V1.fields, f] })
const DEVICE_NO_DEFAULT = withField({ name: 'device', type: 'string' })
const DEVICE = withField({ name: 'device', type: ['null', 'string'], default: null })

async function setup() {
  const disk = freshDisk()
  await disk.mkdirp(`${HOME}/schemas`)
  const t = testWorkspace(disk)
  t.ws.cwd = `${HOME}/schemas`
  const run = async (line: string) => {
    t.output.length = 0
    await t.shell.run(line)
    return plainText(t.output.join('')).trimEnd()
  }
  return { ...t, disk, run }
}

const SR = 'http://schema-registry:8081'
const H = "-H 'Content-Type: application/vnd.schemaregistry.v1+json'"
const body = (schema: object) => `'${JSON.stringify({ schema: JSON.stringify(schema) })}'`

describe('Avro', () => {
  it('스키마 읽기 · 오류 문구', () => {
    expect(() => parseSchema('{"type":"record","name":"A","fields":[{"name":"x","type":"strin"}]}')).toThrow(
      'Undefined name: "strin"',
    )
    expect(() =>
      parseSchema('{"type":"record","name":"A","fields":[{"name":"x","type":"string","default":1}]}'),
    ).toThrow('Invalid default for field x: 1 not a "string"')
    expect(() =>
      parseSchema('{"type":"record","name":"A","fields":[{"name":"x","type":["null","string"],"default":"a"}]}'),
    ).toThrow('Invalid default')
  })

  it('호환성: 기본값 없는 필드 추가 · 타입 바꾸기 · 이름 바꾸기는 BACKWARD 위반, 기본값 있는 추가 · int→long 은 통과', () => {
    const v1 = parseSchema(JSON.stringify(V1))
    expect(canRead(parseSchema(JSON.stringify(DEVICE)), v1)).toEqual([])
    expect(canRead(parseSchema(JSON.stringify(DEVICE_NO_DEFAULT)), v1)[0]!.errorType).toBe(
      'READER_FIELD_MISSING_DEFAULT_VALUE',
    )
    const typed = { ...V1, fields: [V1.fields[0], { name: 'event', type: 'int' }, V1.fields[2]] }
    expect(canRead(parseSchema(JSON.stringify(typed)), v1)[0]!.errorType).toBe('TYPE_MISMATCH')
    const renamed = { ...V1, fields: [V1.fields[0], { name: 'event_name', type: 'string' }, V1.fields[2]] }
    expect(canRead(parseSchema(JSON.stringify(renamed)), v1)[0]!.additionalInfo).toBe('event_name')
    const int = parseSchema('{"type":"record","name":"N","fields":[{"name":"n","type":"int"}]}')
    const long = parseSchema('{"type":"record","name":"N","fields":[{"name":"n","type":"long"}]}')
    expect(canRead(long, int)).toEqual([])
    expect(canRead(int, long)).toHaveLength(1)
  })

  it('JSON 인코딩 · 바이너리 · 옛 스키마로 읽기', () => {
    const v2 = parseSchema(JSON.stringify(DEVICE))
    expect(() => fromJson(v2, { user_id: 1, event: 'open', ts: 5, device: 'ios' })).toThrow(
      'Expected start-union. Got VALUE_STRING',
    )
    expect(() => fromJson(v2, { user_id: 1, event: 'open', ts: 5 })).toThrow('Expected field name not found: device')
    const d = fromJson(v2, { user_id: -3, event: '앱 열기', ts: 1771000000000, device: { string: 'ios' } })
    const back = decode(v2, Uint8Array.from(encode(v2, d)))
    expect(toJson(v2, back)).toEqual({ user_id: -3, event: '앱 열기', ts: 1771000000000, device: { string: 'ios' } })
    const v1 = parseSchema(JSON.stringify(V1))
    expect(toJson(v1, resolve(v2, v1, back))).toEqual({ user_id: -3, event: '앱 열기', ts: 1771000000000 })
    expect(toJson(v2, resolve(v1, v2, resolve(v2, v1, back)))).toMatchObject({ device: null })
  })
})

describe('Schema Registry (연습용)', { timeout: 60_000 }, () => {
  it('curl 로 등록 · 버전 · 호환성 검사 · 설정', async () => {
    const { run, disk } = await setup()
    expect(await run(`curl -s ${SR}/subjects`)).toBe('["orders-value"]')
    expect(await run(`curl -s -X POST ${SR}/subjects/app-events-value/versions -d ${body(V1)}`)).toContain('415')
    expect(await run(`curl -s -X POST ${SR}/subjects/app-events-value/versions ${H} -d ${body(V1)}`)).toBe('{"id":2}')
    // The same schema again: the same id, no new version.
    expect(await run(`curl -s -X POST ${SR}/subjects/app-events-value/versions ${H} -d ${body(V1)}`)).toBe('{"id":2}')
    const verbose = await run(
      `curl -s -X POST '${SR}/compatibility/subjects/app-events-value/versions/latest?verbose=true' ${H} -d ${body(DEVICE_NO_DEFAULT)}`,
    )
    expect(verbose).toContain('"is_compatible":false')
    expect(verbose).toContain('READER_FIELD_MISSING_DEFAULT_VALUE')
    const refused = await run(
      `curl -s -X POST ${SR}/subjects/app-events-value/versions ${H} -d ${body(DEVICE_NO_DEFAULT)}`,
    )
    expect(refused).toContain('"error_code":409')
    expect(refused).toContain(
      'Schema being registered is incompatible with an earlier schema for subject \\"app-events-value\\"',
    )
    expect(await run(`curl -s -X POST ${SR}/subjects/app-events-value/versions ${H} -d ${body(DEVICE)}`)).toBe(
      '{"id":3}',
    )
    expect(await run(`curl -s ${SR}/subjects/app-events-value/versions`)).toBe('[1,2]')
    expect(await run(`curl -s ${SR}/subjects/app-events-value/versions/latest | jq -r .version`)).toBe('2')
    expect(await run(`curl -s ${SR}/schemas/ids/3 | jq -r .schema | jq -r '.fields[3].name'`)).toBe('device')
    expect(await run(`curl -s ${SR}/subjects/nope/versions`)).toContain('"error_code":40401')
    expect(await run(`curl -s ${SR}/config`)).toBe('{"compatibilityLevel":"BACKWARD"}')
    expect(await run(`curl -s -X PUT ${SR}/config/app-events-value ${H} -d '{"compatibility":"FULL"}'`)).toBe(
      '{"compatibility":"FULL"}',
    )
    expect((await readRegistry(disk)).subjects['app-events-value']!.level).toBe('FULL')
    expect(await run(`curl -s -X PUT ${SR}/config ${H} -d '{"compatibility":"SOMETIMES"}'`)).toContain('42203')
  })

  it('Avro 프로듀서는 스키마를 등록하고 보내고, Avro 컨슈머는 id 로 찾아 JSON 으로 보여 준다', async () => {
    const { run } = await setup()
    await run('kafka-topics --bootstrap-server kafka-1:9092 --create --topic app-events --partitions 1')
    const P = `kafka-avro-console-producer --bootstrap-server kafka-1:9092 --topic app-events --property schema.registry.url=${SR}`
    const C = `kafka-avro-console-consumer --bootstrap-server kafka-1:9092 --topic app-events --from-beginning --property schema.registry.url=${SR}`
    expect(
      await run(
        `echo '{"user_id": 1, "event": "open", "ts": 10}' | ${P} --property value.schema='${JSON.stringify(V1)}'`,
      ),
    ).toBe('')
    // No union wrapping: Avro's JSON encoding wants {"string": …}.
    const bad = await run(
      `echo '{"user_id": 2, "event": "open", "ts": 11, "device": "ios"}' | ${P} --property value.schema='${JSON.stringify(DEVICE)}'`,
    )
    expect(bad).toContain('Expected start-union. Got VALUE_STRING')
    expect(
      await run(
        `echo '{"user_id": 2, "event": "open", "ts": 11, "device": {"string": "ios"}}' | ${P} --property value.schema='${JSON.stringify(DEVICE)}'`,
      ),
    ).toBe('')
    const read = await run(`${C} --property print.schema.ids=true`)
    expect(read).toContain('{"user_id":1,"event":"open","ts":10}\t2')
    expect(read).toContain('{"user_id":2,"event":"open","ts":11,"device":{"string":"ios"}}\t3')
    // Not registered, and the producer may not register: refused.
    const strict = await run(
      `echo '{"user_id": 3, "event": "x", "ts": 1, "device": "web"}' | ${P} --property auto.register.schemas=false --property value.schema='${JSON.stringify(DEVICE_NO_DEFAULT)}'`,
    )
    expect(strict).toContain('Schema not found; error code: 40403')
    // A plain record in the topic stops the Avro consumer.
    await run(`echo 'hello' | kafka-console-producer --bootstrap-server kafka-1:9092 --topic app-events`)
    expect(await run(C)).toContain('Unknown magic byte!')
    // A plain consumer sees bytes, not JSON.
    expect(
      await run(
        'kafka-console-consumer --bootstrap-server kafka-1:9092 --topic app-events --from-beginning --max-messages 1',
      ),
    ).not.toContain('"event"')
  })
})
