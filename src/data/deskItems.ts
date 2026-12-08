import type { IconName } from './icons'

/**
 * 책상 꾸미기 (STAGE8_PLAN.md 8-5): things for the player's desk in the office. Some are sold at
 * 다티몰 (category `desk`), the 인연 100 gifts are not (`price: null`). Each thing has a place on
 * the desk (a slot, one thing per slot), a small drawing, and something it does when clicked.
 *
 * Drawings are plain SVG shapes around the slot's anchor: (0, 0) is the middle of the thing's
 * bottom edge, y grows downward as in SVG, so a thing 40 tall goes from y = -40 to 0.
 * They stay inside the slot's box (`slotBox`), which a test checks.
 */

/** Where a thing goes. `left` · `right` are both on the desk top (things move between them). */
export type DeskSlot = 'left' | 'right' | 'monitor' | 'wall' | 'shelf' | 'sticker'
/** The desk top's color is not a slot: one color at a time. */
export type DeskPlace = DeskSlot | 'color'

/** What clicking it does (game/desk.ts `useDeskItem`). `look` only says a line. */
export type DeskAct = 'lamp' | 'plant' | 'figure' | 'clock' | 'duck' | 'board' | 'fan' | 'look'

export interface DeskShape {
  t: 'rect' | 'circle' | 'ellipse' | 'path' | 'line' | 'polygon' | 'text' | 'g'
  a?: Record<string, string | number>
  /** For text: the words, or `@note1` / `@note2` for the newest 개발 노트 title (whiteboard). */
  text?: string
  /** Drawn only while the thing is on (lamp, fan), off, or after the plant bloomed. */
  when?: 'on' | 'off' | 'bloom'
  /** A group's children. */
  kids?: DeskShape[]
  /** A group that turns around this point while on (the fan's blades). */
  spin?: [number, number]
  /** Blinks (server LEDs), starting after this many seconds. */
  blink?: number
}

export interface DeskItem {
  id: string
  name: string
  /** One line for the shop. */
  desc: string
  /** Won at 다티몰, or null: a gift (인연 100) or a reward that cannot be bought. */
  price: number | null
  slot: DeskPlace
  from?: 'bond' | 'achievement'
  act?: DeskAct
  icon: IconName
  /** What the player thinks when clicking it (in turn). */
  lines: string[]
  /** The desk top color (`slot: 'color'`). */
  color?: string
  shapes: DeskShape[]
}

/** Where each slot sits in the office drawing (OfficeScene.vue, viewBox 1200 × 720). */
export const slotAnchor: Record<Exclude<DeskSlot, 'sticker'>, { x: number; y: number }> = {
  left: { x: 468, y: 468 }, // on the desk, between the lamp and the monitor
  right: { x: 846, y: 468 }, // on the desk, between the mug and the plant
  monitor: { x: 560, y: 262 }, // on top of the monitor
  wall: { x: 1000, y: 412 }, // on the wall under the shelf, right of the monitor
  shelf: { x: 1033, y: 300 }, // on the shelf, where the small plant was
}

/** The space a drawing may use around its anchor: [left, top, right, bottom]. */
export const slotBox: Record<Exclude<DeskSlot, 'sticker'>, [number, number, number, number]> = {
  left: [-24, -70, 24, 0],
  right: [-24, -70, 24, 0],
  monitor: [-24, -46, 24, 0],
  wall: [-52, -88, 52, 0],
  shelf: [-24, -60, 24, 0],
}

/** Stickers go on the front of the drawer under the desk. */
export const stickerArea = { x: 840, y: 492, w: 120, h: 136 }
export const STICKER_MAX = 12

/** The desk top, the legs: drawn over in the chosen color. */
export const deskTop = [
  { x: 290, y: 468, width: 700, height: 18, rx: 4 },
  { x: 312, y: 486, width: 12, height: 196 },
  { x: 956, y: 636, width: 12, height: 46 },
]

const INK = '#121417'
const SKY = '#8fcdf0'
const BLUE = '#2f8fd0'
const GREY = '#8e979f'
const LEAF = '#5fae7e'
const LEAF_DARK = '#4c9a6c'
const PAPER = '#ffffff'

const ink = (w = 2) => ({ stroke: INK, 'stroke-width': w })
const label = (x: number, y: number, size: number, extra: Record<string, string | number> = {}) => ({
  x,
  y,
  'font-size': size,
  'font-weight': 800,
  'text-anchor': 'middle',
  fill: INK,
  ...extra,
})
const mono = (x: number, y: number) => ({ x, y, 'font-size': 7.5, 'font-family': 'monospace', fill: INK })

