// 교육 영상 "RICE" 의 그림: 스무 개와 네 자리 → 네 가지 자 → 곱하고 나누기 → 줄 세우기 → 반값 → 같은 자 → 조건 있는 거절.
import script from './cto-roadmap.script.js'
import { arrive, box, color, layer, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '백도윤 · CTO',
  title: ['하고 싶은 일 20개,', '할 수 있는 일 4개'],
  cues: (w) => ({
    r: w('four', '몇 명'),
    i: w('four', '얼마나 좋아'),
    c: w('four', '얼마나 확실'),
    e: w('four', '얼마나 드나'),
    mul: w('calc', '곱하고'),
    div: w('calc', '나눠요'),
    order: w('calc', '줄이'),
    up: w('small', '작은 검색'),
    halfc: w('sure', '반으로'),
    boss: w('boss', '대표님'),
    same: w('boss', '같은 자로'),
    seven: w('no', '일곱'),
    three: w('no', '셋만'),
  }),
  rules: [
    ['같은', '고를 땐', '같은 자로 재기', '닿는 사람 × 효과 × 확신 ÷ 품'],
    ['언제라면', '거절할 땐', '언제라면 할지 같이', '"고객 셋이 모이면 다시"'],
  ],
  turn: 'four',
  hard: 'boss',
  poster: (q) => q.up + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'four', () =>
      Array.from({ length: 20 }, (_, i) =>
        layer(ctx, { alpha: arrive(t, 0.3 + i * 0.05) }, () =>
          box(
            ctx,
            { x: 120 + (i % 10) * 106, y: 480 + Math.floor(i / 10) * 116, w: 90, h: 96, r: 14 },
            { fill: i < 4 ? color.sky : color.white, stroke: i < 4 ? color.sky : color.gray, width: 5 },
          ),
        ),
      ),
    )
    S('four', 'small', () => {
      const m = arrive(t, q.mul)
      const d = arrive(t, q.div)
      ;[
        ['닿는 사람', '한 달 몇 명', q.r],
        ['효과', '얼마나 좋아지나', q.i],
        ['확신', '얼마나 확실한가', q.c],
      ].forEach(([a, b, at], k) => {
        layer(ctx, { alpha: arrive(t, at) }, () =>
          card(ctx, { x: 210 + k * 520, y: 210, w: 440, h: 220 }, a, b, { size: 60 }),
        )
        if (k)
          layer(ctx, { alpha: m }, () => text(ctx, '×', 170 + k * 520, 345, { size: 80, weight: 800, align: 'center' }))
      })
      box(ctx, { x: 210, y: 475, w: 1480 * d, h: 8, r: 4 }, { fill: color.ink })
      layer(ctx, { alpha: arrive(t, q.e) }, () =>
        card(ctx, { x: 730, y: 530, w: 440, h: 220 }, '품', '얼마나 드나', { size: 60, tone: color.ink }),
      )
      note(ctx, t, '점수 순서로 줄 세우기', q.order, q._small, { y: 850, fill: color.sky, size: 50 })
    })
    S('small', 'no', () => {
      const cut = on(q.halfc, 0.8)
      const b = t > q._boss
      const rows = [
        ['검색 개선', '2,000명 × 1 × 80% ÷ 2', 800, color.sky],
        ['쿠폰함', '1,500명 × 1 × 80% ÷ 3', 400, color.skyMid],
        [
          '새 추천 화면',
          t > q.halfc ? '1,000명 × 2 × 50% ÷ 10' : '1,000명 × 2 × 100% ÷ 10',
          200 - 100 * cut,
          color.warn,
        ],
      ]
      if (b) rows.push(['대표님 아이디어', '400명 × 2 × 50% ÷ 8', 50, color.ink])
      rows.forEach(([s, f, n, c], i) => {
        const y = 150 + i * 175
        layer(
          ctx,
          { alpha: arrive(t, i === 3 ? q.boss : i === 0 ? q._small + 0.2 : q._small + 0.5 + i * 0.15) },
          () => {
            text(ctx, s, 200, y + 50, { size: 50, weight: 800 })
            text(ctx, f, 200, y + 112, { size: 38, weight: 700, fill: color.gray })
            box(ctx, { x: 780, y: y + 5, w: n * 0.95, h: 105, r: 16 }, { fill: c })
            text(ctx, `${Math.round(n)}`, 800 + n * 0.95, y + 80, { size: 58, weight: 800 })
          },
        )
      })
      note(ctx, t, '적게 드는데 많이 닿아요', q.up, q._sure, { y: 820, fill: color.sky, size: 50 })
      note(ctx, t, '느낌뿐이면 확신은 반', q.halfc, q._boss, { y: 820, fill: color.warn, size: 50 })
      note(ctx, t, '예외 없이 같은 자로', q.same, q._no, { y: 890, fill: color.ink, size: 46 })
    })
    S('no', 'end', () => {
      layer(ctx, { alpha: 0.35 + 0.65 * (1 - arrive(t, q.seven)) }, () =>
        card(ctx, { x: 260, y: 190, w: 1400, h: 180 }, '"안 돼요"', undefined, { size: 64, tone: color.gray }),
      )
      layer(ctx, { alpha: arrive(t, q.seven) }, () =>
        card(ctx, { x: 260, y: 420, w: 1400, h: 180 }, '"지금은 7번째예요"', undefined, {
          size: 68,
          fill: color.skySoft,
        }),
      )
      layer(ctx, { alpha: arrive(t, q.three) }, () =>
        card(ctx, { x: 260, y: 650, w: 1400, h: 180 }, '"고객 셋이 모이면 다시 올릴게요"', undefined, {
          size: 68,
          fill: color.skySoft,
        }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'tick', at: q.r },
    { kind: 'tick', at: q.i, up: 1 },
    { kind: 'tick', at: q.c, up: 2 },
    { kind: 'tick', at: q.e, up: 3 },
    { kind: 'slide', at: q.div },
    { kind: 'chime', at: q.up },
    { kind: 'low', at: q.halfc },
    { kind: 'pop', at: q.boss },
    { kind: 'pop', at: q.seven },
    { kind: 'chime', at: q.three },
  ],
})
