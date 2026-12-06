import { withKafka } from '../kafka/engine'
import type { Kafka } from '../kafka/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * Emergency: the Kafka brokers' disks are at 91%. Last week someone debugging the click pipeline
 * set the clicks topic to keep messages forever and made a copy topic (clicks.debug), also forever,
 * that nobody reads. Put retention back to the team standard and delete the copy, without
 * touching the topics the services use.
 */
export const DISK_NOTE = `${HOME}/kafka-disk.md`
export const DEBUG_TOPIC = 'clicks.debug'
export const STANDARD_MS = 86_400_000
const WEEK_MS = 7 * STANDARD_MS
const KEEP = ['orders', 'clicks', 'orders.dlq']

const NOTE = `# 긴급: Kafka 브로커 디스크 91%

$ df -h /var/lib/kafka   (kafka-1, kafka-2, kafka-3 모두 비슷)
Filesystem      Size  Used Avail Use% Mounted on
/dev/nvme1n1    500G  455G   45G  91% /var/lib/kafka

95% 가 넘으면 브로커가 멈춰요. 그러면 주문(orders)도 못 받아요.

데이터팀 표준 보존 기간 (retention.ms)
- orders       7일  (604800000)
- clicks       1일  (86400000)
- orders.dlq  14일  (1209600000)
- 그 밖의 토픽은 만든 사람이 지울 날짜를 정해 둬야 함

지난주 변경 기록
- 서지윤: clicks 디버깅하느라 보존 설정을 바꿈, clicks 를 복사한 토픽도 하나 만듦 (끝나면 정리 예정이었음)
`

async function seed(disk: Disk) {
  await withKafka(disk, (k) => {
    k.setConfigs('clicks', { 'retention.ms': '-1' })
    if (!k.topicNames().includes(DEBUG_TOPIC)) {
      k.createTopic(DEBUG_TOPIC, 6, 3, { 'retention.ms': '-1' })
      const copy = k.topic(DEBUG_TOPIC)
      for (const [p, part] of k.topic('clicks').parts.entries())
        copy.parts[p]!.recs.push(...part.recs.map((r) => ({ ...r })))
      k.dirty = true
    }
  })
}

async function prepare(disk: Disk) {
  if (await disk.exists(DISK_NOTE)) return
  await disk.mkdirp(HOME)
  await disk.writeText(DISK_NOTE, NOTE)
  await seed(disk)
}

const retentionOk = (k: Kafka) => {
  if (!k.d.topics.clicks) return false
  const ms = Number(k.config('clicks', 'retention.ms'))
  return ms > 0 && ms <= WEEK_MS
}

async function retentionBack(ws: Workspace): Promise<boolean> {
  return withKafka(ws.disk, retentionOk)
}

async function debugGone(ws: Workspace): Promise<boolean> {
  return withKafka(ws.disk, (k) => !k.d.topics[DEBUG_TOPIC] && KEEP.every((t) => !!k.d.topics[t]))
}

/** When time runs out, 서지윤 cleans up her own leftovers. */
export async function recoverKafkaDisk(disk: Disk) {
  await prepare(disk)
  await withKafka(disk, (k) => {
    if (k.d.topics.clicks) k.setConfigs('clicks', { 'retention.ms': String(STANDARD_MS) })
    if (k.d.topics[DEBUG_TOPIC]) k.deleteTopic(DEBUG_TOPIC)
  })
}

const B = '--bootstrap-server localhost:9092'

