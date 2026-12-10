import { withKafka } from '../../kafka/engine'
import type { Disk } from '../../terminal/fs'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 · Kafka (시니어, before the first senior job): the version and the topic list, a topic
 * of my own with 3 partitions, keyed messages in, a consumer group reading them from the start,
 * and the group's lag. Only `edu-hello` and the group `edu-reader` are touched.
 */
export const EDU_TOPIC = 'edu-hello'
export const EDU_GROUP = 'edu-reader'
const BS = '--bootstrap-server localhost:9092'

const PRODUCE = (key: string, text: string) =>
  `echo "${key}:${text}" | kafka-console-producer.sh ${BS} --topic ${EDU_TOPIC} --property parse.key=true --property key.separator=:`
const CREATE = `kafka-topics.sh ${BS} --create --topic ${EDU_TOPIC} --partitions 3 --replication-factor 1`
const CONSUME = `kafka-console-consumer.sh ${BS} --topic ${EDU_TOPIC} --group ${EDU_GROUP} --from-beginning --property print.key=true --property print.partition=true`
const DESCRIBE = `kafka-consumer-groups.sh ${BS} --describe --group ${EDU_GROUP}`

/** Kafka tools in the terminal (with or without .sh), or the Kafka app's command tab. */
const ranKafka = (ws: Workspace, re: RegExp) => ranCommand(ws, ['shell', 'kafka'], re)

async function prepare(disk: Disk) {
  await withKafka(disk, (k) => {
    if (k.d.groups[EDU_GROUP]) k.deleteGroup(EDU_GROUP)
    if (k.d.topics[EDU_TOPIC]) k.deleteTopic(EDU_TOPIC)
  })
}

const partitionCount = (ws: Workspace) => withKafka(ws.disk, (k) => k.d.topics[EDU_TOPIC]?.parts.length ?? 0)
const messageCount = (ws: Workspace) =>
  withKafka(ws.disk, (k) =>
    k.d.topics[EDU_TOPIC] ? k.topicView(EDU_TOPIC).partitions.reduce((n, p) => n + p.end - p.start, 0) : 0,
  )
/** The group has committed past every message of the topic (nothing left to read). */
const groupCaughtUp = (ws: Workspace) =>
  withKafka(ws.disk, (k) => {
    const g = k.d.groups[EDU_GROUP]
    if (!g || !k.d.topics[EDU_TOPIC]) return false
    const parts = k.topicView(EDU_TOPIC).partitions
    return (
      parts.reduce((n, p) => n + p.end - p.start, 0) >= 3 &&
      parts.every((p) => (g.offsets[`${EDU_TOPIC}:${p.partition}`] ?? 0) >= p.end)
    )
  })

