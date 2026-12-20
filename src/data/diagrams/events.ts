import type { DiagramDef, DNode, Tone } from './types'

/** Dual write loses events; the outbox and a relay don't (but may send twice). */
const eventOutbox: DiagramDef = {
  id: 'event-outbox',
  title: '이중 쓰기 vs Outbox + 릴레이',
  width: 640,
  height: 280,
  nodes: [
    { id: 'app', kind: 'box', x: 16, y: 110, w: 120, h: 40, label: '서비스', tone: 'dark' },
    { id: 'kafka', kind: 'box', x: 200, y: 20, w: 200, h: 40, label: 'Kafka (알리기)' },
    { id: 'db', kind: 'box', x: 200, y: 130, w: 200, h: 130, label: 'DB (저장)', tone: 'muted', top: true },
    { id: 'conv', kind: 'box', x: 212, y: 162, w: 176, h: 28, label: 'conversations' },
    { id: 'e-k', kind: 'edge', from: 'app', to: 'kafka' },
    { id: 'e-d', kind: 'edge', from: 'app', to: 'db' },
  ],
  steps: [
    {
      say: '저장 (DB) 과 알림 (Kafka) 을 **따로** 하면 문제가 생겨요.',
      token: { along: ['app', 'conv'] },
      glow: ['conv'],
    },
    {
      say: '저장한 뒤 알리기 전에 죽으면? DB 엔 있는데 **아무도 몰라요**.',
      relabel: [{ id: 'kafka', label: 'Kafka: 실패' }],
      tone: [{ id: 'kafka', tone: 'warn' }],
      token: { along: ['app', 'kafka'] },
    },
    {
      say: '**Outbox**: 보낼 이벤트를 같은 DB 에 **같은 트랜잭션**으로 남겨요.',
      remove: ['e-k'],
      add: [{ id: 'ob', kind: 'box', x: 212, y: 200, w: 176, h: 28, label: 'outbox: sent = False', tone: 'sky' }],
      relabel: [
        { id: 'kafka', label: 'Kafka (알리기)' },
        { id: 'db', label: 'DB: 둘 다 남거나 둘 다 안 남음' },
      ],
      tone: [{ id: 'kafka', tone: 'plain' }],
      token: { along: ['app', 'db'], count: 2 },
      glow: ['conv', 'ob'],
    },
    {
      say: '따로 도는 **릴레이**가 outbox 를 읽어 보내고 "보냄" 표시를 해요.',
      add: [
        { id: 'relay', kind: 'box', x: 460, y: 160, w: 160, h: 40, label: '릴레이 (relay.py)', tone: 'sky' },
        { id: 'e-r', kind: 'edge', from: 'ob', to: 'relay' },
        { id: 'e-rk', kind: 'edge', from: 'relay', to: 'kafka' },
      ],
      token: { along: ['ob', 'relay', 'kafka'] },
      relabel: [{ id: 'ob', label: 'outbox: sent = True' }],
    },
    {
      say: '표시 전에 죽으면 **또 보내요** (적어도 한 번). 받는 쪽은 id 로 중복을 걸러요.',
      add: [
        { id: 'cons', kind: 'box', x: 460, y: 20, w: 160, h: 40, label: '컨슈머: id 로 거름', tone: 'sky' },
        { id: 'e-c', kind: 'edge', from: 'kafka', to: 'cons' },
      ],
      token: { along: ['kafka', 'cons'], count: 2 },
      glow: ['cons'],
    },
  ],
}

const part = (n: number): DNode => ({
  id: `p${n}`,
  kind: 'box',
  x: 340,
  y: 20 + n * 60,
  w: 130,
  h: 36,
  label: `파티션 ${n}`,
})
const consumer = (n: number, y: number, label = `컨슈머 ${n}`): DNode => ({
  id: `c${n}`,
  kind: 'box',
  x: 500,
  y,
  w: 124,
  h: 36,
  label,
  tone: 'sky',
})
const read = (p: number, c: number): DNode => ({ id: `r${p}${c}`, kind: 'edge', from: `p${p}`, to: `c${c}` })

