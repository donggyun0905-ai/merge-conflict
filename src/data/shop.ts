import { deskItems } from './deskItems'
import { accessories, lookShopId, outfits } from './looks'
import { pcStickers, wallpapers } from './pcItems'
import type { IconName } from './icons'
import type { HouseId } from './homes'
import type { RankId } from './ranks'
import type { StackId } from './stacks'

/**
 * 다티몰, the company welfare mall: where the pay goes. Gear makes the workday lighter, courses
 * and certificates grow the player, holidays and team dinners restore them, the home gets nicer,
 * and the start-up fund is saved toward the founder ending (stage 6).
 */
export type ShopCategory = 'gear' | 'course' | 'vacation' | 'dinner' | 'home' | 'desk' | 'pc' | 'look' | 'startup'

export const categoryNames: Record<ShopCategory, string> = {
  gear: '장비',
  course: '강의 · 자격증',
  vacation: '휴가',
  dinner: '팀 회식',
  home: '집 꾸미기',
  desk: '책상',
  pc: 'PC 꾸미기',
  look: '옷 · 소품',
  startup: '창업 자금',
}

export type DecorId = 'plant' | 'poster' | 'rug' | 'armchair' | 'tv' | 'speaker'

export interface ShopEffect {
  /** Share of the PC's wear on condition taken away (0.25 = a quarter less). */
  fatigueCut?: number
  /** Two windows side by side on the PC (taskbar button). */
  sideBySide?: true
  /** Mastery points for the item's stack. */
  mastery?: number
  /** Points added to every quarter's performance review. */
  review?: number
  condition?: number
  /** Condition set to at least this. */
  conditionTo?: number
  angel?: number
  devil?: number
  /** Drawn in the room at home; each one also helps the night's sleep. */
  decor?: DecorId
  /** Saved toward the founder ending. */
  startup?: true
}

export interface ShopItem {
  id: string
  category: ShopCategory
  name: string
  desc: string
  icon: IconName
  price: number
  /** On sale from this rank. */
  from?: RankId
  /** On sale once the player lives in this home or a bigger one (이사, 8-7). */
  house?: HouseId
  /** A course for this stack (on sale once the stack is open). */
  stack?: StackId
  /** Can be bought again after this many days (otherwise once). */
  cooldownDays?: number
  effect: ShopEffect
}

const course = (stack: StackId, name: string, price: number): ShopItem => ({
  id: `course-${stack}`,
  category: 'course',
  name,
  desc: '주말 이틀 집중 과정. 그 스택 숙련도 +6.',
  icon: 'books',
  price,
  stack,
  effect: { mastery: 6 },
})

