import { withKafka } from '../../kafka/engine'
import { EDU_COUNTER, EDU_MESSAGES, EDU_ORDERS, EDU_PARTITIONS, installEduCounter } from '../../kafka/eduCounter'
import { ranCommand } from '../../terminal/workspace'
import type { Workspace } from '../../terminal/workspace'
import type { MissionDef } from '../types'

/**
 * 기초 교육 2차 · Kafka 그룹과 오프셋 (시니어, before `rebalance-storm`): one consumer holding all
 * four partitions, a second instance splitting them two and two (a rebalance), then stopping the
 * group and rewinding its offsets to the start (`--reset-offsets --to-earliest`). Only the topic
 * `edu-orders`, the group `edu-counter` and its practice service (`edu-counter@N`) are touched.
 *
 * Looking (describe) is checked from the command log: the terminal, the Kafka app's command tab, or
 * the Kafka UI group page (it logs the same describe line). Everything else from the cluster.
 */
const BS = '--bootstrap-server localhost:9092'
export const DESCRIBE = `kafka-consumer-groups.sh ${BS} --describe --group ${EDU_COUNTER} --members --verbose`
const LAG = `kafka-consumer-groups.sh ${BS} --describe --group ${EDU_COUNTER}`
const RESET = (how: '--dry-run' | '--execute') =>
  `kafka-consumer-groups.sh ${BS} --group ${EDU_COUNTER} --reset-offsets --topic ${EDU_ORDERS} --to-earliest ${how}`

/** Kafka tools in the terminal (with or without .sh), or the Kafka app (command tab · UI). */
const ranKafka = (ws: Workspace, re: RegExp) => ranCommand(ws, ['shell', 'kafka'], re)
const described = (ws: Workspace) =>
  ranKafka(ws, new RegExp(`\\bkafka-consumer-groups(\\.sh)?\\b.*--describe\\b.*--group\\s+${EDU_COUNTER}\\b`)) ||
  ranKafka(ws, new RegExp(`\\bkafka-consumer-groups(\\.sh)?\\b.*--group\\s+${EDU_COUNTER}\\b.*--describe\\b`))

/** The second instance joined at some point (kept in the group's rebalance history). */
const scaledOut = (ws: Workspace) =>
  withKafka(ws.disk, (k) => {
    const g = k.d.groups[EDU_COUNTER]
    return !!g?.history.some((h) => h.reason.startsWith(`${EDU_COUNTER}-2 `))
  })

/** Two members, two partitions each, right now. */
const splitNow = (ws: Workspace) =>
  withKafka(ws.disk, (k) => {
    if (!k.d.groups[EDU_COUNTER]) return false
    const v = k.groupView(EDU_COUNTER)
    return v.members.length === 2 && v.members.every((m) => m.assigned.length === EDU_PARTITIONS / 2)
  })

/** Nobody in the group and every partition's committed offset at the start: all to read again. */
const rewound = (ws: Workspace) =>
  withKafka(ws.disk, (k) => {
    const g = k.d.groups[EDU_COUNTER]
    if (!g || g.members.length || !k.d.topics[EDU_ORDERS]) return false
    const parts = k.topicView(EDU_ORDERS).partitions
    return (
      parts.reduce((n, p) => n + p.end - p.start, 0) === EDU_MESSAGES &&
      parts.every((p) => g.offsets[`${EDU_ORDERS}:${p.partition}`] === p.start)
    )
  })

