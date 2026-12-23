// 교육 영상 "ADR" 의 그림: 이유가 사라진 결정 → 한 장의 다섯 칸 → 두 비용 선 → 만나는 곳 → 다시 볼 때 → 빈 대가 칸.
import script from './cto-adr.script.js'
import { arrive, arrow, box, chip, color, dot, layer, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '백도윤 · CTO',
  title: ['이걸 왜', '이렇게 만들었죠?'],
  cues: (w) => ({
    gone: w('why', '이유는'),
    again2: w('why', '같은 회의'),
    f0: w('page', '상황'),
    f1: w('page', '결정'),
    f2: w('page', '근거'),
    f3: w('page', '대가'),
    f4: w('page', '언제'),
    rent: w('num', '빌려'),
    own: w('num', '직접'),
    meet: w('cross', '만나요'),
    flip: w('cross', '답이'),
    when: w('again', '하루'),
    free: w('cost', '공짜'),
  }),
  rules: [
    ['무엇을,', '한 장에', '결정 · 이유 · 대가', '근거는 숫자로'],
    ['언제', '빠지기 쉬운 것', '언제 다시 볼지', '하루 50만 건을 넘으면'],
  ],
  turn: 'page',
  hard: 'why',
  poster: (q) => q.f4 + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'why', () => {
      layer(ctx, { alpha: arrive(t, 0.5) }, () =>
        card(ctx, { x: 120, y: 470, w: 480, h: 220 }, '주문 큐', '빌려 쓰는 중', { size: 62 }),
      )
      layer(ctx, { alpha: arrive(t, 1.4) }, () =>
        card(ctx, { x: 660, y: 470, w: 480, h: 220 }, '정한 사람', '작년에 퇴사', { size: 62, tone: color.gray }),
      )
    })
    S('why', 'page', () => {
      const lost = on(q.gone, 1)
      card(ctx, { x: 260, y: 300, w: 600, h: 230 }, '결정', '남아 있음', { size: 70 })
      layer(ctx, { alpha: 1 - 0.82 * lost }, () =>
        card(ctx, { x: 1060, y: 300, w: 600, h: 230 }, '이유', '그 사람 머릿속', {
          size: 70,
          tone: color.warn,
          fill: color.warnSoft,
        }),
      )
      note(ctx, t, '1년 뒤, 같은 회의를 또', q.again2, q._page, { y: 690, fill: color.warn, size: 52 })
    })
    const page = (vals, x, w) => {
      box(ctx, { x, y: 130, w, h: 740, r: 28 }, { fill: color.white, stroke: color.ink, width: 6, shadow: true })
      vals.forEach(([k, v, p, tone], i) =>
        layer(ctx, { alpha: p }, () => {
          const y = 235 + i * 138
          text(ctx, k, x + 50, y, { size: 44, weight: 800, fill: tone ?? color.sky })
          text(ctx, v, x + 310, y, { size: 44, weight: 700, fill: tone ?? color.ink })
          if (i < 4) box(ctx, { x: x + 50, y: y + 45, w: w - 100, h: 3, r: 1 }, { fill: color.faint })
        }),
      )
    }
    S('page', 'num', () =>
      page(
        [
          ['상황', '주문이 늘어 큐가 필요해요', arrive(t, q.f0)],
          ['결정', '큐를 빌려 써요', arrive(t, q.f1)],
          ['근거', '월 90만 원 < 200만 원', arrive(t, q.f2)],
          ['대가', '많이 쓰면 비싸져요', arrive(t, q.f3)],
          ['다시 볼 때', '하루 50만 건을 넘으면', arrive(t, q.f4)],
        ],
        410,
        1100,
      ),
    )
    S('num', 'again', () => {
      const cross = t > q._cross
      const p = cross ? 0.35 + 0.65 * on(q._cross + 0.2, 1.8) : 0.35
      const [x0, y0, x1] = [360, 760, 1560]
      const rent = (u) => y0 - 90 - u * 520
      const own = y0 - 330
      arrow(ctx, [x0, y0], [x1 + 120, y0], 1, { stroke: color.ink, width: 6 })
      arrow(ctx, [x0, y0], [x0, 130], 1, { stroke: color.ink, width: 6 })
      text(ctx, '쓰는 양', x1 + 120, y0 + 60, { size: 42, weight: 700, align: 'right' })
      text(ctx, '한 달 비용', x0, 105, { size: 42, weight: 700, align: 'center' })
      const line = (a, b, at, c) => {
        const k = arrive(t, at, 0.8) * p
        if (k <= 0) return
        ctx.save()
        ctx.beginPath()
        ctx.moveTo(x0, a)
        ctx.lineTo(x0 + (x1 - x0) * k, a + (b - a) * k)
        ctx.strokeStyle = c
        ctx.lineWidth = 12
        ctx.lineCap = 'round'
        ctx.stroke()
        ctx.restore()
      }
      line(rent(0), rent(1), q.rent, color.sky)
      line(own, own, q.own, color.ink)
      layer(ctx, { alpha: arrive(t, q.rent + 0.4) }, () =>
        chip(ctx, '빌리기 90만', 1000 - 400, y0 - 45, { size: 44, fill: color.sky }),
      )
      layer(ctx, { alpha: arrive(t, q.own + 0.4) }, () =>
        chip(ctx, '직접 200만', 600, own - 65, { size: 44, fill: color.ink }),
      )
      const mx = x0 + ((330 - 90) / 520) * (x1 - x0)
      if (cross) dot(ctx, mx, own, 24 * arrive(t, q.meet), color.warn)
      layer(ctx, { alpha: arrive(t, q.flip) }, () =>
        chip(ctx, '여기부터는 직접이 싸요', 1290, own + 120, { size: 44, fill: color.warn }),
      )
    })
    S('again', 'end', () => {
      const c = t > q._cost
      page(
        [
          ['상황', '주문이 늘어 큐가 필요해요', 0.35],
          ['결정', '큐를 빌려 써요', 0.35],
          ['근거', '월 90만 원 < 200만 원', 0.35],
          ['대가', c ? '' : '많이 쓰면 비싸져요', c ? 1 : 0.35, c ? color.warn : undefined],
          ['다시 볼 때', '하루 50만 건을 넘으면', c ? 0.35 : arrive(t, q.when)],
        ],
        410,
        1100,
      )
      if (c) {
        box(ctx, { x: 710, y: 588, w: 740, h: 90, r: 14 }, { stroke: color.warn, width: 5, dash: [16, 12] })
        layer(ctx, { alpha: arrive(t, q.free) }, () =>
          text(ctx, '공짜인 결정은 없어요', 1080, 650, { size: 44, weight: 700, align: 'center', fill: color.warn }),
        )
      }
    })
  },
  sounds: (q) => [
    { kind: 'low', at: q.gone },
    { kind: 'tick', at: q.f0 },
    { kind: 'tick', at: q.f1, up: 1 },
    { kind: 'tick', at: q.f2, up: 2 },
    { kind: 'tick', at: q.f3, up: 3 },
    { kind: 'pop', at: q.f4 },
    { kind: 'slide', at: q.rent },
    { kind: 'thud', at: q.meet },
    { kind: 'chime', at: q.when },
    { kind: 'low', at: q._cost },
  ],
})
