import { box, edge, rowY } from './helpers'
import type { DiagramDef, DNode, Tone } from './types'

const item = (id: string, i: number, label: string, tone?: Tone): DNode =>
  box(id, 28, rowY(48, i, 30, 6), 276, label, { h: 30, ...(tone ? { tone } : {}) })

/** A full sprint; a new P0 pushes a P1 out; answer with the trade-off, not "no". */
const leadPlanning: DiagramDef = {
  id: 'lead-planning',
  title: '용량 안에 담기',
  width: 640,
  height: 250,
  nodes: [
    box('sprint', 16, 16, 300, '스프린트 용량 20일', { h: 200, top: true }),
    item('b101', 0, 'B-101 P0 · 5일'),
    item('b102', 1, 'B-102 P0 · 6일'),
    item('b104', 2, 'B-104 P1 · 4일'),
    item('b105', 3, 'B-105 P1 · 5일'),
    { id: 'used', kind: 'bar', x: 360, y: 60, w: 200, value: 20, max: 20, label: '쓴 날 / 용량 20일' },
  ],
  steps: [
    {
      cmd: 'python3 plan.py backlog.csv',
      say: '한 스프린트에 할 수 있는 양 (**용량**) 은 정해져 있어요. 20일이 꽉 찼어요.',
      glow: ['used'],
    },
    {
      cmd: 'python3 plan.py backlog.csv requests/planning.csv',
      say: '기획팀이 P0 를 하나 더 요청했어요. 우선순위 순서로 다시 담아요.',
      add: [box('b110', 360, 110, 276, 'B-110 P0 · 5일 (새 요청)', { h: 30, tone: 'sky' })],
      glow: ['b110'],
    },
    {
      say: 'P0 가 들어가면 P1 하나가 **밀려나요**. 용량은 그대로니까요.',
      move: [
        { id: 'b110', x: 28, y: rowY(48, 2, 30, 6) },
        { id: 'b104', y: rowY(48, 3, 30, 6) },
        { id: 'b105', x: 360, y: 176 },
      ],
      relabel: [{ id: 'b105', label: 'B-105 P1 · 5일 → 미룸' }],
      tone: [{ id: 'b105', tone: 'warn' }],
    },
    {
      say: '"안 돼요" 대신 숫자와 선택지: "넣으면 B-105 가 빠져요. 어느 쪽을 고를까요?"',
      add: [box('ask', 360, 110, 264, 'B-110 넣고 B-105 미룸?', { tone: 'dark' })],
      glow: ['ask', 'b105'],
    },
    {
      say: '야근으로 늘린 용량은 다음 스프린트에서 **당겨 쓴** 것. 한 번뿐이에요.',
      relabel: [{ id: 'sprint', label: '스프린트 용량 20일 (야근은 빚)' }],
      glow: ['sprint'],
    },
  ],
}

/** Everyone restarting the same server; a commander stops it, splits roles, and keeps one channel. */
const incidentCommand: DiagramDef = {
  id: 'incident-command',
  title: '장애 지휘: 역할과 한 채널',
  width: 640,
  height: 260,
  nodes: [
    box('p1', 16, 30, 160, '개발자 1: 재시작'),
    box('p2', 16, 120, 160, '개발자 2: 재시작'),
    box('p3', 16, 210, 160, '개발자 3: 재시작'),
    box('server', 454, 30, 170, 'api 서버', { tone: 'warn' }),
    edge('x1', 'p1', 'server'),
    edge('x2', 'p2', 'server'),
    edge('x3', 'p3', 'server'),
  ],
  steps: [
    {
      say: '모두가 각자 고치면 같은 서버를 **세 명이 재시작**하고, 원인은 아무도 안 봐요.',
      token: { along: ['p2', 'server'], count: 3 },
    },
    {
      say: '**지휘자**는 직접 고치지 않아요. 먼저 "각자 재시작 중지".',
      remove: ['x1', 'x2', 'x3'],
      add: [box('ic', 250, 150, 140, '지휘자', { tone: 'dark' })],
      relabel: [
        { id: 'p1', label: '개발자 1: 멈춤' },
        { id: 'p2', label: '개발자 2: 멈춤' },
        { id: 'p3', label: '개발자 3: 멈춤' },
      ],
      glow: ['ic'],
    },
    {
      say: '역할을 한 사람씩 나눠요: **원인 조사 · 복구 · 소통**.',
      relabel: [
        { id: 'p1', label: '원인 조사' },
        { id: 'p2', label: '복구' },
        { id: 'p3', label: '소통' },
      ],
      tone: [
        { id: 'p1', tone: 'sky' },
        { id: 'p2', tone: 'sky' },
        { id: 'p3', tone: 'sky' },
      ],
      add: [edge('r1', 'ic', 'p1'), edge('r2', 'ic', 'p2'), edge('r3', 'ic', 'p3')],
    },
    {
      say: '정보는 지휘자에게 모였다가 **한 채널**로 나가요: 상황 · 영향 · 추정 원인.',
      add: [box('ch', 454, 200, 170, '#incident 채널'), edge('r4', 'ic', 'ch')],
      token: { along: ['p1', 'ic', 'ch'] },
      glow: ['ch'],
    },
    {
      say: '다음 업데이트 시각을 약속해요. "10:30 에 다시 공유".',
      relabel: [{ id: 'ch', label: '#incident: 10:30 공유' }],
      glow: ['ch'],
    },
    {
      say: '원인이 풀린 뒤 재시작은 **한 번만**. 복구 담당이 해요.',
      token: { along: ['p2', 'server'] },
      relabel: [{ id: 'server', label: 'api 서버: 재시작 1번' }],
      tone: [{ id: 'server', tone: 'sky' }],
      glow: ['p2', 'server'],
    },
  ],
}

