// 면접 2 "왜 그 기술을 골랐나" 의 그림: 필요 → 후보 셋을 나란히 → 받는 쪽이 다섯으로 → 하나뿐이면 표 → 감수한 것.
import script from './iv-choose.script.js'
import { arrive, arrow, chip, color, dot, layer, note, place, popIn } from '../draw.js'
import { interview, ways } from '../interview.js'

export { script }

const node = (ctx, s, x, y, fill = color.ink) => chip(ctx, s, x, y, { size: 32, fill })

export const { images, cues, draw, poster, sounds, music } = interview({
  script,
  name: '한결 · 팀장',
  question: ['왜 Kafka 를 썼나요?'],
  weak: { text: '많이들 써서요', word: '많이들' },
  rail: [
    ['need', '필요'],
    ['three', '후보'],
    ['pick', '이유'],
    ['cost', '감수한 것'],
  ],
  bones: [
    ['필요', '필요했던 것', '주문을 여러 곳이 알아야'],
    ['후보', '견준 후보', '부르기 · 표 · Kafka'],
    ['이유', '고른 이유', '받는 쪽이 다섯으로'],
    ['대신', '감수한 것', '돌봐야 할 서버'],
  ],
  turn: 'pick',
  cues: (w) => ({
    order: w('need', '주문이'),
    ship: w('need', '배송과'),
    c1: w('three', '바로'),
    c2: w('three', '표에'),
    c3: w('three', '그리고'),
    m1: w('call', '대신'),
    m2: w('table', '대신'),
    m3: w('kafka', '대신'),
    five: w('pick', '다섯'),
    better: w('small', '표에'),
    lose: w('cost', '단점'),
  }),
  body(ctx, t, q, { on, S }) {
    S('need', 'three', () => {
      layer(ctx, { alpha: arrive(t, q.order) }, () =>
        place(ctx, { x: 260, y: 420, w: 380, h: 120 }, '주문', { size: 48 }),
      )
      ;['배송', '알림'].forEach((s, i) => {
        const y = 270 + i * 280
        arrow(ctx, [660, 480], [1200, y + 90], on(q.ship + i * 0.3), { width: 9 })
        layer(ctx, { alpha: arrive(t, q.ship + i * 0.3) }, () =>
          place(ctx, { x: 1220, y: y + 30, w: 380, h: 120 }, s, { size: 48, tone: color.sky }),
        )
      })
    })
    S('three', null, () => {
      const picked = on(q._pick + 0.2) * (1 - on(q._small)) + on(q._cost)
      const table = on(q.better) * (1 - on(q._cost))
      const many = on(q.five, 0.5) * (1 - on(q._small))
      const targets = (x, y, w, from) => {
        const n = many > 0.5 ? 5 : t > q._small && t < q._cost ? 1 : 2
        for (let i = 0; i < n; i++) {
          const ty = y + 100 + (i - (n - 1) / 2) * (n > 2 ? 42 : 70)
          arrow(ctx, [from, y + 100], [x + w - 100, ty], 1, { width: 5 })
          dot(ctx, x + w - 72, ty, 15, color.sky)
        }
      }
      ways(ctx, t, [
        {
          at: q.c1,
          head: '바로 부르기',
          lit: 0,
          dim: Math.max(picked, table),
          plus: '제일 쉬워요',
          plusAt: q._call + 0.3,
          minus: '받는 쪽이 멈추면 같이 멈춤',
          minusAt: q.m1,
          draw: (c, x, y, w) => (node(c, '주문', x + 90, y + 100), targets(x, y, w, x + 155)),
        },
        {
          at: q.c2,
          head: '표에 쌓고 읽기',
          lit: table,
          dim: picked,
          plus: '새 서버가 필요 없어요',
          plusAt: q._table + 0.3,
          minus: '받는 쪽이 늘면 복잡해져요',
          minusAt: q.m2,
          draw: (c, x, y, w) => (
            node(c, '주문', x + 90, y + 100),
            arrow(c, [x + 150, y + 100], [x + 205, y + 100], 1, { width: 5 }),
            node(c, '표', x + 255, y + 100, color.gray),
            targets(x, y, w, x + 305)
          ),
        },
        {
          at: q.c3,
          head: 'Kafka',
          lit: picked,
          dim: table,
          plus: '받는 쪽이 늘어도 그대로',
          plusAt: q._kafka + 0.3,
          minus: '돌봐야 할 서버가 생겨요',
          minusAt: q.m3,
          draw: (c, x, y, w) => (
            node(c, '주문', x + 80, y + 100),
            arrow(c, [x + 138, y + 100], [x + 180, y + 100], 1, { width: 5 }),
            node(c, 'Kafka', x + 255, y + 100, color.sky),
            targets(x, y, w, x + 325)
          ),
        },
      ])
    })
    note(ctx, t, '받는 쪽이 다섯으로 늘 예정', q.five, q._small, { y: 830, fill: color.sky })
    note(ctx, t, '받는 쪽이 하나뿐이면 표가 나아요', q.better, q._cost, { y: 830, fill: color.sky })
    popIn(ctx, t, q.lose, 960, 830, () =>
      layer(ctx, { alpha: 1 - on(q._end - 0.25) }, () => chip(ctx, '단점 없는 선택은 없어요', 960, 830, { size: 42 })),
    )
  },
  sounds: (q) => [
    { kind: 'slide', at: q.ship },
    { kind: 'pop', at: q.c1 },
    { kind: 'pop', at: q.c2, up: 1 },
    { kind: 'pop', at: q.c3, up: 2 },
    { kind: 'low', at: q.m1 },
    { kind: 'low', at: q.m2 },
    { kind: 'low', at: q.m3 },
    { kind: 'chime', at: q.five },
    { kind: 'chime', at: q.better, soft: true },
  ],
})
