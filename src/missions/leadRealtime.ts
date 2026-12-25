import { withKafka } from '../kafka/engine'
import { HOME } from '../terminal/fs'
import type { Disk } from '../terminal/fs'
import type { Workspace } from '../terminal/workspace'
import { sectionBody } from './chatbotRunbook'
import { numbersIn } from './ctoAdr'
import type { MissionDef } from './types'

/**
 * A lead's call: the CEO wants "everything real-time". Only one screen needs seconds (bus delay
 * alerts); sales are fine once a day. Stream just that one through Kafka, sized from the peak
 * rate, keep the rest on the cheap batch, and write the decision down as an ADR.
 */
export const RT_DIR = `${HOME}/realtime-adr`
export const REQUIREMENTS = `${RT_DIR}/requirements.md`
export const COSTS = `${RT_DIR}/costs.csv`
export const ADR = `${RT_DIR}/ADR-012-realtime.md`
export const TOPIC = 'bus.delay'
export const PEAK_PER_SEC = 5400
export const PER_CONSUMER = 1000
export const PARTITIONS = Math.ceil(PEAK_PER_SEC / PER_CONSUMER)
export const STREAM_COST = 3_200_000
export const BATCH_COST = 400_000

const REQ = `# 실시간 대시보드 요청 (대표님)

"맑은 출근길 지연 알림이랑 Dativus 매출, 전부 실시간으로 보고 싶어요."

화면별로 물어본 결과
| 화면              | 누가 보나          | 얼마나 새로워야 하나       | 데이터 양 |
| ----------------- | ------------------ | -------------------------- | --------- |
| 버스 지연 알림    | 승객 (앱 푸시)     | 10초 안 (늦으면 버스 놓침) | 출근 시간 최대 초당 ${PEAK_PER_SEC.toLocaleString('en-US')}건 |
| 매출 대시보드     | 경영진 (아침 회의) | 아침 9시 전에 어제 것까지  | 하루 3,000건 |

참고
- 지연 알림 컨슈머 하나가 초당 ${PER_CONSUMER.toLocaleString('en-US')}건까지 처리 (부하 테스트)
- 같은 그룹에서 파티션 하나는 컨슈머 하나만 읽는다
- 지연 이벤트는 하루 지나면 쓸모없다 (분석은 레이크에 따로 쌓음)
- 비용은 costs.csv
`

const COSTS_CSV = `option,monthly_won,freshness,note
streaming,${STREAM_COST},초 단위,Kafka 토픽 + 컨슈머 상시 + Redis (24시간 운영 · 당직 필요)
batch,${BATCH_COST},5분 ~ 하루,DuckDB 로 레이크 파일 집계 (지금 방식 · 실패하면 다시 돌리면 됨)
`

export const TEMPLATE = `# ADR-012: 실시간 대시보드

## 상황
(무엇을 결정해야 하나, 왜 지금)

## 결정
(화면마다 무엇으로 만드나)

## 근거
(숫자로: 필요한 새로움 · 처리량 · 파티션 수 · 비용)

## 대가
(이 결정으로 포기하는 것 · 위험)

## 재검토 조건
(언제 다시 보나: 숫자로)
`

const FILLED = `# ADR-012: 실시간 대시보드

## 상황
대표님이 지연 알림과 매출을 모두 실시간으로 원한다. 화면마다 필요한 새로움이 달라 하나로 정할 수 없다.

## 결정
버스 지연 알림만 Kafka 스트리밍(토픽 bus.delay)으로 만든다. 매출 대시보드는 지금의 DuckDB 배치를 그대로 쓴다.

## 근거
- 지연 알림은 10초 안이어야 한다. 배치(5분)로는 못 맞춘다.
- 최대 초당 5,400건 / 컨슈머 하나 초당 1,000건 → 컨슈머 6개, 파티션 6개
- 보존은 하루면 된다 (retention.ms=86400000)
- 비용: 스트리밍 월 3,200,000원, 배치 월 400,000원. 매출까지 스트리밍으로 하면 아침 회의용 숫자에 8배를 쓴다.

## 대가
- 스트리밍은 24시간 운영과 당직이 생긴다
- 두 방식을 같이 운영한다 (매출은 하루 늦게 본다)

## 재검토 조건
최대 처리량이 초당 9,000건을 넘으면 파티션을 늘린다. 경영진이 매출을 1시간 안에 봐야 하면 매출도 다시 본다.
`

