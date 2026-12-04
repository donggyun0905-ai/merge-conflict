import type { BossId } from './messages'
import type { RankId } from './ranks'
import { rankTrack } from './campaign'

/** What eligibility rules can look at. */
export interface PromotionContext {
  day: number
  done: (missionId: string) => boolean
  /** Sum of best practice stars in the archive. */
  stars: number
  affinity: Record<BossId, number>
  /** Grade of the most recent salary review, if there was one. */
  lastGrade: string | null
  /** Emergencies fixed in time. */
  incidentsResolved: number
  /** Textbook chapters learned. */
  learned: number
  /** Salary reviews taken. */
  reviews: number
  /** Capstone contests entered. */
  capstones: number
}

export interface Requirement {
  label: string
  met: (c: PromotionContext) => boolean
}

export interface InterviewQuestion {
  from: BossId
  text: string
  options: { text: string; good: boolean; reply: string }[]
}

export interface PromotionDef {
  from: RankId
  to: RankId
  requirements: Requirement[]
  /** The big task to do before the interview. */
  missionId: string
  interview: InterviewQuestion[]
}

const GRADE_ORDER = ['S', 'A', 'B', 'C', 'D']
const atLeast = (grade: string | null, min: string) =>
  grade === null || GRADE_ORDER.indexOf(grade) <= GRADE_ORDER.indexOf(min)

