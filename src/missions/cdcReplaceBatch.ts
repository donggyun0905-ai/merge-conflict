import { readConnect, saveConnect } from '../cdc/engine'
import { installCrontab, readCrontab } from '../cron/cron'
import { withKafka } from '../kafka/engine'
import type { Db } from '../sql/db'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { ranCommand } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * 시니어 업무 (docs/GAPS_PLAN.md G-6c-2): every night a cron job dumps the whole members table
 * to a CSV for the warehouse. It takes long, and a grade changed and changed back during the day,
 * or a member who left, never shows. Replace it with CDC: REPLICA IDENTITY FULL on members (the
 * warehouse wants the old grade), a Debezium connector `members-cdc` on public.members only with
 * the email column left out (privacy), check one change arrives with before and after, then take
 * the dump off the crontab. Judged by the database, Connect's state, the topic and the crontab.
 */
export const DIR = `${HOME}/batch/members-dump`
export const CONNECTOR = 'members-cdc'
export const TOPIC = 'dtv.public.members'
export const DUMP_LINE = `10 2 * * * bash ${DIR}/dump.sh >> ${DIR}/dump.log 2>&1`
const C = 'http://connect:8083'
const J = "-H 'Content-Type: application/json'"

export const CONFIG = {
  'connector.class': 'io.debezium.connector.postgresql.PostgresConnector',
  'database.hostname': 'db-01',
  'database.port': '5432',
  'database.user': 'debezium',
  'database.password': 'dbz',
  'database.dbname': 'postgres',
  'topic.prefix': 'dtv',
  'table.include.list': 'public.members',
  'column.exclude.list': 'public.members.email',
}
export const CREATE = `curl -s -X POST ${C}/connectors ${J} -d '${JSON.stringify({ name: CONNECTOR, config: CONFIG })}'`

const README = `# 회원 표 밤 덤프를 CDC 로 바꾸기

지금: 매일 02:10 cron 이 members 표 전체를 CSV 로 덤프 (dump.sh) → 웨어하우스가 아침에 통째로 다시 읽음
문제
- 표 전체를 매일 다시 씀 (느리고, 회원이 늘수록 더 느림)
- 낮에 등급을 바꿨다 되돌린 것, 탈퇴한 회원은 덤프에 흔적이 안 남음
- 웨어하우스는 "무엇에서 무엇으로 바뀌었나" (이전 등급) 가 필요함

바꿀 것 (데이터팀 회의 결정)
1. members 의 변경을 Debezium 으로 Kafka 토픽 dtv.public.members 에 (커넥터 이름 members-cdc, 접두사 dtv)
   - 표는 public.members 하나만
   - email 열은 내보내지 않음 (개인정보: column.exclude.list)
   - UPDATE 에 이전 값이 와야 함 (표에 REPLICA IDENTITY FULL, 먼저 해 둘 것)
2. 등급을 하나 바꿔 보고 이벤트에 before · after 가 다 있는지 확인
3. 확인되면 밤 덤프를 crontab 에서 뺌 (crontab -e 또는 crontab -l | grep -v dump.sh | crontab -)

DB 접속: db-01 5432, 데이터베이스 postgres, 사용자 debezium (비밀번호 dbz)
Kafka Connect: ${C}   (Kafka UI 왼쪽 Kafka Connect 에서도 돼요)
`

const DUMP = `# 매일 02:10 (crontab). members 전체를 CSV 로.
psql -c "\\copy members TO '${DIR}/members.csv' CSV HEADER"
`

async function prepare(disk: Disk) {
  await disk.mkdirp(DIR)
  await disk.writeText(`${DIR}/README.md`, README)
  await disk.writeText(`${DIR}/dump.sh`, DUMP)
  const s = await readConnect(disk)
  delete s.connectors[CONNECTOR]
  await saveConnect(disk, s)
  await withKafka(disk, (k) => {
    if (k.d.topics[TOPIC]) k.deleteTopic(TOPIC)
  })
  const tab = (await readCrontab(disk)) ?? ''
  if (!tab.includes(`${DIR}/dump.sh`))
    await installCrontab(disk, `${tab}${tab && !tab.endsWith('\n') ? '\n' : ''}${DUMP_LINE}\n`)
}

async function prepareDb(db: Db) {
  await db.exec('ALTER TABLE members REPLICA IDENTITY DEFAULT')
}

