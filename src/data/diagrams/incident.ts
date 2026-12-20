import { rows } from './helpers'
import type { DiagramDef, DNode } from './types'

const orderBox = (i: number, label: string): DNode => ({
  id: `s${i + 1}`,
  kind: 'box',
  x: 16 + i * 126,
  y: 50,
  w: 108,
  h: 44,
  label,
  tone: 'muted',
})

/** The response order, with the time limit running down. */
const incidentOrder: DiagramDef = {
  id: 'incident-order',
  title: '장애 대응 순서',
  width: 640,
  height: 190,
  nodes: [
    ...['피해 확인', '복구 수단', '복구', '검증', '회고'].map((l, i) => orderBox(i, l)),
    ...[1, 2, 3, 4].map((i): DNode => ({ id: `e${i}`, kind: 'edge', from: `s${i}`, to: `s${i + 1}` })),
    { id: 'time', kind: 'bar', x: 16, y: 140, w: 400, value: 240, max: 240, label: '남은 시간 (분)' },
  ],
  steps: [
    { say: '장애가 나면 순서대로 가요. 당황해도 이 순서는 지켜요.', glow: ['time'] },
    {
      say: '1. **피해 확인**: 무엇이 얼마나 망가졌나? (`count(*)`, `git log`)',
      tone: [{ id: 's1', tone: 'sky' }],
      glow: ['s1'],
      bars: [{ id: 'time', value: 210 }],
    },
    {
      say: '2. **복구 수단 찾기**: 백업 표 · 이력 표 · 이전 커밋.',
      token: { along: ['s1', 's2'] },
      tone: [{ id: 's2', tone: 'sky' }],
      glow: ['s2'],
      bars: [{ id: 'time', value: 170 }],
    },
    {
      say: '3. **복구**: 가장 작은 범위부터, 되도록 트랜잭션 안에서.',
      token: { along: ['s2', 's3'] },
      tone: [{ id: 's3', tone: 'sky' }],
      glow: ['s3'],
      bars: [{ id: 'time', value: 110 }],
    },
    {
      say: '4. **검증**: 기대한 숫자 · 결과와 맞는지 다시 확인해요.',
      token: { along: ['s3', 's4'] },
      tone: [{ id: 's4', tone: 'sky' }],
      glow: ['s4'],
      bars: [{ id: 'time', value: 80 }],
    },
    {
      say: '5. **회고**: 왜 일어났고 어떻게 막을지. 사람이 아니라 구조를 고쳐요.',
      token: { along: ['s4', 's5'] },
      tone: [{ id: 's5', tone: 'sky' }],
      glow: ['s5'],
    },
    {
      say: '제한 시간이 있어요. 넘기면 다른 팀이 대신 복구하고 평가가 깎여요.',
      token: { along: ['s1', 's2', 's3', 's4', 's5'] },
      glow: ['time'],
    },
  ],
}

const tl = (i: number, label: string): DNode => ({
  id: `t${i + 1}`,
  kind: 'box',
  x: 16 + i * 155,
  y: 24,
  w: 140,
  h: 34,
  label,
  tone: 'muted',
})

/** A timeline, then the four sections of a postmortem filling in. */
const incidentPostmortem: DiagramDef = {
  id: 'incident-postmortem',
  title: '회고 문서가 채워지는 순서',
  width: 640,
  height: 260,
  nodes: [
    ...['09:12 알림', '09:20 원인 찾음', '09:41 복구', '10:05 공지'].map((l, i) => tl(i, l)),
    ...[1, 2, 3].map((i): DNode => ({ id: `e${i}`, kind: 'edge', from: `t${i}`, to: `t${i + 1}` })),
    ...rows('r', 16, 90, 608, ['요약 —', '원인 —', '조치 —', '재발 방지 —'], { h: 30, gap: 10, tone: 'muted' }),
  ],
  steps: [
    { say: '장애가 끝나면 **회고**를 써요. 벌이 아니라 다시 안 겪으려고요.' },
    {
      say: '먼저 **타임라인**: 언제 알았고 언제 무엇을 했나, 시간순으로.',
      token: { along: ['t1', 't2', 't3', 't4'] },
      tone: ['t1', 't2', 't3', 't4'].map((id) => ({ id, tone: 'sky' as const })),
    },
    {
      say: '**요약**: 언제 · 무엇이 · 얼마나. 숫자로 적어요.',
      relabel: [{ id: 'r1', label: '요약 — 09:12 ~ 09:41, 등급 화면이 틀림 (회원 3,200명)' }],
      tone: [{ id: 'r1', tone: 'plain' }],
      glow: ['r1'],
    },
    {
      say: '**원인**은 사람이 아니라 구조예요. "박 대리 실수" 는 원인이 아니에요.',
      relabel: [{ id: 'r2', label: '원인 — WHERE 없는 UPDATE 를 막는 장치가 없었음 (증거: 로그)' }],
      tone: [{ id: 'r2', tone: 'plain' }],
      glow: ['r2'],
    },
    {
      say: '**조치**: 무엇을 해서 복구했나.',
      relabel: [{ id: 'r3', label: '조치 — 이력 표로 UPDATE … FROM, 3,200행 되돌림' }],
      tone: [{ id: 'r3', tone: 'plain' }],
      glow: ['r3'],
    },
    {
      say: '**재발 방지**: 체크리스트 · 알림 · 자동화로 구조를 바꿔요.',
      relabel: [{ id: 'r4', label: '재발 방지 — 운영 DB 변경은 트랜잭션 + 리뷰 필수' }],
      tone: [{ id: 'r4', tone: 'sky' }],
      glow: ['r4'],
    },
    {
      cmd: 'git commit -m "docs: 출근길 지연 장애 회고"',
      say: '회고도 브랜치 · 커밋 · 리뷰를 거쳐요. 커밋 종류는 `docs:`.',
      glow: ['r1', 'r2', 'r3', 'r4'],
    },
  ],
}