export const promotions: PromotionDef[] = [
  {
    from: 'intern',
    to: 'junior',
    requirements: [
      { label: '첫 업무 완료 (미세먼지 등급 버그)', met: (c) => c.done('commute-dust-grade') },
      { label: '근무 10일 이상', met: (c) => c.day >= 10 },
      { label: '업무 기록실 별 3개 이상', met: (c) => c.stars >= 3 },
      {
        label: '상사 한 명 이상 호감도 60 이상',
        met: (c) => Math.max(c.affinity.angel, c.affinity.devil) >= 60,
      },
      { label: '최근 연봉 평가 B 이상 (평가 전이면 통과)', met: (c) => atLeast(c.lastGrade, 'B') },
    ],
    missionId: 'junior-daily-report',
    interview: [
      {
        from: 'angel',
        text: '왜 브랜치를 나눠서 작업하나요?',
        options: [
          {
            text: 'main은 모두의 기준선이라, 작업은 브랜치에서 하고 리뷰를 거쳐 합치기 위해서요.',
            good: true,
            reply: '맞아요. 리뷰까지 생각하는 게 좋네요.',
          },
          { text: '그래야 커밋이 되니까요.', good: false, reply: '음… 브랜치 없이도 커밋은 돼요.' },
          { text: '실장님이 그렇게 하라고 하셔서요.', good: false, reply: '이유를 알고 하는 게 중요해요.' },
        ],
      },
      {
        from: 'devil',
        text: '지금 운영 DB에서 회원이 다 사라졌어. 첫 번째로 뭐 할 거야?',
        options: [
          {
            text: '몇 행이 사라졌는지 피해 범위부터 확인하고, 백업 시점을 찾겠습니다.',
            good: true,
            reply: '…그래. 그게 순서야.',
          },
          { text: '누가 지웠는지 로그부터 찾겠습니다.', good: false, reply: '범인 찾기는 복구 다음이야.' },
          { text: '일단 서버를 재시작하겠습니다.', good: false, reply: '데이터가 지워졌는데 재시작이 무슨 소용이야.' },
        ],
      },
      {
        from: 'angel',
        text: 'UPDATE 를 실행하기 전에 습관처럼 하는 게 있나요?',
        options: [
          {
            text: '같은 WHERE 로 먼저 SELECT 해 보고, 트랜잭션으로 감싸요.',
            good: true,
            reply: '좋은 습관이에요. 그게 사고를 막아요.',
          },
          { text: '실행하고 결과를 봐요.', good: false, reply: '운영 DB에선 위험한 습관이에요…' },
          { text: 'UPDATE 는 안 써요.', good: false, reply: '피할 수는 없어요. 안전하게 쓰는 법을 익혀요.' },
        ],
      },
      {
        from: 'devil',
        text: '마감은 오늘인데 일은 절반 남았어. 어떻게 할 거야?',
        options: [
          {
            text: '남은 일을 우선순위로 나눠 오늘 끝낼 범위를 먼저 보고드리겠습니다.',
            good: true,
            reply: '보고를 먼저 한다라… 나쁘지 않아.',
          },
          { text: '밤새서라도 다 하겠습니다.', good: false, reply: '밤새 만든 코드는 내일 버그가 돼.' },
          { text: '마감을 미뤄 달라고 하겠습니다.', good: false, reply: '이유도 대안도 없이? 안 돼.' },
        ],
      },
    ],
  },
  {
    from: 'junior',
    to: 'mid',
    requirements: [
      {
        label: '주니어 업무 모두 완료',
        met: (c) => (rankTrack.junior ?? []).every((id) => c.done(id)),
      },
      { label: '긴급 장애 2건 이상 해결', met: (c) => c.incidentsResolved >= 2 },
      { label: '교과서 10장 이상 익힘', met: (c) => c.learned >= 10 },
      { label: '마도진 실장 호감도 60 이상', met: (c) => c.affinity.devil >= 60 },
      { label: '연봉 평가 1회 이상 · 최근 B 이상', met: (c) => c.lastGrade !== null && atLeast(c.lastGrade, 'B') },
      { label: '근무 40일 이상', met: (c) => c.day >= 40 },
    ],
    missionId: 'slow-commute-postmortem',
    interview: [
      {
        from: 'devil',
        text: '새벽 3시에 서버가 죽었다는 알림이 왔어. 너 혼자야. 순서대로 말해 봐.',
        options: [
          {
            text: '서비스 상태와 로그로 원인부터 보고, 급한 불을 끈 뒤 확인하고, 아침에 회고를 쓰겠습니다.',
            good: true,
            reply: '…상태, 원인, 복구, 확인, 회고. 빠진 게 없네.',
          },
          { text: '일단 재시작부터 계속 해 보겠습니다.', good: false, reply: '원인도 모르고 재시작만? 다시 죽어.' },
          { text: '아침에 실장님께 보고드리겠습니다.', good: false, reply: '그동안 서비스는 죽어 있고?' },
        ],
      },
      {
        from: 'angel',
        text: '장애 회고를 쓸 때 가장 중요하게 생각하는 건 뭔가요?',
        options: [
          {
            text: '누구 탓인지가 아니라, 무엇이 빠져 있었고 어떻게 막을지를 쓰는 거요.',
            good: true,
            reply: '맞아요. 그래야 다들 솔직하게 써요.',
          },
          {
            text: '실수한 사람을 정확히 적는 거요.',
            good: false,
            reply: '그러면 다음부턴 아무도 실수를 말하지 않을 거예요.',
          },
          { text: '최대한 짧게 쓰는 거요.', good: false, reply: '짧은 것보다 다음 사람이 배울 수 있는 게 중요해요.' },
        ],
      },
      {
        from: 'devil',
        text: '쿼리가 느려. 인덱스부터 막 만들면 되지?',
        options: [
          {
            text: 'EXPLAIN 으로 어디서 느린지 먼저 보고, 자주 거르는 컬럼에만 만들겠습니다. 쓰기는 느려지니까요.',
            good: true,
            reply: '인덱스 값도 알고 있네. 좋아.',
          },
          { text: '네, 모든 컬럼에 만들겠습니다.', good: false, reply: 'INSERT 할 때마다 인덱스 수십 개 갱신하게?' },
          { text: '서버를 더 좋은 걸로 바꾸면 됩니다.', good: false, reply: '돈으로 버그를 덮겠다고?' },
        ],
      },
      {
        from: 'angel',
        text: '새로 온 인턴이 main 에 직접 push 하려다 막혔대요. 어떻게 도와줄래요?',
        options: [
          {
            text: '브랜치를 만들어 PR 로 올리는 걸 같이 해 보고, 왜 그런 규칙인지 설명해 줄게요.',
            good: true,
            reply: '좋은 선배네요. 미들은 팀을 같이 키우는 자리예요.',
          },
          { text: '위키 보라고 할게요.', good: false, reply: '위키도 좋지만, 처음엔 옆에서 같이 해 주는 게 커요.' },
          { text: '대신 push 해 줄게요.', good: false, reply: '그럼 인턴은 배울 기회가 없어져요.' },
        ],
      },
    ],
  },
]

