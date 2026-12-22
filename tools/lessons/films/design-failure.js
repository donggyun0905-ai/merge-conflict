// 교육 영상 "느린 하나가 전부를 멈출 때" 의 그림: 일꾼 여덟 명이 계속 남아요. 쌓임 → 타임아웃 → 두 배씩 → 흩기 → 서킷 브레이커 → 줄여서.
import script from './design-failure.script.js'
import { arrive, arrow, box, chip, clamp, color, dot, layer, note, popIn, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

const workers = (ctx, busy, x = 700) => {
  box(
    ctx,
    { x, y: 250, w: 460, h: 440, r: 30 },
    { fill: color.white, stroke: busy > 7 ? color.warn : color.ink, width: 7, shadow: true },
  )
  chip(ctx, '우리 서버', x + 230, 250, { size: 40, fill: busy > 7 ? color.warn : color.ink })
  for (let i = 0; i < 8; i++) {
    const on = i < busy
    dot(ctx, x + 80 + (i % 4) * 100, 380 + Math.floor(i / 4) * 170, 36, on ? color.warn : color.sky)
    text(ctx, on ? '기다림' : '쉼', x + 80 + (i % 4) * 100, 450 + Math.floor(i / 4) * 170, {
      size: 28,
      weight: 700,
      align: 'center',
      fill: on ? color.warn : color.gray,
    })
  }
}
/** Taps on a line of time: one row per server. */
const taps = (ctx, t, y, xs, tone, at) =>
  xs.forEach((x, i) =>
    layer(ctx, { alpha: arrive(t, at + i * 0.25) }, () =>
      box(ctx, { x: 420 + x * 170, y, w: 34, h: 60, r: 10 }, { fill: tone }),
    ),
  )

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '백도윤 · CTO',
  title: ['느린 건 결제인데', '왜 로그인까지?'],
  cues: (w) => ({
    stack: w('pile', '하나씩'),
    full: w('pile', '모두'),
    login: w('pile', '로그인을'),
    cut: w('timeout', '일 초가'),
    back: w('timeout', '돌려받아요'),
    dbl: w('retry', '두 배씩'),
    off: w('jitter', '어긋나게요'),
    same: w('jitter', '같은'),
    fall: w('jitter', '또'),
    open: w('breaker', '잠시'),
    name: w('breaker', '서킷'),
    rest: w('breaker', '쉴 틈이'),
    only: w('less', '결제만'),
    keep: w('less', '나머지는'),
  }),
  rules: [
    ['끝을', '기다림에', '끝을 정하기', '타임아웃'],
    ['흩어서', '다시 할 때는', '두 배씩, 흩어서', '백오프 + 흔들기'],
    ['쉬게', '계속 안 되면', '쉬게 하기', '서킷 브레이커'],
  ],
  turn: 'timeout',
  hard: 'pile',
  poster: (q) => q.full + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'pile', () =>
      [
        ['결제', '30초', color.warn],
        ['로그인', '멈춤', color.warn],
      ].forEach(([a, b, tone], i) =>
        layer(ctx, { alpha: arrive(t, 0.8 + i * 1.6) }, () =>
          card(ctx, { x: 120 + i * 540, y: 500, w: 480, h: 220 }, a, b, { tone, fill: color.warnSoft, size: 60 }),
        ),
      ),
    )
    S('pile', 'retry', () => {
      const cut = t > q._timeout
      const busy = cut
        ? t > q.cut + 0.6
          ? Math.max(0, 8 - Math.floor((t - q.cut - 0.6) / 0.22))
          : 8
        : Math.floor(clamp((t - q.stack) / Math.max(1, q.full - q.stack)) * 8)
      workers(ctx, busy)
      card(ctx, { x: 1450, y: 370, w: 360, h: 200 }, '결제 회사', '30초째 답 없음', {
        tone: color.warn,
        fill: color.warnSoft,
        size: 48,
      })
      arrow(ctx, [1175, 470], [1435, 470], 1, {
        width: 9,
        stroke: cut && t > q.cut ? color.gray : color.warn,
        dash: [20, 16],
      })
      const ok = cut && t > q.back
      card(
        ctx,
        { x: 100, y: 370, w: 360, h: 200 },
        '로그인',
        ok ? '바로 됨' : t > q.login && !cut ? '받을 사람 없음' : '',
        { tone: ok ? color.sky : t > q.login ? color.warn : color.ink, size: 52 },
      )
      arrow(ctx, [475, 470], [685, 470], ok || t < q.login ? 1 : 0, { width: 9 })
      if (cut) popIn(ctx, t, q.cut, 1310, 390, () => chip(ctx, '1초면 끊기', 1310, 390, { size: 38, fill: color.ink }))
    })
    note(ctx, t, '모두 기다리는 중', q.full, q._timeout, { y: 800, fill: color.warn, size: 46 })
    note(ctx, t, '일꾼을 돌려받았어요', q.back, q._retry, { y: 800, fill: color.sky, size: 46 })
    S('retry', 'breaker', () => {
      const late = t > q._jitter
      box(ctx, { x: 400, y: 690, w: 1360, h: 8, r: 4 }, { fill: color.ink })
      ;[0, 1, 2, 3, 4, 5, 6, 7].forEach((s) =>
        text(ctx, `${s}초`, 437 + s * 170, 750, { size: 34, weight: 700, align: 'center', fill: color.gray }),
      )
      const spread = late && t > q.off
      ;[0, 1, 2, 3].forEach((k) => {
        if (k && !late) return
        const y = late ? 200 + k * 120 : 420
        text(ctx, `서버 ${k + 1}`, 360, y + 44, { size: 38, weight: 800, align: 'right' })
        const j = spread ? [0, 0.42, -0.3, 0.2][k] : 0
        taps(
          ctx,
          t,
          y,
          [0, 1, 3, 7].map((x) => Math.max(0, x + (x ? (j * (x + 1)) / 3 : 0))),
          color.sky,
          late ? q._jitter : q._retry + 0.2,
        )
      })
      if (!late)
        [
          [0, 1, '1초'],
          [1, 3, '2초'],
          [3, 7, '4초'],
        ].forEach(([a, b, s], i) =>
          layer(ctx, { alpha: arrive(t, q.dbl - 0.6 + i * 0.35) }, () => {
            arrow(ctx, [450 + a * 170, 380], [430 + b * 170, 380], 1, { width: 7 })
            text(ctx, s, 437 + ((a + b) / 2) * 170, 350, { size: 46, weight: 800, align: 'center', fill: color.sky })
          }),
        )
    })
    note(ctx, t, '한꺼번에 두드리면 또 쓰러져요. 그래서 흩어요', q.fall, q._breaker, { y: 850, fill: color.warn })
    S('breaker', 'less', () => {
      const open = on(q.open)
      card(ctx, { x: 160, y: 360, w: 440, h: 230 }, '우리 서버', t > q.open ? '바로 실패로 답함' : '계속 실패', {
        size: 54,
        tone: t > q.open ? color.sky : color.warn,
      })
      card(ctx, { x: 1320, y: 360, w: 440, h: 230 }, '결제 회사', t > q.rest ? '숨 돌리는 중' : '', {
        size: 54,
        tone: t > q.rest ? color.sky : color.warn,
        fill: t > q.rest ? color.white : color.warnSoft,
      })
      // The switch in the wire.
      ctx.save()
      ctx.strokeStyle = t > q.open ? color.ink : color.warn
      ctx.lineWidth = 14
      ctx.lineCap = 'round'
      ctx.beginPath()
      ctx.moveTo(620, 475)
      ctx.lineTo(840, 475)
      ctx.moveTo(1080, 475)
      ctx.lineTo(1300, 475)
      ctx.moveTo(840, 475)
      ctx.lineTo(840 + 240 * Math.cos(open * 0.7), 475 - 240 * Math.sin(open * 0.7))
      ctx.stroke()
      ctx.restore()
      dot(ctx, 840, 475, 20, color.ink)
      dot(ctx, 1080, 475, 20, color.ink)
    })
    note(ctx, t, '서킷 브레이커: 잠시 부르지 않기', q.name, q._less, { y: 740, fill: color.ink, size: 48 })
    S('less', 'end', () =>
      ['로그인', '지도', '주문 담기', '결제'].forEach((s, i) => {
        const pay = i === 3
        layer(ctx, { alpha: arrive(t, pay ? q.only : q._less + 0.3 + i * 0.1) }, () =>
          card(
            ctx,
            { x: 150 + (i % 2) * 830, y: 200 + Math.floor(i / 2) * 290, w: 790, h: 240 },
            s,
            pay ? '잠시 뒤에 다시 해 주세요' : t > q.keep ? '그대로 열려 있음' : '',
            { size: 60, tone: pay ? color.warn : color.sky, fill: pay ? color.warnSoft : color.white },
          ),
        )
      }),
    )
  },
  sounds: (q) => [
    { kind: 'low', at: 0.8 },
    { kind: 'thud', at: 2.4 },
    { kind: 'low', at: q.stack },
    { kind: 'thud', at: q.full },
    { kind: 'tick', at: q.cut },
    { kind: 'chime', at: q.back },
    { kind: 'pop', at: q.dbl - 0.6 },
    { kind: 'pop', at: q.dbl - 0.25, up: 1 },
    { kind: 'pop', at: q.dbl + 0.1, up: 2 },
    { kind: 'slide', at: q.off },
    { kind: 'thud', at: q.fall },
    { kind: 'thud', at: q.open },
    { kind: 'chime', at: q.rest, soft: true },
    { kind: 'chime', at: q.keep },
  ],
})