/** A small flower (the pot's bloom), petals around (cx, cy). */
function flower(cx: number, cy: number): DeskShape[] {
  const petals = [0, 72, 144, 216, 288].map((deg): DeskShape => ({
    t: 'circle',
    a: {
      cx: +(cx + 5.5 * Math.sin((deg * Math.PI) / 180)).toFixed(1),
      cy: +(cy - 5.5 * Math.cos((deg * Math.PI) / 180)).toFixed(1),
      r: 4.5,
      fill: PAPER,
      stroke: SKY,
      'stroke-width': 1.5,
    },
    when: 'bloom',
  }))
  return [...petals, { t: 'circle', a: { cx, cy, r: 3, fill: SKY }, when: 'bloom' }]
}

// ── Sold at 다티몰 ──

const shopThings: DeskItem[] = [
  ...(
    [
      ['white', '흰색', PAPER, '깔끔해요. 먼지가 잘 보이는 게 흠.'],
      ['grey', '회색', GREY, '차분해요. 커피 자국이 덜 보여요.'],
      ['sky', '하늘색', SKY, '책상이 환해져요. 사무실에서 제일 눈에 띄어요.'],
    ] as const
  ).map(([id, name, color, desc]): DeskItem => ({
    id: `desk-${id}`,
    name: `책상 상판 (${name})`,
    desc: `${desc} 책상 꾸미기에서 색을 바꿔요.`,
    price: 500_000,
    slot: 'color',
    icon: 'layers',
    color,
    lines: [],
    shapes: [],
  })),
  {
    id: 'desk-mood-lamp',
    name: '무드등',
    desc: '하늘색 불빛. 켜 두면 야근할 때 컨디션이 조금 덜 닳아요.',
    price: 180_000,
    slot: 'left',
    act: 'lamp',
    icon: 'bulb',
    lines: [],
    shapes: [
      { t: 'ellipse', a: { cx: 0, cy: -26, rx: 24, ry: 26, fill: SKY, opacity: 0.35 }, when: 'on' },
      { t: 'rect', a: { x: -12, y: -6, width: 24, height: 6, rx: 2, fill: INK } },
      { t: 'rect', a: { x: -2, y: -20, width: 4, height: 14, fill: INK } },
      { t: 'path', a: { d: 'M-20 -20 Q-20 -46 0 -46 Q20 -46 20 -20 Z', fill: '#e9f7ff', ...ink(2.5) }, when: 'on' },
      { t: 'path', a: { d: 'M-20 -20 Q-20 -46 0 -46 Q20 -46 20 -20 Z', fill: PAPER, ...ink(2.5) }, when: 'off' },
      { t: 'ellipse', a: { cx: 0, cy: -28, rx: 10, ry: 8, fill: SKY, opacity: 0.8 }, when: 'on' },
    ],
  },
  {
    id: 'desk-pot',
    name: '작은 화분',
    desc: '하루 한 번 물을 줘요. 7일을 거르지 않으면 꽃이 펴요.',
    price: 50_000,
    slot: 'right',
    act: 'plant',
    icon: 'sparkle',
    lines: [],
    shapes: [
      { t: 'path', a: { d: 'M0 -26 Q-1 -38 0 -44', fill: 'none', stroke: LEAF_DARK, 'stroke-width': 3 } },
      { t: 'ellipse', a: { cx: -7, cy: -38, rx: 7, ry: 4, fill: LEAF, transform: 'rotate(-30 -7 -38)' } },
      { t: 'ellipse', a: { cx: 7, cy: -42, rx: 7, ry: 4, fill: LEAF, transform: 'rotate(30 7 -42)' } },
      ...flower(0, -52),
      { t: 'path', a: { d: 'M-13 -22 L13 -22 L10 0 L-10 0 Z', fill: PAPER, ...ink() } },
      { t: 'rect', a: { x: -15, y: -26, width: 30, height: 6, rx: 2, fill: SKY, ...ink() } },
    ],
  },
  {
    id: 'desk-clock',
    name: '탁상시계',
    desc: '누르면 퇴근까지 남은 시간을 알려 줘요.',
    price: 120_000,
    slot: 'right',
    act: 'clock',
    icon: 'timer',
    lines: [],
    shapes: [
      { t: 'line', a: { x1: -10, y1: 0, x2: -6, y2: -6, ...ink(3), 'stroke-linecap': 'round' } },
      { t: 'line', a: { x1: 10, y1: 0, x2: 6, y2: -6, ...ink(3), 'stroke-linecap': 'round' } },
      { t: 'circle', a: { cx: -11, cy: -35, r: 5, fill: INK } },
      { t: 'circle', a: { cx: 11, cy: -35, r: 5, fill: INK } },
      { t: 'circle', a: { cx: 0, cy: -22, r: 17, fill: PAPER, ...ink(3) } },
      { t: 'line', a: { x1: 0, y1: -22, x2: 0, y2: -33, ...ink(2.5), 'stroke-linecap': 'round' } },
      {
        t: 'line',
        a: { x1: 0, y1: -22, x2: 8, y2: -22, stroke: BLUE, 'stroke-width': 2.5, 'stroke-linecap': 'round' },
      },
      { t: 'circle', a: { cx: 0, cy: -22, r: 2, fill: INK } },
    ],
  },
  {
    id: 'desk-figure',
    name: '로봇 피규어',
    desc: '모니터 위에 앉아 있어요. 누르면 한마디 해요.',
    price: 300_000,
    slot: 'monitor',
    act: 'figure',
    icon: 'user',
    lines: [
      '삐빅. 테스트는 통과했나요?',
      '삐빅. 커밋 메시지에 "왜" 를 적었나요?',
      '삐빅. 배포는 금요일 오후 말고요.',
      '삐빅. 물 마실 시간이에요.',
      '삐빅. 모르면 레퍼런스 책부터.',
    ],
    shapes: [
      { t: 'rect', a: { x: -9, y: -4, width: 7, height: 4, fill: INK } },
      { t: 'rect', a: { x: 2, y: -4, width: 7, height: 4, fill: INK } },
      { t: 'rect', a: { x: -10, y: -20, width: 20, height: 16, rx: 3, fill: SKY, ...ink() } },
      { t: 'rect', a: { x: -5, y: -16, width: 10, height: 6, rx: 1, fill: INK } },
      { t: 'line', a: { x1: 0, y1: -36, x2: 0, y2: -42, ...ink() } },
      { t: 'circle', a: { cx: 0, cy: -43, r: 2.2, fill: BLUE } },
      { t: 'rect', a: { x: -11, y: -36, width: 22, height: 16, rx: 4, fill: PAPER, ...ink() } },
      { t: 'circle', a: { cx: -4, cy: -28, r: 2, fill: INK } },
      { t: 'circle', a: { cx: 4, cy: -28, r: 2, fill: INK } },
    ],
  },
  {
    id: 'desk-duck',
    name: '고무 오리',
    desc: '막히면 오리에게 설명해 봐요. 누르면 DuckDB 가 생각나요.',
    price: 50_000,
    slot: 'monitor',
    act: 'duck',
    icon: 'chat',
    lines: [
      '꽥. 오리에게 코드를 한 줄씩 설명하다 보면 버그가 먼저 보인다.',
      '꽥. "그러니까 여기서 이 값이…" 아, 알았다.',
      '꽥. 오리는 말이 없다. 그래서 좋은 선배다.',
    ],
    shapes: [
      { t: 'path', a: { d: 'M-12 -12 L-19 -19 L-10 -16 Z', fill: SKY, ...ink(1.5) } },
      { t: 'ellipse', a: { cx: 0, cy: -9, rx: 14, ry: 9, fill: SKY, ...ink() } },
      { t: 'path', a: { d: 'M-6 -10 Q0 -4 6 -10', fill: 'none', ...ink(1.5) } },
      { t: 'circle', a: { cx: 7, cy: -22, r: 7.5, fill: SKY, ...ink() } },
      { t: 'path', a: { d: 'M14 -23 L21 -20 L14 -18 Z', fill: INK } },
      { t: 'circle', a: { cx: 9, cy: -24, r: 1.4, fill: INK } },
    ],
  },
  {
    id: 'desk-board',
    name: '미니 화이트보드',
    desc: '개발 노트의 가장 최근 메모 제목을 적어 둬요.',
    price: 150_000,
    slot: 'wall',
    act: 'board',
    icon: 'pencil',
    lines: [],
    shapes: [
      { t: 'rect', a: { x: -50, y: -78, width: 100, height: 68, rx: 3, fill: PAPER, stroke: GREY, 'stroke-width': 4 } },
      { t: 'text', a: { x: -42, y: -63, 'font-size': 8, 'font-weight': 800, fill: GREY }, text: 'MEMO' },
      { t: 'text', a: { x: -42, y: -44, 'font-size': 11, 'font-weight': 700, fill: INK }, text: '@note1' },
      { t: 'text', a: { x: -42, y: -28, 'font-size': 11, 'font-weight': 700, fill: INK }, text: '@note2' },
      { t: 'rect', a: { x: -30, y: -10, width: 60, height: 5, rx: 2, fill: GREY } },
      { t: 'rect', a: { x: -18, y: -14, width: 14, height: 4, rx: 1, fill: INK } },
      { t: 'rect', a: { x: 2, y: -14, width: 14, height: 4, rx: 1, fill: BLUE } },
    ],
  },
  {
    id: 'desk-fan',
    name: '탁상 선풍기',
    desc: '모니터 열기를 식혀요. 누르면 켜고 꺼요.',
    price: 90_000,
    slot: 'left',
    act: 'fan',
    icon: 'cloud',
    lines: [],
    shapes: [
      { t: 'rect', a: { x: -16, y: -6, width: 32, height: 6, rx: 3, fill: INK } },
      { t: 'rect', a: { x: -2.5, y: -26, width: 5, height: 20, fill: INK } },
      { t: 'circle', a: { cx: 0, cy: -44, r: 19, fill: PAPER } },
      {
        t: 'g',
        spin: [0, -44],
        kids: [0, 120, 240].map((deg): DeskShape => ({
          t: 'ellipse',
          a: {
            cx: 0,
            cy: -53,
            rx: 4.5,
            ry: 9,
            fill: SKY,
            ...ink(1.5),
            transform: `rotate(${deg} 0 -44)`,
          },
        })),
      },
      { t: 'circle', a: { cx: 0, cy: -44, r: 3.5, fill: INK } },
      { t: 'circle', a: { cx: 0, cy: -44, r: 19, fill: 'none', ...ink(2.5) } },
      { t: 'line', a: { x1: -19, y1: -44, x2: 19, y2: -44, stroke: INK, 'stroke-width': 1, opacity: 0.5 } },
    ],
  },
  {
    id: 'desk-rack',
    name: '미니 서버 랙 모형',
    desc: '선반에 올리는 1/20 서버 랙. 불빛이 깜빡여요. 그냥 멋이에요.',
    price: 3_000_000,
    slot: 'shelf',
    act: 'look',
    icon: 'columns',
    lines: [
      '불빛이 깜빡인다. 진짜 서버도 이렇게 조용하면 좋겠다.',
      '랙 모형. 언젠가 진짜 데이터센터에 가 보고 싶다.',
      '자세히 보니 케이블 정리가 진짜보다 잘 돼 있다.',
    ],
    shapes: [
      { t: 'rect', a: { x: -18, y: -58, width: 36, height: 58, rx: 3, fill: INK } },
      ...[-54, -41, -28, -15].flatMap((y, i): DeskShape[] => [
        { t: 'rect', a: { x: -14, y, width: 28, height: 10, rx: 1, fill: '#252b33' } },
        { t: 'circle', a: { cx: -9, cy: y + 5, r: 1.8, fill: SKY }, blink: i * 0.4 },
        { t: 'circle', a: { cx: -4, cy: y + 5, r: 1.8, fill: PAPER }, blink: 0.9 + i * 0.3 },
        { t: 'line', a: { x1: 1, y1: y + 5, x2: 10, y2: y + 5, stroke: GREY, 'stroke-width': 1.5 } },
      ]),
    ],
  },
  {
    id: 'desk-stickers',
    name: '노트북 스티커 묶음',
    desc: '스티커 6장. 책상 서랍 앞에 마음대로 붙여요.',
    price: 50_000,
    slot: 'sticker',
    icon: 'image',
    lines: [],
    shapes: [],
  },
]

