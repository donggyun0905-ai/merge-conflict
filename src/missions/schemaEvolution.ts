import { withKafka } from '../kafka/engine'
import type { Kafka } from '../kafka/engine'
import { decode, encode, fromJson, parseSchema, readWire, wireValue } from '../registry/avro'
import type { RecordSchema } from '../registry/avro'
import { levelOf, readRegistry, register, saveRegistry, schemaText } from '../registry/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { ranCommand } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 시니어 업무 (docs/GAPS_PLAN.md G-11d-2): the app team wants a `device` field on the app-events
 * topic (Avro, Schema Registry subject app-events-value). Three services read it with the old
 * schema, so the team rule is FULL compatibility for that subject. Set FULL, see a required field
 * refused, add it with a default, send an event with the new schema, and read the topic as the
 * old consumer group (app-stats) to the end. Judged by the registry, the topic and the group.
 */
export const DIR = `${HOME}/schemas/app-events`
export const AVSC = `${DIR}/app_event.avsc`
export const TOPIC = 'app-events'
export const SUBJECT = `${TOPIC}-value`
export const GROUP = 'app-stats'
export const SR = 'http://schema-registry:8081'

export const V1 = {
  type: 'record',
  name: 'AppEvent',
  namespace: 'com.dativus.app',
  fields: [
    { name: 'user_id', type: 'long' },
    { name: 'event', type: 'string' },
    { name: 'ts', type: 'long' },
  ],
}
/** What the app team asked for, as they wrote it: no default. */
export const V2_ASKED = { ...V1, fields: [...V1.fields, { name: 'device', type: 'string' }] }
/** The fix: optional, null by default. */
export const V2 = { ...V1, fields: [...V1.fields, { name: 'device', type: ['null', 'string'], default: null }] }

const EVENTS = ['open', 'search', 'favorite', 'alarm', 'close']
const SEED = 30

const README = `# app-events 에 device 필드 추가 (앱팀 요청)

앱팀 요청: "이벤트에 기기 종류 (ios · android) 를 같이 보낼게요. 필드 이름은 device, 타입은 string."

- 토픽 app-events (Avro), 스키마 주제 ${SUBJECT}, 레지스트리 ${SR}
- 지금 이 토픽을 읽는 서비스: app-stats (통계) · push-target (알림 대상) · ml-features (추천)
  셋 다 옛 스키마 (v1) 로 컴파일돼 있고, 앱 배포와 같은 날 올라가지 않아요.
- 데이터팀 규칙: 컨슈머가 둘 이상인 토픽의 주제는 호환성 FULL (어느 쪽이 먼저 배포돼도 읽을 수 있게)

할 일
1. 지금 스키마 보기:  curl -s ${SR}/subjects/${SUBJECT}/versions/latest
2. 주제 호환성을 규칙대로:  curl -s -X PUT ${SR}/config/${SUBJECT} -H 'Content-Type: application/vnd.schemaregistry.v1+json' -d '{"compatibility": "FULL"}'
3. app_event.avsc 에 device 를 더하고 등록 전에 검사 (compatibility … ?verbose=true), 그다음 등록
   본문은 {"schema": "…"} 인데 스키마를 글자로 넣어야 해요: -d "$(jq -c '{schema: tojson}' app_event.avsc)"
4. 새 스키마로 이벤트 하나 보내기 (send_sample.sh)
5. app-stats 그룹으로 끝까지 읽어서 옛 컨슈머가 안 깨지는지 보기 (read_as_app_stats.sh)

Kafka UI 왼쪽 Schema Registry 에서도 같은 일을 할 수 있어요.
`

const SEND = `# 새 스키마 (app_event.avsc) 로 이벤트 하나. Avro JSON 에서 union 값은 {"string": "…"} 로 감싸요.
echo '{"user_id": 7, "event": "open", "ts": 1771000000000, "device": {"string": "ios"}}' | kafka-avro-console-producer --bootstrap-server localhost:9092 --topic ${TOPIC} --property schema.registry.url=${SR} --property value.schema.file=${AVSC}
`