const week = (id: string, i: number, label: string, value: number) => ({
  id,
  kind: 'bar' as const,
  x: 16,
  y: 40 + i * 60,
  w: 240,
  value,
  max: 20,
  label: `${label} 야근 (시간)`,
})

/** A spike is watched; two weeks in a row is a signal for a 1:1 with open questions and a change. */
const leadOneOnOne: DiagramDef = {
  id: 'lead-one-on-one',
  title: '신호 → 1:1 → 조정',
  width: 640,
  height: 270,
  nodes: [
    week('w1', 0, '3주 전', 4),
    week('w2', 1, '2주 전', 5),
    week('w3', 2, '지난주', 3),
    week('w4', 3, '이번 주', 2),
  ],
  steps: [
    { say: '팀원은 힘들어도 먼저 말하지 않아요. 리드는 **신호**로 먼저 알아채요.', glow: ['w1', 'w2', 'w3', 'w4'] },
    {
      say: '한 주만 튀는 야근은 마감 주간일 수 있어요. 지켜봐요.',
      bars: [{ id: 'w3', value: 15 }],
      glow: ['w3'],
    },
    {
      say: '**2주 이상 연속**이면 1:1 을 먼저 잡아요.',
      bars: [{ id: 'w4', value: 15 }],
      add: [box('sig', 380, 40, 244, '신호: 2주 연속 15시간', { tone: 'warn' })],
      glow: ['w3', 'w4', 'sig'],
    },
    {
      say: '숫자는 평가가 아니라 대화를 시작할 이유. **열린 질문**으로 들어요.',
      add: [box('talk', 380, 120, 244, '1:1 "요즘 어때요?"', { tone: 'sky' }), edge('e1', 'sig', 'talk')],
      glow: ['talk'],
    },
    {
      say: '리드가 바로 바꿀 수 있는 것을 바꿔요: 일정 · 온콜 · 업무 배분.',
      add: [box('fix', 380, 200, 244, '조정: 온콜 순번 다시 짜기', { tone: 'dark' }), edge('e2', 'talk', 'fix')],
      glow: ['fix'],
    },
  ],
}

/** Four submissions all pass one happy case; edge cases split them; questions stay on the job. */
const leadHiring: DiagramDef = {
  id: 'lead-hiring',
  title: '채점 경우가 지원자를 가른다',
  width: 640,
  height: 280,
  nodes: [
    item('a', 0, '지원자 A  1/1'),
    item('b', 1, '지원자 B  1/1'),
    item('c', 2, '지원자 C  1/1'),
    item('d', 3, '지원자 D  1/1'),
  ],
  steps: [
    { say: '채점 경우가 **보통 하나**뿐이면 넷 다 만점이에요. 아무것도 못 골라요.', glow: ['a', 'b', 'c', 'd'] },
    {
      say: '**경계 경우**를 더해요: 지금 막 도착 (0), 더 올 버스 없음 (None), 빈 목록.',
      add: [box('cases', 380, 40, 244, '경우 4개: 보통 · 막 도착 · 막차 · 빈 목록', { tone: 'sky' })],
      glow: ['cases'],
    },
    {
      say: 'B 는 막차 뒤에 터지고, C 는 지금 막 온 버스를 놓쳐요. A · D 만 4/4.',
      relabel: [
        { id: 'a', label: '지원자 A  4/4' },
        { id: 'b', label: '지원자 B  2/4 (막차에서 에러)' },
        { id: 'c', label: '지원자 C  3/4 (> 를 씀)' },
        { id: 'd', label: '지원자 D  4/4' },
      ],
      tone: [
        { id: 'b', tone: 'warn' },
        { id: 'c', tone: 'warn' },
      ],
    },
    {
      say: '면접 질문은 **직무에 관한 것만**: 경계값을 어떻게 찾나요? 고향 · 결혼 · 가족 · 키는 묻지 않아요 (채용절차법).',
      add: [box('q', 380, 140, 244, 'Q4 · Q7: 경계값 · 테스트', { tone: 'dark' })],
      glow: ['q', 'a', 'd'],
    },
  ],
}

