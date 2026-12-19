import { readConnect, saveConnect } from '../../cdc/engine'
import { withKafka } from '../../kafka/engine'
import type { Db } from '../../sql/db'
import type { Disk } from '../../terminal/fs'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · CDC (시니어, before `cdc-replace-batch`, docs/GAPS_PLAN.md G-6c-2): Kafka Connect's
 * plugins, a Debezium connector on a practice table of my own, its snapshot on the topic, a row
 * inserted and changed (c · u), then the connector deleted. Only `edu_cdc_items`, the connector
 * `edu-cdc` and the topics `edu.*` are touched.
 */
export const EDU_TABLE = 'edu_cdc_items'
export const EDU_CONNECTOR = 'edu-cdc'
export const EDU_TOPIC = `edu.public.${EDU_TABLE}`
const C = 'http://connect:8083'
const J = "-H 'Content-Type: application/json'"

export const CREATE = `curl -s -X POST ${C}/connectors ${J} -d '${JSON.stringify({
  name: EDU_CONNECTOR,
  config: {
    'connector.class': 'io.debezium.connector.postgresql.PostgresConnector',
    'database.hostname': 'db-01',
    'database.port': '5432',
    'database.user': 'debezium',
    'database.password': 'dbz',
    'database.dbname': 'postgres',
    'topic.prefix': 'edu',
    'table.include.list': `public.${EDU_TABLE}`,
  },
})}'`
const CONSUME = `kafka-console-consumer --bootstrap-server localhost:9092 --topic ${EDU_TOPIC} --from-beginning`

async function prepare(disk: Disk) {
  const s = await readConnect(disk)
  delete s.connectors[EDU_CONNECTOR]
  await saveConnect(disk, s)
  await withKafka(disk, (k) => {
    for (const t of k.topicNames()) if (t.startsWith('edu.public.')) k.deleteTopic(t)
  })
}

async function prepareDb(db: Db) {
  await db.exec(
    `DROP TABLE IF EXISTS ${EDU_TABLE};
     CREATE TABLE ${EDU_TABLE} (id serial PRIMARY KEY, item text NOT NULL, qty integer NOT NULL);
     INSERT INTO ${EDU_TABLE} (item, qty) VALUES ('마스크', 10), ('우산', 3), ('보조배터리', 5);`,
  )
}

/** The topic's events, parsed. */
const events = (ws: Workspace) =>
  withKafka(ws.disk, (k) =>
    (k.d.topics[EDU_TOPIC]?.parts ?? []).flatMap((p) =>
      p.recs.map((r) => JSON.parse(r.v) as { op: string; before: unknown; after: unknown }),
    ),
  )

const created = async (ws: Workspace) => (await events(ws)).filter((e) => e.op === 'r').length >= 3
const changed = async (ws: Workspace) => {
  const ops = (await events(ws)).map((e) => e.op)
  return ops.includes('c') && ops.includes('u')
}
async function removed(ws: Workspace) {
  return (
    !(await readConnect(ws.disk)).connectors[EDU_CONNECTOR] &&
    ranCommand(ws, ['shell'], new RegExp(`-X\\s+DELETE\\s+\\S*/connectors/${EDU_CONNECTOR}\\b`))
  )
}

