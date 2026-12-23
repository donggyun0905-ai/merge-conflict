// 교육 영상 "설계 질문에 답하는 순서" 의 그림: 위의 다섯 칸이 하나씩 켜지고, 아래에서 회의실 예약이 자라요.
import script from './design-steps.script.js'
import { arrive, arrow, box, chip, color, dot, layer, note, popIn, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

const STEPS = [
  ['묻기', 'need'],
  ['어림하기', 'size'],
  ['그리기', 'draw'],
  ['깊게', 'deep'],
  ['약한 곳', 'weak'],
]
const PATH = ['사람', '웹 서버', '예약 표']

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '백도윤 · CTO',
  title: ['설계해 보세요', '무엇부터 할까요?'],
  cues: (w) => ({
    kafka: w('trap', '카프카부터'),
    why: w('trap', '그게 왜'),
    who: w('need', '누가'),
    what: w('need', '무엇을'),
    much: w('need', '얼마나'),
    not: w('need', '안 할'),
    n300: w('size', '직원'),
    few: w('size', '하루에'),
    one: w('size', '서버 한'),
    path: w('draw', '상자'),
    same: w('deep', '같은'),
    die: w('weak', '여기가'),
    ten: w('weak', '열 배가'),
  }),
  rules: [
    ['묻고', '순서는', '묻고 어림하고 그리기', '그다음 깊게, 약한 곳까지'],
    ['고를', '고를 때마다', '이유와 대가를 같이', '왜냐하면 … 대신 …'],
  ],
  turn: 'need',
  hard: 'trap',
  poster: (q) => q._deep - 0.4,
  body(ctx, t, q, { on, S }) {
    S('ask', 'trap', () =>
      layer(ctx, { alpha: arrive(t, 0.8) }, () =>
        card(ctx, { x: 120, y: 500, w: 900, h: 220 }, '회의실 예약을 설계해 보세요', '', { size: 60 }),
      ),
    )
    S('trap', 'need', () => {
      ;['Kafka', '샤딩', '서비스 12개'].forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, q.kafka + i * 0.3) }, () =>
          card(ctx, { x: 250 + i * 490, y: 280, w: 440, h: 200 }, s, '', {
            size: 58,
            tone: color.warn,
            fill: color.warnSoft,
          }),
        ),
      )
      popIn(ctx, t, q.why, 960, 660, () => chip(ctx, '그게 왜 필요해요?', 960, 660, { size: 64 }))
    })
    S('need', 'end', () => {
      STEPS.forEach(([s, id], i) => {
        const at = q[`_${id}`]
        const now = t > at && (i === 4 || t < q[`_${STEPS[i + 1][1]}`])
        const x = 110 + i * 345
        box(
          ctx,
          { x, y: 90, w: 320, h: 100, r: 50 },
          {
            fill: now ? color.sky : t > at ? color.skySoft : color.white,
            stroke: t > at ? color.sky : color.faint,
            width: 5,
          },
        )
        text(ctx, `${i + 1}. ${s}`, x + 160, 156, {
          size: 42,
          weight: 800,
          align: 'center',
          fill: now ? color.white : t > at ? color.ink : color.gray,
        })
      })
    })
    S('need', 'size', () => {
      ;[
        ['누가?', '직원 300명', q.who],
        ['무엇을?', '예약 · 취소 · 보기', q.what],
        ['얼마나?', '겹치면 안 됨', q.much],
      ].forEach(([a, b, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () =>
          card(ctx, { x: 160 + i * 550, y: 330, w: 500, h: 240 }, a, b, { size: 60 }),
        ),
      )
      layer(ctx, { alpha: on(q.not) }, () =>
        text(ctx, '안 할 것: 간식 주문, 화상 회의', 960, 720, {
          size: 48,
          weight: 800,
          align: 'center',
          fill: color.gray,
        }),
      )
    })
    S('size', 'draw', () => {
      ;[
        ['300명', q.n300],
        ['하루 몇천 번', q.few],
        ['서버 한 대', q.one],
      ].forEach(([s, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          if (i) arrow(ctx, [100 + i * 580, 480], [180 + i * 580, 480], 1, { width: 11 })
          card(ctx, { x: 200 + i * 580, y: 370, w: 440, h: 220 }, s, '', {
            size: 58,
            tone: i === 2 ? color.sky : color.ink,
            fill: i === 2 ? color.skySoft : color.white,
          })
        }),
      )
    })
    S('draw', 'end', () => {
      const deep = t > q._deep
      const weak = t > q._weak
      PATH.forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, q.path + i * 0.45) }, () => {
          const x = 200 + i * 580
          const bad = weak && i === 1 && t > q.die
          if (i) arrow(ctx, [x - 125, 420], [x - 15, 420], 1, { width: 10 })
          card(ctx, { x, y: 310, w: 440, h: 220 }, s, bad ? '죽으면? 두 대로' : '', {
            size: 58,
            tone: bad ? color.warn : deep && !weak && i === 2 ? color.warn : color.sky,
            fill: bad || (deep && !weak && i === 2) ? color.warnSoft : color.white,
          })
        }),
      )
      if (deep && !weak)
        layer(ctx, { alpha: on(q.same - 0.5) }, () => {
          ;[0, 1].forEach((i) => {
            dot(ctx, 1480 + i * 200, 720, 46, color.ink)
            arrow(ctx, [1480 + i * 200, 665], [1530 + i * 100, 545], on(q.same), { width: 9, stroke: color.warn })
          })
          text(ctx, '같은 방, 같은 3시', 1390, 735, { size: 48, weight: 800, align: 'right', fill: color.warn })
        })
      if (weak)
        layer(ctx, { alpha: on(q.ten) }, () =>
          text(ctx, '10배가 되면? 읽기는 캐시로', 960, 700, {
            size: 54,
            weight: 800,
            align: 'center',
            fill: color.sky,
          }),
        )
    })
    note(ctx, t, 'UNIQUE (방, 시각) 으로 막기', q.same + 1.6, q._weak, { y: 850, fill: color.sky, size: 42 })
  },
  sounds: (q) => [
    { kind: 'low', at: q.kafka },
    { kind: 'thud', at: q.why },
    { kind: 'pop', at: q.who },
    { kind: 'pop', at: q.what, up: 1 },
    { kind: 'pop', at: q.much, up: 2 },
    { kind: 'chime', at: q.one },
    { kind: 'slide', at: q.path },
    { kind: 'low', at: q.same },
    { kind: 'thud', at: q.die },
    { kind: 'chime', at: q.ten },
  ],
})
