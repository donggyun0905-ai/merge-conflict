// 교육 영상 "ERD" 의 그림: 상자 셋 → 외래 키 → 까마귀발 → 서로 여럿 → 가운데 표 → 그림부터 리뷰.
import script from './erd-basics.script.js'
import { arrive, arrow, box, chip, color, curve, layer, note, place, text } from '../draw.js'
import { card, lecture, table } from '../lecture.js'

export { script }

/** One table as an ERD box; hot is the row to colour (9: the two keys of the middle table). */
const entity = (ctx, x, y, name, rows, hot = -1) => {
  box(
    ctx,
    { x, y, w: 440, h: 110 + rows.length * 74, r: 20 },
    { fill: color.white, stroke: color.ink, width: 6, shadow: true },
  )
  box(ctx, { x, y, w: 440, h: 84, r: 20 }, { fill: color.ink })
  text(ctx, name, x + 220, y + 58, { size: 46, weight: 800, align: 'center', fill: color.white })
  rows.forEach((s, i) => {
    const h = hot === i || (hot === 9 && i < 2)
    if (h) box(ctx, { x: x + 14, y: y + 98 + i * 74, w: 412, h: 66, r: 12 }, { fill: color.skySoft })
    text(ctx, s, x + 36, y + 146 + i * 74, { size: 42, weight: 700, fill: h ? color.sky : color.ink })
  })
}
/** A relation from x0 to x1; crow puts the open foot at x1 (and at x0 too when both). */
const line = (ctx, x0, x1, y, p, crow, both = false, tone = color.sky) => {
  if (p <= 0) return
  const s = Math.sign(x1 - x0)
  curve(ctx, [x0, y], [x0 + (x1 - x0) * p, y], 1, { stroke: tone, width: 8, bend: 0 })
  const foot = (x, d) =>
    [-34, 34].forEach((dy) => curve(ctx, [x - d * 46, y], [x, y + dy], 1, { stroke: tone, width: 8, bend: 0 }))
  if (crow && p > 0.95) foot(x1, s)
  if (both && p > 0.95) foot(x0, -s)
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '윤성호 · DBA',
  title: ['쇼핑몰을 만들어요.', '무엇부터 그릴까요?'],
  cues: (w) => ({
    b1: w('box', '고객'),
    b2: w('box', '주문'),
    b3: w('box', '상품'),
    pk: w('box', '기본 키예요'),
    fk: w('fk', '고객 번호를'),
    foot: w('many', '벌려'),
    both: w('nm', '서로'),
    comma: w('nm', '쉼표로'),
    mid: w('mid', '가운데'),
    solved: w('mid', '두 개로'),
    rev: w('ship', '리뷰받고'),
    make: w('ship', '표를'),
  }),
  rules: [
    ['상자를', '여럿인 쪽에', '외래 키', '주문이 고객 번호를 들고 있어요'],
    ['서로', '서로 여럿이면', '가운데 표', '주문 하나 · 상품 하나가 한 줄'],
  ],
  turn: 'box',
  hard: 'nm',
  poster: (q) => q.solved + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'box', () => {
      layer(ctx, { alpha: arrive(t, 1.2) * (1 - on(3.2) * 0.75) }, () =>
        place(ctx, { x: 120, y: 450, w: 440, h: 330 }, '화면', { size: 44, under: '버튼, 목록, 장바구니' }),
      )
      layer(ctx, { alpha: arrive(t, 3.2) }, () => entity(ctx, 700, 450, '주문', ['번호 PK', '고객 번호', '날짜']))
    })
    S('box', 'nm', () => {
      layer(ctx, { alpha: arrive(t, q.b1) }, () =>
        entity(ctx, 130, 280, '고객', ['번호 PK', '이름'], t > q.pk ? 0 : -1),
      )
      layer(ctx, { alpha: arrive(t, q.b2) }, () =>
        entity(
          ctx,
          740,
          280,
          '주문',
          t > q.fk ? ['번호 PK', '고객 번호 FK', '날짜'] : ['번호 PK', '날짜'],
          t > q.fk ? 1 : t > q.pk ? 0 : -1,
        ),
      )
      layer(ctx, { alpha: arrive(t, q.b3) }, () =>
        entity(ctx, 1350, 280, '상품', ['번호 PK', '이름', '가격'], t > q.pk && t < q._fk ? 0 : -1),
      )
      line(ctx, 570, 740, 440, on(q.fk + 0.3), t > q.foot)
      if (t > q._many) {
        chip(ctx, '하나', 610, 380, { size: 36, fill: color.ink })
        layer(ctx, { alpha: arrive(t, q.foot) }, () => chip(ctx, '여럿', 690, 510, { size: 36, fill: color.sky }))
      }
    })
    note(ctx, t, '까마귀발', q.foot + 0.6, q._nm, { x: 655, y: 760, fill: color.sky, size: 52 })
    S('nm', 'ship', () => {
      const mid = t > q._mid
      if (!mid) {
        entity(ctx, 180, 200, '주문', ['번호 PK', '날짜'])
        entity(ctx, 1300, 200, '상품', ['번호 PK', '이름'])
        line(ctx, 620, 1300, 360, on(q.both), true, true, color.warn)
        layer(ctx, { alpha: arrive(t, q.comma - 0.4) }, () => {
          table(ctx, t, {
            x: 510,
            y: 590,
            cols: [320, 580],
            head: ['주문', '상품들'],
            rows: [['1001', '키보드,마우스,패드']],
            at: -1,
            size: 46,
            rh: 96,
            tint: () => ({ fill: color.warnSoft, stroke: color.warn }),
          })
        })
      } else {
        entity(ctx, 90, 220, '주문', ['번호 PK', '날짜'])
        layer(ctx, { alpha: arrive(t, q.mid) }, () =>
          entity(ctx, 740, 220, '주문 상품', ['주문 번호 FK', '상품 번호 FK', '수량'], 9),
        )
        entity(ctx, 1390, 220, '상품', ['번호 PK', '이름'])
        line(ctx, 530, 740, 380, on(q.solved), true)
        line(ctx, 1390, 1180, 380, on(q.solved + 0.3), true)
        layer(ctx, { alpha: arrive(t, q.mid + 0.8) }, () =>
          table(ctx, t, {
            x: 660,
            y: 640,
            cols: [200, 220, 180],
            head: ['주문', '상품', '수량'],
            rows: [
              ['1001', '키보드', '1'],
              ['1001', '마우스', '2'],
            ],
            at: -1,
            size: 38,
            rh: 70,
          }),
        )
      }
    })
    S('ship', 'end', () => {
      ;[
        ['그림', '금방 고쳐요', q._ship, 0],
        ['리뷰', '동료가 봐요', q.rev, 1],
        ['표', '데이터가 차면 어려워요', q.make, 2],
      ].forEach(([h, s, at, i]) => {
        layer(ctx, { alpha: arrive(t, at) }, () =>
          card(ctx, { x: 130 + i * 580, y: 350, w: 500, h: 250 }, h, s, {
            size: 76,
            tone: i === 2 ? color.ink : color.sky,
          }),
        )
        if (i) arrow(ctx, [60 + i * 580, 475], [120 + i * 580, 475], on(at), { width: 10 })
      })
    })
  },
  sounds: (q) => [
    { kind: 'pop', at: q.b1 },
    { kind: 'pop', at: q.b2, up: 1 },
    { kind: 'pop', at: q.b3, up: 2 },
    { kind: 'tick', at: q.pk },
    { kind: 'slide', at: q.fk },
    { kind: 'pop', at: q.foot },
    { kind: 'low', at: q.both },
    { kind: 'thud', at: q.comma },
    { kind: 'slide', at: q.mid },
    { kind: 'chime', at: q.solved },
    { kind: 'tick', at: q.rev },
    { kind: 'pop', at: q.make },
  ],
})
