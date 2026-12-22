// 교육 영상 "윈도 함수" 의 그림: 표 한 장이 계속 남아요. GROUP BY 로 뭉개짐 → 옆에 칸이 붙음 → 역으로 나눔 → 번호 → 1번만 → LAG.
import script from './sql-window.script.js'
import { MONO, arrive, arrow, box, chip, color, layer, note, query, text } from '../draw.js'
import { lecture, table } from '../lecture.js'

export { script }

const ROWS = [
  ['강남', '김하늘', '4,800', '1'],
  ['강남', '이도윤', '2,100', '2'],
  ['강남', '박서연', '1,250', '3'],
  ['시청', '최지호', '3,300', '1'],
  ['시청', '정민서', '1,450', '2'],
]
const DAYS = [
  ['1일', '100', ''],
  ['2일', '130', '+30'],
  ['3일', '120', '-10'],
]

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '윤성호 · DBA',
  title: ['역마다 1등 한 줄씩', '줄 전체를 보려면?'],
  cues: (w) => ({
    lost: w('group', '누가'),
    keep: w('window', '줄은 그대로'),
    col: w('window', '옆에'),
    each: w('part', '어디까지'),
    n1: w('order', '비싼'),
    only: w('pick', '일 번만'),
    whole: w('pick', '줄 전체가'),
    up: w('lag', '앞줄도'),
    diff: w('lag', '어제보다'),
  }),
  rules: [
    ['합쳐도', '합쳐도 되면', 'GROUP BY', '역마다 한 줄'],
    ['줄이', '줄이 필요하면', '윈도 함수', 'ROW_NUMBER() OVER (…)'],
  ],
  turn: 'pick',
  hard: 'group',
  poster: (q) => q._pick - 0.4,
  body(ctx, t, q, { on, S }) {
    const cols = [200, 240, 220]
    S('ask', 'group', () =>
      table(ctx, t, {
        x: 120,
        y: 420,
        cols,
        head: ['역', '손님', '요금'],
        rows: ROWS.map((r) => r.slice(0, 3)),
        at: 0.8,
      }),
    )
    S('group', 'window', () => {
      table(ctx, t, {
        x: 150,
        y: 260,
        cols,
        head: ['역', '손님', '요금'],
        rows: ROWS.map((r) => r.slice(0, 3)),
        at: -1,
        tint: () => ({ alpha: 1 - on(q.lost) * 0.5 }),
      })
      arrow(ctx, [860, 480], [1040, 480], on(q._group + 0.6))
      layer(ctx, { alpha: on(q._group + 1) }, () =>
        table(ctx, t, {
          x: 1090,
          y: 330,
          cols: [200, 240, 220],
          head: ['역', '손님', 'max'],
          rows: [
            ['강남', '', '4,800'],
            ['시청', '', '3,300'],
          ],
          at: -1,
        }),
      )
      layer(ctx, { alpha: on(q.lost) }, () =>
        [0, 1].forEach((i) =>
          text(ctx, '?', 1410, 460 + i * 78, { size: 52, weight: 800, align: 'center', fill: color.warn }),
        ),
      )
    })
    note(ctx, t, '누가 탔는지 사라졌어요', q.lost, q._window, { y: 800, fill: color.warn })
    // One table stays from here to the pick; a column joins it.
    S('window', 'lag', () => {
      const part = on(q.each)
      const picked = on(q.only, 0.6)
      const wide = on(q.col)
      const shift = (i) => (i > 2 ? part * 34 : 0)
      const x = 420
      const y = 250
      const all = [...cols, 240]
      box(ctx, { x, y, w: 660 + 240 * wide, h: 70, r: 14 }, { fill: color.ink })
      ;['역', '손님', '요금'].forEach((h, i) =>
        text(ctx, h, x + 24 + all.slice(0, i).reduce((a, b) => a + b, 0), y + 48, {
          size: 36,
          weight: 700,
          fill: color.white,
        }),
      )
      layer(ctx, { alpha: wide }, () =>
        text(ctx, 'rn', x + 684, y + 48, { size: 36, font: MONO, weight: 700, fill: color.skyMid }),
      )
      ROWS.forEach((r, i) => {
        const top = y + 78 + i * 78 + shift(i)
        const win = r[3] === '1'
        layer(ctx, { alpha: win ? 1 : 1 - picked * 0.82 }, () => {
          box(
            ctx,
            { x, y: top, w: 660 + 240 * wide, h: 70, r: 12 },
            {
              fill: win && picked > 0.5 ? color.skySoft : color.white,
              stroke: win && picked > 0.5 ? color.sky : color.faint,
              width: win && picked > 0.5 ? 6 : 3,
            },
          )
          r.slice(0, 3).forEach((v, k) =>
            text(ctx, v, x + 24 + all.slice(0, k).reduce((a, b) => a + b, 0), top + 48, { size: 36, weight: 700 }),
          )
          layer(ctx, { alpha: arrive(t, q.n1 + (Number(r[3]) - 1) * 0.75) }, () =>
            text(ctx, r[3], x + 700, top + 50, { size: 44, weight: 800, fill: color.sky }),
          )
        })
      })
      layer(ctx, { alpha: part }, () => {
        chip(ctx, '강남 묶음', 1480, y + 190, { size: 36, fill: color.sky })
        chip(ctx, '시청 묶음', 1480, y + 390, { size: 36, fill: color.sky })
      })
    })
    S('window', 'lag', () =>
      layer(ctx, { alpha: on(q.col - 0.2) }, () =>
        query(ctx, t, {
          x: 200,
          y: 80,
          w: 1520,
          h: 88,
          size: 38,
          parts: [
            { s: 'ROW_NUMBER() OVER (', on: q.col },
            { s: 'PARTITION BY 역 ', on: q._part + 0.2, hot: t < q._order },
            { s: 'ORDER BY 요금 DESC', on: q._order + 0.2, hot: t >= q._order },
            { s: ') AS rn', on: q.col },
          ],
        }),
      ),
    )
    note(ctx, t, '줄은 그대로', q.keep, q._part, { y: 830, fill: color.sky })
    note(ctx, t, 'WHERE rn = 1', q.only, q._lag, { y: 830, fill: color.ink, font: MONO })
    S('lag', 'end', () => {
      query(ctx, t, {
        x: 460,
        y: 100,
        w: 1000,
        h: 96,
        size: 42,
        parts: [{ s: '이용 - LAG(이용) OVER (ORDER BY 날)', on: q._lag, hot: true }],
      })
      table(ctx, t, {
        x: 560,
        y: 290,
        cols: [220, 260, 320],
        head: ['날', '이용', '어제보다'],
        rows: DAYS.map((d) => [d[0], d[1], '']),
        at: q._lag + 0.2,
        size: 46,
        rh: 96,
      })
      DAYS.slice(1).forEach((d, i) => {
        const top = 290 + (i + 1) * 104
        arrow(ctx, [530, top + 150], [530, top + 60], on(q.up + i * 0.3), { width: 7 })
        layer(ctx, { alpha: arrive(t, q.diff + i * 0.4) }, () =>
          text(ctx, d[2], 1070, top + 166, { size: 50, weight: 800, fill: d[2][0] === '+' ? color.sky : color.warn }),
        )
      })
    })
  },
  sounds: (q) => [
    { kind: 'thud', at: q.lost },
    { kind: 'chime', at: q.col, soft: true },
    { kind: 'slide', at: q.each },
    { kind: 'pop', at: q.n1 },
    { kind: 'pop', at: q.n1 + 0.75, up: 1 },
    { kind: 'pop', at: q.n1 + 1.5, up: 2 },
    { kind: 'chime', at: q.only },
    { kind: 'slide', at: q.up },
    { kind: 'pop', at: q.diff, up: 2 },
  ],
})
