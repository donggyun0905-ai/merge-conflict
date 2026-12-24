import { POINT_APP, POINT_CONF, POINT_INSTANCES, POINT_LOG, installPointApp } from '../kafka/apps'
import { batchMs, storming, withKafka } from '../kafka/engine'
import type { Kafka } from '../kafka/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import type { MissionDef } from './types'

/**
 * The points consumer takes 500 orders per poll and spends a second on each, but the group drops
 * a member that has not polled again within five minutes. Every member drops out mid-batch,
 * rejoins, gets its partitions back and drops out again: a rebalance storm, and no points for two
 * hours. Make a batch fit in the poll interval with room to spare, then switch to the cooperative
 * assignor so a member coming or going stops only the partitions that move.
 */
export const STORM_NOTE = `${HOME}/point-settler.md`
/** Longer than this and a consumer that really died goes unnoticed for too long. */
export const MAX_INTERVAL_MS = 600_000

const NOTE = `# 포인트 적립이 2시간째 0건

증상: 주문은 들어오는데 포인트가 안 쌓여요. CS 문의 40건.
앱: point-settler (서버 3대, Kafka 컨슈머 그룹 point-settler, 토픽 orders)
2시간 전 배포: "포인트 API 호출 재시도 추가" → 주문 하나 처리에 평균 1초

어디를 보나
- 상태      systemctl status point-settler
- 로그      ${POINT_LOG}
- 그룹      kafka-consumer-groups.sh --bootstrap-server localhost:9092 --describe --group point-settler --state
- 설정      ${POINT_CONF}
- 설정을 고친 뒤엔 systemctl restart point-settler

팀 기준
- max.poll.interval.ms 는 10분(600000)을 넘기지 않아요. 정말 죽은 컨슈머를 늦게 알아채요.
- 배치 하나가 max.poll.interval.ms 의 절반 안에 끝나게 잡아요 (API 가 느려지는 날도 있어요).
`

async function prepare(disk: Disk) {
  if (await disk.exists(STORM_NOTE)) return
  await disk.mkdirp(HOME)
  await disk.writeText(STORM_NOTE, NOTE)
  await installPointApp(disk)
}

const running = (k: Kafka) => k.group(POINT_APP).members.filter((m) => m.app).length === POINT_INSTANCES

/** The applied settings leave a batch half the interval or less, and the interval is not stretched. */
function calm(k: Kafka): boolean {
  if (!k.d.groups[POINT_APP]) return false
  const g = k.group(POINT_APP)
  const poll = g.app?.poll
  if (!poll || !running(k) || storming(g)) return false
  return batchMs(poll) * 2 <= poll.intervalMs && poll.intervalMs <= MAX_INTERVAL_MS
}

async function stormOver(ws: Workspace) {
  return withKafka(ws.disk, calm)
}

async function cooperative(ws: Workspace) {
  return withKafka(ws.disk, (k) => calm(k) && k.group(POINT_APP).strategy === 'cooperative-sticky')
}

/** Why the first step has not passed yet, once the player has restarted with new settings. */
async function stormStuck(ws: Workspace): Promise<string | null> {
  return withKafka(ws.disk, (k) => {
    if (!k.d.groups[POINT_APP]) return null
    const g = k.group(POINT_APP)
    const poll = g.app?.poll
    if (!poll) return null
    if (!running(k)) return '앱이 멈춰 있어요. `systemctl restart point-settler` 로 다시 띄워요.'
    if (poll.intervalMs > MAX_INTERVAL_MS)
      return `max.poll.interval.ms 를 ${poll.intervalMs / 1000}초로 늘렸네요. 폭주는 멈추지만, 정말 죽은 컨슈머를 그만큼 늦게 알아채요. 팀 기준은 10분 이하예요. 한 번에 가져오는 양(max.poll.records)을 줄여요.`
    if (!storming(g) && batchMs(poll) * 2 > poll.intervalMs)
      return `배치 ${batchMs(poll) / 1000}초 / 허용 ${poll.intervalMs / 1000}초: 지금은 안 넘지만 아슬아슬해요. API 가 조금만 느려져도 다시 폭주해요. 절반 안에 끝나게 잡아요.`
    return null
  })
}

const B = '--bootstrap-server localhost:9092'

