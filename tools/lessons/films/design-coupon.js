// 교육 영상 "선착순 쿠폰" 의 그림: 왼쪽 사람들, 오른쪽 DB. 한 줄 앞에 줄 서기 → 앞에 Redis → 거절 → 큐 → 유니크 → 대가.
import script from './design-coupon.script.js'
import { MONO, arrive, arrow, box, chip, clamp, color, dot, layer, mix, note, popIn, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

const crowd = (ctx, x, y, t, n = 48, tone = () => color.sky) => {
  for (let i = 0; i < n; i++)
    dot(ctx, x + (i % 8) * 38, y + Math.floor(i / 8) * 46 + Math.sin(t * 3 + i) * 4, 14, tone(i))
}
/** Dots streaming from a to b between two moments. */
const stream = (ctx, t, from, to, a, b, { every = 0.16, len = 0.8, tone = color.sky, r = 13 } = {}) => {
  for (let s = from; s < Math.min(t, to); s += every) {
    const p = clamp((t - s) / len)
    if (p < 1) dot(ctx, mix(a[0], b[0], p), mix(a[1], b[1], p) + Math.sin(s * 40) * 14, r, tone)
  }
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '백도윤 · CTO',
  title: ['쿠폰 1만 장,', '10초에 50만 명'],
  cues: (w) => ({
    n1: w('need', '만 장보다'),
    n2: w('need', '한 사람'),
    n3: w('need', '서버가'),
    one: w('db', '한 줄 앞에'),
    dry: w('db', '연결이'),
    all: w('db', '다른'),
    front: w('redis', '레디스를'),
    got: w('redis', '이미'),
    once: w('redis', '한 번에'),
    no: w('no', '바로'),
    fast: w('no', '빠른'),
    pace: w('queue', '자기'),
    twice: w('uniq', '두 번'),
    stop: w('uniq', '유니크'),
    late: w('cost', '저장이'),
    match: w('cost', '기록을'),
  }),
  rules: [
    ['앞에서', '앞에서 거르고', '뒤로 미루기', 'Redis → Kafka → DB'],
    ['끝에서', '끝에서', '한 번 더 막기', 'UNIQUE (event, user_id)'],
  ],
  turn: 'redis',
  hard: 'db',
  poster: (q) => q.pace,
  body(ctx, t, q, { on, S }) {
    S('ask', 'need', () => {
      crowd(ctx, 150, 480, t, 72)
      arrow(ctx, [500, 600], [700, 600], on(1.2), { width: 12 })
      card(ctx, { x: 740, y: 500, w: 400, h: 200 }, '쿠폰 1만 장', '12:00 시작', { size: 52 })
    })
    S('need', 'db', () =>
      [
        ['1만 장보다', '더 나가지 않기', q.n1],
        ['한 사람', '한 장', q.n2],
        ['서버가', '죽지 않기', q.n3],
      ].forEach(([a, b, at], i) =>
        popIn(ctx, t, at, 385 + i * 575, 460, () => {
          const x = 120 + i * 575
          box(
            ctx,
            { x, y: 300, w: 530, h: 320, r: 32 },
            { fill: color.white, stroke: color.sky, width: 6, shadow: true },
          )
          text(ctx, String(i + 1), x + 265, 400, { size: 60, weight: 800, align: 'center', fill: color.sky })
          text(ctx, a, x + 265, 485, { size: 44, weight: 700, align: 'center', fill: color.gray })
          text(ctx, b, x + 265, 560, { size: 56, weight: 800, align: 'center' })
        }),
      ),
    )
    S('db', 'redis', () => {
      const dead = t > q.all
      crowd(ctx, 110, 360, t, 48, () => color.ink)
      box(
        ctx,
        { x: 1380, y: 280, w: 430, h: 360, r: 30 },
        { fill: dead ? color.warnSoft : color.white, stroke: dead ? color.warn : color.ink, width: 7, shadow: true },
      )
      chip(ctx, 'DB', 1595, 280, { size: 42, fill: dead ? color.warn : color.ink })
      box(ctx, { x: 1420, y: 400, w: 350, h: 110, r: 16 }, { fill: color.skySoft, stroke: color.sky, width: 5 })
      text(ctx, 'left = 10000', 1595, 470, { size: 42, font: MONO, weight: 700, align: 'center' })
      stream(ctx, t, q._db + 0.3, q.one, [430, 460], [1390, 455], { tone: color.ink })
      const n = Math.floor(clamp((t - q.one + 0.4) / 2.2) * 26)
      for (let i = 0; i < n; i++) dot(ctx, 1350 - i * 34, 455, 14, color.warn)
      popIn(ctx, t, q.dry, 900, 600, () => chip(ctx, '연결이 바닥남', 900, 600, { size: 46, fill: color.warn }))
      layer(ctx, { alpha: on(q.all) }, () =>
        ['로그인', '지도', '결제'].forEach((s, i) =>
          card(ctx, { x: 420 + i * 340, y: 700, w: 300, h: 110 }, `${s} 멈춤`, '', {
            tone: color.warn,
            fill: color.warnSoft,
            size: 40,
          }),
        ),
      )
    })
    S('redis', 'cost', () => {
      crowd(ctx, 80, 370, t, 48, (i) => (t > q.no && i > 1 ? color.gray : color.ink))
      card(ctx, { x: 560, y: 380, w: 340, h: 200 }, 'Redis', '받았나? 남았나?', { size: 54 })
      stream(ctx, t, q.front, q._queue, [400, 470], [560, 470], { tone: color.ink, len: 0.5 })
      layer(ctx, { alpha: on(q.once) }, () => chip(ctx, '한 번에 확인', 730, 330, { size: 36, fill: color.sky }))
      if (t < q._uniq) {
        layer(ctx, { alpha: on(q.no) }, () => {
          arrow(ctx, [600, 610], [330, 720], 1, { width: 10, stroke: color.gray })
          chip(ctx, '49만 명: 끝났어요', 480, 790, { size: 40, fill: color.gray })
        })
      }
      layer(ctx, { alpha: arrive(t, q._queue + 0.2) }, () => {
        box(
          ctx,
          { x: 1010, y: 400, w: 380, h: 160, r: 24 },
          { fill: color.white, stroke: color.sky, width: 6, shadow: true },
        )
        chip(ctx, 'Kafka', 1200, 400, { size: 36, fill: color.sky })
        for (let i = 0; i < 7; i++) dot(ctx, 1060 + i * 46, 500, 16, color.sky)
        arrow(ctx, [910, 480], [1000, 480], 1, { width: 9 })
      })
      layer(ctx, { alpha: arrive(t, q._queue + 0.6) }, () => {
        card(ctx, { x: 1520, y: 380, w: 320, h: 200 }, 'DB', '자기 속도로', { size: 54, tone: color.ink })
        stream(ctx, t, q.pace, q._uniq, [1390, 480], [1520, 480], { every: 0.6, len: 0.6, r: 16 })
      })
      if (t > q._uniq) {
        layer(ctx, { alpha: arrive(t, q.stop) }, () =>
          chip(ctx, 'UNIQUE (event, user_id)', 1540, 690, { size: 38, font: MONO }),
        )
        ;[0, 1].forEach((i) => {
          const at = q.twice + i * 0.9
          const p = clamp((t - at) / 0.7)
          if (p <= 0) return
          const back = i ? clamp((t - q.stop) / 0.5) : 0
          chip(ctx, '7번 손님', mix(1200, 1680, p) - back * 380, 260 + back * 40, {
            size: 36,
            fill: i ? color.warn : color.sky,
          })
        })
      }
    })
    note(ctx, t, '빠른 거절이 서버를 살려요', q.fast, q._queue, { x: 1250, y: 790, fill: color.sky, size: 46 })
    note(ctx, t, '두 번째는 저장되지 않아요', q.stop + 0.5, q._cost, { y: 850, fill: color.sky, size: 46 })
    S('cost', 'end', () => {
      ;[
        ['저장이 몇 초 늦어져요', '화면에는 "처리 중"', q.late],
        ['Redis 와 기록 맞춰 보기', '빠진 사람이 있으면 채우기', q.match - 0.6],
      ].forEach(([a, b, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () =>
          card(ctx, { x: 360, y: 220 + i * 290, w: 1200, h: 230 }, a, b, { tone: color.warn, size: 58 }),
        ),
      )
    })
  },
  sounds: (q) => [
    { kind: 'pop', at: q.n1 },
    { kind: 'pop', at: q.n2, up: 1 },
    { kind: 'pop', at: q.n3, up: 2 },
    { kind: 'low', at: q.one },
    { kind: 'thud', at: q.dry },
    { kind: 'thud', at: q.all },
    { kind: 'chime', at: q.once, soft: true },
    { kind: 'slide', at: q.no },
    { kind: 'slide', at: q._queue + 0.2 },
    { kind: 'low', at: q.twice + 0.9 },
    { kind: 'chime', at: q.stop },
    { kind: 'pop', at: q.late },
    { kind: 'pop', at: q.match - 0.6, up: 1 },
  ],
})