promotions.push({
  from: 'mid',
  to: 'senior',
  requirements: [
    {
      label: '미들 업무 모두 완료',
      met: (c) => (rankTrack.mid ?? []).every((id) => c.done(id)),
    },
    { label: '긴급 장애 4건 이상 해결', met: (c) => c.incidentsResolved >= 4 },
    { label: '교과서 18장 이상 익힘', met: (c) => c.learned >= 18 },
    {
      label: '두 상사 모두 호감도 60 이상',
      met: (c) => c.affinity.angel >= 60 && c.affinity.devil >= 60,
    },
    { label: '연봉 평가 2회 이상 · 최근 B 이상', met: (c) => c.reviews >= 2 && atLeast(c.lastGrade, 'B') },
    { label: '캡스톤 대회 1회 이상 참가', met: (c) => c.capstones >= 1 },
    { label: '근무 90일 이상', met: (c) => c.day >= 90 },
  ],
  missionId: 'chatbot-oncall-runbook',
  interview: [
    {
      from: 'devil',
      text: '챗봇이 Groq 하나에만 기대고 있었어. 설계 리뷰에서 그런 코드를 보면 뭐라고 할 거야?',
      options: [
        {
          text: '외부 의존은 언젠가 죽는다고 보고, 타임아웃 · 폴백 · 알림을 처음부터 넣자고 하겠습니다.',
          good: true,
          reply: '실패를 설계에 넣는다. 그게 시니어 눈이야.',
        },
        { text: 'Groq 는 큰 회사라 잘 안 죽습니다.', good: false, reply: '지난주에 죽었잖아.' },
        { text: '죽으면 그때 고치면 됩니다.', good: false, reply: '그 "그때" 가 새벽 3시야.' },
      ],
    },
    {
      from: 'angel',
      text: '후배가 같은 실수를 세 번째 했어요. 어떻게 할래요?',
      options: [
        {
          text: '왜 반복되는지 같이 보고, 체크리스트나 자동 검사로 실수가 나기 어려운 구조를 만들게요.',
          good: true,
          reply: '사람을 탓하지 않고 구조를 고치는 것. 시니어답네요.',
        },
        { text: '세 번이면 이제 혼낼게요.', good: false, reply: '혼나면 다음엔 실수를 숨기게 돼요.' },
        { text: '그냥 제가 대신 할게요.', good: false, reply: '그럼 후배는 영영 못 배워요.' },
      ],
    },
    {
      from: 'devil',
      text: 'DB 에 저장하고 이벤트도 보내는데, 가끔 DB 엔 있고 이벤트는 없어. 왜 그럴까?',
      options: [
        {
          text: '두 곳에 따로 쓰다 중간에 실패한 겁니다. 같은 트랜잭션에 outbox 테이블로 남기고, 따로 발행하면 됩니다.',
          good: true,
          reply: '이중 쓰기 문제를 아네. 시니어 첫 숙제가 그거야.',
        },
        {
          text: '네트워크가 느려서입니다. 재시도를 많이 하면 됩니다.',
          good: false,
          reply: '재시도로는 "이미 커밋된 뒤 죽은" 경우를 못 막아.',
        },
        { text: '이벤트를 먼저 보내면 됩니다.', good: false, reply: '그럼 반대로 이벤트만 있고 DB 엔 없게 되지.' },
      ],
    },
    {
      from: 'angel',
      text: '장애 대응 중에 다들 각자 고치느라 정신이 없어요. 지휘를 맡았다면?',
      options: [
        {
          text: '역할을 나누고(원인 조사 · 복구 · 소통), 한 채널에서 상황을 공유하고, 결정은 한 사람이 내리게 할게요.',
          good: true,
          reply: '정확해요. 지휘자는 직접 고치는 사람이 아니라 흐름을 잡는 사람이에요.',
        },
        {
          text: '제가 제일 빨리 고칠 수 있으니 직접 고칠게요.',
          good: false,
          reply: '그동안 나머지는 뭘 해야 할지 몰라요.',
        },
        { text: '다 같이 열심히 하면 돼요.', good: false, reply: '같은 서버를 세 명이 동시에 재시작할 수도 있어요.' },
      ],
    },
  ],
})