/** A blaming draft becomes a blameless postmortem: the system that didn't stop it, owners and dates. */
const leadPostmortem: DiagramDef = {
  id: 'lead-postmortem',
  title: '누구 탓 → 무엇 탓',
  width: 640,
  height: 280,
  nodes: [
    item('t1', 0, '13:58 설정 PR 머지 (리뷰 없음)'),
    item('t2', 1, '14:01 파이프라인이 바로 적용'),
    item('t3', 2, '14:02 ~ 14:24 502 (23분)'),
    item('t4', 3, '14:25 손으로 되돌려 복구'),
  ],
  steps: [
    {
      say: '초안: "**이서준 씨의 실수**". 이렇게 쓰면 다음엔 아무도 사고를 말하지 않아요.',
      add: [box('blame', 380, 40, 244, '원인: 사람 (X)', { tone: 'warn' })],
      glow: ['blame'],
    },
    {
      say: '타임라인을 다시 봐요. **무엇이 막지 못했나**: 리뷰 규칙이 없었고, 값 검증이 없었고, 되돌리기가 손이었어요.',
      glow: ['t1', 't2', 't4'],
    },
    {
      say: '원인은 시스템으로. 영향은 숫자로 (23분, 실패한 요청 수).',
      relabel: [{ id: 'blame', label: '원인: 리뷰 · 검증 없음' }],
      tone: [{ id: 'blame', tone: 'sky' }],
    },
    {
      say: '액션 아이템마다 **담당과 기한**. 누가 해도 같은 실수가 막히게.',
      add: [box('act', 380, 140, 244, '리뷰 필수 (최유나, 3/19)', { tone: 'dark' }), edge('e', 'blame', 'act')],
      glow: ['act'],
    },
  ],
}

/** A to-do list becomes an OKR: one Objective, KRs from a baseline to a target, to-dos as initiatives. */
const leadOkr: DiagramDef = {
  id: 'lead-okr',
  title: '할 일 → 결과',
  width: 640,
  height: 280,
  nodes: [
    item('d1', 0, 'KR1: Kafka 3.7 로 올리기'),
    item('d2', 1, 'KR2: 캐시 서버 도입'),
    item('d3', 2, 'KR3: 대시보드 만들기'),
    item('d4', 3, 'KR4: 다들 열심히 하기'),
  ],
  steps: [
    {
      say: '팀 초안의 KR 은 모두 **할 일** 이에요. 다 해도 앱이 그대로일 수 있어요.',
      glow: ['d1', 'd2', 'd3', 'd4'],
    },
    {
      cmd: 'python3 okr.py',
      say: '먼저 지금 모습. **기준선은 최근 4주 평균**: 분기 평균은 나빠지는 추세를 가려요.',
      add: [box('base', 360, 40, 264, 'p95 1150ms · 오류 6.3 · 지연 10.5분', { tone: 'sky' })],
      glow: ['base'],
    },
    {
      say: 'KR 은 **결과를 숫자로**: 기준선 → 목표. Objective 는 숫자 없이 방향 한 줄.',
      add: [box('kr', 360, 120, 264, 'p95 1150ms → 600ms', { tone: 'dark' }), edge('e1', 'base', 'kr')],
      glow: ['kr'],
    },
    {
      say: '할 일은 버리지 않고 **이니셔티브** 로. KR 을 움직이는 수단이에요.',
      relabel: [
        { id: 'd1', label: '이니셔티브: Kafka 3.7' },
        { id: 'd2', label: '이니셔티브: 캐시 서버' },
      ],
      tone: [
        { id: 'd1', tone: 'sky' },
        { id: 'd2', tone: 'sky' },
      ],
    },
  ],
}

/** A memo about last week and feelings becomes a review with work-log ids across the quarter. */
const leadAppraisal: DiagramDef = {
  id: 'lead-appraisal',
  title: '느낌 → 기록',
  width: 640,
  height: 280,
  nodes: [
    item('m1', 0, '1월 · W-01 · W-03 · W-04'),
    item('m2', 1, '2월 · W-05 · W-07 (6일 늦음)'),
    item('m3', 2, '3월 · W-09 · W-11 (장애)'),
  ],
  steps: [
    {
      say: '메모: "지난주 **장애 낸 사람**, 열정 부족, 미달". 최근 일 하나와 느낌뿐이에요.',
      add: [box('memo', 360, 40, 264, '메모: 미달 (근거 없음)', { tone: 'warn' })],
      glow: ['m3', 'memo'],
    },
    {
      cmd: 'python3 summary.py',
      say: '석 달 치 기록을 세요. **최근 편향**: 지난주만 보면 1월 · 2월의 일이 사라져요.',
      glow: ['m1', 'm2', 'm3'],
    },
    {
      say: '장애는 회고에서 **시스템 원인** 으로 정리했어요. 같은 일을 사람 평가에 쓰지 않아요.',
      relabel: [{ id: 'm3', label: '3월 · W-09 · W-10' }],
    },
    {
      say: '잘한 것 · 아쉬운 것 모두 **기록 id** 와 함께. 등급은 근거를 따라가요.',
      relabel: [{ id: 'memo', label: '등급: 기대 충족 (W-07 한 건 늦음)' }],
      tone: [{ id: 'memo', tone: 'dark' }],
      glow: ['memo', 'm2'],
    },
  ],
}

