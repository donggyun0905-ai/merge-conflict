import type { BossId } from './messages'
import type { RankId } from './ranks'

/** What eligibility rules can look at. */
export interface PromotionContext {
  day: number
  done: (missionId: string) => boolean
  /** Sum of best practice stars in the archive. */
  stars: number
  affinity: Record<BossId, number>
  /** Grade of the most recent salary review, if there was one. */
  lastGrade: string | null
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
]

export const promotionFrom = Object.fromEntries(promotions.map((p) => [p.from, p])) as Partial<
  Record<RankId, PromotionDef>
>