// ── checks ──────────────────────────────────────────────────────────────────────────

const looked = async (ws: Workspace) =>
  ranCommand(ws, ['shell'], /connect(?:\.dativus\.internal)?:8083\/connectors\b/) ||
  ranCommand(ws, ['shell'], /members-dump\/README|cat\s+README/)

async function fullIdentity(ws: Workspace) {
  const [r] = await ws.db.query<{ r: string }>(
    "SELECT relreplident AS r FROM pg_class WHERE oid = 'public.members'::regclass",
  )
  return r?.r === 'f'
}

interface Event {
  op: string
  before: Record<string, unknown> | null
  after: Record<string, unknown> | null
}
const events = (ws: Workspace) =>
  withKafka(ws.disk, (k) =>
    (k.d.topics[TOPIC]?.parts ?? []).flatMap((p) => p.recs.map((r) => JSON.parse(r.v) as Event)),
  )

/** The connector as decided: only members, email left out, the snapshot on the topic without email. */
async function connectorOk(ws: Workspace) {
  const c = (await readConnect(ws.disk)).connectors[CONNECTOR]
  if (!c || c.state !== 'RUNNING' || c.config['topic.prefix'] !== 'dtv') return false
  const snap = (await events(ws)).filter((e) => e.op === 'r')
  return snap.length >= 120 && snap.every((e) => e.after && !('email' in e.after))
}

/** Only members went out (no other dtv.public.* topic). */
const onlyMembers = (ws: Workspace) =>
  withKafka(ws.disk, (k) => !k.topicNames().some((t) => t.startsWith('dtv.public.') && t !== TOPIC))

async function changeSeen(ws: Workspace) {
  return (await events(ws)).some(
    (e) => e.op === 'u' && e.before && e.after && e.before.grade !== e.after.grade && !('email' in e.after),
  )
}

async function dumpOff(ws: Workspace) {
  const tab = (await readCrontab(ws.disk)) ?? ''
  return !tab.split('\n').some((l) => !l.trim().startsWith('#') && l.includes('members-dump/dump.sh'))
}