/** A first month for a new hire: day one setup, a small first week, a 30-day check-in, read-only access. */
const leadOnboarding: DiagramDef = {
  id: 'lead-onboarding-plan',
  title: '첫 달 계획',
  width: 640,
  height: 280,
  nodes: [
    item('day1', 0, '첫날 · T-1 개발 환경'),
    item('week', 1, '첫 주 · T-2 · T-3 · T-8 (작은 PR)'),
    item('month', 2, '30일 · T-6 · 리드와 1:1'),
  ],
  steps: [
    {
      say: '메모: "첫날부터 **결제 모듈 리팩터링**, 권한은 db-write 까지". 실패부터 배우는 첫 달이에요.',
      add: [box('memo', 360, 40, 264, 'T-5 결제 모듈 · db-write', { tone: 'warn' })],
      glow: ['memo'],
    },
    {
      cmd: 'python3 plan.py',
      say: '첫 주는 **위험 낮고, 운영 쓰기 없고, 5일 안에** 들어가는 일만. 목표는 첫 PR 이 머지되는 경험.',
      glow: ['day1', 'week'],
    },
    {
      say: '**멘토** 한 사람을 정해요. "누구에게 물어보지" 가 신입의 가장 큰 벽이에요.',
      add: [box('mentor', 360, 120, 264, '멘토: 이서준', { tone: 'sky' })],
      glow: ['mentor'],
    },
    {
      say: '권한은 필요할 때 필요한 만큼 (db-read 부터). 30일 1:1 에서 다음 달을 정해요.',
      relabel: [{ id: 'memo', label: '첫 달엔 안 줌: T-4 · T-5 · T-7 · db-write' }],
      tone: [{ id: 'memo', tone: 'dark' }],
      glow: ['month'],
    },
  ],
}

const metric = (id: string, y: number, label: string, value: number, max: number) => ({
  id,
  kind: 'bar' as const,
  x: 28,
  y,
  w: 250,
  value,
  max,
  label,
})

/** Two speed bars and two stability bars; deploy less is worse, smaller with checks is better. */
const leadMetrics: DiagramDef = {
  id: 'lead-metrics',
  title: '배포 지표 네 가지',
  width: 640,
  height: 290,
  nodes: [
    box('speed', 16, 16, 340, '속도', { h: 120, top: true }),
    box('stable', 16, 150, 340, '안정성', { h: 124, top: true }),
    metric('freq', 64, '배포 빈도 (주당 횟수)', 3, 10),
    metric('lead', 112, '리드 타임 (일)', 2, 10),
    metric('fail', 198, '변경 실패율 (%)', 25, 50),
    metric('mttr', 248, '복구 시간 (분)', 40, 120),
  ],
  steps: [
    { say: '배포 지표 네 가지. 앞의 둘은 **속도**, 뒤의 둘은 **안정성**이에요.', glow: ['speed', 'stable'] },
    {
      say: '주 3회로 잦은데 네 번 중 한 번 장애. **가장 나쁜 하나**는 변경 실패율.',
      add: [box('note', 390, 150, 234, '가장 나쁨: 실패율 25%', { tone: 'warn' })],
      glow: ['fail', 'note'],
    },
    {
      say: '배포를 월 1회로 줄이면? 한 번에 크게 나가서 **더 위험**해져요.',
      bars: [
        { id: 'freq', value: 0.25 },
        { id: 'lead', value: 9 },
        { id: 'fail', value: 40 },
      ],
      relabel: [{ id: 'note', label: '월 1회: 크게 나가서 더 위험' }],
    },
    {
      say: '작게 자주, 대신 배포 전 **자동 점검**. 다음 달 실패율로 확인해요.',
      bars: [
        { id: 'freq', value: 4 },
        { id: 'lead', value: 2 },
        { id: 'fail', value: 8 },
        { id: 'mttr', value: 30 },
      ],
      relabel: [{ id: 'note', label: '바꿀 한 가지: 자동 점검' }],
      tone: [{ id: 'note', tone: 'sky' }],
      glow: ['fail'],
    },
    {
      say: '지표는 팀의 흐름을 재요. 개인별 커밋 수로 평가하면 모두 숫자만 맞춰요.',
      add: [box('rule', 390, 40, 234, '사람 평가에 쓰지 않기', { tone: 'dark' })],
      glow: ['rule'],
    },
  ],
}

