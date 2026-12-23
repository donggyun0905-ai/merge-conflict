import type { SceneDef } from '../game/scene'
import type { StatId } from './home'

/**
 * The calendar: working days fall on Monday to Friday from the first day at Dativus, so every
 * fifth working day is followed by a weekend. `Day N` still counts working days only (promotions,
 * reviews and the campaign keep their numbers); the date is what the day looks like.
 */

/** The first working day: Monday 2 March 2026. */
export const FIRST_DAY = Date.UTC(2026, 2, 2)
const DAY_MS = 86_400_000
export const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'] as const

export type Season = 'spring' | 'summer' | 'autumn' | 'winter'
export const seasonNames: Record<Season, string> = { spring: '봄', summer: '여름', autumn: '가을', winter: '겨울' }

export interface GameDate {
  year: number
  month: number
  date: number
  /** 0 = Monday … 6 = Sunday */
  weekday: number
}

function fromUtc(ms: number): GameDate {
  const d = new Date(ms)
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth() + 1,
    date: d.getUTCDate(),
    weekday: (d.getUTCDay() + 6) % 7,
  }
}

/** The date of working day `day` (Day 1 = Monday 2 March 2026, Day 0 = Friday 27 February). */
export function dateOfDay(day: number): GameDate {
  // 0일차 오리엔테이션: the Friday before the first Monday.
  if (day < 1) return fromUtc(FIRST_DAY - 3 * DAY_MS)
  const n = day - 1
  return fromUtc(FIRST_DAY + (Math.floor(n / 5) * 7 + (n % 5)) * DAY_MS)
}

/** The working day of a YYYY-MM-DD date (the inverse of dateOfDay); null for a weekend or before Day 1. */
export function dayOfDate(iso: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!m) return null
  const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const d = Math.round((ms - FIRST_DAY) / DAY_MS)
  if (d < 0 || d % 7 >= 5) return null
  return Math.floor(d / 7) * 5 + (d % 7) + 1
}

/** YYYY-MM-DD of a game date. */
export const isoOf = (d: GameDate) => `${d.year}-${String(d.month).padStart(2, '0')}-${String(d.date).padStart(2, '0')}`

/** The Saturday and Sunday before working day `day` (a Monday). */
export function weekendBefore(day: number): [GameDate, GameDate] {
  const monday = dateOfDay(day)
  const ms = Date.UTC(monday.year, monday.month - 1, monday.date)
  return [fromUtc(ms - 2 * DAY_MS), fromUtc(ms - DAY_MS)]
}

export const isMonday = (day: number) => day > 1 && (day - 1) % 5 === 0

export function seasonOf(d: GameDate): Season {
  if (d.month >= 3 && d.month <= 5) return 'spring'
  if (d.month >= 6 && d.month <= 8) return 'summer'
  if (d.month >= 9 && d.month <= 11) return 'autumn'
  return 'winter'
}

/** `3월 2일 (월)` */
export const dateLabel = (d: GameDate) => `${d.month}월 ${d.date}일 (${WEEKDAYS[d.weekday]})`

/** Compare two dates (negative: `a` first). */
export const compareDates = (a: GameDate, b: Pick<GameDate, 'year' | 'month' | 'date'>) =>
  a.year - b.year || a.month - b.month || a.date - b.date

// ── Weekends ──

export interface WeekendActivity {
  id: string
  label: string
  desc: string
  condition?: number
  stats?: Partial<Record<StatId, number>>
  cost?: number
}

/** One a day, Saturday and Sunday. */
export const weekendActivities: WeekendActivity[] = [
  { id: 'rest', label: '푹 쉬기', desc: '늦잠 자고 산책', condition: 25 },
  { id: 'study', label: '카페에서 공부', desc: '위키에서 못 본 장 읽기', stats: { study: 2 }, cost: 6_500 },
  { id: 'side', label: '사이드 프로젝트', desc: '포트폴리오에 한 줄 더', stats: { portfolio: 2 }, condition: -5 },
  { id: 'meetup', label: '동료와 약속', desc: '저녁 먹으며 회사 이야기', condition: 15, cost: 30_000 },
]
export const weekendActivityById = Object.fromEntries(weekendActivities.map((a) => [a.id, a])) as Record<
  string,
  WeekendActivity
>

// ── Company events ──

export interface CompanyEvent {
  id: string
  name: string
  /** On this working day, or on the first working day from this date on. */
  when: { day: number } | { year: number; month: number; date: number }
  scene: SceneDef
  effect: { condition?: number; cash?: number; angel?: number; devil?: number }
}

const party = (id: string, title: string, lines: SceneDef['steps']): SceneDef => ({
  id: `event-${id}`,
  title,
  steps: [{ place: 'desk' }, { enter: 'player', at: 'center', from: 'left', mood: 'smile' }, ...lines],
})