const target = (id: string, x: number, label: string): DNode => ({ id, kind: 'box', x, y: 16, w: 140, h: 36, label })

/** A health check asks each dependency, one down → exit code 1 → alert → runbook. */
const incidentRunbook: DiagramDef = {
  id: 'incident-runbook',
  title: '헬스체크 → 알림 → 런북',
  width: 640,
  height: 250,
  nodes: [
    { id: 'hc', kind: 'box', x: 16, y: 110, w: 150, h: 40, label: 'healthcheck.py', tone: 'sky' },
    target('groq', 190, 'groq'),
    target('ollama', 345, 'ollama'),
    target('vdb', 500, 'vectordb'),
    { id: 'e1', kind: 'edge', from: 'hc', to: 'groq', dashed: true },
    { id: 'e2', kind: 'edge', from: 'hc', to: 'ollama', dashed: true },
    { id: 'e3', kind: 'edge', from: 'hc', to: 'vdb', dashed: true },
  ],
  steps: [
    { say: '**헬스체크**는 "지금 살아 있나?" 를 기계가 묻는 작은 프로그램이에요.', glow: ['hc'] },
    {
      cmd: 'python3 healthcheck.py',
      say: '서비스가 기대는 것 (외부 API · DB · 서버) 을 하나씩 확인해요.',
      token: { along: ['hc', 'groq'] },
      relabel: [
        { id: 'groq', label: 'groq: up' },
        { id: 'ollama', label: 'ollama: up' },
      ],
      tone: [
        { id: 'groq', tone: 'sky' },
        { id: 'ollama', tone: 'sky' },
      ],
    },
    {
      say: '하나라도 죽었으면 **종료 코드 1** 로 알려요.',
      token: { along: ['hc', 'vdb'] },
      relabel: [{ id: 'vdb', label: 'vectordb: down' }],
      tone: [{ id: 'vdb', tone: 'warn' }],
      glow: ['vdb'],
    },
    {
      cmd: 'echo $?',
      say: '`$?` 가 1 이면 알림 시스템이 **사람을 깨워요**.',
      relabel: [{ id: 'hc', label: '종료 코드 1' }],
      add: [
        { id: 'alert', kind: 'box', x: 240, y: 190, w: 150, h: 40, label: '알림 (온콜)', tone: 'dark' },
        { id: 'e4', kind: 'edge', from: 'hc', to: 'alert' },
      ],
      token: { along: ['hc', 'alert'] },
    },
    {
      say: '**런북**: 증상 → 확인 → 조치 → 연락처. 새벽에 처음 봐도 따라 해요.',
      add: [
        { id: 'book', kind: 'box', x: 450, y: 190, w: 170, h: 40, label: '런북: vectordb down', tone: 'sky' },
        { id: 'e5', kind: 'edge', from: 'alert', to: 'book' },
      ],
      token: { along: ['alert', 'book'] },
      glow: ['book'],
    },
    {
      say: '상태를 모르면 "살아 있다" 고 가정하지 말고 **down** 으로 봐요.',
      relabel: [{ id: 'ollama', label: 'ollama: 모름 = down' }],
      tone: [{ id: 'ollama', tone: 'warn' }],
      glow: ['ollama'],
    },
  ],
}

