// 교육 영상 "에이전트 그래프" 의 그림: 25번 환불 → 고르는 에이전트 → 동그라미와 화살표 → 도는 길 → 끝으로 → 걸음 수 → 사람에게.
import script from './agent-graph.script.js'
import { arrive, arrow, box, chip, color, curve, dot, layer, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '박지훈 · 백엔드 개발자',
  title: ['같은 손님에게', '환불 25번'],
  cues: (w) => ({
    a: w('agent', '답할까'),
    b: w('agent', '도구를'),
    c: w('agent', '사람에게'),
    node: w('graph', '동그라미는'),
    edge: w('graph', '화살표는'),
    pay: w('loop', '환불하고'),
    back: w('loop', '다시'),
    more: w('loop', '또'),
    fix: w('fin', '끝으로'),
    cap: w('limit', '정한'),
    big: w('human', '금액이'),
    man: w('human', '사람에게'),
  }),
  rules: [
    ['돈', '돈이 나간 다음은', '반드시 끝으로', "add_edge('do_refund', END)"],
    ['큰', '못 되돌리는 결정은', '사람에게', 'recursion_limit 도 정해 두기'],
  ],
  turn: 'agent',
  hard: 'loop',
  poster: (q) => q.man + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'agent', () => {
      const n = Math.min(25, Math.max(0, Math.floor((t - 0.6) * 9)))
      text(ctx, '환불 12,000원', 130, 510, { size: 52, weight: 700, fill: color.gray })
      text(ctx, `${n}번`, 120, 720, { size: 210, weight: 800, fill: n > 1 ? color.warn : color.sky })
    })
    S('agent', 'graph', () => {
      card(ctx, { x: 140, y: 370, w: 480, h: 230 }, '에이전트', '다음은 뭘 할까?', { size: 66, tone: color.ink })
      ;[
        ['답하기', q.a],
        ['도구 쓰기', q.b],
        ['사람에게 넘기기', q.c],
      ].forEach(([s, at], i) => {
        curve(ctx, [640, 485], [1060, 265 + i * 220], on(at), { stroke: color.sky, width: 10 })
        layer(ctx, { alpha: arrive(t, at) }, () =>
          card(ctx, { x: 1080, y: 180 + i * 220, w: 640, h: 170 }, s, '', { size: 58 }),
        )
      })
    })
    S('graph', 'end', () => {
      const lp = t > q._loop && t < q.fix
      const hum = t > q._human
      const node = (x, y, s, tone, alpha = 1) =>
        layer(ctx, { alpha }, () => {
          dot(ctx, x, y, 110, tone, tone)
          dot(ctx, x, y, 100, color.white)
          text(ctx, s, x, y + 17, { size: 46, weight: 800, align: 'center' })
        })
      const e = t < q._loop ? q.edge : -9
      arrow(ctx, [455, 430], [800, 430], on(e), { width: 12 })
      if (t > q.fix) arrow(ctx, [1085, 430], [1430, 430], on(q.fix), { width: 12 })
      if (lp && t > q.pay) {
        curve(ctx, [950, 565], [640, 720], on(q.back, 0.5), { stroke: color.warn, width: 12 })
        curve(ctx, [640, 720], [330, 570], on(q.back + 0.4, 0.5), { stroke: color.warn, width: 12 })
      }
      const step = lp && t > q.back + 0.9 ? Math.floor((t - q.back) * 3) % 2 : -1
      node(320, 430, '분류', step === 0 ? color.warn : color.sky, arrive(t, q.node))
      node(
        950,
        430,
        '환불',
        step === 1 || (lp && t > q.pay && step < 0) ? color.warn : color.sky,
        arrive(t, q.node + 0.25),
      )
      if (t > q._fin) node(1570, 430, '끝', color.ink, arrive(t, q._fin + 0.3))
      if (lp && t > q.back)
        chip(ctx, `환불 ${Math.min(25, 1 + Math.floor((t - q.back) * 5))}번`, 950, 220, { size: 52, fill: color.warn })
      if (t > q._limit && !hum) {
        ;[...Array(10)].forEach((_, i) =>
          layer(ctx, { alpha: arrive(t, q.cap + i * 0.1) }, () =>
            box(ctx, { x: 460 + i * 100, y: 690, w: 84, h: 60, r: 12 }, { fill: i < 9 ? color.skyMid : color.ink }),
          ),
        )
        layer(ctx, { alpha: arrive(t, q.cap + 1.1) }, () =>
          text(ctx, '여기까지만', 960, 830, { size: 50, weight: 800, align: 'center' }),
        )
      }
      if (hum) {
        curve(ctx, [440, 500], [780, 740], on(q.big, 0.7), { stroke: color.ink, width: 12 })
        layer(ctx, { alpha: arrive(t, q.big) }, () =>
          text(ctx, '3만 원 이상', 330, 720, { size: 46, weight: 800, align: 'center' }),
        )
        layer(ctx, { alpha: arrive(t, q.man) }, () =>
          card(ctx, { x: 800, y: 650, w: 600, h: 180 }, '상담사가 확인', '', { size: 60, tone: color.ink }),
        )
      }
    })
  },
  sounds: (q) => [
    { kind: 'thud', at: 0.8 },
    { kind: 'low', at: 2.4 },
    { kind: 'tick', at: q.a },
    { kind: 'tick', at: q.b, up: 1 },
    { kind: 'tick', at: q.c, up: 2 },
    { kind: 'pop', at: q.node },
    { kind: 'slide', at: q.edge },
    { kind: 'low', at: q.back },
    { kind: 'thud', at: q.more },
    { kind: 'chime', at: q.fix },
    { kind: 'thud', at: q.cap + 0.9 },
    { kind: 'chime', at: q.man },
  ],
})