/** Debts on time-lost × days-to-fix; efficiency decides the order, within the sprint's budget. */
const leadTechDebt: DiagramDef = {
  id: 'lead-tech-debt',
  title: '부채: 영향 × 비용',
  width: 640,
  height: 290,
  nodes: [box('grid', 16, 16, 400, '위: 매달 잃는 시간 · 오른쪽: 고치는 날', { h: 260, top: true })],
  steps: [
    { say: '기술 부채의 이자는 **팀이 매달 잃는 시간**으로 재요.', glow: ['grid'] },
    {
      say: '위로 갈수록 매달 많이 잃고, 오른쪽일수록 고치는 데 오래 걸려요.',
      add: [
        box('b', 216, 52, 196, '전면 재작성 · 40일 · 30시간', { h: 36 }),
        box('a', 28, 92, 170, '빌드 캐시 · 2일 · 24시간', { h: 36 }),
        box('d', 110, 160, 180, '테스트 고치기 · 5일 · 12시간', { h: 36 }),
        box('c', 28, 226, 170, '로그 정리 · 3일 · 4시간', { h: 36 }),
      ],
    },
    {
      cmd: '효율 = 매달 잃는 시간 ÷ 고치는 데 드는 날',
      say: '효율을 붙여요. **왼쪽 위**일수록 먼저 갚아요.',
      relabel: [
        { id: 'a', label: '빌드 캐시: 하루당 12시간' },
        { id: 'b', label: '전면 재작성: 하루당 0.75' },
        { id: 'c', label: '로그 정리: 하루당 1.3' },
        { id: 'd', label: '테스트 고치기: 하루당 2.4' },
      ],
      tone: [{ id: 'a', tone: 'sky' }],
      glow: ['a'],
    },
    {
      say: '가장 커 보이는 전면 재작성이 먼저는 아니에요. 40일 들여 30시간이면 나중에.',
      tone: [{ id: 'b', tone: 'muted' }],
      glow: ['b'],
    },
    {
      say: '팀 시간의 일정 비율 (예: 20%) 을 떼어 두고, 그 안에서 효율 높은 순으로.',
      add: [{ id: 'budget', kind: 'bar', x: 440, y: 60, w: 130, value: 7, max: 10, label: '이번 상환 (일)' }],
      tone: [{ id: 'd', tone: 'sky' }],
      glow: ['a', 'd', 'budget'],
    },
  ],
}

const section = (id: string, i: number, label: string): DNode =>
  box(id, 28, rowY(52, i, 36, 10), 376, label, { h: 36, tone: 'muted' })

/** The five parts of an ADR fill in; the buy/build answer has a break-even point to note. */
const ctoAdr: DiagramDef = {
  id: 'cto-adr',
  title: 'ADR 한 장이 채워지는 순서',
  width: 640,
  height: 300,
  nodes: [
    box('doc', 16, 16, 400, 'ADR-012: 검색 서버, 빌릴까 만들까', { h: 270, top: true }),
    section('s1', 0, '상황: ?'),
    section('s2', 1, '결정: ?'),
    section('s3', 2, '근거: ?'),
    section('s4', 3, '대가: ?'),
    section('s5', 4, '재검토 조건: ?'),
  ],
  steps: [
    { say: 'ADR 은 "무엇을, 왜 그렇게 정했나" 를 남기는 짧은 문서예요.', glow: ['doc'] },
    {
      say: '**상황**: 왜 지금 정해야 하나. 검색 요청이 늘어 비용이 커졌어요.',
      relabel: [{ id: 's1', label: '상황: 월 요청 80만 건, 비용 증가' }],
      tone: [{ id: 's1', tone: 'plain' }],
      glow: ['s1'],
    },
    {
      say: '**결정**과 **근거**는 숫자로. 지금 규모에선 빌려 쓰는 게 싸요.',
      relabel: [
        { id: 's2', label: '결정: 빌려 쓰기 (buy)' },
        { id: 's3', label: '근거: 월 80만 원 vs 직접 150만 원' },
      ],
      tone: [
        { id: 's2', tone: 'plain' },
        { id: 's3', tone: 'plain' },
      ],
      add: [
        { id: 'buy', kind: 'bar', x: 440, y: 80, w: 130, value: 80, max: 200, label: 'buy (만 원/월)' },
        { id: 'build', kind: 'bar', x: 440, y: 140, w: 130, value: 150, max: 200, label: 'build (만 원/월)' },
      ],
      glow: ['s2', 's3'],
    },
    {
      say: '**대가**: 포기하는 것 · 위험. 비어 있으면 아직 덜 생각한 거예요.',
      relabel: [{ id: 's4', label: '대가: 업체 의존, 기능 제약' }],
      tone: [{ id: 's4', tone: 'plain' }],
      glow: ['s4'],
    },
    {
      say: '요청이 늘면 답이 바뀌어요. 그 지점 (손익분기) 을 **재검토 조건**으로.',
      relabel: [{ id: 's5', label: '재검토: 월 요청 145만 건 넘으면' }],
      tone: [{ id: 's5', tone: 'sky' }],
      bars: [{ id: 'buy', value: 160 }],
      glow: ['s5', 'buy'],
    },
  ],
}