const READ = `# app-stats 그룹으로 처음부터 끝까지 읽어요 (오프셋도 커밋돼요)
kafka-avro-console-consumer --bootstrap-server localhost:9092 --topic ${TOPIC} --group ${GROUP} --from-beginning --property schema.registry.url=${SR}
`

async function prepare(disk: Disk) {
  await disk.mkdirp(DIR)
  await disk.writeText(AVSC, `${JSON.stringify(V1, null, 2)}\n`)
  await disk.writeText(`${DIR}/README.md`, README)
  await disk.writeText(`${DIR}/send_sample.sh`, SEND)
  await disk.writeText(`${DIR}/read_as_app_stats.sh`, READ)
  // The subject back to v1 only, with the global level (the rule isn't applied yet).
  const reg = await readRegistry(disk)
  delete reg.subjects[SUBJECT]
  const r = register(reg, SUBJECT, JSON.stringify(V1))
  if ('error_code' in r) throw new Error(r.message)
  await saveRegistry(disk, reg)
  const v1 = parseSchema(JSON.stringify(V1))
  await withKafka(disk, (k) => {
    if (k.d.topics[TOPIC]) k.deleteTopic(TOPIC)
    if (k.d.groups[GROUP]) k.deleteGroup(GROUP)
    k.createTopic(TOPIC, 3, 3)
    const base = 1_771_000_000_000
    k.produce(
      TOPIC,
      Array.from({ length: SEED }, (_, i) => {
        const user = 100 + ((i * 7) % 12)
        const value = { user_id: user, event: EVENTS[i % EVENTS.length]!, ts: base + i * 60_000 }
        return { key: String(user), value: wireValue(r.id, encode(v1, fromJson(v1, value))) }
      }),
    )
  })
}

// ── checks ──────────────────────────────────────────────────────────────────────────

const looked = async (ws: Workspace) =>
  ranCommand(ws, ['shell'], new RegExp(`/subjects/${SUBJECT}/versions(/latest|/1)?\\b`))

const isFull = async (ws: Workspace) => levelOf(await readRegistry(ws.disk), SUBJECT).startsWith('FULL')

/** The latest version of the subject: its schema, parsed. */
async function latest(disk: Disk) {
  const reg = await readRegistry(disk)
  const v = reg.subjects[SUBJECT]?.versions.at(-1)
  if (!v) return null
  return { ...v, schema: parseSchema(schemaText(reg, v.id)!) as RecordSchema }
}

async function registeredDevice(ws: Workspace) {
  const l = await latest(ws.disk)
  const f = l?.schema.fields.find((x) => x.name === 'device')
  return !!l && l.version >= 2 && !!f && f.default !== undefined && (await isFull(ws))
}

/** Records written with a schema that has a device value (not null). */
async function sentWithDevice(ws: Workspace) {
  const reg = await readRegistry(ws.disk)
  return withKafka(ws.disk, (k) => newRecords(k, reg).some((d) => d.device !== null && d.device !== undefined))
}

function newRecords(k: Kafka, reg: Awaited<ReturnType<typeof readRegistry>>) {
  const out: Record<string, unknown>[] = []
  for (const part of k.d.topics[TOPIC]?.parts ?? [])
    for (const rec of part.recs) {
      const wire = readWire(rec.v)
      const text = wire && schemaText(reg, wire.id)
      if (!wire || !text) continue
      const schema = parseSchema(text)
      const d = decode(schema, wire.body) as Record<string, unknown>
      if ('device' in d) out.push(d)
    }
  return out
}

async function oldGroupCaughtUp(ws: Workspace) {
  if (!(await sentWithDevice(ws))) return false
  return withKafka(ws.disk, (k) => {
    if (!k.d.groups[GROUP]) return false
    const v = k.groupView(GROUP)
    return v.partitions.length === k.d.topics[TOPIC]!.parts.length && v.partitions.every((p) => p.lag === 0)
  })
}

