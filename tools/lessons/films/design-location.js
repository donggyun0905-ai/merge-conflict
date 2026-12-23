// 교육 영상 "실시간 버스 위치" 의 그림: 버스 → Kafka → 두 갈래 (지금 / 기록) 가 자라요. 키 → 네모 칸 → 늦은 점.
import script from './design-location.script.js'
import { arrive, arrow, box, chip, clamp, color, dot, layer, mix, note, popIn, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

const stream = (ctx, t, from, a, b, { every = 0.22, len = 0.7, tone = color.sky, to = 1e9 } = {}) => {
  for (let s = from; s < Math.min(t, to); s += every) {
    const p = clamp((t - s) / len)
    if (p < 1) dot(ctx, mix(a[0], b[0], p), mix(a[1], b[1], p), 13, tone)
  }
}
/** 0..1, the same every frame. */
const rand = (i) => Math.abs(Math.sin(i * 12.9898 + 4) * 43758.5453) % 1
const bus = (ctx, x, y, s, tone = color.sky, w = 150) => {
  box(ctx, { x: x - w / 2, y: y - 42, w, h: 84, r: 20 }, { fill: tone })
  text(ctx, s, x, y + 14, { size: 38, weight: 800, align: 'center', fill: color.white })
  ;[-0.27, 0.27].forEach((k) => dot(ctx, x + w * k, y + 44, 13, color.ink))
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '백도윤 · CTO',
  title: ['버스 1만 대가', '3초마다'],
  cues: (w) => ({
    now: w('two', '지금 어디'),
    year: w('two', '지난'),
    redis: w('split', '레디스에'),
    file: w('split', '파일로'),
    stop: w('kafka', '한쪽이'),
    back: w('kafka', '살아나면'),
    num: w('key', '버스 번호'),
    route: w('key', '노선으로'),
    grid: w('near', '네모'),
    nine: w('near', '내 칸과'),
    old: w('late', '옛날'),
    cmp: w('late', '보낸'),
    keep: w('late', '더 새'),
  }),
  rules: [
    ['쓰기가', '쓰기가 많으면', '받아서 쌓기', 'Kafka · 키는 버스 번호'],
    ['묻는', '묻는 사람마다', '알맞은 곳에 따로', 'Redis · Parquet'],
  ],
  turn: 'split',
  hard: 'late',
  poster: (q) => q.back + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'two', () =>
      [0, 1, 2].forEach((i) =>
        bus(ctx, 260 + i * 330 + Math.sin(t * 1.4 + i) * 20, 600, ['7번', '12번', '30번'][i], color.sky, 220),
      ),
    )
    S('two', 'split', () =>
      [
        ['손님', '지금 어디 있어요?', q.now, color.sky],
        ['분석팀', '지난 1년을 모두', q.year, color.ink],
      ].forEach(([a, b, at, tone], i) =>
        layer(ctx, { alpha: arrive(t, at - 0.4) }, () =>
          card(ctx, { x: 200 + i * 800, y: 330, w: 720, h: 280 }, a, b, { size: 72, tone }),
        ),
      ),
    )
    S('split', 'key', () => {
      const k = t > q._kafka
      const down = t > q.stop && t < q.back
      ;[0, 1, 2].forEach((i) => bus(ctx, 210, 250 + i * 180, ['7번', '12번', '30번'][i]))
      const src = k ? [560, 430] : [330, 430]
      if (k)
        layer(ctx, { alpha: on(q._kafka + 0.2) }, () => {
          card(ctx, { x: 580, y: 300, w: 360, h: 260 }, 'Kafka', '', { size: 64, fill: color.skySoft })
          const wait = down
            ? Math.floor(clamp((t - q.stop) / 1.8) * 9)
            : t > q.back
              ? Math.max(0, 9 - Math.floor((t - q.back) / 0.12))
              : 0
          for (let i = 0; i < wait; i++) dot(ctx, 625 + i * 34, 515, 13, color.warn)
        })
      stream(ctx, t, q._split, [320, 430], k ? [570, 430] : [1290, 270], { to: k ? 1e9 : q._kafka, every: 0.12 })
      const from = k ? [955, 430] : [src[0], src[1]]
      ;[
        ['Redis', '지금 위치에 덮어쓰기', q.redis, 180, color.sky, false],
        ['파일 (Parquet)', '날짜마다 쌓기', q.file, 500, color.ink, down],
      ].forEach(([a, b, at, y, tone, off]) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          card(ctx, { x: 1300, y, w: 520, h: 210 }, a, off ? '멈춤' : b, {
            size: 56,
            tone: off ? color.warn : tone,
            fill: off ? color.warnSoft : color.white,
          })
          arrow(ctx, from, [1285, y + 105], 1, {
            width: 7,
            stroke: off ? color.warn : tone === color.sky ? color.skyMid : color.gray,
            ...(off ? { dash: [18, 14] } : {}),
          })
          if (k && !off)
            stream(ctx, t, q._kafka + 0.4, from, [1285, y + 105], { every: t > q.back && y > 300 ? 0.1 : 0.25, tone })
        }),
      )
    })
    note(ctx, t, '쌓아 두었다가 이어서', q.back, q._key, { y: 810, fill: color.sky, size: 50 })
    S('key', 'near', () => {
      const bad = t > q.route
      const load = bad ? [9, 1, 2] : [4, 4, 4]
      ;[0, 1, 2].forEach((i) => {
        const y = 200 + i * 190
        text(ctx, `파티션 ${i + 1}`, 420, y + 88, { size: 46, weight: 800, align: 'right' })
        const hot = bad && i === 0
        box(
          ctx,
          { x: 460, y, w: 1240, h: 145, r: 24 },
          { fill: hot ? color.warnSoft : color.white, stroke: hot ? color.warn : color.sky, width: 6 },
        )
        for (let k = 0; k < load[i]; k++)
          layer(ctx, { alpha: arrive(t, (bad ? q.route : q.num) + k * 0.12) }, () =>
            chip(ctx, bad ? `${['간선', '마을', '순환'][i]}` : `${[7, 12, 30][i]}번`, 540 + k * 132, y + 73, {
              size: 34,
              fill: hot ? color.warn : color.sky,
            }),
          )
      })
    })
    note(ctx, t, '한 버스의 점은 순서대로', q.num + 1, q.route, { y: 840, fill: color.sky, size: 48 })
    note(ctx, t, '노선으로 하면 큰 노선에 몰려요', q.route, q._near, { y: 840, fill: color.warn, size: 48 })
    S('near', 'late', () => {
      const s = 112
      const x0 = 960 - 3.5 * s
      const y0 = 130
      const g = on(q.grid)
      for (let i = 0; i < 49; i++) {
        const [c, r] = [i % 7, Math.floor(i / 7)]
        const near = Math.abs(c - 3) < 2 && Math.abs(r - 3) < 2 && t > q.nine
        layer(ctx, { alpha: Math.max(g, 0) }, () =>
          box(
            ctx,
            { x: x0 + c * s, y: y0 + r * s * 0.9, w: s - 6, h: s * 0.9 - 6, r: 10 },
            { fill: near ? color.skySoft : color.white, stroke: near ? color.sky : color.faint, width: near ? 6 : 3 },
          ),
        )
      }
      for (let i = 0; i < 26; i++) {
        const x = x0 + rand(i) * 7 * s
        const y = y0 + rand(i + 50) * 6.3 * s
        const near = Math.abs(x - 960) < 1.5 * s && Math.abs(y - (y0 + 3.15 * s)) < 1.35 * s && t > q.nine
        dot(ctx, x, y, near ? 20 : 15, near ? color.sky : color.gray)
      }
      dot(ctx, 960, y0 + 3.15 * s, 26, color.ink)
      text(ctx, '나', 960, y0 + 3.15 * s + 12, { size: 30, weight: 800, align: 'center', fill: color.white })
      layer(ctx, { alpha: on(q.nine) }, () =>
        text(ctx, '아홉 칸만', 1420, 480, { size: 56, weight: 800, fill: color.sky }),
      )
    })
    S('late', 'end', () => {
      card(ctx, { x: 700, y: 190, w: 520, h: 230 }, '7번 버스', '지금: 09:05:12', { size: 62, fill: color.skySoft })
      layer(ctx, { alpha: arrive(t, q.old - 0.4) }, () => {
        card(ctx, { x: 200, y: 560, w: 560, h: 200 }, '늦게 온 점', '09:04:30', {
          size: 54,
          tone: color.warn,
          fill: color.warnSoft,
        })
        arrow(ctx, [560, 550], [740, 430], 1, { width: 9, stroke: color.warn, dash: [18, 14] })
      })
      popIn(ctx, t, q.cmp + 0.6, 480, 480, () => chip(ctx, '더 옛날: 버림', 480, 480, { size: 42, fill: color.warn }))
      layer(ctx, { alpha: arrive(t, q.keep) }, () => {
        card(ctx, { x: 1160, y: 560, w: 560, h: 200 }, '새로 온 점', '09:05:15', { size: 54 })
        arrow(ctx, [1370, 550], [1190, 430], 1, { width: 9 })
        chip(ctx, '더 새 것: 덮어쓰기', 1500, 480, { size: 42, fill: color.sky })
      })
    })
  },
  sounds: (q) => [
    { kind: 'pop', at: q.now },
    { kind: 'pop', at: q.year, up: 1 },
    { kind: 'chime', at: q.redis, soft: true },
    { kind: 'pop', at: q.file },
    { kind: 'thud', at: q.stop },
    { kind: 'chime', at: q.back },
    { kind: 'tick', at: q.num },
    { kind: 'low', at: q.route },
    { kind: 'slide', at: q.grid },
    { kind: 'chime', at: q.nine },
    { kind: 'low', at: q.old },
    { kind: 'thud', at: q.cmp + 0.6 },
    { kind: 'chime', at: q.keep },
  ],
})