export const companyEvents: CompanyEvent[] = [
  {
    id: 'welcome',
    name: '입사 환영 회식',
    when: { day: 3 },
    effect: { condition: 10, angel: 2 },
    scene: party('welcome', '입사 환영 회식', [
      { enter: 'angel', at: 'left', mood: 'smile' },
      { enter: 'park', at: 'right', mood: 'smile' },
      { gesture: 'angel', is: 'wave' },
      { say: 'angel', text: '오늘 저녁은 환영 회식이에요! 첫 주부터 고생 많아요.' },
      { gesture: 'angel', is: 'none' },
      { say: 'park', text: '그 집 삼겹살 진짜 맛있어요 ㅋㅋ 내일 출근은… 다들 알아서' },
      {
        choose: [
          {
            id: 'cheers',
            label: '잘 부탁드립니다!',
            then: [{ say: 'player', text: '잘 부탁드립니다! 빨리 배워서 도움이 될게요.' }],
          },
          {
            id: 'question',
            label: '첫 주에 뭘 제일 먼저 익히면 좋을까요?',
            then: [
              { say: 'player', text: '첫 주에 뭘 제일 먼저 익히면 좋을까요?' },
              { say: 'park', text: 'git status 요 ㅋㅋ 모르겠으면 일단 git status. 저 아직도 그래요' },
            ],
          },
        ],
      },
    ]),
  },
  {
    id: 'founding',
    name: '창립기념일',
    when: { year: 2026, month: 4, date: 15 },
    effect: { cash: 100_000, condition: 5 },
    scene: party('founding', '창립기념일', [
      { enter: 'eunbi', at: 'left', mood: 'smile' },
      {
        say: 'eunbi',
        text: '오늘은 다티부스 창립기념일이에요! 기념품이랑 상품권 10만 원 나눠 드려요 (포털에도 공지했어요).',
      },
      { mood: 'player', is: 'surprised' },
      { say: 'player', text: '감사합니다! 회사 이름이 박힌 텀블러네요.' },
      { exit: 'eunbi', to: 'left' },
    ]),
  },
  {
    id: 'workshop',
    name: '봄 워크숍',
    when: { year: 2026, month: 5, date: 22 },
    effect: { condition: 15, devil: 1, angel: 1 },
    scene: party('workshop', '봄 워크숍', [
      { enter: 'devil', at: 'right', mood: 'neutral' },
      { enter: 'angel', at: 'left', mood: 'smile' },
      { say: 'devil', text: '워크숍이라고 노는 날 아니에요. 오전엔 장애 회고, 오후엔 체육대회.' },
      { say: 'angel', text: '회고에서 지난 장애 이야기 꼭 해 줘요. 다 같이 배우는 자리예요.' },
      {
        choose: [
          {
            id: 'retro',
            label: '제가 겪은 장애를 정리해 올게요.',
            then: [
              { say: 'player', text: '제가 겪은 장애를 원인 · 조치 · 재발 방지로 정리해 올게요.' },
              { say: 'devil', text: '…그래요. 그런 건 좋아요.', mood: 'smile' },
            ],
          },
          {
            id: 'sports',
            label: '체육대회는 몇 시부터예요?',
            then: [
              { say: 'player', text: '체육대회는 몇 시부터예요?' },
              { say: 'devil', text: '회고 먼저.', mood: 'angry' },
            ],
          },
        ],
      },
    ]),
  },
  {
    id: 'summer',
    name: '여름 휴가 전 치맥',
    when: { year: 2026, month: 7, date: 17 },
    effect: { condition: 12 },
    scene: party('summer', '여름 휴가 전 치맥', [
      { enter: 'yuna', at: 'left', mood: 'smile' },
      { enter: 'taesik', at: 'right', mood: 'smile' },
      { say: 'yuna', text: '휴가 전에 치맥 한잔해요. 장애 당번은 미리 정하고요. 표 만들어 왔어요.' },
      { say: 'taesik', text: '서버는 제가. 다음 달엔 바꿔요.' },
    ]),
  },
  {
    id: 'chuseok',
    name: '추석 선물',
    when: { year: 2026, month: 9, date: 22 },
    effect: { cash: 200_000 },
    scene: party('chuseok', '추석 선물', [
      { enter: 'eunbi', at: 'left', mood: 'smile' },
      { say: 'eunbi', text: '추석 선물 세트랑 명절 상여 20만 원이에요 (선물은 자리에 두고 갈게요). 연휴 잘 보내세요!' },
      { say: 'player', text: '감사합니다! 연휴 동안 장애 없기를…' },
      { exit: 'eunbi', to: 'left' },
    ]),
  },
  {
    id: 'yearend',
    name: '송년회',
    when: { year: 2026, month: 12, date: 23 },
    effect: { condition: 10, angel: 2, devil: 2 },
    scene: party('yearend', '송년회', [
      { enter: 'devil', at: 'right', mood: 'neutral' },
      { enter: 'angel', at: 'left', mood: 'smile' },
      { say: 'angel', text: '올 한 해 정말 고생 많았어요. 처음 왔을 때가 엊그제 같은데!' },
      { say: 'devil', text: '내년엔 사고 좀 줄이고. …그래도 많이 늘었어요.', mood: 'smile' },
    ]),
  },
  {
    id: 'seollal',
    name: '설 선물',
    when: { year: 2027, month: 2, date: 4 },
    effect: { cash: 200_000 },
    scene: party('seollal', '설 선물', [
      { enter: 'eunbi', at: 'left', mood: 'smile' },
      { say: 'eunbi', text: '설 선물이에요 (한 분에 하나씩이요!). 새해 복 많이 받으세요!' },
      { exit: 'eunbi', to: 'left' },
    ]),
  },
]
export const companyEventById = Object.fromEntries(companyEvents.map((e) => [e.id, e])) as Record<string, CompanyEvent>