promotions.push({
  from: 'senior',
  to: 'lead',
  requirements: [
    {
      label: '시니어 업무 모두 완료',
      met: (c) => (rankTrack.senior ?? []).every((id) => c.done(id)),
    },
    { label: '긴급 장애 6건 이상 해결', met: (c) => c.incidentsResolved >= 6 },
    { label: '교과서 24장 이상 익힘', met: (c) => c.learned >= 24 },
    {
      label: '두 상사 모두 호감도 70 이상',
      met: (c) => c.affinity.angel >= 70 && c.affinity.devil >= 70,
    },
    { label: '연봉 평가 3회 이상 · 최근 A 이상', met: (c) => c.reviews >= 3 && atLeast(c.lastGrade, 'A') },
    { label: '캡스톤 대회 2회 이상 참가', met: (c) => c.capstones >= 2 },
    { label: '근무 150일 이상', met: (c) => c.day >= 150 },
  ],
  missionId: 'lead-code-review',
  interview: [
    {
      from: 'devil',
      text: '팀원 둘이 Kafka 냐 DB 큐냐로 일주일째 싸우고 있어. 리드라면?',
      options: [
        {
          text: '기준(처리량 · 운영 비용 · 팀 경험)을 먼저 합의하고, 비교를 문서(ADR)로 남겨 기한 안에 제가 결정하겠습니다.',
          good: true,
          reply: '결정하는 사람이 있어야 팀이 움직여. 근거를 남기는 것까지 좋다.',
        },
        { text: '둘 다 일리가 있으니 계속 토론하게 두겠습니다.', good: false, reply: '그사이 일정은 누가 책임지지?' },
        {
          text: '제가 더 좋아하는 쪽으로 바로 정하겠습니다.',
          good: false,
          reply: '근거 없는 결정은 다음 싸움을 부른다.',
        },
      ],
    },
    {
      from: 'angel',
      text: '마감 2주 전에 기획팀이 기능을 두 개 더 넣어 달래요. 어떻게 할래요?',
      options: [
        {
          text: '지금 범위와 일정에 미치는 영향을 숫자로 보여 주고, 무엇을 빼거나 미룰지 같이 정하자고 할게요.',
          good: true,
          reply: '"안 돼요" 대신 선택지를 주는 것. 리드의 말하기예요.',
        },
        { text: '팀이 야근해서라도 다 넣을게요.', good: false, reply: '한 번은 되지만, 팀은 지치고 품질은 떨어져요.' },
        { text: '안 된다고 하고 끝낼게요.', good: false, reply: '이유 없는 거절은 신뢰를 잃어요.' },
      ],
    },
    {
      from: 'devil',
      text: '기술 부채가 산더미야. 기능 개발은 멈출 수 없고. 어떻게 갚을 거야?',
      options: [
        {
          text: '장애와 개발 속도에 가장 크게 영향을 주는 것부터 골라, 매 스프린트 일정 비율을 꾸준히 배정하겠습니다.',
          good: true,
          reply: '영향 순서로, 꾸준히. 한 번에 갈아엎자는 놈보다 백 배 낫다.',
        },
        {
          text: '한 달 동안 기능 개발을 멈추고 다 고치겠습니다.',
          good: false,
          reply: '회사가 그 한 달을 기다려 줄까?',
        },
        { text: '나중에 여유 생기면 하겠습니다.', good: false, reply: '그 여유는 영영 안 와.' },
      ],
    },
    {
      from: 'angel',
      text: '팀원 한 명이 요즘 계속 실수하고 말수도 줄었어요. 리드로서 어떻게 할래요?',
      options: [
        {
          text: '따로 1:1 로 이야기를 들어 보고, 일이 몰렸는지 막힌 게 있는지 같이 보고 조정할게요.',
          good: true,
          reply: '사람을 먼저 봐 줘서 고마워요. 그게 리드예요.',
        },
        { text: '실수가 반복되니 평가에 반영할게요.', good: false, reply: '원인을 모르면 같은 일이 또 생겨요.' },
        {
          text: '개인 사정이니 모른 척할게요.',
          good: false,
          reply: '팀원은 리드가 알아봐 주길 기다리고 있을지도 몰라요.',
        },
      ],
    },
  ],
})

export const promotionFrom = Object.fromEntries(promotions.map((p) => [p.from, p])) as Partial<
  Record<RankId, PromotionDef>
>