export const rebalanceStorm: MissionDef = {
  id: 'rebalance-storm',
  title: '리밸런스가 멈추지 않는다',
  summary:
    '포인트 적립 컨슈머 세 대가 배치를 끝내기도 전에 그룹에서 빠지고 다시 들어오기를 반복한다(리밸런스 폭주). 2시간째 적립 0건. ⟦배치 하나가 poll 간격 안에 넉넉히 끝나게 설정을 고치고, 한 대가 들고 날 때 전부 멈추지 않게 배정 방식을 바꾼다.¦왜 쫓겨나는지 찾아 설정을 고치고, 한 대가 들고 날 때 전부 멈추지 않게 한다.⟧',
  rank: '시니어',
  skill: 'Kafka · 컨슈머 그룹 · 리밸런스',
  service: 'Dativus',
  from: 'devil',
  chapter: 'consumer-rebalance',
  names: [POINT_CONF],
  parSeconds: 540,
  parCommands: 8,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'poll',
      label:
        '⟦배치가 max.poll.interval.ms 의 절반 안에 끝나게 고치고 다시 띄우기¦컨슈머가 왜 자꾸 쫓겨나는지 찾아 고치고 다시 띄우기⟧',
      hint: `\`cat ~/point-settler.md\` → \`systemctl status point-settler\` → \`tail -3 ${POINT_LOG}\`. 500건 × 1초 = 500초인데 허용은 300초예요. 한 번에 가져오는 양을 줄여요: \`sed -i 's/max.poll.records=500/max.poll.records=100/' ${POINT_CONF}\` → \`systemctl restart point-settler\`.`,
      check: stormOver,
      stuck: stormStuck,
    },
    {
      id: 'assignor',
      label:
        '⟦배정 방식을 CooperativeStickyAssignor 로 바꾸고 다시 띄우기¦하나가 들고 날 때 모두가 멈추지 않게 배정 방식을 바꾸고 다시 띄우기⟧',
      hint: `지금은 RangeAssignor: 한 대가 들고 날 때마다 모든 파티션을 내려놓고 다시 나눠요. \`sed -i 's/RangeAssignor/CooperativeStickyAssignor/' ${POINT_CONF}\` → \`systemctl restart point-settler\`. 그룹 상태는 \`kafka-consumer-groups.sh ${B} --describe --group point-settler --state\`.`,
      check: cooperative,
    },
  ],

  solution: [
    {
      title: '무슨 일이 일어나고 있나',
      commands: [
        'cat ~/point-settler.md',
        'systemctl status point-settler',
        `tail -3 ${POINT_LOG}`,
        `kafka-consumer-groups.sh ${B} --describe --group point-settler --state`,
        `cat ${POINT_CONF}`,
      ],
      text: '로그가 이유를 그대로 말한다: poll() 사이 시간이 max.poll.interval.ms 를 넘었다. 500건 × 1초 = 500초, 허용은 300초. 배치를 끝내기 전에 그룹에서 빠지고, 다시 들어오면 리밸런스가 또 일어나고, 커밋은 한 번도 못 한다.',
    },
    {
      title: '배치를 poll 간격 안에',
      commands: [
        `sed -i 's/max.poll.records=500/max.poll.records=100/' ${POINT_CONF}`,
        'systemctl restart point-settler',
        'systemctl status point-settler',
      ],
      text: '100건 × 1초 = 100초. 허용 300초의 절반 안이라 API 가 두 배 느려져도 버틴다. max.poll.interval.ms 를 크게 늘려도 폭주는 멈추지만, 정말 죽은 컨슈머를 그만큼 늦게 알아챈다.',
    },
    {
      title: '협력적 리밸런스',
      commands: [
        `sed -i 's/RangeAssignor/CooperativeStickyAssignor/' ${POINT_CONF}`,
        'systemctl restart point-settler',
        `kafka-consumer-groups.sh ${B} --describe --group point-settler --state`,
      ],
      text: 'Range · RoundRobin 은 리밸런스마다 모든 파티션을 내려놓는다(stop-the-world). CooperativeSticky 는 주인이 바뀌는 파티션만 넘긴다. 배포로 한 대씩 재시작할 때 나머지는 계속 일한다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '포인트 적립이 두 시간째 0건이다. 서버는 세 대 다 살아 있는데 일을 안 해. 배포한 사람은 재시도 하나 넣었을 뿐이라고 한다. ~/point-settler.md',
        prompt: 'd-rebalance',
      },
      {
        from: 'angel',
        text: '서지윤 선임님이 그룹 상태가 계속 PreparingRebalance 래요. 로그에 이유가 적혀 있을 거예요!',
      },
    ],
    steps: {
      poll: [{ from: 'devil', text: '적립이 돈다. 밀린 두 시간 치도 빠지고 있군. 하나 더 남았다.' }],
    },
    complete: [
      {
        from: 'devil',
        text: '재시도 하나가 배치 시간을 두 배로 만들었다. 처리 시간을 바꾸는 배포는 컨슈머 설정도 같이 본다. 체크리스트에 넣어.',
      },
      { from: 'angel', text: '이제 배포할 때 한 대씩 재시작해도 나머지 두 대는 계속 일해요. 멋져요!' },
    ],
    prompts: {
      'd-rebalance': [
        {
          text: '로그와 그룹 상태부터 보고, 원인이 된 설정을 찾겠습니다.',
          effects: { devil: 3 },
          reactions: [{ from: 'devil', text: '좋다. 서버를 늘리는 건 원인을 안 다음이다.' }],
        },
        {
          text: '서버를 더 띄우면 빨라지지 않을까요?',
          effects: { devil: -1 },
          reactions: [
            {
              from: 'devil',
              text: '세 대가 다 쫓겨나는데 여섯 대면 여섯 대가 쫓겨난다. 파티션도 세 개뿐이다. 원인부터.',
            },
          ],
        },
      ],
    },
  },
}