// ── 인연 100 gifts (data/cutscenes/bond.ts `bondStories[person].gift`) ──

const gifts: DeskItem[] = [
  {
    id: 'gift-angel-notebook',
    name: '첫 코드 리뷰 노트',
    desc: '한결이 준 노트. 첫 코드 리뷰 때 적은 말들이 있어요.',
    price: null,
    slot: 'left',
    from: 'bond',
    icon: 'book',
    lines: ['첫 리뷰 노트. "작게 나누면 다 보여요." 한결 님 글씨다.', '노트 맨 뒤에 "잘하고 있어요" 가 적혀 있다.'],
    shapes: [
      { t: 'rect', a: { x: -14, y: -46, width: 28, height: 46, rx: 2, fill: SKY, ...ink(2.5) } },
      { t: 'rect', a: { x: -14, y: -46, width: 6, height: 46, fill: INK } },
      { t: 'rect', a: { x: -4, y: -38, width: 15, height: 9, fill: PAPER } },
      { t: 'text', a: label(3.5, -31.5, 6.5), text: '리뷰' },
    ],
  },
  {
    id: 'gift-devil-pen',
    name: '만년필',
    desc: '마도진이 준 만년필. 결재는 이걸로.',
    price: null,
    slot: 'right',
    from: 'bond',
    icon: 'pencil',
    lines: ['마도진 실장님 만년필. 쓰면 왠지 문장이 짧아진다.', '"사인은 크게, 실수는 작게." 실장님 말이 생각난다.'],
    shapes: [
      { t: 'line', a: { x1: 2, y1: -22, x2: 12, y2: -56, ...ink(5), 'stroke-linecap': 'round' } },
      { t: 'line', a: { x1: 9, y1: -46, x2: 10.5, y2: -51, stroke: GREY, 'stroke-width': 5 } },
      { t: 'path', a: { d: 'M10 -58 L15 -66 L15 -57 Z', fill: GREY } },
      { t: 'rect', a: { x: -10, y: -26, width: 20, height: 26, rx: 3, fill: INK } },
      { t: 'rect', a: { x: -10, y: -10, width: 20, height: 3, fill: GREY } },
    ],
  },
  {
    id: 'gift-park-coupon',
    name: '제육 맛집 쿠폰 액자',
    desc: '박지훈이 준 도장 10개 다 찍은 쿠폰.',
    price: null,
    slot: 'wall',
    from: 'bond',
    icon: 'bowl',
    lines: ['제육 쿠폰 10개 다 찍음. 지훈 선배랑 다 먹은 거다.', '액자에 넣으니까 왠지 상장 같다.'],
    shapes: [
      { t: 'path', a: { d: 'M-30 -62 L0 -70 L30 -62', fill: 'none', ...ink(1.5) } },
      { t: 'circle', a: { cx: 0, cy: -70, r: 2.5, fill: INK } },
      { t: 'rect', a: { x: -42, y: -62, width: 84, height: 60, rx: 3, fill: INK } },
      { t: 'rect', a: { x: -36, y: -56, width: 72, height: 48, fill: PAPER } },
      { t: 'text', a: label(0, -41, 10), text: '제육 맛집' },
      ...[-30, -18].flatMap((y) =>
        [-24, -12, 0, 12, 24].map((x): DeskShape => ({
          t: 'circle',
          a: { cx: x, cy: y, r: 4.5, fill: SKY, ...ink(1) },
        })),
      ),
    ],
  },
  {
    id: 'gift-seojun-photo',
    name: '동기 사진 액자',
    desc: '이서준이 준 입사 동기 사진.',
    price: null,
    slot: 'right',
    from: 'bond',
    icon: 'image',
    lines: ['입사 첫 주에 찍은 사진. 둘 다 사원증을 거꾸로 맸다.', '서준이 이 사진 보면 또 웃겠지.'],
    shapes: [
      { t: 'line', a: { x1: 9, y1: 0, x2: 3, y2: -18, ...ink(3) } },
      { t: 'rect', a: { x: -18, y: -32, width: 36, height: 32, rx: 2, fill: INK } },
      { t: 'rect', a: { x: -14, y: -28, width: 28, height: 24, fill: '#d6efff' } },
      { t: 'circle', a: { cx: -6, cy: -18, r: 4, fill: INK } },
      { t: 'path', a: { d: 'M-13 -4 Q-6 -15 1 -4 Z', fill: INK } },
      { t: 'circle', a: { cx: 6, cy: -19, r: 4, fill: BLUE } },
      { t: 'path', a: { d: 'M-1 -4 Q6 -16 13 -4 Z', fill: BLUE } },
    ],
  },
  {
    id: 'gift-yuna-cheatsheet',
    name: '손글씨 Git 치트시트',
    desc: '최유나가 손으로 쓴 Git 명령 모음.',
    price: null,
    slot: 'wall',
    from: 'bond',
    icon: 'code',
    lines: ['유나 님 글씨. git add -p 에만 밑줄이 두 번 쳐져 있다.', '치트시트를 보니 rebase 는 일부러 안 적었다.'],
    shapes: [
      { t: 'rect', a: { x: -34, y: -82, width: 68, height: 80, fill: PAPER, ...ink(), transform: 'rotate(-2 0 -42)' } },
      { t: 'rect', a: { x: -12, y: -87, width: 24, height: 10, fill: SKY, opacity: 0.85 } },
      { t: 'text', a: label(0, -66, 10), text: 'Git' },
      { t: 'text', a: mono(-27, -54), text: 'git status' },
      { t: 'text', a: mono(-27, -43), text: 'git add -p' },
      { t: 'line', a: { x1: -27, y1: -40, x2: 18, y2: -40, stroke: BLUE, 'stroke-width': 1.2 } },
      { t: 'text', a: mono(-27, -32), text: 'git commit' },
      { t: 'text', a: mono(-27, -21), text: 'git switch' },
      { t: 'text', a: mono(-27, -10), text: 'git push' },
    ],
  },
  {
    id: 'gift-cto-sticker',
    name: '낡은 노트북 스티커',
    desc: '백도윤 CTO 가 첫 노트북에 붙였던 자전거 스티커.',
    price: null,
    slot: 'sticker',
    from: 'bond',
    icon: 'image',
    lines: [],
    shapes: [],
  },
  {
    id: 'gift-sungho-thermos',
    name: '보리차 보온병',
    desc: '윤성호가 준 보온병. 늘 보리차가 들어 있어요.',
    price: null,
    slot: 'left',
    from: 'bond',
    icon: 'coffee',
    lines: ['보리차 보온병. 성호 님은 백업도 보리차도 매일 챙긴다.', '아직 따뜻하다. 보온병이 일을 잘한다.'],
    shapes: [
      { t: 'rect', a: { x: -9, y: -44, width: 18, height: 44, rx: 6, fill: GREY, ...ink(2.5) } },
      { t: 'rect', a: { x: -9, y: -24, width: 18, height: 6, fill: PAPER } },
      { t: 'rect', a: { x: -10, y: -55, width: 20, height: 12, rx: 3, fill: INK } },
    ],
  },
  {
    id: 'gift-haneul-sticker',
    name: '편의점 신상 스티커',
    desc: '김하늘이 새벽 러닝 끝에 편의점에서 받아 온 스티커.',
    price: null,
    slot: 'sticker',
    from: 'bond',
    icon: 'image',
    lines: [],
    shapes: [],
  },
  {
    id: 'gift-jaehyun-monstera',
    name: '작은 몬스테라',
    desc: '문재현이 준 몬스테라. 하루 한 번 물을 줘요.',
    price: null,
    slot: 'shelf',
    from: 'bond',
    act: 'plant',
    icon: 'sparkle',
    lines: [],
    shapes: [
      {
        t: 'path',
        a: { d: 'M0 -18 C-4 -36 4 -50 10 -56 C12 -44 6 -30 0 -18 Z', fill: LEAF_DARK },
        when: 'bloom',
      },
      { t: 'path', a: { d: 'M0 -18 C-20 -24 -22 -44 -6 -48 C-2 -40 -4 -30 0 -18 Z', fill: LEAF } },
      { t: 'path', a: { d: 'M0 -18 C20 -26 22 -46 6 -50 C2 -40 4 -30 0 -18 Z', fill: LEAF_DARK } },
      { t: 'line', a: { x1: -14, y1: -36, x2: -8, y2: -34, stroke: PAPER, 'stroke-width': 1.5 } },
      { t: 'line', a: { x1: 14, y1: -38, x2: 8, y2: -36, stroke: PAPER, 'stroke-width': 1.5 } },
      { t: 'path', a: { d: 'M-12 -18 L12 -18 L9 0 L-9 0 Z', fill: INK } },
    ],
  },
  {
    id: 'gift-jiyoon-cheatsheet',
    name: '손글씨 Kafka 치트시트 액자',
    desc: '서지윤이 손으로 쓴 Kafka 메모를 액자에.',
    price: null,
    slot: 'wall',
    from: 'bond',
    icon: 'stream',
    lines: ['지윤 님 Kafka 메모. "멱등하게" 에 동그라미가 세 번.', '리밸런스 얘기를 들은 뒤로 이 액자를 자주 본다.'],
    shapes: [
      { t: 'rect', a: { x: -40, y: -78, width: 80, height: 76, rx: 3, fill: INK } },
      { t: 'rect', a: { x: -35, y: -73, width: 70, height: 66, fill: PAPER } },
      { t: 'text', a: label(0, -59, 10), text: 'Kafka' },
      { t: 'text', a: mono(-28, -46), text: 'acks=all' },
      { t: 'text', a: mono(-28, -35), text: 'idempotent' },
      { t: 'ellipse', a: { cx: -7, cy: -37.5, rx: 24, ry: 7, fill: 'none', stroke: BLUE, 'stroke-width': 1.2 } },
      { t: 'text', a: mono(-28, -24), text: 'key = 순서' },
      { t: 'text', a: mono(-28, -13), text: 'commit 뒤에' },
    ],
  },
  {
    id: 'gift-taesik-float',
    name: '낚시찌 모형',
    desc: '오태식이 준 낚시찌. 말없이 기다리는 법.',
    price: null,
    slot: 'shelf',
    from: 'bond',
    icon: 'pin',
    lines: ['태식 님 낚시찌. 디스크도 물고기도 기다려야 보인다.', '찌가 움직이지 않는다. 오늘은 조용한 날이면 좋겠다.'],
    shapes: [
      { t: 'rect', a: { x: -12, y: -4, width: 24, height: 4, fill: INK } },
      { t: 'line', a: { x1: 0, y1: -4, x2: 0, y2: -14, ...ink() } },
      { t: 'line', a: { x1: 0, y1: -50, x2: 0, y2: -58, ...ink() } },
      { t: 'ellipse', a: { cx: 0, cy: -32, rx: 7, ry: 18, fill: PAPER, ...ink() } },
      { t: 'path', a: { d: 'M-7 -32 A7 18 0 0 1 7 -32 Z', fill: SKY, ...ink() } },
      { t: 'rect', a: { x: -7, y: -34, width: 14, height: 4, fill: INK } },
    ],
  },
  {
    id: 'gift-bora-key',
    name: '보안 키 모형',
    desc: '강보라가 준 보안 키 모형. 의심은 습관.',
    price: null,
    slot: 'monitor',
    from: 'bond',
    icon: 'lock',
    lines: ['보라 님 보안 키. 링크를 누르기 전에 한 번 더 보기.', '"키는 둘, 비밀번호는 길게." 보라 님 말투가 들린다.'],
    shapes: [
      { t: 'circle', a: { cx: -17, cy: -4, r: 3.5, fill: 'none', ...ink(1.5) } },
      { t: 'rect', a: { x: -14, y: -8, width: 24, height: 8, rx: 2, fill: INK } },
      { t: 'circle', a: { cx: -6, cy: -4, r: 2.5, fill: SKY } },
      { t: 'rect', a: { x: 10, y: -6, width: 6, height: 4, fill: GREY } },
    ],
  },
  {
    id: 'gift-eunbi-badge',
    name: '사원 기념 배지',
    desc: '나은비가 준 기념 배지.',
    price: null,
    slot: 'shelf',
    from: 'bond',
    icon: 'medal',
    lines: ['은비 님 배지. 온보딩 문서를 끝까지 읽은 사람에게만 준대.', '배지를 보니 처음 출근하던 날이 생각난다.'],
    shapes: [
      { t: 'path', a: { d: 'M-10 0 L-4 -18 M10 0 L4 -18', fill: 'none', ...ink(2.5) } },
      { t: 'circle', a: { cx: 0, cy: -30, r: 15, fill: PAPER, stroke: BLUE, 'stroke-width': 3 } },
      { t: 'circle', a: { cx: 0, cy: -30, r: 10, fill: 'none', stroke: SKY, 'stroke-width': 1.5 } },
      { t: 'text', a: label(0, -27, 8), text: '다티' },
    ],
  },
]