export const kafkaOffsetsTraining: MissionDef = {
  id: 'edu-kafka-offsets',
  title: '기초 교육: Kafka 컨슈머 그룹 나눠 읽기와 오프셋 되감기',
  summary: `연습 그룹 ${EDU_COUNTER} 에 컨슈머를 하나 더 붙여 파티션 4개를 나눠 받는 것을 보고, 그룹을 멈춘 뒤 오프셋을 처음으로 되감는다.`,
  rank: '시니어',
  skill: 'Kafka',
  service: '기초 교육',
  from: 'angel',
  chapter: 'event-consumer-lag',
  names: [EDU_ORDERS, EDU_COUNTER, `${EDU_COUNTER}@2`],
  parSeconds: 300,
  parCommands: 7,

  setup: installEduCounter,
  prepareWork: installEduCounter,

  steps: [
    {
      id: 'members',
      label: `그룹 ${EDU_COUNTER} 의 멤버 보기 (컨슈머 1대가 파티션 4개)`,
      hint: `\`${DESCRIBE}\`. ASSIGNMENT 칸에 컨슈머 하나가 ${EDU_ORDERS} 의 0 · 1 · 2 · 3 을 다 가진 게 보여요.`,
      gui: `바탕화면 **Kafka** 앱 → \`Consumers\` → edu-counter 줄을 눌러요. 파티션 표의 Consumer ID 가 모두 같은 컨슈머예요.`,
      check: async (ws) => described(ws),
    },
    {
      id: 'scale',
      label: `컨슈머 2번을 켜서 파티션을 2개씩 나눠 받기 (systemctl start ${EDU_COUNTER}@2)`,
      hint: `\`systemctl start ${EDU_COUNTER}@2\` 다음 \`${DESCRIBE}\` 를 다시 봐요. 새 멤버가 들어오면 리밸런스가 일어나서 파티션이 다시 나뉘어요.`,
      gui: `**서버 관리** 앱 \`개요\` → 서비스 edu-counter@2 줄의 \`시작\` → Kafka 앱 Consumers 에서 edu-counter 를 다시 열면 파티션이 둘로 나뉘어 있어요.`,
      check: async (ws) => ((await splitNow(ws)) || (await scaledOut(ws))) && described(ws),
      async stuck(ws) {
        const n = await withKafka(ws.disk, (k) => k.d.groups[EDU_COUNTER]?.members.length ?? 0)
        if (n > 2)
          return `컨슈머가 ${n}대예요. 파티션이 4개라 4대까지는 나눠 갖지만, 이번에는 2대에서 2개씩 보는 거예요. \`systemctl stop ${EDU_COUNTER}@3\` 처럼 꺼요.`
        return null
      },
    },
    {
      id: 'reset',
      label: '그룹을 멈추고 오프셋을 처음으로 되감기 (--reset-offsets --to-earliest)',
      hint: `\`systemctl stop '${EDU_COUNTER}@*'\` 로 둘 다 끄고, \`${RESET('--dry-run')}\` 로 어디로 갈지 본 다음 \`${RESET('--execute')}\`. \`${LAG}\` 의 LAG 이 ${EDU_MESSAGES} 가 돼요.`,
      gui: `서버 관리 \`개요\` 에서 edu-counter@1 · @2 를 \`중지\` → Kafka 앱 Consumers → edu-counter → \`오프셋 리셋\` → Reset type EARLIEST → \`리셋\`. Total lag 이 12 가 돼요.`,
      check: rewound,
      async stuck(ws) {
        const members = await withKafka(ws.disk, (k) => k.d.groups[EDU_COUNTER]?.members.length ?? 0)
        if (members && ranKafka(ws, /--reset-offsets\b/))
          return `컨슈머가 ${members}대 돌고 있어서 되감기가 거부됐어요 (inactive 여야 해요). \`systemctl stop '${EDU_COUNTER}@*'\` 로 먼저 꺼요.`
        // The last reset typed (or sent from the Kafka UI) only showed the plan.
        const last = (ws.commandLog ?? []).filter((c) => /--reset-offsets\b/.test(c.input)).at(-1)
        if (!members && last && !/--execute\b/.test(last.input))
          return '--dry-run 은 어디로 갈지 보여 주기만 해요. 같은 명령을 --execute 로 한 번 더 쳐야 바뀌어요.'
        return null
      },
    },
  ],

  solution: [
    {
      title: '멤버 보기',
      commands: [`systemctl status ${EDU_COUNTER}@1`, DESCRIBE],
      text: '그룹 안의 컨슈머는 파티션을 나눠 가져요. 1대뿐이면 4개를 혼자 읽어요.',
    },
    {
      title: '한 대 더 (리밸런스)',
      commands: [`systemctl start ${EDU_COUNTER}@2`, DESCRIBE],
      text: '새 멤버가 들어오거나 나가면 그룹이 파티션을 다시 나눠요 (리밸런스). 그동안은 읽기가 잠깐 멈춰요. 파티션보다 컨슈머가 많으면 남는 컨슈머는 놀아요.',
    },
    {
      title: '멈추고 되감기',
      commands: [`systemctl stop '${EDU_COUNTER}@*'`, LAG, RESET('--dry-run'), RESET('--execute'), LAG],
      text: `오프셋 되감기는 그룹이 비어 있을 때만 돼요. --dry-run 으로 먼저 보고 --execute. LAG 이 ${EDU_MESSAGES} 이면 다시 켰을 때 처음부터 다시 읽어요 (그래서 컨슈머는 같은 메시지를 두 번 받아도 괜찮게, 멱등하게 만들어요).`,
    },
  ],

  story: {
    assign: [
      { from: 'angel', text: '컨슈머 장애가 오기 전에 Kafka 2부 교육, {{jiyoon}} 님이 해 줄 거예요.' },
      {
        from: 'jiyoon',
        text: `바로 시작해요! 연습 그룹은 \`${EDU_COUNTER}\`, 토픽은 \`${EDU_ORDERS}\` (파티션 4개). 지금 컨슈머 1대가 돌아요. 먼저 멤버를 봐요: \`${DESCRIBE}\``,
      },
    ],
    steps: {
      members: [
        {
          from: 'jiyoon',
          text: `혼자 4개를 다 갖고 있죠? 한 대 더 켜 봐요: \`systemctl start ${EDU_COUNTER}@2\`, 그리고 멤버를 다시 봐요.`,
        },
      ],
      scale: [
        {
          from: 'jiyoon',
          text: `아 그리고! 이게 리밸런스예요. 이제 되감기: \`systemctl stop '${EDU_COUNTER}@*'\` 로 끄고 \`${RESET('--dry-run')}\`, 괜찮으면 --execute 로.`,
        },
      ],
    },
    complete: [
      {
        from: 'jiyoon',
        text: 'Kafka 2부 끝! 멤버가 바뀌면 리밸런스, 되감기는 그룹을 멈추고 dry-run 먼저. 다시 읽어도 괜찮게 멱등하게요!',
      },
    ],
  },
}