export const shopItems: ShopItem[] = [
  {
    id: 'keyboard',
    category: 'gear',
    name: '기계식 키보드',
    desc: '손목이 편해요. 컴퓨터 앞에서 컨디션이 10% 덜 닳아요.',
    icon: 'keyboard',
    price: 300_000,
    effect: { fatigueCut: 0.1 },
  },
  {
    id: 'dual-monitor',
    category: 'gear',
    name: '듀얼 모니터',
    desc: '작업 표시줄에 "나란히" 버튼이 생겨요. 맨 앞 창 두 개를 반씩 나눠 띄워요.',
    icon: 'laptop',
    price: 900_000,
    effect: { sideBySide: true },
  },
  {
    id: 'chair',
    category: 'gear',
    name: '인체공학 의자',
    desc: '허리가 살아나요. 컴퓨터 앞에서 컨디션이 25% 덜 닳아요.',
    icon: 'chair',
    price: 1_500_000,
    effect: { fatigueCut: 0.25 },
  },

  course('linux', '리눅스 서버 실전', 400_000),
  course('git', 'Git 협업 워크숍', 400_000),
  course('sql', 'SQL 심화: 실행 계획과 인덱스', 600_000),
  course('python', '데이터 처리 파이썬', 600_000),
  course('redis', 'Redis 설계 패턴', 800_000),
  course('mongo', 'MongoDB 모델링', 800_000),
  course('kafka', 'Kafka 운영 실전', 900_000),
  course('duck', '분석 SQL 과 데이터 레이크', 900_000),
  {
    id: 'cert-engineer',
    category: 'course',
    name: '정보처리기사',
    desc: '분기 평가 성과 점수 +4 (매 분기).',
    icon: 'medal',
    price: 1_200_000,
    from: 'junior',
    effect: { review: 4 },
  },
  {
    id: 'cert-data',
    category: 'course',
    name: '데이터 엔지니어 자격증',
    desc: '분기 평가 성과 점수 +4 (매 분기).',
    icon: 'medal',
    price: 2_500_000,
    from: 'mid',
    effect: { review: 4 },
  },
  {
    id: 'cert-cloud',
    category: 'course',
    name: '클라우드 아키텍트 자격증',
    desc: '분기 평가 성과 점수 +4 (매 분기).',
    icon: 'medal',
    price: 4_000_000,
    from: 'senior',
    effect: { review: 4 },
  },

  {
    id: 'hotel',
    category: 'vacation',
    name: '호캉스 1박',
    desc: '컨디션 +35. 일주일에 한 번.',
    icon: 'bed',
    price: 350_000,
    cooldownDays: 5,
    effect: { condition: 35 },
  },
  {
    id: 'trip',
    category: 'vacation',
    name: '제주 여행 (연차 이틀)',
    desc: '컨디션이 가득 차요. 한 달에 한 번.',
    icon: 'home',
    price: 1_500_000,
    cooldownDays: 20,
    effect: { conditionTo: 100 },
  },

  {
    id: 'dinner-team',
    category: 'dinner',
    name: '팀 회식 (내가 쏜다)',
    desc: '한결 팀장 호감도 +3, 컨디션 +10. 2주에 한 번.',
    icon: 'bowl',
    price: 600_000,
    cooldownDays: 10,
    effect: { angel: 3, condition: 10 },
  },
  {
    id: 'dinner-all',
    category: 'dinner',
    name: '개발본부 전체 회식',
    desc: '두 상사 호감도 +3, 컨디션 +10. 한 달에 한 번.',
    icon: 'party',
    price: 2_000_000,
    from: 'senior',
    cooldownDays: 20,
    effect: { angel: 3, devil: 3, condition: 10 },
  },

  {
    id: 'decor-plant',
    category: 'home',
    name: '몬스테라 화분',
    desc: '방에 초록이 생겨요. 밤잠 회복 +2.',
    icon: 'sparkle',
    price: 120_000,
    effect: { decor: 'plant' },
  },
  {
    id: 'decor-poster',
    category: 'home',
    name: '포스터 액자',
    desc: '벽에 좋아하는 포스터를. 밤잠 회복 +2.',
    icon: 'image',
    price: 200_000,
    effect: { decor: 'poster' },
  },
  {
    id: 'decor-rug',
    category: 'home',
    name: '러그',
    desc: '바닥이 포근해요. 밤잠 회복 +2.',
    icon: 'home',
    price: 450_000,
    effect: { decor: 'rug' },
  },
  {
    id: 'decor-armchair',
    category: 'home',
    name: '안락의자',
    desc: '퇴근 후 앉을 자리. 밤잠 회복 +2.',
    icon: 'chair',
    price: 1_800_000,
    effect: { decor: 'armchair' },
  },
  {
    id: 'decor-tv',
    category: 'home',
    name: '벽걸이 TV',
    desc: '투룸부터 걸 벽이 생겨요. 밤잠 회복 +2.',
    icon: 'image',
    price: 1_500_000,
    house: 'tworoom',
    effect: { decor: 'tv' },
  },
  {
    id: 'decor-speaker',
    category: 'home',
    name: '북셸프 스피커',
    desc: '투룸부터 소리를 키워도 괜찮아요. 밤잠 회복 +2.',
    icon: 'megaphone',
    price: 600_000,
    house: 'tworoom',
    effect: { decor: 'speaker' },
  },

  {
    id: 'startup-company',
    category: 'startup',
    name: '법인 설립 자금',
    desc: '내 회사를 세울 돈. 언젠가 창업할 때 써요.',
    icon: 'wallet',
    price: 10_000_000,
    from: 'senior',
    effect: { startup: true },
  },
  {
    id: 'startup-servers',
    category: 'startup',
    name: '첫 해 서버비',
    desc: '서비스를 1년 동안 띄워 둘 돈.',
    icon: 'cloud',
    price: 12_000_000,
    from: 'senior',
    effect: { startup: true },
  },
  {
    id: 'startup-team',
    category: 'startup',
    name: '초기 팀 인건비 (6개월)',
    desc: '함께할 첫 동료 두 명의 반년 치 월급.',
    icon: 'people',
    price: 30_000_000,
    from: 'lead',
    effect: { startup: true },
  },
  // 책상 꾸미기 (8-5): bought here, placed on the desk in the office (game/desk.ts).
  ...deskItems.flatMap((d): ShopItem[] =>
    d.price === null
      ? []
      : [{ id: d.id, category: 'desk', name: d.name, desc: d.desc, icon: d.icon, price: d.price, effect: {} }],
  ),
  // PC 꾸미기 (8-6): wallpapers and desktop stickers (game/pc.ts).
  ...wallpapers.flatMap((w): ShopItem[] =>
    w.price
      ? [
          {
            id: w.id,
            category: 'pc',
            name: `바탕화면 · ${w.name}`,
            desc: 'PC 바탕화면 그림. 바탕화면을 우클릭해서 바꿔요.',
            icon: 'image',
            price: w.price,
            effect: {},
          },
        ]
      : [],
  ),
  ...pcStickers.map((x): ShopItem => ({
    id: x.id,
    category: 'pc',
    name: `스티커 · ${x.name}`,
    desc: '바탕화면에 붙이는 스티커. 바탕화면 우클릭 → 스티커 붙이기.',
    icon: x.icon ?? 'pin',
    price: x.price,
    effect: {},
  })),
  // 옷 · 소품 (8-6): opened in the mirror at home once bought (data/looks.ts).
  ...[...outfits, ...accessories].flatMap((x): ShopItem[] =>
    x.price
      ? [
          {
            id: lookShopId(x.id),
            category: 'look',
            name: x.name,
            desc: '집에 있는 거울 앞에서 입을 수 있어요.',
            icon: 'user',
            price: x.price,
            effect: {},
          },
        ]
      : [],
  ),
]

export const shopItemById: Record<string, ShopItem> = Object.fromEntries(shopItems.map((i) => [i.id, i]))