/** Given by achievements (8-8, data/titles.ts `achievementDesk`). */
const awards: DeskItem[] = [
  {
    id: 'ach-extinguisher',
    name: '소화기 모형',
    desc: '장애 5건을 막은 사람에게. 진짜 불은 못 꺼요.',
    price: null,
    slot: 'shelf',
    from: 'achievement',
    icon: 'shield',
    lines: ['장애 다섯 건. 하나하나 다 기억난다.', '이걸 볼 때마다 백업 먼저 확인하게 된다.'],
    shapes: [
      { t: 'rect', a: { x: -10, y: -46, width: 20, height: 46, rx: 7, fill: BLUE, ...ink(2) } },
      { t: 'rect', a: { x: -5, y: -54, width: 10, height: 8, rx: 2, fill: INK } },
      { t: 'path', a: { d: 'M5 -51 Q18 -50 16 -30', fill: 'none', ...ink(2.5) } },
      { t: 'rect', a: { x: -7, y: -32, width: 14, height: 12, rx: 2, fill: PAPER } },
      { t: 'text', a: label(0, -23, 7), text: '5' },
    ],
  },
  {
    id: 'ach-trophy',
    name: '사내 대회 트로피',
    desc: '코딩 대회 1등. 이름이 새겨져 있어요.',
    price: null,
    slot: 'shelf',
    from: 'achievement',
    icon: 'trophy',
    lines: ['사내 대회 1등. 마지막 문제는 아직도 꿈에 나온다.', '트로피는 가벼운데 어깨가 무거워졌다.'],
    shapes: [
      { t: 'path', a: { d: 'M-16 -48 Q-24 -46 -15 -36', fill: 'none', ...ink(2.5) } },
      { t: 'path', a: { d: 'M16 -48 Q24 -46 15 -36', fill: 'none', ...ink(2.5) } },
      { t: 'path', a: { d: 'M-16 -54 L16 -54 L11 -32 Q0 -24 -11 -32 Z', fill: SKY, ...ink(2) } },
      { t: 'text', a: label(0, -38, 11), text: '1' },
      { t: 'rect', a: { x: -2.5, y: -27, width: 5, height: 12, fill: INK } },
      { t: 'rect', a: { x: -13, y: -15, width: 26, height: 15, rx: 2, fill: INK } },
      { t: 'rect', a: { x: -8, y: -10, width: 16, height: 4, rx: 1, fill: GREY } },
    ],
  },
  {
    id: 'ach-certificate',
    name: 'S 등급 상장',
    desc: '분기 평가 S. 액자에 넣어 벽에.',
    price: null,
    slot: 'wall',
    from: 'achievement',
    icon: 'medal',
    lines: ['S 등급. 그 분기는 정말 열심히 했다.', '다음 분기에도 이 액자 옆에 하나 더 걸 수 있을까.'],
    shapes: [
      { t: 'rect', a: { x: -42, y: -76, width: 84, height: 66, rx: 3, fill: INK } },
      { t: 'rect', a: { x: -37, y: -71, width: 74, height: 56, fill: PAPER } },
      { t: 'text', a: label(0, -58, 8), text: '상  장' },
      { t: 'circle', a: { cx: 0, cy: -38, r: 11, fill: SKY } },
      { t: 'text', a: label(0, -33.5, 14, { fill: INK }), text: 'S' },
      { t: 'rect', a: { x: -26, y: -23, width: 52, height: 3, rx: 1, fill: GREY } },
    ],
  },
]