export const kafkaDisk: MissionDef = {
  id: 'kafka-disk-retention',
  title: '긴급: Kafka 디스크 91%',
  summary:
    'Kafka 브로커 디스크가 91% 다. 지난주 디버깅하면서 clicks 토픽을 영원히 보존하게 바꾸고, 아무도 안 읽는 복사 토픽까지 남겼다. 보존 기간을 표준으로 되돌리고 복사 토픽을 지운다. 서비스가 쓰는 토픽은 건드리지 않는다.',
  rank: '시니어',
  skill: 'Kafka · 보존 기간 · 장애 대응',
  service: 'Dativus',
  from: 'devil',
  chapter: 'kafka-retention',
  parSeconds: 420,
  parCommands: 7,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'retention',
      label: 'clicks 토픽의 보존 기간을 표준(1일)으로 되돌리기',
      hint: `\`cat ~/kafka-disk.md\` → \`kafka-configs.sh ${B} --entity-type topics --entity-name clicks --describe\` 에 retention.ms=-1(영원히)이 보여요. \`kafka-configs.sh ${B} --entity-type topics --entity-name clicks --alter --add-config retention.ms=86400000\``,
      check: retentionBack,
    },
    {
      id: 'debug',
      label: '아무도 안 읽는 복사 토픽 지우기 (서비스 토픽은 그대로)',
      hint: `\`kafka-topics.sh ${B} --list\` 로 토픽을 보고, 지우기 전에 읽는 그룹이 없는지 \`kafka-consumer-groups.sh ${B} --describe --all-groups\` 로 확인해요. 그다음 \`kafka-topics.sh ${B} --delete --topic clicks.debug\`.`,
      check: debugGone,
      async stuck(ws) {
        const broke = await withKafka(ws.disk, (k) => KEEP.filter((t) => !k.d.topics[t]))
        return broke.length
          ? `${broke.join(', ')} 토픽이 없어졌어요. 서비스가 쓰는 토픽이에요. 데이터는 돌아오지 않아요. 지울 땐 이름을 두 번 확인해요.`
          : null
      },
    },
  ],

  solution: [
    {
      title: '무엇이 디스크를 먹나',
      commands: [
        'cat ~/kafka-disk.md',
        `kafka-topics.sh ${B} --list`,
        `kafka-configs.sh ${B} --entity-type topics --entity-name clicks --describe`,
        `kafka-configs.sh ${B} --entity-type topics --entity-name clicks.debug --describe`,
      ],
      text: 'clicks 와 clicks.debug 둘 다 retention.ms=-1: 지우지 않고 영원히 쌓는다. 하루 지나면 버려야 할 클릭이 일주일 넘게 쌓였다.',
    },
    {
      title: '보존 기간 되돌리기',
      commands: [
        `kafka-configs.sh ${B} --entity-type topics --entity-name clicks --alter --add-config retention.ms=86400000`,
        `kafka-configs.sh ${B} --entity-type topics --entity-name clicks --describe`,
      ],
      text: '하루 넘은 세그먼트부터 지워진다. 설정 하나로 몇백 GB 가 풀린다.',
    },
    {
      title: '복사 토픽 지우기',
      commands: [
        `kafka-consumer-groups.sh ${B} --describe --all-groups`,
        `kafka-topics.sh ${B} --delete --topic clicks.debug`,
        `kafka-topics.sh ${B} --list`,
      ],
      text: '어느 그룹도 clicks.debug 를 읽지 않는다. 지우기 전에 읽는 사람이 없는지 확인하는 게 순서다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '긴급. Kafka 브로커 디스크 91%. 95% 넘으면 브로커가 서고 주문도 멈춘다. 지금 봐. ~/kafka-disk.md',
        prompt: 'd-kafka-disk',
      },
      {
        from: 'angel',
        text: '서지윤 선임님이 "지난주 디버깅하고 정리를 깜빡했다"고 미안해하세요. 어떤 설정을 바꿨는지는 kafka-configs 로 볼 수 있어요.',
      },
    ],
    steps: {
      retention: [{ from: 'angel', text: '디스크가 줄고 있어요! 남은 정리도 해 주세요.' }],
    },
    complete: [
      { from: 'devil', text: '디스크 40%. 됐다. 디버깅용으로 만든 건 지울 날짜를 같이 적어. 규칙으로 만들어.' },
      { from: 'angel', text: '보존 기간은 토픽마다 "얼마나 오래 필요한가"부터 정하는 거예요. 오늘 확실히 배웠죠?' },
    ],
    prompts: {
      'd-kafka-disk': [
        {
          text: '어느 토픽이 표준보다 오래 보존하는지부터 보겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. 서비스 토픽은 건드리지 말고.' }],
        },
        {
          text: '브로커 디스크를 늘려 달라고 인프라팀에 요청할까요?',
          effects: { devil: -2 },
          reactions: [{ from: 'devil', text: '디스크 붙이는 데 반나절이다. 그 사이에 95% 넘는다. 쌓이는 이유부터.' }],
        },
      ],
    },
  },
}
