import { balance } from '../config/balance'
import type { RankId } from './ranks'

/**
 * 이사 (STAGE8_PLAN.md 8-7): where the player lives. A bigger home costs a deposit (보증금), which
 * comes back when the player moves to a smaller one, puts it into the startup (창업자 루트), or
 * (8-10) hands it down. Each home keeps what the smaller ones give.
 *
 * | 집          | 보증금  | 월세 (주급날) | 출근 | 더해지는 것                                            |
 * | ----------- | ------- | ------------- | ---- | ------------------------------------------------------ |
 * | 원룸 (처음) | 0       | 0             | 60분 | 지금 그대로                                            |
 * | 오피스텔    | 1,000만 | 주급의 8%     | 40분 | 건물 헬스장 (집 활동 하나 더), 아침 컨디션 +3          |
 * | 투룸 전세   | 3,000만 | 0             | 35분 | 집 꾸미기 둘 더 (다티몰), 작업방 (사이드 프로젝트 +1) |
 * | 아파트 전세 | 7,000만 | 0             | 25분 | 손님 초대 (인연 80 이상 동료, 집들이 장면)             |
 */

export type HouseId = 'studio' | 'officetel' | 'tworoom' | 'apartment'

export interface Home {
  id: HouseId
  name: string
  /** One line for the list. */
  desc: string
  /** Won, paid when moving in and given back when moving out. */
  deposit: number
  /** Share of a week's pay taken on payday (오피스텔 월세). */
  rent: number
  /** In-game minutes from the office (the evening starts this much after leaving). */
  commute: number
  /** Moving in is open from this rank. */
  from: RankId
  /** What living here adds (each home keeps the ones before it). */
  perks: string[]
}

export const homes: Home[] = [
  {
    id: 'studio',
    name: '원룸',
    desc: '회사에서 한 시간. 침대와 책상, 창문 하나.',
    deposit: 0,
    rent: 0,
    commute: balance.commuteMinutes,
    from: 'intern',
    perks: [],
  },
  {
    id: 'officetel',
    name: '오피스텔',
    desc: '역 앞 오피스텔. 지하에 작은 헬스장이 있어요.',
    deposit: 10_000_000,
    rent: 0.08,
    commute: 40,
    from: 'junior',
    perks: ['건물 헬스장 (집 활동 하나 더)', '아침 컨디션 +3'],
  },
  {
    id: 'tworoom',
    name: '투룸 전세',
    desc: '방이 둘. 하나는 작업방으로 써요.',
    deposit: 30_000_000,
    rent: 0,
    commute: 35,
    from: 'mid',
    perks: ['작업방: 사이드 프로젝트 포트폴리오 +1 더', '다티몰 집 꾸미기 둘 더 (벽걸이 TV · 스피커)'],
  },
  {
    id: 'apartment',
    name: '아파트 전세',
    desc: '강이 보이는 거실. 사람을 불러도 넉넉해요.',
    deposit: 70_000_000,
    rent: 0,
    commute: 25,
    from: 'lead',
    perks: ['손님 초대 (인연 80 이상 동료와 집들이)'],
  },
]

export const homeById = Object.fromEntries(homes.map((h) => [h.id, h])) as Record<HouseId, Home>

/** Where a home stands among them (studio 0 … apartment 3). */
export const homeIndex = (id: HouseId) => homes.findIndex((h) => h.id === id)

/** Days between two moves. */
export const MOVE_GAP_DAYS = 5
/** In-game minutes moving takes on the evening it happens. */
export const MOVE_MINUTES = 120
/** Condition added to the night's sleep from the officetel on. */
export const HOUSE_MORNING_BONUS = 3
/** Extra portfolio a side project gives in the work room (투룸 on). */
export const WORKROOM_BONUS = 1
/** Days between two guest invitations, and the bond a guest needs. */
export const INVITE_GAP_DAYS = 7
export const INVITE_BOND = 80