export const deskItems: DeskItem[] = [...shopThings, ...gifts, ...awards]
export const deskItemById: Record<string, DeskItem> = Object.fromEntries(deskItems.map((i) => [i.id, i]))

// ── Stickers: drawn around (0, 0), about 24 across ──

export interface StickerDesign {
  id: string
  /** The thing that gives it (the sticker pack, or a gift). */
  from: string
  name: string
  shapes: DeskShape[]
}

export const stickerDesigns: StickerDesign[] = [
  {
    id: 'st-braces',
    from: 'desk-stickers',
    name: '중괄호',
    shapes: [
      { t: 'rect', a: { x: -13, y: -9, width: 26, height: 18, rx: 4, fill: SKY, ...ink(1.5) } },
      { t: 'text', a: label(0, 4, 11), text: '{ }' },
    ],
  },
  {
    id: 'st-term',
    from: 'desk-stickers',
    name: '터미널',
    shapes: [
      { t: 'rect', a: { x: -12, y: -10, width: 24, height: 20, rx: 3, fill: PAPER, ...ink(1.5) } },
      { t: 'text', a: label(-1, 3, 9), text: '>_' },
    ],
  },
  {
    id: 'st-cloud',
    from: 'desk-stickers',
    name: '구름',
    shapes: [
      {
        t: 'path',
        a: { d: 'M-11 5 Q-15 -3 -6 -5 Q-4 -12 3 -10 Q11 -11 11 -3 Q16 2 9 5 Z', fill: SKY, ...ink(1.5) },
      },
    ],
  },
  {
    id: 'st-branch',
    from: 'desk-stickers',
    name: '브랜치',
    shapes: [
      { t: 'circle', a: { cx: 0, cy: 0, r: 12, fill: PAPER, ...ink(1.5) } },
      { t: 'line', a: { x1: -4, y1: -6, x2: -4, y2: 6, ...ink() } },
      { t: 'path', a: { d: 'M5 -3 Q5 4 -4 5', fill: 'none', ...ink() } },
      { t: 'circle', a: { cx: -4, cy: -6, r: 2.5, fill: BLUE } },
      { t: 'circle', a: { cx: -4, cy: 6, r: 2.5, fill: BLUE } },
      { t: 'circle', a: { cx: 5, cy: -3, r: 2.5, fill: BLUE } },
    ],
  },
  {
    id: 'st-nobug',
    from: 'desk-stickers',
    name: '버그 금지',
    shapes: [
      { t: 'circle', a: { cx: 0, cy: 0, r: 12, fill: PAPER, ...ink(1.5) } },
      { t: 'path', a: { d: 'M-9 -3 L9 -3 M-9 3 L9 3', fill: 'none', ...ink(1.2) } },
      { t: 'ellipse', a: { cx: 0, cy: 0, rx: 5, ry: 7, fill: INK } },
      { t: 'line', a: { x1: -8, y1: 8, x2: 8, y2: -8, stroke: SKY, 'stroke-width': 2.5 } },
    ],
  },
  {
    id: 'st-coffee',
    from: 'desk-stickers',
    name: '커피',
    shapes: [
      { t: 'rect', a: { x: -12, y: -12, width: 24, height: 24, rx: 6, fill: SKY } },
      { t: 'rect', a: { x: -7, y: -4, width: 11, height: 11, rx: 2, fill: PAPER, ...ink(1.5) } },
      { t: 'path', a: { d: 'M4 -1 Q8 -1 8 2 Q8 5 4 5', fill: 'none', ...ink(1.5) } },
      {
        t: 'path',
        a: { d: 'M-4 -6 Q-5 -8 -3 -10 M0 -6 Q-1 -8 1 -10', fill: 'none', stroke: PAPER, 'stroke-width': 1.5 },
      },
    ],
  },
  {
    id: 'gift-cto-sticker',
    from: 'gift-cto-sticker',
    name: '낡은 자전거',
    shapes: [
      { t: 'circle', a: { cx: 0, cy: 0, r: 12, fill: '#e9ecef', stroke: GREY, 'stroke-width': 1.5 } },
      { t: 'circle', a: { cx: -5, cy: 3, r: 4, fill: 'none', ...ink(1.5) } },
      { t: 'circle', a: { cx: 5, cy: 3, r: 4, fill: 'none', ...ink(1.5) } },
      { t: 'path', a: { d: 'M-5 3 L-1 -4 L5 3 M-1 -4 L4 -4 M-3 -6 L1 -6', fill: 'none', ...ink(1.5) } },
    ],
  },
  {
    id: 'gift-haneul-sticker',
    from: 'gift-haneul-sticker',
    name: '편의점 신상',
    shapes: [
      { t: 'rect', a: { x: -14, y: -9, width: 28, height: 18, rx: 3, fill: PAPER, stroke: BLUE, 'stroke-width': 2 } },
      { t: 'text', a: label(0, 3.5, 9, { fill: BLUE }), text: 'NEW' },
    ],
  },
]

export const stickerById: Record<string, StickerDesign> = Object.fromEntries(stickerDesigns.map((s) => [s.id, s]))