export const cdcReplaceBatch: MissionDef = {
  id: 'cdc-replace-batch',
  title: '회원 표 밤 덤프를 CDC 로',
  summary:
    '매일 밤 members 표 전체를 덤프하는 배치를 CDC 로 바꾼다. members 에 REPLICA IDENTITY FULL, Debezium 커넥터 members-cdc (public.members 만, email 열은 빼고) 를 만들고, 등급 변경 하나가 before · after 와 함께 오는지 본 뒤, 밤 덤프를 crontab 에서 뺀다.',
  rank: '시니어',
  skill: 'Kafka · CDC',
  service: 'Dativus',
  from: 'devil',
  chapter: 'cdc',
  names: [CONNECTOR, TOPIC, '~/batch/members-dump/README.md'],
  parSeconds: 600,
  parCommands: 9,

  setup: prepare,
  prepareWork: prepare,
  setupDb: prepareDb,

  steps: [
    {
      id: 'look',
      label: '지금 배치와 결정 사항 읽기',
      hint: `\`cat ~/batch/members-dump/README.md\` → \`crontab -l\` → \`curl -s ${C}/connectors\``,
      check: looked,
    },
    {
      id: 'identity',
      label: '⟦members 에 REPLICA IDENTITY FULL (이전 값을 받으려면)¦members 가 바뀌기 전의 값도 이벤트에 담기게⟧',
      hint: '`psql -c "ALTER TABLE members REPLICA IDENTITY FULL"` → `psql -c "\\d+ members"` 맨 아래 `Replica Identity: FULL`.',
      gui: 'DB 클라이언트에서 같은 ALTER TABLE.',
      check: fullIdentity,
    },
    {
      id: 'connector',
      label: '커넥터 members-cdc (members 만, email 은 빼고)',
      hint: `\`${CREATE}\` → \`kafka-console-consumer --bootstrap-server localhost:9092 --topic ${TOPIC} --from-beginning --max-messages 1\` 에 email 이 없어야 해요.`,
      gui: 'Kafka UI → Kafka Connect 새 커넥터 폼에는 column.exclude.list 칸이 없어요: 터미널의 curl 로 만들어요.',
      check: async (ws) => (await connectorOk(ws)) && (await onlyMembers(ws)),
      async stuck(ws) {
        const c = (await readConnect(ws.disk)).connectors[CONNECTOR]
        if (c && (await events(ws)).some((e) => e.after && 'email' in e.after))
          return 'email 이 토픽에 나갔어요. 커넥터를 지우고 (DELETE), 토픽도 지운 뒤 (kafka-topics --delete) column.exclude.list 를 넣어 다시 만들어요.'
        if (!(await onlyMembers(ws)))
          return '다른 표의 토픽도 생겼어요. table.include.list 를 public.members 로 좁히고, 생긴 토픽은 지워요.'
        return null
      },
    },
    {
      id: 'change',
      label: '등급 하나 바꿔서 before · after 확인',
      hint: `\`psql -c "UPDATE members SET grade = 'VIP' WHERE id = 7"\` → \`kafka-console-consumer --bootstrap-server localhost:9092 --topic ${TOPIC} --from-beginning | grep '"op":"u"'\``,
      check: changeSeen,
      async stuck(ws) {
        if ((await events(ws)).some((e) => e.op === 'u' && e.before === null))
          return 'u 이벤트의 before 가 null 이에요. REPLICA IDENTITY FULL 을 한 다음에 다시 바꿔 봐요.'
        return null
      },
    },
    {
      id: 'cron',
      label: '밤 덤프를 crontab 에서 빼기',
      hint: '`crontab -l | grep -v members-dump | crontab -` → `crontab -l`',
      check: dumpOff,
    },
  ],

  solution: [
    {
      title: '지금 상황',
      commands: ['cat ~/batch/members-dump/README.md', 'crontab -l', `curl -s ${C}/connectors`],
      text: '덤프는 매일 전체를 다시 쓰고, 하루 사이의 변경과 탈퇴는 남지 않는다.',
    },
    {
      title: '이전 값 받기',
      commands: ['psql -c "ALTER TABLE members REPLICA IDENTITY FULL"'],
      text: '기본 (DEFAULT) 은 WAL 에 키만 남겨서 UPDATE 의 before 가 null 이다.',
    },
    {
      title: '커넥터',
      commands: [CREATE, `curl -s ${C}/connectors/${CONNECTOR}/status`],
      text: 'table.include.list 로 members 만, column.exclude.list 로 email 은 아예 안 나가게. 만들자마자 120명 스냅샷.',
    },
    {
      title: '바꿔 보기',
      commands: [
        `psql -c "UPDATE members SET grade = 'VIP' WHERE id = 7"`,
        `kafka-console-consumer --bootstrap-server localhost:9092 --topic ${TOPIC} --from-beginning | grep '"op":"u"'`,
      ],
      text: 'before.grade BASIC, after.grade VIP. email 은 없다.',
    },
    {
      title: '덤프 끄기',
      commands: ['crontab -l | grep -v members-dump | crontab -', 'crontab -l'],
      text: '이제 웨어하우스는 토픽을 따라간다. 밤 배치는 필요 없다.',
    },
  ],

  story: {
    assign: [
      { from: 'devil', text: '회원 밤 덤프, 이번 주에 CDC 로 바꿔. 결정 사항은 ~/batch/members-dump/README.md.' },
      { from: 'jiyoon', text: '교육 때 한 그대로예요. 다만 이번엔 운영 표라서 email 은 꼭 빼야 해요.' },
    ],
    steps: {
      identity: [{ from: 'sungho', text: 'REPLICA IDENTITY 바꾼 거 확인했어요. 이제 UPDATE 에 옛 줄이 같이 와요.' }],
      connector: [{ from: 'jiyoon', text: '스냅샷 120명 들어왔고 email 없어요. 하나 바꿔서 확인해 봐요.' }],
      change: [{ from: 'sungho', text: 'BASIC → VIP 가 그대로 보이네요. 웨어하우스 쪽 이력 표가 이걸로 채워져요.' }],
    },
    complete: [
      { from: 'devil', text: '밤 덤프 빠졌고 변경은 바로 따라간다. 됐다.' },
      { from: 'jiyoon', text: '커넥터는 Kafka UI 의 Kafka Connect 에서 상태를 볼 수 있어요. 멈추면 알림 걸어 둘게요.' },
    ],
  },
}