async function prepare(disk: Disk) {
  if (await disk.exists(REQUIREMENTS)) return
  await disk.mkdirp(RT_DIR)
  await disk.writeText(REQUIREMENTS, REQ)
  await disk.writeText(COSTS, COSTS_CSV)
  await disk.writeText(ADR, TEMPLATE)
}

async function topicReady(ws: Workspace): Promise<boolean> {
  return withKafka(ws.disk, (k) => {
    const t = k.d.topics[TOPIC]
    if (!t || t.parts.length < PARTITIONS) return false
    const ms = Number(k.config(TOPIC, 'retention.ms'))
    return ms > 0 && ms <= 86_400_000
  })
}

const near = (nums: number[], target: number, tol = 0) => nums.some((n) => Math.abs(n - target) <= tol)

/** Streams the alerts, batches the sales, shows the sizing and both costs, and says when to revisit. */
export function adrOk(doc: string | null): boolean {
  if (!doc) return false
  const situation = sectionBody(doc, '상황')
  const decision = sectionBody(doc, '결정')
  const evidence = sectionBody(doc, '근거')
  const tradeoff = sectionBody(doc, '대가')
  const revisit = sectionBody(doc, '재검토 조건')
  if (!situation || !decision || !evidence || !tradeoff || !revisit) return false
  if (!/kafka|스트리밍/i.test(decision) || !/배치|duckdb/i.test(decision)) return false
  const nums = numbersIn(evidence)
  return (
    near(nums, PEAK_PER_SEC) &&
    near(nums, PARTITIONS) &&
    near(nums, STREAM_COST, 10_000) &&
    near(nums, BATCH_COST, 10_000) &&
    numbersIn(revisit).length > 0
  )
}

async function written(ws: Workspace): Promise<boolean> {
  return adrOk(await ws.disk.readText(ADR).catch(() => null))
}

const B = '--bootstrap-server localhost:9092'

