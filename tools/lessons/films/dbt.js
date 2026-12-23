// 교육 영상 "dbt" 의 그림: 깨진 대시보드 → 모델과 ref → 만드는 순서 → 아래로 번지는 줄 → 테스트 → 맨 앞에서만 받아 주기.
import script from './dbt.script.js'
import { arrive, arrow, chip, color, curve, layer, MONO, note } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

// name, x, y, which it reads, how far from the source.
const NODES = [
  ['trip_logs', 60, 360, [], 0],
  ['stg_trips', 520, 360, [0], 1],
  ['fct_daily', 980, 230, [1], 2],
  ['fct_station', 980, 490, [1], 2],
  ['대시보드', 1470, 360, [2, 3], 3],
]

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['열 이름 하나에', '대시보드가 깨졌어요'],
  cues: (w) => ({
    one: w('model', '파일 하나로'),
    ref: w('ref', '레프라고'),
    know: w('ref', '알게'),
    run: w('order', '앞에서부터'),
    who: w('down', '누가'),
    all: w('down', '대시보드까지'),
    t1: w('test', '비면'),
    t2: w('test', '겹치면'),
    pass: w('test', '영이어야'),
    front: w('stage', '맨 앞'),
    calm: w('stage', '뒤는'),
  }),
  rules: [
    ['레프로', '읽을 때는', "표 이름 대신 ref('모델')", '누가 누구를 읽는지 이어져요'],
    ['바꾸기', '바꾸기 전에', '누가 깨지나 물어보기', 'dbt ls -s stg_trips+'],
  ],
  turn: 'model',
  poster: (q) => q.all + 0.9,
  body(ctx, t, q, { on, S }) {
    S('ask', 'model', () => {
      layer(ctx, { alpha: arrive(t, 0.5) }, () => code(ctx, ['distance  →  dist_m'], 120, 440, 1000, { size: 52 }))
      layer(ctx, { alpha: arrive(t, 2.2) }, () =>
        card(ctx, { x: 120, y: 600, w: 1000, h: 210 }, '사장님 대시보드', '열을 찾을 수 없음: distance', {
          size: 58,
          tone: color.warn,
          fill: color.warnSoft,
        }),
      )
    })
    S('model', 'order', () => {
      const r = t > q._ref
      layer(ctx, { alpha: arrive(t, q.one - 0.3) }, () => {
        chip(ctx, 'fct_daily_distance.sql', 960, 190, { size: 46, font: MONO, fill: color.sky })
        code(
          ctx,
          [
            'SELECT trip_date, sum(dist_m)',
            t > q.ref ? "FROM {{ ref('stg_trips') }}" : 'FROM stg_trips',
            'GROUP BY trip_date',
          ],
          360,
          250,
          1200,
          { size: 52, hot: t > q.ref ? [1] : [] },
        )
      })
      if (r)
        layer(ctx, { alpha: arrive(t, q.know) }, () => {
          card(ctx, { x: 360, y: 620, w: 480, h: 170 }, 'stg_trips', '', { size: 52 })
          arrow(ctx, [860, 705], [1060, 705], on(q.know), { width: 11 })
          card(ctx, { x: 1080, y: 620, w: 480, h: 170 }, 'fct_daily', '', { size: 52 })
        })
    })
    S('order', 'end', () => {
      const st = t > q._stage
      const te = t > q._test && !st
      NODES.forEach(([n, x, y, from, k], i) => {
        from.forEach((f) =>
          curve(ctx, [NODES[f][1] + 360, NODES[f][2] + 75], [x - 8, y + 75], 1, { stroke: color.skyMid, width: 7 }),
        )
        const lit = t < q._down ? t > q.run + k * 0.6 : false
        const hurt = t > q._down && t < q._test && k > 0 && t > (k > 2 ? q.all : q.who) + (k - 1) * 0.25
        const src = st && k === 0
        const catcher = st && i === 1 && t > q.front
        const calm = st && k > 1 && t > q.calm
        card(
          ctx,
          { x, y, w: 360, h: 150 },
          n,
          st && k === 0
            ? 'dist_m 로 바뀜'
            : catcher
              ? 'dist_m as distance'
              : te && k === 1
                ? '검사'
                : calm
                  ? '그대로'
                  : '',
          {
            size: 42,
            tone: hurt || src ? color.warn : color.sky,
            fill: hurt || src ? color.warnSoft : lit || catcher ? color.skySoft : color.white,
          },
        )
      })
      const y = 740
      if (te)
        [
          ['not_null', '0줄', q.t1],
          ['unique', '0줄', q.t2],
        ].forEach(([n, v, at], i) =>
          layer(ctx, { alpha: arrive(t, at) }, () =>
            chip(ctx, `${n}: 틀린 줄 ${v}`, 560 + i * 760, y, { size: 44, font: MONO, fill: color.ink }),
          ),
        )
    })
    note(ctx, t, '통과', q.pass, q._stage, { y: 840, fill: color.sky, size: 52 })
    note(ctx, t, 'dbt ls -s stg_trips+', q.who, q._test, { y: 790, fill: color.warn, size: 48 })
  },
  sounds: (q) => [
    { kind: 'thud', at: 2.2 },
    { kind: 'pop', at: q.one },
    { kind: 'tick', at: q.ref },
    { kind: 'slide', at: q.know },
    { kind: 'pop', at: q.run },
    { kind: 'low', at: q.who },
    { kind: 'thud', at: q.all },
    { kind: 'tick', at: q.t1 },
    { kind: 'tick', at: q.t2, up: 1 },
    { kind: 'chime', at: q.pass },
    { kind: 'pop', at: q.front },
    { kind: 'chime', at: q.calm, soft: true },
  ],
})