/** Prometheus (docs/GAPS_PLAN.md G-5a): scrape, a counter, rate, sum by, the p95. */
const incidentMetrics: DiagramDef = {
  id: 'incident-metrics',
  title: '지표 모으기 · rate · p95',
  width: 640,
  height: 260,
  nodes: [
    { id: 'api', kind: 'box', x: 20, y: 20, w: 170, h: 44, label: 'commute-api /metrics' },
    { id: 'prom', kind: 'box', x: 250, y: 20, w: 150, h: 44, label: 'Prometheus', tone: 'dark' },
    { id: 'graf', kind: 'box', x: 460, y: 20, w: 160, h: 44, label: '탐색 · 대시보드' },
    { id: 'e1', kind: 'edge', from: 'api', to: 'prom', label: '15초마다' },
    { id: 'e2', kind: 'edge', from: 'prom', to: 'graf', label: 'PromQL' },
  ],
  steps: [
    {
      say: 'Prometheus 가 15초마다 서비스의 숫자를 모아 시계열로 쌓아요.',
      token: { along: ['api', 'prom'] },
      glow: ['prom'],
    },
    {
      cmd: 'http_requests_total{route="/api/bus"}',
      say: '카운터는 늘기만 해요. 값 자체는 "서버가 켜진 뒤 몇 번" 이라 별 뜻이 없어요.',
      add: [
        {
          id: 'c1',
          kind: 'chart',
          x: 20,
          y: 90,
          w: 190,
          h: 150,
          title: '카운터 (만 번, 누적)',
          type: 'line',
          values: [120.3, 120.5, 120.7, 121.1],
          labels: ['09:00', '09:05', '09:10', '09:15'],
          valueLabels: true,
        },
      ],
      glow: ['c1'],
    },
    {
      cmd: 'rate(http_requests_total[5m])',
      say: '5분 동안 3,600 늘었으면 초당 12. 카운터에는 rate 를 씌워 속도로 봐요.',
      add: [
        {
          id: 'c2',
          kind: 'chart',
          x: 225,
          y: 90,
          w: 190,
          h: 150,
          title: 'rate: 초당 요청',
          type: 'column',
          values: [12, 6, 2],
          labels: ['/bus', '/dust', '/stations'],
          min: 0,
          max: 15,
        },
      ],
      glow: ['c2'],
    },
    {
      cmd: 'histogram_quantile(0.95, sum by (le) (rate(…_bucket[5m])))',
      say: '응답 시간은 버킷으로 세요. 95% 가 들어가는 지점이 p95. 평소 0.47초, 공공 API 가 느리면 4.7초.',
      add: [
        {
          id: 'c3',
          kind: 'chart',
          x: 430,
          y: 90,
          w: 190,
          h: 150,
          title: 'p95 응답 (초)',
          type: 'line',
          values: [0.45, 0.47, 0.46, 2.1, 4.7, 4.6],
          labels: ['09:00', '', '', '', '', '09:25'],
          min: 0,
          max: 5.5,
          lines: [{ value: 1, label: '목표 1초', tone: 'warn' }],
          mark: [3, 4, 5],
        },
      ],
      tone: [{ id: 'graf', tone: 'sky' }],
      token: { along: ['prom', 'graf'] },
      glow: ['c3'],
    },
  ],
}

/** Alerting (docs/GAPS_PLAN.md G-5b): pending → firing after `for`, routed by severity. */
const incidentAlerts: DiagramDef = {
  id: 'incident-alerts',
  title: '알림: Pending · Firing · 경로',
  width: 640,
  height: 280,
  nodes: [
    { id: 'rule', kind: 'box', x: 20, y: 30, w: 190, h: 44, label: 'node_load1 > 4' },
    { id: 'am', kind: 'box', x: 270, y: 30, w: 150, h: 44, label: 'Alertmanager', tone: 'dark' },
    { id: 'room', kind: 'box', x: 470, y: 20, w: 150, h: 36, label: '#alerts 방', tone: 'plain' },
    { id: 'pager', kind: 'box', x: 470, y: 70, w: 150, h: 36, label: '온콜 호출', tone: 'plain' },
    { id: 'e1', kind: 'edge', from: 'rule', to: 'am', label: 'Firing' },
    { id: 'e2', kind: 'edge', from: 'am', to: 'room' },
    { id: 'e3', kind: 'edge', from: 'am', to: 'pager' },
  ],
  steps: [
    {
      say: '15초마다 식을 계산해요. 참이 되면 먼저 **Pending**.',
      add: [{ id: 'c1', kind: 'code', x: 20, y: 140, lines: ['09:00  6.2  Pending', '09:01  1.4  정상'] }],
      tone: [{ id: 'rule', tone: 'sky' }],
    },
    {
      cmd: 'for: 5m',
      say: '5분 넘게 계속 참이어야 **Firing**. 1분 튀고 끝나면 Pending 에서 사라져요.',
      add: [{ id: 'c2', kind: 'code', x: 250, y: 140, lines: ['for 없음: 1시간 12번', 'for: 5m: 0번'] }],
      glow: ['c2'],
    },
    {
      cmd: 'matchers: [\'severity="page"\']',
      say: 'Alertmanager 가 라벨로 받을 곳을 골라요. page 는 사람을 깨우고, 나머지는 방에.',
      tone: [
        { id: 'pager', tone: 'sky' },
        { id: 'room', tone: 'sky' },
      ],
      token: { along: ['rule', 'am'] },
    },
  ],
}

export const incidentDiagrams: DiagramDef[] = [
  incidentOrder,
  incidentPostmortem,
  incidentRunbook,
  incidentMetrics,
  incidentAlerts,
]
