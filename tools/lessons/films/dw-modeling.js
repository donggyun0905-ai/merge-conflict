// 교육 영상 "데이터 모델링" 의 그림: 달라진 지난달 숫자 → 별 모양 → 한 줄의 뜻 → 덮어쓰기 → 닫고 더하기 → 주문한 날로 잇기.
import script from './dw-modeling.script.js'
import { arrive, arrow, chip, color, curve, layer, note } from '../draw.js'
import { card, lecture, table } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['지난달 숫자가', '바뀌었어요'],
  cues: (w) => ({
    mid: w('star', '가운데는'),
    who: w('star', '누가'),
    what: w('star', '무엇을'),
    when: w('star', '언제'),
    a: w('grain', '주문 한 건인지'),
    b: w('grain', '주문의'),
    vip: w('chg', '이번 달'),
    over: w('one', '지난달 주문까지'),
    close: w('two', '닫고'),
    add: w('two', '새 줄을'),
    day: w('join', '주문한 날이'),
    dup: w('join', '두 번'),
  }),
  rules: [
    ['한 줄의', '먼저', '한 줄의 뜻 정하기', '주문 한 건? 주문의 상품 한 줄?'],
    ['바뀌는', '바뀌는 값은', '기간으로 남기기', 'ordered_at BETWEEN valid_from AND valid_to'],
  ],
  turn: 'star',
  poster: (q) => q.when + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'star', () =>
      [
        ['지난달에 뽑음', '3,100만', 0.6],
        ['오늘 다시 뽑음', '4,450만', 1.8],
      ].forEach(([s, v, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () =>
          card(ctx, { x: 120 + i * 550, y: 470, w: 510, h: 240 }, v, s, { size: 84, tone: i ? color.warn : color.sky }),
        ),
      ),
    )
    S('star', 'grain', () => {
      ;[
        ['회원', '누가', 130, 130, q.who, [960, 480]],
        ['상품', '무엇을', 1350, 130, q.what, [960, 480]],
        ['날짜', '언제', 740, 715, q.when, [960, 480]],
      ].forEach(([h, s, x, y, at, [ex, ey]]) => {
        const c = [x + 220, y + 95]
        layer(ctx, { alpha: on(at) }, () => {
          ctx.strokeStyle = color.skyMid
          ctx.lineWidth = 9
          ctx.beginPath()
          ctx.moveTo(...c)
          ctx.lineTo(ex, ey)
          ctx.stroke()
        })
        layer(ctx, { alpha: arrive(t, at) }, () => card(ctx, { x, y, w: 440, h: 190 }, h, s, { size: 66 }))
      })
      layer(ctx, { alpha: arrive(t, q.mid) }, () =>
        card(ctx, { x: 640, y: 370, w: 640, h: 250 }, '주문', '일어난 일 · 더할 수 있는 숫자', {
          size: 90,
          tone: color.ink,
        }),
      )
    })
    S('grain', 'chg', () =>
      [
        ['주문 한 건이 한 줄', [['1001', '2개', '32,000']], q.a, 0],
        [
          '상품 하나가 한 줄',
          [
            ['1001', '키보드', '25,000'],
            ['1001', '마우스', '7,000'],
          ],
          q.b,
          1,
        ],
      ].forEach(([h, rows, at, i]) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          const x = 130 + i * 870
          chip(ctx, h, x + 395, 240, { size: 48, fill: i ? color.sky : color.ink })
          table(ctx, t, {
            x,
            y: 320,
            cols: [230, 270, 290],
            head: ['주문', '상품', '금액'],
            rows,
            at: at + 0.2,
            size: 46,
            rh: 100,
          })
        }),
      ),
    )
    S('chg', 'end', () => {
      const two = t > q._two
      const j = t > q._join
      const up = t > q.vip
      const over = t > q._one && !two
      chip(ctx, '회원 차원', 500, 190, { size: 44, fill: color.sky })
      const rows = two
        ? [['김민지', '일반', '1월 ~ 2월'], ...(t > q.add ? [['김민지', 'VIP', '3월 ~']] : [])]
        : [['김민지', up ? 'VIP' : '일반', '']]
      table(ctx, t, {
        x: 120,
        y: 260,
        cols: [230, 200, 330],
        head: ['회원', '등급', two ? '기간' : ''],
        rows,
        at: -9,
        size: 46,
        rh: 105,
        tint: (i) =>
          two && ((j && i === 0) || (!j && t > q.close && i === 0))
            ? { fill: color.skySoft, stroke: color.sky }
            : up && !two
              ? { fill: color.warnSoft, stroke: color.warn }
              : {},
      })
      layer(ctx, { alpha: arrive(t, q._one) }, () => {
        chip(ctx, '지난달 주문', 1430, 190, { size: 44 })
        table(ctx, t, {
          x: 1080,
          y: 260,
          cols: [250, 220, 240],
          head: ['주문일', '금액', '등급'],
          rows: [['2월 14일', '32,000', over ? (t > q.over ? 'VIP' : '일반') : j && t > q.day ? '일반' : '?']],
          at: -9,
          size: 46,
          rh: 105,
          tint: () =>
            over && t > q.over
              ? { fill: color.warnSoft, stroke: color.warn }
              : j && t > q.day
                ? { fill: color.skySoft, stroke: color.sky }
                : {},
        })
      })
      if (j) arrow(ctx, [895, 425], [1065, 425], on(q.day), { width: 11 })
      if (t > q.dup) curve(ctx, [895, 540], [1065, 440], on(q.dup), { width: 9, stroke: color.warn })
    })
    note(ctx, t, '지난달 일반 매출이 VIP 로', q.over + 0.4, q._two, { y: 720, fill: color.warn, size: 48 })
    note(ctx, t, '옛 줄을 닫고, 새 줄을 더하기', q.add, q._join, { y: 720, fill: color.sky, size: 48 })
    note(ctx, t, '2월 14일이 들어가는 줄', q.day, q.dup, { y: 720, fill: color.sky, size: 48 })
    note(ctx, t, '기간이 없으면 두 줄 다 붙어요', q.dup, q._end, { y: 720, fill: color.warn, size: 48 })
  },
  sounds: (q) => [
    { kind: 'low', at: 1.8 },
    { kind: 'pop', at: q.mid },
    { kind: 'tick', at: q.who },
    { kind: 'tick', at: q.what, up: 1 },
    { kind: 'tick', at: q.when, up: 2 },
    { kind: 'pop', at: q.a },
    { kind: 'pop', at: q.b, up: 1 },
    { kind: 'low', at: q.vip },
    { kind: 'thud', at: q.over },
    { kind: 'chime', at: q.add },
    { kind: 'slide', at: q.day },
    { kind: 'thud', at: q.dup },
  ],
})
