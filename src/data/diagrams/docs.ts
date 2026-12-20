import { box, edge } from './helpers'
import type { DiagramDef } from './types'

/** A plan from a request: template → sections → review comments → fixed → kick-off minutes. */
const docPlan: DiagramDef = {
  id: 'doc-plan',
  title: '요청에서 계획서 · 회의록까지',
  width: 640,
  height: 280,
  nodes: [box('req', 16, 24, 150, '요청 메모', { h: 40 })],
  steps: [
    { say: '일은 **요청**으로 와요. 바로 코드를 짜지 않고 먼저 글로 맞춰요.', glow: ['req'] },
    {
      cmd: 'cp ~/templates/plan.md plan.md',
      say: '빈 종이가 아니라 팀 **템플릿**에서 시작해요. 모두 같은 순서로 읽어요.',
      add: [box('plan', 240, 24, 160, 'plan.md (템플릿)', { h: 40, tone: 'sky' }), edge('e1', 'req', 'plan')],
      glow: ['plan'],
    },
    {
      say: '배경 (왜) · 목표 (**숫자**) · 범위와 **범위 밖** · 일정 (기간 · 담당) · 위험과 대응.',
      add: [
        box('s1', 240, 84, 160, '배경 · 목표', { h: 30 }),
        box('s2', 240, 120, 160, '범위 · 범위 밖', { h: 30 }),
        box('s3', 240, 156, 160, '일정 · 담당', { h: 30 }),
        box('s4', 240, 192, 160, '위험 → 대응', { h: 30 }),
      ],
      glow: ['s1', 's2', 's3', 's4'],
    },
    {
      cmd: 'doccheck plan.md',
      say: '리뷰어가 먼저 보는 곳: 숫자 없는 목표, 담당 없는 일정, 대응 없는 위험.',
      add: [
        box('rev', 470, 84, 154, '목표에 숫자 없음', { h: 40, tone: 'warn' }),
        edge('e2', 's1', 'rev', { dashed: true }),
      ],
      glow: ['rev'],
    },
    {
      say: '고쳐서 다시 검토. **통과**하면 이 문서가 팀의 약속이 돼요.',
      relabel: [{ id: 'rev', label: '검토 통과' }],
      tone: [{ id: 'rev', tone: 'sky' }],
    },
    {
      say: '킥오프 회의 뒤엔 **회의록**: 정한 것과 할 일 (담당 · 기한) 만 남겨요.',
      add: [box('min', 470, 176, 154, 'minutes.md', { h: 40, tone: 'dark' }), edge('e3', 'rev', 'min')],
      glow: ['min'],
    },
  ],
}

/** The same system three ways: a flowchart (order, a branch), an architecture (areas, a DB cylinder), a sequence. */
const docDiagram: DiagramDef = {
  id: 'doc-diagram',
  title: '흐름도 · 구조도 · 시퀀스',
  width: 640,
  height: 290,
  nodes: [
    {
      id: 'src',
      kind: 'code',
      x: 16,
      y: 20,
      lines: ['flowchart TD', '  read[주문 읽기] --> q{있나?}', '  q -->|있음| agg[집계]', '  q -->|없음| alert[알림]'],
    },
  ],
  steps: [
    {
      cmd: 'cat batch-flow.mmd',
      say: '그림을 **글** (Mermaid) 로 써요. Git 에 코드랑 같이 들어가고 리뷰도 돼요.',
      lines: { node: 'src', lines: [1] },
    },
    {
      cmd: 'mmdc -i batch-flow.mmd -o batch-flow.svg',
      say: '**흐름도**: 순서와 갈림길. 마름모에서 나가는 화살표엔 라벨.',
      add: [
        box('f1', 380, 20, 110, '주문 읽기', { h: 30 }),
        box('f2', 380, 76, 110, '있나?', { h: 30, tone: 'sky' }),
        box('f3', 316, 140, 100, '집계', { h: 30 }),
        box('f4', 460, 140, 100, '알림', { h: 30, tone: 'warn' }),
        edge('fe1', 'f1', 'f2'),
        edge('fe2', 'f2', 'f3', { label: '있음' }),
        edge('fe3', 'f2', 'f4', { label: '없음' }),
      ],
      lines: { node: 'src', lines: [2, 3, 4] },
    },
    {
      say: '**구조도**: 무엇이 어디에 있고 데이터가 어디로. 영역은 subgraph, DB 는 원통.',
      remove: ['src', 'f1', 'f2', 'f3', 'f4', 'fe1', 'fe2', 'fe3'],
      add: [
        box('svc', 16, 40, 260, '서비스', { h: 110, top: true, tone: 'muted' }),
        box('web', 30, 90, 100, '웹 서버', { h: 34 }),
        box('api', 160, 90, 100, '주문 API', { h: 34 }),
        box('data', 320, 40, 300, '데이터', { h: 110, top: true, tone: 'muted' }),
        box('db', 334, 90, 120, '주문 DB', { h: 34, tone: 'sky' }),
        box('rep', 484, 90, 120, '복제 DB', { h: 34, tone: 'sky' }),
        box('batch', 484, 200, 120, '배치 서버', { h: 34 }),
        edge('a1', 'web', 'api'),
        edge('a2', 'api', 'db'),
        edge('a3', 'db', 'rep', { label: '복제' }),
        edge('a4', 'batch', 'rep', { dashed: true }),
      ],
      glow: ['svc', 'data'],
    },
    {
      say: '배치가 원본 대신 **복제 DB** 를 읽는 게 한눈에 보여요. 리뷰 때 바로 물어볼 수 있어요.',
      glow: ['batch', 'rep'],
      token: { along: ['rep', 'batch'] },
    },
    {
      say: '**시퀀스**: 누가 누구를 언제 부르는지. 요청은 실선, 응답은 점선.',
      remove: ['svc', 'web', 'api', 'data', 'db', 'rep', 'batch', 'a1', 'a2', 'a3', 'a4'],
      add: [
        box('p1', 30, 30, 110, '앱', { h: 34, tone: 'sky' }),
        box('p2', 260, 30, 110, 'API', { h: 34, tone: 'sky' }),
        box('p3', 490, 30, 110, 'DB', { h: 34, tone: 'sky' }),
        box('m1', 120, 110, 160, 'POST /login', { h: 28 }),
        box('m2', 350, 150, 160, '회원 찾기', { h: 28 }),
        box('m3', 350, 190, 160, '회원 정보 (응답)', { h: 28, tone: 'muted' }),
        box('m4', 120, 230, 160, '200 + 토큰 (응답)', { h: 28, tone: 'muted' }),
      ],
      token: { along: ['p1', 'p2', 'p3', 'p2', 'p1'] },
    },
  ],
}