/** Lag grows while consumption is slower; more consumers help up to the partition count. */
const eventConsumerLag: DiagramDef = {
  id: 'event-consumer-lag',
  title: 'Consumer Lag 이 쌓이고 줄어드는 모습',
  width: 640,
  height: 280,
  nodes: [
    { id: 'in', kind: 'bar', x: 16, y: 40, w: 250, value: 100, max: 120, label: '들어오는 속도 (초당)' },
    { id: 'out', kind: 'bar', x: 16, y: 100, w: 250, value: 60, max: 120, label: '처리 속도 (초당)' },
    {
      id: 'lag',
      kind: 'chart',
      x: 16,
      y: 150,
      w: 300,
      h: 124,
      title: 'Lag (밀린 메시지)',
      type: 'line',
      values: [0, 300, 600, 900, 1600, 2400, 1400, 500],
      labels: ['0분', '1', '2', '3', '4', '5', '6', '7분'],
      min: 0,
      max: 2800,
      show: 1,
      valueLabels: true,
    },
    part(0),
    part(1),
    part(2),
    consumer(1, 80),
    read(0, 1),
    read(1, 1),
    read(2, 1),
  ],
  steps: [
    { say: '**Lag** = 토픽 끝 − 컨슈머가 처리한 곳. 밀린 메시지 수예요.', glow: ['lag'] },
    {
      say: '들어오는 속도 > 처리 속도면 lag 이 **계속** 커져요.',
      token: { along: ['p1', 'c1'], count: 3 },
      chart: [{ id: 'lag', show: 4 }],
      glow: ['in', 'out'],
    },
    {
      cmd: 'python3 lag.py',
      say: '모든 파티션이 천천히 늘면 컨슈머 수 · 처리 속도가 부족한 거예요.',
      chart: [{ id: 'lag', show: 6, mark: [5] }],
      glow: ['lag'],
    },
    {
      say: '컨슈머를 늘리면 (파티션 수까지) 처리 속도가 올라 lag 이 줄어요.',
      remove: ['r11', 'r21'],
      move: [{ id: 'c1', y: 20 }],
      add: [consumer(2, 80), consumer(3, 140), read(1, 2), read(2, 3)],
      bars: [{ id: 'out', value: 120 }],
      chart: [{ id: 'lag', show: 8, mark: [], split: { at: 6, label: '컨슈머 3' } }],
      glow: ['c2', 'c3', 'out'],
    },
    {
      say: '컨슈머가 파티션보다 많으면 남는 컨슈머는 놀아요. 파티션 하나는 한 명만 읽어요.',
      add: [{ ...consumer(4, 200, '컨슈머 4: 놂'), tone: 'muted' } as DNode],
      glow: ['c4'],
    },
    {
      say: '한 파티션만 멈추면 **독 메시지**. 잡아서 **DLQ** 로 격리하고 넘어가요.',
      relabel: [{ id: 'p2', label: '파티션 2: 멈춤' }],
      tone: [{ id: 'p2', tone: 'warn' }],
      add: [
        { id: 'dlq', kind: 'box', x: 340, y: 220, w: 130, h: 36, label: 'DLQ (격리)', tone: 'dark' },
        { id: 'e-dlq', kind: 'edge', from: 'p2', to: 'dlq' },
      ],
      token: { along: ['p2', 'dlq'] },
    },
  ],
}

const node = (id: string, x: number, y: number, w: number, label: string, tone?: Tone): DNode => ({
  id,
  kind: 'box',
  x,
  y,
  w,
  h: 36,
  label,
  ...(tone ? { tone } : {}),
})

/** A LangGraph agent: classify, a tool loop, conditional exits to END. */
const agentGraph: DiagramDef = {
  id: 'agent-graph',
  title: 'LangGraph 상태 그래프',
  width: 640,
  height: 290,
  nodes: [
    node('start', 16, 120, 80, 'START', 'muted'),
    node('classify', 140, 120, 120, 'classify', 'sky'),
    node('tool', 320, 30, 150, 'lookup_order (도구)'),
    node('human', 320, 120, 150, '사람에게 넘김'),
    node('refund', 320, 210, 150, 'do_refund'),
    node('end', 530, 120, 90, 'END', 'dark'),
    { id: 'e0', kind: 'edge', from: 'start', to: 'classify' },
    { id: 'e1', kind: 'edge', from: 'classify', to: 'tool', label: '정보 부족' },
    { id: 'e2', kind: 'edge', from: 'classify', to: 'human' },
    { id: 'e3', kind: 'edge', from: 'classify', to: 'refund' },
    { id: 'e4', kind: 'edge', from: 'refund', to: 'end' },
    { id: 'e5', kind: 'edge', from: 'human', to: 'end' },
  ],
  steps: [
    {
      say: '**노드**는 상태를 바꾸는 함수, **엣지**는 다음에 갈 곳이에요.',
      token: { along: ['start', 'classify'], label: '환불해 주세요' },
    },
    {
      say: '조건부 엣지가 상태를 보고 다음 노드를 골라요. 주문 정보가 없으니 도구로.',
      token: { along: ['classify', 'tool'] },
      glow: ['tool', 'e1'],
    },
    {
      say: '도구 결과를 들고 다시 `classify` 로. 이렇게 **돌 수 있어요**.',
      token: { along: ['tool', 'classify'] },
      glow: ['classify'],
    },
    {
      say: '금액이 작으면 `do_refund` → **반드시 END**. 돈이 나간 뒤엔 끝내요.',
      token: { along: ['classify', 'refund', 'end'] },
      glow: ['refund', 'e4', 'end'],
    },
    {
      say: '되돌리기 어려운 결정 (큰 환불) 은 **사람에게** (human-in-the-loop).',
      token: { along: ['classify', 'human', 'end'] },
      glow: ['human'],
    },
    {
      say: '끝이 없는 길은 무한 루프. `recursion_limit` 이 안전장치예요.',
      add: [
        {
          id: 'limit',
          kind: 'box',
          x: 16,
          y: 210,
          w: 280,
          h: 36,
          label: 'recursion_limit → GraphRecursionError',
          tone: 'warn',
        },
      ],
      token: { along: ['classify', 'tool', 'classify', 'tool'] },
      glow: ['limit'],
    },
  ],
}

export const eventDiagrams: DiagramDef[] = [eventOutbox, eventConsumerLag]
export const aiDiagrams: DiagramDef[] = [agentGraph]