/** An audit answered from evidence: two controls pass, two are admitted with a fix, nothing is fabricated. */
const ctoIsms: DiagramDef = {
  id: 'cto-isms-audit',
  title: '증적으로 답하기',
  width: 640,
  height: 280,
  nodes: [
    item('c1', 0, '2.5.6 접근권한 검토'),
    item('c2', 1, '2.9.4 접속기록 관리'),
    item('c3', 2, '2.9.3 백업 및 복구'),
    item('c4', 3, '2.12.2 재해 복구 시험'),
  ],
  steps: [
    {
      say: '심사는 말이 아니라 **증적** 으로 해요. 질문마다 evidence/ 의 파일을 찾아요.',
      add: [box('ev', 360, 40, 264, 'evidence/ 파일 6개', { tone: 'sky' })],
      glow: ['ev'],
    },
    {
      say: '최근 권한 검토 기록, 실제 복구 시험 기록이 있어요: **적합**.',
      relabel: [
        { id: 'c1', label: '2.5.6 적합 · 2026-Q3 검토' },
        { id: 'c3', label: '2.9.3 적합 · 11월 복구 시험' },
      ],
      glow: ['c1', 'c3'],
    },
    {
      cmd: 'python3 retention.py',
      say: '이용자 120만 명이면 접속기록은 **2년**. 지금 180일이에요. 재해 복구 훈련은 2024년이 마지막.',
      tone: [
        { id: 'c2', tone: 'warn' },
        { id: 'c4', tone: 'warn' },
      ],
    },
    {
      say: '증적을 지금 만들어 날짜를 앞당기면 **허위 증적**. 결함으로 인정하고 담당 · 기한이 있는 조치를 내요.',
      relabel: [
        { id: 'c2', label: '2.9.4 결함 · 730일로 (강보라, 1/15)' },
        { id: 'c4', label: '2.12.2 결함 · 훈련 (오태식, 2/20)' },
      ],
      tone: [
        { id: 'c2', tone: 'dark' },
        { id: 'c4', tone: 'dark' },
      ],
    },
  ],
}

/** A softened, blaming draft becomes a public notice: apology, numbers, our cause, dated fixes. */
const ctoNotice: DiagramDef = {
  id: 'cto-outage-notice',
  title: '사과문 고쳐 쓰기',
  width: 640,
  height: 280,
  nodes: [
    item('n1', 0, '"일시적인 지연"'),
    item('n2', 1, '"일부 이용자"'),
    item('n3', 2, '"외부 클라우드 업체의 문제"'),
    item('n4', 3, '"현재는 정상"'),
  ],
  steps: [
    {
      say: '초안은 **줄이고 (일시적 · 일부)**, **남을 탓하고 (외부 업체)**, 앞으로의 약속이 없어요.',
      tone: [
        { id: 'n1', tone: 'warn' },
        { id: 'n2', tone: 'warn' },
        { id: 'n3', tone: 'warn' },
      ],
    },
    {
      cmd: 'python3 impact.py',
      say: '숫자로 바꿔요: 07:41 ~ 09:55, 실패를 겪은 이용자 수, 개인정보 유출 여부.',
      relabel: [
        { id: 'n1', label: '07:41 ~ 09:55 (2시간 14분)' },
        { id: 'n2', label: '이용자 수 · 유출 없음' },
      ],
      tone: [
        { id: 'n1', tone: 'sky' },
        { id: 'n2', tone: 'sky' },
      ],
    },
    {
      say: '원인은 **저희** 작업. 클라우드는 멀쩡했어요. 직원 이름은 쓰지 않아요: 책임은 회사가 져요.',
      relabel: [{ id: 'n3', label: '저희 DB 변경 절차의 문제' }],
      tone: [{ id: 'n3', tone: 'sky' }],
    },
    {
      say: '**재발 방지는 날짜와 함께**, 그리고 보상. 기한 없는 약속은 믿기 어려워요.',
      relabel: [{ id: 'n4', label: '재발 방지 (4/1 · 4/30) · 보상' }],
      tone: [{ id: 'n4', tone: 'dark' }],
    },
  ],
}

const tcoBar = (id: string, y: number, label: string, value: number) => ({
  id,
  kind: 'bar' as const,
  x: 200,
  y,
  w: 300,
  value,
  max: 27000,
  label,
})