/** A dashboard: a question → a query → the right chart → a threshold that turns a number into a decision. */
const docDashboard: DiagramDef = {
  id: 'doc-dashboard',
  title: '패널 = 쿼리 + 모양',
  width: 640,
  height: 330,
  nodes: [box('q', 16, 16, 190, '대표: 어제 매출은?', { h: 40, tone: 'dark' })],
  steps: [
    { say: '대시보드는 **질문**에서 시작해요. "누가 이걸 보고 무엇을 정하지?"', glow: ['q'] },
    {
      cmd: "SELECT sum(amount) FROM 'orders.csv' WHERE …",
      say: '패널 하나 = **쿼리 하나**. 결과가 숫자 하나면 **숫자 (stat)**.',
      add: [box('stat', 250, 16, 190, '어제 매출 1,250,000원', { h: 40, tone: 'sky' }), edge('e1', 'q', 'stat')],
      glow: ['stat'],
    },
    {
      say: '날짜에 따른 변화는 **선 (timeseries)**: 늘었는지 줄었는지가 보여요.',
      add: [
        {
          id: 'ts',
          kind: 'chart',
          x: 16,
          y: 72,
          w: 300,
          h: 120,
          title: '일별 주문 수 (timeseries)',
          type: 'line',
          values: [6, 7, 6, 8, 7, 9, 8, 7, 9, 10, 9, 11, 10, 12],
          labels: ['3/01', '', '', '', '', '', '', '', '', '', '', '', '', '3/14'],
          min: 0,
          max: 14,
        },
      ],
      glow: ['ts'],
    },
    {
      say: '분류끼리 비교는 **막대 (barchart)**. 날짜를 막대로, 분류를 선으로 그리면 헷갈려요.',
      add: [
        {
          id: 'bc',
          kind: 'chart',
          x: 330,
          y: 72,
          w: 294,
          h: 120,
          title: '분류별 매출 (만 원, barchart)',
          type: 'column',
          values: [52, 38, 21, 14],
          labels: ['책', '옷', '식품', '전자'],
          min: 0,
          max: 64,
        },
      ],
      glow: ['bc'],
    },
    {
      say: '숫자만으론 좋은지 몰라요. **기준선** (실패율 5%) 을 넘으면 경고: 숫자가 **결정**이 돼요.',
      add: [
        {
          id: 'fr',
          kind: 'chart',
          x: 16,
          y: 206,
          w: 400,
          h: 112,
          title: '배치 실패율 (%)',
          type: 'line',
          values: [2.1, 3.0, 2.4, 1.8, 2.9, 3.3, 7.1],
          labels: ['3/08', '3/09', '3/10', '3/11', '3/12', '3/13', '3/14'],
          min: 0,
          max: 9,
          lines: [{ value: 5, label: '기준 5%', tone: 'warn' }],
          mark: [6],
          valueLabels: true,
        },
        box('th', 432, 242, 192, '7.1% → 원인 보기', { h: 40, tone: 'dark' }),
        edge('e2', 'fr', 'th'),
      ],
      glow: ['fr', 'th'],
    },
  ],
}

export const docsDiagrams: DiagramDef[] = [docPlan, docDiagram, docDashboard]