export const leadRealtime: MissionDef = {
  id: 'lead-realtime-dashboard',
  title: '"전부 실시간으로 해 주세요"',
  summary:
    '대표님이 지연 알림과 매출을 모두 실시간으로 원한다. 화면마다 필요한 새로움을 따져, 몇 초가 중요한 지연 알림만 Kafka 로 스트리밍하고(최대 처리량으로 파티션 수를 정해 토픽을 만든다) 매출은 배치로 둔다. 결정을 ADR 로 남긴다.',
  rank: '리드',
  skill: '설계 · Kafka · 의사결정',
  service: '맑은 출근길 · Dativus',
  from: 'devil',
  chapter: 'streaming-design',
  names: [TOPIC, '~/realtime-adr/ADR-012-realtime.md'],
  parSeconds: 900,
  parCommands: 6,

  setup: prepare,
  prepareWork: prepare,

  steps: [
    {
      id: 'topic',
      label: `지연 알림 토픽 ${TOPIC} 만들기 (최대 처리량에 맞는 파티션 수, 보존 1일)`,
      hint: `\`cat ~/realtime-adr/requirements.md\`. ⟦최대 초당 5,400건 ÷ 컨슈머 하나 초당 1,000건 → 컨슈머 몇 개? 파티션은 그 이상이어야 다 같이 읽어요.¦파티션 하나는 컨슈머 하나만 읽으니, 최대 처리량을 감당할 컨슈머 수부터 구해요. 보존은 \`retention.ms\` 로 정해요.⟧ \`kafka-topics.sh ${B} --create --topic bus.delay --partitions 6 --replication-factor 3 --config retention.ms=86400000\``,
      check: topicReady,
    },
    {
      id: 'adr',
      label: 'ADR-012 쓰기: 화면마다 결정, 숫자 근거(처리량 · 파티션 · 두 비용), 대가, 재검토 조건',
      hint: '`code ~/realtime-adr/ADR-012-realtime.md`. ⟦결정에 "지연 알림은 Kafka 스트리밍, 매출은 배치". 근거에 5,400 · 6 · 3,200,000 · 400,000. 재검토 조건도 숫자로.¦결정은 화면마다 따로 적어요. 근거에는 최대 처리량, 파티션 수, 두 방식의 월 비용 (costs.csv) 을 모두. 재검토 조건도 숫자로.⟧',
      check: written,
    },
  ],

  solution: [
    {
      title: '요구 사항 나누기',
      commands: ['cd ~/realtime-adr', 'cat requirements.md', 'cat costs.csv'],
      text: '"실시간" 이 필요한 건 지연 알림뿐이다. 매출은 아침 회의 전에만 있으면 된다. 둘을 한 방식으로 정하면 하나는 못 맞추거나 돈을 버린다.',
    },
    {
      title: '토픽 크기 정하기',
      commands: [
        `kafka-topics.sh ${B} --create --topic bus.delay --partitions 6 --replication-factor 3 --config retention.ms=86400000`,
        `kafka-topics.sh ${B} --describe --topic bus.delay`,
      ],
      text: '5,400 ÷ 1,000 = 5.4 → 컨슈머 6개. 파티션이 6개보다 적으면 남는 컨슈머는 논다. 보존은 쓸모 있는 기간(하루)만.',
    },
    {
      title: 'ADR',
      edit: { file: ADR, find: TEMPLATE, replace: FILLED },
      text: '결정만이 아니라 숫자 근거와 포기한 것, 다시 볼 조건을 남긴다. 반년 뒤 "왜 매출은 실시간이 아니냐" 는 질문에 이 문서가 답한다.',
    },
  ],

  story: {
    assign: [
      {
        from: 'devil',
        text: '대표님이 "다 실시간으로" 를 원하신다. 리드면 이걸 그대로 받을지, 쪼갤지 정해야 한다. 근거는 숫자로. ~/realtime-adr',
        prompt: 'd-realtime',
      },
      {
        from: 'angel',
        text: '서지윤 선임님이 부하 테스트 숫자를 requirements.md 에 넣어 뒀어요. 토픽은 리드님이 직접 만들어 달래요.',
      },
    ],
    steps: {
      topic: [{ from: 'angel', text: '토픽 좋아요! 이제 왜 이렇게 정했는지 ADR 로 남겨 주세요.' }],
    },
    complete: [
      {
        from: 'devil',
        text: '대표님께 이 문서 그대로 보고했다. "매출은 아침이면 된다" 에 바로 고개 끄덕이시더라. 잘했다.',
      },
      { from: 'angel', text: '"실시간" 이라는 말을 "몇 초 안에 누가 봐야 하나" 로 바꾼 게 핵심이었어요!' },
    ],
    prompts: {
      'd-realtime': [
        {
          text: '화면마다 얼마나 새로워야 하는지부터 나눠 보겠습니다.',
          effects: { devil: 5 },
          reactions: [{ from: 'devil', text: '그래. "실시간" 은 요구 사항이 아니라 느낌이다. 숫자로 바꿔.' }],
        },
        {
          text: '대표님 요청이니 전부 Kafka 로 바꾸겠습니다.',
          effects: { devil: -3 },
          reactions: [
            {
              from: 'devil',
              text: '월 280만 원 더 쓰고 당직 서서 아침 회의 숫자를 몇 초 빨리 보자고? 따져 보고 말해.',
            },
          ],
        },
      ],
    },
  },
}