export const kafkaTraining: MissionDef = {
  id: 'edu-kafka-basics',
  title: '기초 교육: Kafka 토픽에 넣고 읽기',
  summary: `내 토픽 ${EDU_TOPIC} (파티션 3개) 를 만들고, 키가 있는 메시지 3개를 넣고, 컨슈머 그룹 ${EDU_GROUP} 으로 처음부터 읽고, LAG 을 본다.`,
  rank: '시니어',
  skill: 'Kafka',
  service: '기초 교육',
  from: 'angel',
  chapter: 'event-consumer-lag',
  names: [EDU_TOPIC, EDU_GROUP],
  parSeconds: 360,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'list',
      label: '설치 확인과 토픽 목록 (--version · --list)',
      hint: `\`kafka-topics.sh --version\` 이 버전을 답하면 설치된 거예요. \`kafka-topics.sh ${BS} --list\` 로 회사 토픽 목록을 봐요.`,
      gui: `바탕화면 **Kafka** 앱 → 왼쪽 \`대시보드\` (버전) 와 \`Topics\` (토픽 목록) 를 눌러 봐요.`,
      check: async (ws) =>
        ranKafka(ws, /\bkafka-topics(\.sh)?\b.*--version\b/) && ranKafka(ws, /\bkafka-topics(\.sh)?\b.*--list\b/),
    },
    {
      id: 'create',
      label: `내 토픽 ${EDU_TOPIC} 만들기 (파티션 3개)`,
      hint: `\`${CREATE}\` 다음 \`kafka-topics.sh ${BS} --describe --topic ${EDU_TOPIC}\` 로 파티션 0 · 1 · 2 를 봐요.`,
      gui: `Kafka UI → \`Topics\` → \`+ 토픽 추가\` → 이름 \`edu-hello\`, 파티션 수 3, Replication factor 1 → \`만들기\`.`,
      check: async (ws) => (await partitionCount(ws)) === 3,
    },
    {
      id: 'produce',
      label: '키가 있는 메시지 3개 넣기 (producer)',
      hint: `한 줄에 하나씩: \`${PRODUCE('u1', '첫 주문')}\`, 같은 방법으로 \`u2:두 번째 주문\`, \`u1:세 번째 주문\`. \`키:내용\` 에서 키가 같으면 같은 파티션으로 가요.`,
      gui: `edu-hello 토픽 → \`Messages\` 탭 → \`메시지 보내기\` → Key \`u1\` · Value \`첫 주문\` → \`보내기\`. 같은 방법으로 u2 · u1.`,
      check: async (ws) => (await messageCount(ws)) >= 3,
    },
    {
      id: 'consume',
      label: `그룹 ${EDU_GROUP} 으로 처음부터 읽기 (consumer)`,
      hint: `\`${CONSUME}\`. u1 의 두 메시지는 같은 파티션에서 넣은 순서대로 나와요. 그룹으로 읽으면 어디까지 읽었는지 (offset) 가 저장돼요.`,
      gui: `Kafka UI → edu-hello → \`Messages\` 탭 → \`컨슈머 그룹으로 읽기\` → Consumer group \`edu-reader\`, 처음부터 켬 → \`그룹으로 읽기\`. 표는 들여다보기만 하고, 이 버튼은 콘솔 컨슈머로 읽어 오프셋을 저장해요.`,
      check: groupCaughtUp,
    },
    {
      id: 'lag',
      label: '그룹의 LAG 보기 (consumer-groups --describe)',
      hint: `\`${DESCRIBE}\`. LAG = 마지막 offset - 그룹이 읽은 offset. 0 이면 다 읽은 거예요. 메시지를 하나 더 넣고 다시 보면 1 이 돼요.`,
      gui: `Kafka UI → \`Consumers\` → edu-reader 줄을 누르면 파티션마다 LAG 가 보여요.`,
      check: async (ws) => ranKafka(ws, /\bkafka-consumer-groups(\.sh)?\b.*--describe\b/) && (await groupCaughtUp(ws)),
    },
  ],

  solution: [
    {
      title: '설치 확인',
      commands: ['kafka-topics.sh --version', `kafka-topics.sh ${BS} --list`],
      text: '회사 클러스터에는 브로커가 여러 대 있고, 토픽은 메시지가 쌓이는 이름 붙은 통로예요.',
    },
    {
      title: '토픽 만들기',
      commands: [CREATE, `kafka-topics.sh ${BS} --describe --topic ${EDU_TOPIC}`],
      text: '파티션은 토픽을 나눈 줄이에요. 파티션 안에서만 순서가 지켜지고, 파티션 수만큼 나눠 읽을 수 있어요.',
    },
    {
      title: '넣기',
      commands: [PRODUCE('u1', '첫 주문'), PRODUCE('u2', '두 번째 주문'), PRODUCE('u1', '세 번째 주문')],
      text: '키의 해시로 파티션이 정해져요. 같은 사용자 (u1) 의 이벤트는 늘 같은 파티션이라 순서가 지켜져요.',
    },
    {
      title: '읽기',
      commands: [CONSUME],
      text: '--from-beginning 은 처음 읽는 그룹이 맨 앞부터 읽게 해요. 읽은 위치는 그룹 이름으로 저장돼요.',
    },
    {
      title: 'LAG',
      commands: [DESCRIBE],
      text: 'CURRENT-OFFSET 과 LOG-END-OFFSET 이 같으면 LAG 0. 장애 때 가장 먼저 보는 숫자예요.',
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '시니어 축하해요! 이제 Kafka 를 직접 다뤄요. Kafka 교육은 {{jiyoon}} 님이 해 줄 거예요.' },
      {
        from: 'jiyoon',
        text: `바로 가요! 내 토픽은 \`${EDU_TOPIC}\`, 그룹은 \`${EDU_GROUP}\` 예요. \`kafka-topics.sh --version\` 과 \`kafka-topics.sh ${BS} --list\` 부터 봐요.`,
      },
    ],
    steps: {
      list: [{ from: 'jiyoon', text: `좋아요! 토픽 만들기: \`${CREATE}\`` }],
      create: [
        {
          from: 'jiyoon',
          text: `메시지 넣기: \`${PRODUCE('u1', '첫 주문')}\` 처럼 u2:두 번째 주문, u1:세 번째 주문까지 3개.`,
        },
      ],
      produce: [{ from: 'jiyoon', text: `아 그리고! 읽기: \`${CONSUME}\`` }],
      consume: [{ from: 'jiyoon', text: `마지막: \`${DESCRIBE}\` 로 LAG 이 0 이면 다 읽은 거예요.` }],
    },
    complete: [
      {
        from: 'jiyoon',
        text: 'Kafka 교육 끝! 토픽 · 파티션 · 키 · 컨슈머 그룹 · LAG. 회사 토픽 (orders 등) 은 함부로 지우거나 offset 을 바꾸지 않아요. 멱등하게요!',
      },
    ],
  },
}