/** Three-year cost of buy, build and open source, with the people who run it counted. */
const ctoBuyBuild: DiagramDef = {
  id: 'cto-build-or-buy',
  title: '3년 총비용',
  width: 640,
  height: 260,
  nodes: [
    tcoBar('saas', 50, 'buy-saas', 11300),
    tcoBar('build', 110, 'build', 8880),
    tcoBar('oss', 170, 'open-source', 6320),
  ],
  steps: [
    {
      say: '메모는 **이용료와 만드는 비용만** 봤어요. 그러면 만드는 쪽이 싸 보여요.',
      glow: ['build'],
    },
    {
      cmd: 'python3 tco.py',
      say: '**운영하는 사람** 을 넣어요. build 는 0.5명이 3년 내내 묶여요.',
      bars: [
        { id: 'saas', value: 14900 },
        { id: 'build', value: 26880 },
        { id: 'oss', value: 17120 },
      ],
      glow: ['build', 'oss'],
    },
    {
      say: '차별점이 아닌 것은 **사고**, 대신 **벤더 종속** 에 대응해요: API 래퍼 하나, 기록 내보내기.',
      add: [box('exit', 380, 210, 244, '래퍼 · 내보내기 · 가격 상한', { tone: 'sky' })],
      glow: ['saas', 'exit'],
    },
    {
      say: '언제 다시 볼지도 **숫자로**: 월 5천만 건, 가격 연 10%.',
      tone: [{ id: 'exit', tone: 'dark' }],
    },
  ],
}

const DAYS = ['1일', '5일', '9일', '13일', '17일', '21일', '25일']
const budgetChart = (
  id: string,
  x: number,
  title: string,
  values: number[],
  show: number,
  min: number,
  max: number,
) => ({
  id,
  kind: 'chart' as const,
  x,
  y: 16,
  w: 296,
  h: 170,
  title,
  type: 'line' as const,
  values,
  labels: DAYS,
  min,
  max,
  show,
  valueLabels: true,
  lines: [{ value: 0, label: '0분', tone: 'warn' as const }],
})

/** A month's error budget burns down with each outage; past zero, only that service freezes features. */
const ctoErrorBudget: DiagramDef = {
  id: 'cto-error-budget',
  title: '에러 예산과 동결',
  width: 640,
  height: 260,
  nodes: [
    budgetChart('a', 16, 'A 남은 예산 (분) · SLO 99.9%', [43.2, 43.2, 23.2, 23.2, 23.2, -16.8, -16.8], 2, -30, 55),
    box('deployA', 16, 204, 296, 'A 기능 배포: 진행', { tone: 'sky' }),
  ],
  steps: [
    {
      say: '99.9% 약속이면 한 달 43,200분 중 **43.2분** 까지 멈춰도 돼요 (에러 예산).',
      glow: ['a'],
    },
    {
      say: '9일에 장애 20분. 예산이 23.2분 남았어요. 남으면 새 기능을 과감히 내보내요.',
      chart: [{ id: 'a', show: 5, split: { at: 2, label: '장애 20분' } }],
    },
    {
      say: '21일에 장애 40분. 0 아래로 16.8분: **약속 위반**, A 는 기능 배포 동결.',
      chart: [{ id: 'a', show: 7, mark: [5, 6], split: { at: 5, label: '장애 40분' } }],
      relabel: [{ id: 'deployA', label: 'A 기능 배포: 동결' }],
      tone: [{ id: 'deployA', tone: 'warn' }],
    },
    {
      say: 'B 는 99.5% 라 예산이 216분. 13일에 75분 멈춰도 141분 남아요.',
      add: [
        {
          ...budgetChart('b', 328, 'B 남은 예산 (분) · SLO 99.5%', [216, 216, 216, 141, 141, 141, 141], 7, -40, 250),
          split: { at: 3, label: '장애 75분' },
        },
        box('deployB', 328, 204, 296, 'B 기능 배포: 진행', { tone: 'sky' }),
      ],
      glow: ['b', 'deployB'],
    },
    {
      say: '오래 멈춘 곳이 아니라 **약속을 넘은 곳**을 멈춰요. 해제 조건도 같이.',
      relabel: [{ id: 'deployA', label: 'A 동결: 30일 무사고면 해제' }],
      glow: ['deployA'],
    },
  ],
}

const team = (id: string, i: number, label: string, value: number) => ({
  id,
  kind: 'bar' as const,
  x: 16,
  y: 40 + i * 56,
  w: 220,
  value,
  max: 500,
  label: `${label} (만 원/월)`,
})
const idle = (id: string, i: number, label: string): DNode => box(id, 320, rowY(32, i, 32, 8), 304, label, { h: 32 })

