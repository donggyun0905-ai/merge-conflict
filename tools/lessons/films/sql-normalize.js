// 교육 영상 "정규화" 의 그림: 주소가 겹쳐 적힌 주문 표 → 고객 표로 떼어 냄 → 한 줄만 고침 → 가격은 남김 → 일부러 겹치기.
import script from './sql-normalize.script.js'
import { arrive, arrow, box, chip, color, layer, note } from '../draw.js'
import { bar } from '../interview.js'
import { card, lecture, table } from '../lecture.js'

export { script }

const ORDERS = [
  ['1', '김하늘', '강남구', '4,800'],
  ['2', '김하늘', '강남구', '2,100'],
  ['3', '이도윤', '종로구', '3,300'],
  ['4', '김하늘', '강남구', '1,250'],
]

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '최성호 · DBA',
  title: ['주소 하나 바꾸는데', '300줄을 고쳤어요'],
  cues: (w) => ({
    miss: w('bad', '하나라도'),
    which: w('bad', '어느'),
    cust: w('split', '고객 표에'),
    num: w('split', '고객 번호만'),
    edit: w('one', '한 줄만'),
    all: w('one', '모든'),
    keep: w('price', '그때'),
    five: w('denorm', '표 다섯'),
    pre: w('denorm', '합계를'),
    duty: w('cost', '같이'),
  }),
  rules: [
    ['한 사실은', '한 사실은', '한 곳에만', '고객 번호만 남기기'],
    ['겹쳐', '겹쳐 적을 때는', '누가 고칠지 정하기', '원본이 바뀔 때'],
  ],
  turn: 'split',
  hard: 'bad',
  poster: (q) => q.edit + 1,
  body(ctx, t, q, { on, S }) {
    const head = ['주문', '고객', '주소', '가격']
    S('ask', 'bad', () =>
      table(ctx, t, { x: 120, y: 430, cols: [160, 260, 260, 240], head, rows: ORDERS, at: 0.8, size: 38, rh: 74 }),
    )
    S('bad', 'split', () =>
      table(ctx, t, {
        x: 400,
        y: 230,
        cols: [200, 320, 320, 280],
        head,
        rows: ORDERS.map((r, i) => [
          r[0],
          r[1],
          i !== 2 && t > q._bad + 0.8 + i * 0.4 && i !== 3 ? '마포구' : r[2],
          r[3],
        ]),
        at: -1,
        size: 44,
        rh: 92,
        tint: (i) => (i === 3 && t > q.miss ? { fill: color.warnSoft, stroke: color.warn } : {}),
      }),
    )
    note(ctx, t, '강남구? 마포구?', q.which, q._split, { y: 830, fill: color.warn, size: 48 })
    S('split', 'denorm', () => {
      const moved = t > q.edit
      layer(ctx, { alpha: arrive(t, q.cust) }, () => {
        chip(ctx, '고객', 390, 190, { size: 40, fill: color.sky })
        table(ctx, t, {
          x: 130,
          y: 240,
          cols: [130, 220, 220],
          head: ['번호', '이름', '주소'],
          rows: [
            ['7', '김하늘', moved ? '마포구' : '강남구'],
            ['8', '이도윤', '종로구'],
          ],
          at: -1,
          size: 40,
          rh: 82,
          tint: (i) => (i === 0 && moved ? { fill: color.skySoft, stroke: color.sky } : {}),
        })
      })
      const priced = t > q._price
      chip(ctx, '주문', 1375, 190, { size: 40 })
      table(ctx, t, {
        x: 980,
        y: 240,
        cols: [200, 300, 290],
        head: ['주문', '고객 번호', '판매 가격'],
        rows: ORDERS.map((r) => [r[0], r[1] === '김하늘' ? '7' : '8', r[3]]),
        at: q._split,
        size: 40,
        rh: 82,
      })
      ;[0, 1, 3].forEach((i) =>
        arrow(ctx, [965, 240 + 90 * (i + 1) + 41], [715, 371], on((moved ? q.all : q.num) + i * 0.1), { width: 6 }),
      )
      if (priced)
        layer(ctx, { alpha: on(q.keep) }, () =>
          box(ctx, { x: 1480, y: 232, w: 300, h: 458, r: 20 }, { stroke: color.sky, width: 8 }),
        )
    })
    note(ctx, t, '한 줄만 고쳤어요', q.edit, q._price, { y: 800, fill: color.sky, size: 48 })
    note(ctx, t, '그때 얼마에 팔았나: 다른 사실이에요', q.keep, q._denorm, { y: 800, fill: color.ink, size: 46 })
    S('denorm', 'end', () => {
      const s = { x: 170, w: 1300, left: 420, h: 100 }
      bar(ctx, {
        ...s,
        y: 230,
        name: '표 5개 잇기',
        p: on(q.five) * 0.75,
        value: t > q.five ? '느림' : '',
        tone: color.gray,
      })
      bar(ctx, { ...s, y: 380, name: '미리 적은 합계', p: on(q.pre) * 0.06, value: t > q.pre ? '빠름' : '' })
      layer(ctx, { alpha: arrive(t, q._cost + 0.1) }, () => {
        card(ctx, { x: 330, y: 580, w: 480, h: 170 }, '원본이 바뀌면', '', { size: 48, tone: color.ink })
        arrow(ctx, [830, 665], [1090, 665], on(q.duty), { width: 10, stroke: color.warn })
        card(ctx, { x: 1110, y: 580, w: 480, h: 170 }, '합계도 같이', '', {
          size: 48,
          tone: color.warn,
          fill: color.warnSoft,
        })
      })
    })
  },
  sounds: (q) => [
    { kind: 'tick', at: q._bad + 0.8 },
    { kind: 'tick', at: q._bad + 1.2, up: 1 },
    { kind: 'thud', at: q.miss },
    { kind: 'slide', at: q.cust },
    { kind: 'pop', at: q.num },
    { kind: 'chime', at: q.edit },
    { kind: 'pop', at: q.keep, up: 2 },
    { kind: 'low', at: q.five },
    { kind: 'chime', at: q.pre, soft: true },
    { kind: 'low', at: q.duty },
  ],
})
