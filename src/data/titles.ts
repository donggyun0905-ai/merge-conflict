import { bondPeople, bondStories } from './cutscenes/bond'

/**
 * 업적 상 (STAGE8_PLAN.md 8-8): titles (칭호) and mall coupons.
 *
 * A title comes from an achievement (owned while the achievement is), from 인연 100 (8-1, kept by
 * name in `store.titles`) or from something that happened (`event`, also kept in `store.titles`).
 * The player wears one: it shows under their name on the login screen and the career card.
 */

export type TitleFrom = 'achievement' | 'bond' | 'event'

export interface Title {
  id: string
  name: string
  from: TitleFrom
  /** The achievement id, the colleague, or the event. */
  source: string
  /** How it is earned (shown in the picker). */
  how: string
}

const ach = (source: string, name: string, how: string): Title => ({
  id: `t-${source}`,
  name,
  from: 'achievement',
  source,
  how,
})

/** Titles for 39 of the 47 achievements (not the first steps, the promotions or the money). */
export const achievementTitles: Title[] = [
  ach('missions-10', '일 맡길 만한', '업무 10개'),
  ach('missions-25', '믿고 맡기는', '업무 25개'),
  ach('missions-all', '다 해 본 사람', '모든 업무'),
  ach('three-stars-10', '연습벌레', '별 3개 업무 10개'),
  ach('remote-work', '노트북은 집까지', '집에서 업무 끝내기'),
  ach('push-20', 'push 장인', 'push 20번'),
  ach('first-conflict', 'Merge Conflict', '머지 충돌을 처음 만나기'),
  ach('conflicts-5', '충돌 해결사', '머지 충돌 5번'),
  ach('incident-1', '첫 출동', '장애 해결'),
  ach('incident-5', '불 끄는 사람', '장애 5건 해결'),
  ach('incident-failed', '다음엔 내가 막는다', '숨은 업적'),
  ach('praised', '빠른 손', '장애를 빨리 끝내고 칭찬받기'),
  ach('clean-senior', '실장실 무사통과', '꾸중 0번으로 시니어'),
  ach('review-s', 'S 등급', '분기 평가 S'),
  ach('contest-1', '사내 대회 챔피언', '코딩 대회 1등'),
  ach('capstone-prize', '캡스톤 수상자', '캡스톤 상금'),
  ach('ending', '끝까지 간 사람', '엔딩'),
  ach('angel-90', '팀장의 오른팔', '한결 팀장 호감도 90'),
  ach('devil-80', '실장이 웃은 날', '마도진 실장 호감도 80'),
  ach('devil-0', '눈 밖에 난', '숨은 업적'),
  ach('textbook-10', '위키 열독자', '사내 위키 10장'),
  ach('textbook-all', '걸어 다니는 위키', '사내 위키 모든 장'),
  ach('weekends-10', '주말을 아는 사람', '주말 10번'),
  ach('events-3', '행사 단골', '회사 행사 3번'),
  ach('events-all', '행사 개근', '회사 행사 모두'),
  ach('no-overtime', '칼퇴의 정석', '20일 연속 제시간 퇴근'),
  ach('coffee-3', '카페인 수혈', '하루 커피 세 잔'),
  ach('desk-bloom', '식물 집사', '책상 화분 꽃 피우기'),
  ach('oops-db', 'DROP 해 본 사람', '숨은 업적'),
  ach('oops-secret', '키를 흘린 자', '숨은 업적'),
  ach('oops-main', 'main 은 소중해', 'main 에 직접 push 하려다 막히기'),
  ach('oops-letter', '시말서 작가', '숨은 업적'),
  ach('oops-regular', '실장실 단골', '숨은 업적'),
  ach('oops-insider', '타이밍이 수상한', '숨은 업적'),
  ach('floor-hello', '층의 마당발', '개발 층 8명 모두에게 말 걸기'),
  ach('floor-meetings', '회의실 붙박이', '주간회의 10번'),
  ach('black-floor-late', '야근의 증인', '자회사 층을 밤 9시 넘어 보기'),
  ach('three-stars', '별 하나 더', '기록실 연습 별 3개'),
  ach('first-weekend', '불금 다음 날', '첫 주말'),
]

/** The 인연 100 titles (8-1). */
export const bondTitles: Title[] = bondPeople.map((p) => ({
  id: `t-bond-${p}`,
  name: bondStories[p].title,
  from: 'bond',
  source: p,
  how: '인연 100',
}))

/** Titles for things that happened. */
export const eventTitles: Title[] = [
  { id: 't-house-apartment', name: '강이 보이는 집', from: 'event', source: 'house-apartment', how: '아파트로 이사' },
  { id: 't-heir-2', name: '2대째 개발자', from: 'event', source: 'heir-2', how: '2세로 다시 시작' },
  { id: 't-heir-3', name: '3대째 개발자', from: 'event', source: 'heir-3', how: '3세로 다시 시작' },
  { id: 't-heir-4', name: '개발자 집안', from: 'event', source: 'heir-4', how: '4세부터' },
]

export const titles: Title[] = [...achievementTitles, ...bondTitles, ...eventTitles]
export const titleById: Record<string, Title> = Object.fromEntries(titles.map((t) => [t.id, t]))

/**
 * Mall coupons: one for each of these numbers of achievements, `pct` off one purchase. Not for
 * the startup fund (and never for the deposit, stocks or 2세, which are not sold at the mall).
 */
export const COUPONS: { at: number; pct: number }[] = [
  { at: 10, pct: 5 },
  { at: 20, pct: 10 },
  { at: 30, pct: 15 },
  { at: 42, pct: 20 },
]

/** 다티몰 categories a coupon can't be used on. */
export const NO_COUPON_CATEGORIES = ['startup'] as const

/** Desk things given by achievements (data/deskItems.ts, `from: 'achievement'`). */
export const achievementDesk: Record<string, string> = {
  'incident-5': 'ach-extinguisher',
  'contest-1': 'ach-trophy',
  'review-s': 'ach-certificate',
}