/** Split the bill by team, find idle servers, keep the DR standby, stop (not delete) the rest. */
const ctoFinops: DiagramDef = {
  id: 'cto-finops',
  title: '어디에 나가나 → 노는 것 멈추기',
  width: 640,
  height: 270,
  nodes: [team('t1', 0, '검색팀', 420), team('t2', 1, '데이터팀', 310), team('t3', 2, '앱팀', 120)],
  steps: [
    {
      cmd: 'SELECT team, sum(monthly_cost) FROM cloud_servers GROUP BY team ORDER BY 2 DESC;',
      say: '먼저 **어디에** 나가는지 봐요. 팀별로 쪼개요.',
      glow: ['t1'],
    },
    {
      cmd: 'SELECT * FROM cloud_servers WHERE cpu_avg < 5;',
      say: '그다음 **놀고 있는** 서버를 찾아요. CPU 5% 아래가 넷.',
      add: [
        idle('s1', 0, 'gpu-test-1 · CPU 1%'),
        idle('s2', 1, 'ci-old · CPU 2%'),
        idle('s3', 2, 'dr-db-standby · CPU 1%'),
        idle('s4', 3, 'staging-2 · CPU 1%'),
      ],
      glow: ['s1', 's2', 's3', 's4'],
    },
    {
      say: '재해 복구 (DR) 대기 서버는 평소에 노는 게 **정상**이에요. 그대로 둬요.',
      relabel: [{ id: 's3', label: 'dr-db-standby · 그대로 (DR)' }],
      tone: [{ id: 's3', tone: 'sky' }],
      glow: ['s3'],
    },
    {
      say: '나머지는 바로 지우지 말고 먼저 **멈춰요**. "그거 쓰는데요" 하면 다시 켜요.',
      relabel: [
        { id: 's1', label: 'gpu-test-1 · 멈춤 (stop)' },
        { id: 's2', label: 'ci-old · 멈춤 (stop)' },
        { id: 's4', label: 'staging-2 · 멈춤 (stop)' },
      ],
      tone: [
        { id: 's1', tone: 'muted' },
        { id: 's2', tone: 'muted' },
        { id: 's4', tone: 'muted' },
      ],
      bars: [
        { id: 't1', value: 300 },
        { id: 't2', value: 250 },
      ],
    },
    {
      say: '계속 켜 둘 서버는 크기를 줄이거나 오래 쓸 약정 (예약) 으로 바꿔 더 줄여요.',
      bars: [
        { id: 't1', value: 240 },
        { id: 't2', value: 210 },
        { id: 't3', value: 100 },
      ],
      add: [box('more', 320, 200, 304, '크기 줄이기 · 예약', { tone: 'sky' })],
      glow: ['more'],
    },
  ],
}

const cand = (id: string, i: number, label: string): DNode => box(id, 420, rowY(48, i, 30, 6), 204, label, { h: 30 })

/** Candidates get RICE scores, line up by score; the top fits this quarter, the rest wait with a way in. */
const ctoRoadmap: DiagramDef = {
  id: 'cto-roadmap',
  title: 'RICE 로 줄 세우기',
  width: 640,
  height: 290,
  nodes: [
    box('now', 16, 16, 380, '이번 분기 (자리 둘)', { h: 116, top: true }),
    box('later', 16, 150, 380, '다음에', { h: 116, top: true }),
    cand('c1', 0, '알림 묶기'),
    cand('c2', 1, '메타버스 지점'),
    cand('c3', 2, '검색 개선'),
    cand('c4', 3, '다크 모드'),
  ],
  steps: [
    { say: '하고 싶은 건 늘 할 수 있는 것보다 많아요. 후보는 넷, 자리는 둘.', glow: ['c1', 'c2', 'c3', 'c4'] },
    {
      cmd: '점수 = Reach × Impact × Confidence ÷ Effort',
      say: '**RICE** 는 아이디어를 같은 잣대로 줄 세우는 점수예요.',
      glow: ['now'],
    },
    {
      say: '점수를 붙여요. 윗사람의 아이디어도 **같은 점수표**로 봐요.',
      relabel: [
        { id: 'c1', label: '알림 묶기 · 2,400' },
        { id: 'c2', label: '메타버스 지점 · 375' },
        { id: 'c3', label: '검색 개선 · 1,800' },
        { id: 'c4', label: '다크 모드 · 600' },
      ],
      glow: ['c2'],
    },
    {
      say: '점수 순으로 줄 세워 위의 둘이 이번 분기, 나머지는 **다음에**.',
      move: [
        { id: 'c1', x: 28, y: 48 },
        { id: 'c3', x: 28, y: 84 },
        { id: 'c4', x: 28, y: 182 },
        { id: 'c2', x: 28, y: 218 },
      ],
      tone: [
        { id: 'c1', tone: 'sky' },
        { id: 'c3', tone: 'sky' },
      ],
    },
    {
      say: '뺄 때는 숫자와 함께 "언제, 어떻게라면 해 볼 수 있는지" 를 내밀어요.',
      add: [box('reply', 420, 210, 204, '"작게 시험해 보면 어때요?"', { tone: 'dark' }), edge('e', 'c2', 'reply')],
      glow: ['reply'],
    },
  ],
}

export const leadDiagrams: DiagramDef[] = [
  leadPlanning,
  incidentCommand,
  leadOneOnOne,
  leadHiring,
  leadPostmortem,
  leadOkr,
  leadAppraisal,
  leadOnboarding,
  leadMetrics,
  leadTechDebt,
  ctoAdr,
  ctoErrorBudget,
  ctoIsms,
  ctoNotice,
  ctoBuyBuild,
  ctoFinops,
  ctoRoadmap,
]