export const cdcTraining: MissionDef = {
  id: 'edu-cdc-basics',
  title: '기초 교육: DB 변경을 Kafka 로 (CDC)',
  summary: `연습 표 ${EDU_TABLE} 에 Debezium 커넥터 ${EDU_CONNECTOR} 를 걸어 스냅샷을 보고, 줄을 넣고 바꿔 c · u 이벤트를 본 뒤 커넥터를 지운다.`,
  rank: '시니어',
  skill: 'Kafka',
  service: '기초 교육',
  from: 'angel',
  chapter: 'cdc',
  names: [EDU_TABLE, EDU_CONNECTOR, EDU_TOPIC],
  parSeconds: 420,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,
  setupDb: prepareDb,

  steps: [
    {
      id: 'plugins',
      label: 'Kafka Connect 에 어떤 커넥터가 있나 보기',
      hint: `\`curl -s ${C}/connector-plugins | jq .\` → \`curl -s ${C}/connectors\``,
      gui: '**Kafka** 앱 → Kafka UI 왼쪽 `Kafka Connect`.',
      check: async (ws) =>
        ranCommand(ws, ['shell'], /connect(?:\.dativus\.internal)?:8083\/(connector-plugins|connectors)\b/),
    },
    {
      id: 'create',
      label: `커넥터 ${EDU_CONNECTOR} 만들기 (스냅샷 3줄, op r)`,
      hint: `\`${CREATE}\``,
      gui: `Kafka Connect 의 새 커넥터: 이름 ${EDU_CONNECTOR}, topic.prefix edu, table.include.list public.${EDU_TABLE} → 만들기.`,
      check: created,
    },
    {
      id: 'consume',
      label: '토픽에서 스냅샷 이벤트 읽기',
      hint: `\`${CONSUME}\` → 줄마다 \`"op":"r"\` 와 \`after\``,
      gui: `Kafka UI → Topics → ${EDU_TOPIC} → Messages.`,
      check: async (ws) =>
        ranCommand(
          ws,
          ['shell', 'kafka'],
          new RegExp(`kafka-console-consumer(\\.sh)?\\b.*--topic\\s+${EDU_TOPIC.replace(/\./g, '\\.')}\\b`),
        ),
    },
    {
      id: 'change',
      label: '줄을 넣고 바꿔서 c · u 이벤트 보기',
      hint: `\`psql -c "INSERT INTO ${EDU_TABLE} (item, qty) VALUES ('손풍기', 7)"\` → \`psql -c "UPDATE ${EDU_TABLE} SET qty = 2 WHERE item = '우산'"\` → 다시 읽기. u 의 before 는 null 이에요 (REPLICA IDENTITY 기본).`,
      gui: 'DB 클라이언트에서 같은 INSERT · UPDATE.',
      check: changed,
    },
    {
      id: 'remove',
      label: '커넥터 지우기 (교육 끝 정리)',
      hint: `\`curl -s -X DELETE ${C}/connectors/${EDU_CONNECTOR}\` → \`curl -s ${C}/connectors\` 가 \`[]\` 인지`,
      gui: `Kafka Connect 에서 ${EDU_CONNECTOR} 의 Delete.`,
      check: removed,
    },
  ],

  solution: [
    {
      title: '무엇이 있나',
      commands: [`curl -s ${C}/connector-plugins`, `curl -s ${C}/connectors`],
      text: 'Kafka Connect 는 커넥터를 돌리는 서버예요. Debezium PostgreSQL 은 DB 의 변경을 읽는 소스 커넥터예요.',
    },
    {
      title: '커넥터 만들기',
      commands: [CREATE, `curl -s ${C}/connectors/${EDU_CONNECTOR}/status`],
      text: '만들자마자 지금 있는 줄을 스냅샷으로 보내요. 토픽 이름은 접두사.스키마.표.',
    },
    {
      title: '스냅샷 읽기',
      commands: [CONSUME],
      text: 'op r, before null, after 가 그 줄이에요. source 에 표 · lsn · snapshot 표시가 있어요.',
    },
    {
      title: '넣고 바꾸기',
      commands: [
        `psql -c "INSERT INTO ${EDU_TABLE} (item, qty) VALUES ('손풍기', 7)"`,
        `psql -c "UPDATE ${EDU_TABLE} SET qty = 2 WHERE item = '우산'"`,
        CONSUME,
      ],
      text: 'c 는 before null. u 도 before 가 null: 옛 값까지 받으려면 REPLICA IDENTITY FULL 이 필요해요.',
    },
    {
      title: '정리',
      commands: [`curl -s -X DELETE ${C}/connectors/${EDU_CONNECTOR}`, `curl -s ${C}/connectors`],
      text: '안 쓰는 커넥터는 지워요. 운영 DB 에서는 복제 슬롯도 같이 정리해야 디스크가 안 차요.',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '다음 일 전에 CDC 교육이에요. {{jiyoon}} 님이 해 줄 거예요.' },
      {
        from: 'jiyoon',
        text: `연습 표 \`${EDU_TABLE}\` 를 만들어 뒀어요. 먼저 \`curl -s ${C}/connector-plugins\` 로 Connect 에 뭐가 있나 봐요.`,
      },
    ],
    steps: {
      plugins: [{ from: 'jiyoon', text: '좋아요. 이제 그 표에 Debezium 커넥터를 걸어요. 설정은 JSON 하나예요.' }],
      create: [{ from: 'jiyoon', text: `만들자마자 스냅샷이 갔어요. ${EDU_TOPIC} 을 읽어 봐요.` }],
      consume: [{ from: 'jiyoon', text: '이제 psql 로 한 줄 넣고 하나 바꿔 봐요. 토픽에 바로 와요.' }],
      change: [{ from: 'jiyoon', text: 'u 의 before 가 null 이죠? 그게 기본이에요. 마지막으로 커넥터를 지워요.' }],
    },
    complete: [
      {
        from: 'jiyoon',
        text: 'CDC 교육 끝! 스냅샷 r, 그다음 c · u · d. before 를 받으려면 REPLICA IDENTITY FULL. 다음 일에서 바로 써요.',
      },
    ],
  },
}
