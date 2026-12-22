// 교육 영상 "조회: SELECT" 의 그림: 열 고르기 → 줄 거르기 → 줄 세우기 → 자르기, 그리고 실제로 하는 순서.
import script from './sql-select.script.js'
import { arrive, arrow, box, chip, color, layer, note, text } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture, table } from '../lecture.js'

export { script }

const HEAD = ['번호', '이름', '등급', '쓴 돈']
const ROWS = [
  ['1', '김민지', 'vip', '3,200'],
  ['2', '이도윤', 'basic', '410'],
  ['3', '박서준', 'vip', '5,900'],
  ['4', '최하은', 'basic', '120'],
  ['5', '정예린', 'vip', '1,750'],
]

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '윤성호 · DBA',
  title: ['수십만 줄에서', 'VIP 이름만 보기'],
  cues: (w) => ({
    pick: w('col', '이름과'),
    keep: w('where', '조건에'),
    desc: w('order', '디센딩을'),
    cut: w('limit', '앞에서'),
    ten: w('limit', '열 줄만'),
    s1: w('turn', '표를'),
    s2: w('turn', '거르고'),
    s3: w('turn', '세우고'),
    s4: w('turn', '마지막에'),
    num: w('count', '숫자'),
  }),
  rules: [
    ['필요한 열만', '고를 때', '필요한 열, 필요한 줄만', 'SELECT 열  FROM 표  WHERE 조건'],
    ['처음', '처음 보는 표는', 'LIMIT 10 부터', '몇 줄인지만 궁금하면 count(*)'],
  ],
  turn: 'col',
  poster: (q) => q.cut + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'col', () =>
      table(ctx, t, {
        x: 120,
        y: 430,
        cols: [200, 280, 280, 260],
        head: HEAD,
        rows: ROWS.slice(0, 4),
        at: 0.8,
        size: 38,
        rh: 74,
      }),
    )
    S('col', 'turn', () => {
      const sorted = t > q.desc
      const rows = sorted ? [...ROWS].sort((a, b) => b[3].replace(',', '') - a[3].replace(',', '')) : ROWS
      const lines = [
        'SELECT name, tier, spent',
        'FROM customers',
        "WHERE tier = 'vip'",
        'ORDER BY spent DESC',
        'LIMIT 2;',
      ]
      const n = t > q._limit ? 5 : t > q._order ? 4 : t > q._where ? 3 : 2
      code(ctx, lines.slice(0, n), 90, 220, 760, { size: 44, hot: [n === 2 ? 0 : n - 1] })
      const vip = (r) => r[2] === 'vip'
      const seen = rows.filter((r) => vip(r) || t < q.keep + 0.6)
      seen.forEach((r, i) => {
        const off = (t > q.keep && !vip(r)) || (t > q.cut && i > 1)
        const y = 310 + i * 92
        layer(ctx, { alpha: off ? 0.15 : 1 }, () => {
          box(
            ctx,
            { x: 930, y, w: 900, h: 80, r: 12 },
            { fill: t > q._where && vip(r) ? color.skySoft : color.white, stroke: color.faint, width: 3 },
          )
          r.forEach((v, c) =>
            layer(ctx, { alpha: c === 0 ? 1 - on(q.pick) * 0.85 : 1 }, () =>
              text(ctx, v, 960 + c * 215, y + 55, { size: 40, weight: 700 }),
            ),
          )
        })
      })
      HEAD.forEach((v, c) => text(ctx, v, 960 + c * 215, 275, { size: 36, weight: 700, fill: color.gray }))
    })
    note(ctx, t, '처음 보는 표는 LIMIT 10', q.ten, q._turn, { x: 470, y: 760, fill: color.sky, size: 46 })
    S('turn', 'count', () => {
      ;[
        ['FROM', '표를 열고', 's1'],
        ['WHERE', '거르고', 's2'],
        ['ORDER BY', '세우고', 's3'],
        ['LIMIT', '잘라요', 's4'],
      ].forEach(([k, s, id], i) => {
        layer(ctx, { alpha: arrive(t, q[id]) }, () =>
          card(ctx, { x: 110 + i * 435, y: 330, w: 380, h: 240 }, k, s, { size: 58 }),
        )
        if (i) arrow(ctx, [60 + i * 435, 450], [105 + i * 435, 450], on(q[id]), { width: 9 })
      })
      layer(ctx, { alpha: arrive(t, q._turn + 0.2) }, () =>
        chip(ctx, 'SELECT 가 맨 앞에 적히지만, 하는 일은 표를 여는 것부터예요', 960, 720, { size: 44 }),
      )
    })
    S('count', 'end', () => {
      code(ctx, ['SELECT count(*) FROM customers', "WHERE tier = 'vip';"], 410, 230, 1100, { size: 52, hot: [0] })
      layer(ctx, { alpha: arrive(t, q.num) }, () =>
        card(ctx, { x: 660, y: 500, w: 600, h: 260 }, '1,204', 'count', { size: 120 }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'pop', at: q.pick },
    { kind: 'slide', at: q.keep },
    { kind: 'slide', at: q.desc },
    { kind: 'tick', at: q.cut },
    { kind: 'pop', at: q.s1 },
    { kind: 'pop', at: q.s2, up: 1 },
    { kind: 'pop', at: q.s3, up: 2 },
    { kind: 'pop', at: q.s4, up: 3 },
    { kind: 'chime', at: q.num },
  ],
})