const H = "-H 'Content-Type: application/vnd.schemaregistry.v1+json'"
const schemaBody = (s: object) => `'${JSON.stringify({ schema: JSON.stringify(s) })}'`

export const schemaEvolution: MissionDef = {
  id: 'schema-evolution',
  title: '앱 이벤트에 필드 하나 더하기',
  summary:
    '앱팀이 app-events 토픽 (Avro) 에 device 필드를 더하고 싶어 한다. 이 토픽을 읽는 서비스 셋은 옛 스키마 그대로다. 주제의 호환성을 FULL 로 맞추고, 기본값 없는 필드가 거절되는 것을 본 뒤, 기본값을 둔 새 버전을 등록한다. 새 스키마로 하나 보내고, 옛 컨슈머 그룹 app-stats 로 끝까지 읽어 안 깨지는지 확인한다.',
  rank: '시니어',
  skill: 'Kafka · 스키마 관리',
  service: 'Dativus',
  from: 'angel',
  chapter: 'schema-registry',
  names: ['~/schemas/app-events/app_event.avsc', 'app-events', 'app-stats'],
  parSeconds: 480,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'look',
      label: '지금 스키마 보기 (Schema Registry)',
      hint: `\`cat ~/schemas/app-events/README.md\` → \`curl -s ${SR}/subjects/${SUBJECT}/versions/latest | jq -r .schema | jq .\``,
      gui: '**Kafka** 앱 → Kafka UI 왼쪽 `Schema Registry` → `app-events-value`.',
      check: looked,
    },
    {
      id: 'full',
      label: '주제 호환성을 FULL 로 (데이터팀 규칙)',
      hint: `\`curl -s -X PUT ${SR}/config/${SUBJECT} ${H} -d '{"compatibility": "FULL"}'\` → \`curl -s ${SR}/config/${SUBJECT}\``,
      gui: 'Schema Registry 의 app-events-value 오른쪽 위 `호환성` 에서 FULL.',
      check: isFull,
    },
    {
      id: 'register',
      label: 'device 를 기본값과 함께 더해 새 버전 등록',
      hint: `\`code ~/schemas/app-events/app_event.avsc\` 에 \`{"name": "device", "type": ["null", "string"], "default": null}\` → 먼저 \`curl -s -X POST '${SR}/compatibility/subjects/${SUBJECT}/versions/latest?verbose=true' ${H} -d "$(jq -c '{schema: tojson}' app_event.avsc)"\` 로 검사 → 같은 본문으로 \`POST ${SR}/subjects/${SUBJECT}/versions\`. 기본값 없이 \`"type": "string"\` 만 두면 409 예요.`,
      gui: 'Schema Registry 의 `최신 버전 복사해 오기` → device 줄 더하기 → `호환성 검사` → `등록`.',
      check: registeredDevice,
      async stuck(ws) {
        const l = await latest(ws.disk)
        if (l && l.version >= 2 && !(await isFull(ws)))
          return '새 버전은 들어갔지만 주제 호환성이 FULL 이 아니에요. 규칙대로 FULL 로 맞춰요 (NONE 으로 끄면 아무 변경이나 들어가요).'
        const text = await ws.disk.readText(AVSC).catch(() => '')
        if (/"device"/.test(text) && !/"default"/.test(text))
          return 'device 에 "default" 가 없어요. 옛 메시지엔 device 가 없어서, 새 스키마로 읽으려면 기본값이 있어야 해요 (["null", "string"] 에 "default": null).'
        return null
      },
    },
    {
      id: 'send',
      label: '새 스키마로 이벤트 하나 보내기',
      hint: '`cd ~/schemas/app-events` → `bash send_sample.sh` (device 는 `{"string": "ios"}` 처럼 감싸요).',
      check: sentWithDevice,
    },
    {
      id: 'read',
      label: '옛 컨슈머 그룹 app-stats 로 끝까지 읽기',
      hint: '`bash read_as_app_stats.sh` → 옛 메시지 30개와 새 메시지가 모두 나와요 → `kafka-consumer-groups --bootstrap-server localhost:9092 --describe --group app-stats` 에서 LAG 0.',
      check: oldGroupCaughtUp,
    },
  ],

  solution: [
    {
      title: '지금 스키마',
      commands: ['cat ~/schemas/app-events/README.md', `curl -s ${SR}/subjects/${SUBJECT}/versions/latest`],
      text: 'v1: user_id · event · ts. 이 토픽을 세 서비스가 v1 으로 읽는다.',
    },
    {
      title: '규칙대로 FULL',
      commands: [`curl -s -X PUT ${SR}/config/${SUBJECT} ${H} -d '{"compatibility": "FULL"}'`],
      text: 'FULL = BACKWARD + FORWARD. 앱이 먼저 나가도, 컨슈머가 먼저 나가도 읽힌다.',
    },
    {
      title: '요청 그대로는 거절',
      commands: [`curl -s -X POST ${SR}/subjects/${SUBJECT}/versions ${H} -d ${schemaBody(V2_ASKED)}`],
      text: '409: READER_FIELD_MISSING_DEFAULT_VALUE. 새 스키마로 옛 메시지를 읽을 때 device 값이 없다.',
    },
    {
      title: '기본값과 함께',
      commands: ['cd ~/schemas/app-events'],
      edit: {
        file: AVSC,
        find: '      "type": "long"\n    }\n  ]',
        replace:
          '      "type": "long"\n    },\n    {\n      "name": "device",\n      "type": ["null", "string"],\n      "default": null\n    }\n  ]',
      },
      text: '없어도 되는 값은 null 기본값을 둔 union. 옛 컨슈머는 모르는 필드를 무시한다.',
    },
    {
      title: '검사하고 등록',
      commands: [
        `curl -s -X POST '${SR}/compatibility/subjects/${SUBJECT}/versions/latest?verbose=true' ${H} -d "$(jq -c '{schema: tojson}' app_event.avsc)"`,
        `curl -s -X POST ${SR}/subjects/${SUBJECT}/versions ${H} -d "$(jq -c '{schema: tojson}' app_event.avsc)"`,
      ],
      text: '{"is_compatible":true} 다음 새 id.',
    },
    {
      title: '보내고 옛 그룹으로 읽기',
      commands: [
        'bash send_sample.sh',
        'bash read_as_app_stats.sh',
        'kafka-consumer-groups --bootstrap-server localhost:9092 --describe --group app-stats',
      ],
      text: '옛 메시지는 v1 id, 새 메시지는 v2 id 로 나온다. LAG 0.',
    },
  ],

  story: {
    assign: [
      {
        from: 'jiyoon',
        text: '앱팀이 app-events 에 device 필드를 넣어 달래요. 그대로 넣으면 옛 컨슈머 셋이 다 같이 깨질 수 있어서, 레지스트리로 먼저 확인해 주세요. ~/schemas/app-events/README.md 에 정리해 뒀어요.',
      },
      { from: 'sungho', text: '이 주제는 규칙상 FULL 이어야 하는데 아직 기본값 그대로일 거예요. 그것부터요.' },
    ],
    steps: {
      full: [{ from: 'sungho', text: '좋아요. 이제 기본값 없는 필드는 레지스트리가 막아 줘요.' }],
      register: [{ from: 'jiyoon', text: '409 났었죠? 그게 정상이에요. 기본값 두면 통과해요.' }],
      send: [{ from: 'jiyoon', text: '들어왔네요. 이제 옛 컨슈머가 이걸 읽을 수 있는지가 남았어요.' }],
    },
    complete: [
      { from: 'sungho', text: '옛 그룹이 끝까지 읽었어요. 앱팀한테 배포해도 된다고 할게요.' },
      { from: 'angel', text: '스키마를 바꾸기 전에 검사부터, 정말 잘했어요!' },
    ],
  },
}
