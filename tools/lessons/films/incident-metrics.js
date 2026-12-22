// 교육 영상 "모니터링: 카운터와 p95" 의 그림. 같은 자리에서 그래프가 바뀌어요:
// 15초마다 받아 적기 → 오르기만 하는 카운터 → rate 를 씌우면 몰린 때가 보임 → 오류 비율 → 평균은 속임 → 줄 세워 p95.
import script from './incident-metrics.script.js'
import {
  MONO,
  arrow,
  box,
  chip,
  clamp,
  color,
  faces,
  host,
  layer,
  mix,
  note,
  place,
  popIn,
  rules,
  scene,
  sheet,
  text,
  timers,
} from '../draw.js'

export { script }
export const images = faces('taesik')

export function cues(c) {
  const w = c.word
  return {
    num: w('feel', '숫자로'),
    scrape: c.from('scrape') - 0.2,
    fifteen: w('scrape', '십오'),
    write: w('scrape', '받아'),
    counter: c.from('counter') - 0.1,
    line: w('counter', '그대로'),
    rate: c.from('rate') - 0.1,
    wrap: w('rate', '레이트를'),
    five: w('rate', '최근'),
    spike: c.from('spike'),
    ratio: c.from('ratio') - 0.2,
    div: w('ratio', '오류를'),
    avg: c.from('avg') - 0.2,
    nine: w('avg', '열에'),
    slow: w('avg', '한 명이'),
    mean: w('avg', '평균은'),
    p95: c.from('p95') - 0.2,
    who: w('p95', '아흔다섯'),
    name: w('p95', '피 구십오'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.1,
    r2: w('end', '오류는'),
    r3: w('end', '시간은'),
    total: c.total,
  }
}

/** Requests a second over the picture's hour, x from 0 to 1: about 12, and one crowded moment. */
const perSecond = (x) =>
  12 + Math.sin(x * 21) * 1.2 + Math.sin(x * 47) * 0.8 + 30 * Math.exp(-(((x - 0.62) / 0.045) ** 2))
const N = 240
const counted = [0]
for (let i = 1; i <= N; i++) counted.push(counted[i - 1] + perSecond(i / N))

const G = { x: 260, y: 210, w: 1400, h: 470 }
function axes(ctx, name) {
  box(
    ctx,
    { x: G.x - 70, y: G.y - 60, w: G.w + 140, h: G.h + 130, r: 28 },
    { fill: color.white, stroke: color.faint, shadow: true },
  )
  text(ctx, name, G.x - 30, G.y - 2, { size: 34, font: MONO, weight: 600, fill: color.gray })
  box(ctx, { x: G.x, y: G.y + G.h, w: G.w, h: 4, r: 2 }, { fill: color.faint })
}
function plot(ctx, f, p, stroke) {
  ctx.beginPath()
  for (let i = 0; i <= N * p; i++) ctx.lineTo(G.x + (i / N) * G.w, G.y + G.h - f(i) * (G.h - 70))
  ctx.strokeStyle = stroke
  ctx.lineWidth = 9
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  ctx.stroke()
}

export function draw(ctx, t, q, img) {
  sheet(ctx)
  const { on, during } = timers(t)

  scene(ctx, t, -1, q.scrape, () => {
    popIn(ctx, t, 0.4, 640, 340, () => chip(ctx, '느린 것 같은데…', 640, 340, { size: 64, fill: color.gray }))
    arrow(ctx, [640, 420], [640, 520], on(q.num - 0.3))
    popIn(ctx, t, q.num, 640, 600, () => chip(ctx, 'p95 = 2.5초', 640, 600, { size: 72, font: MONO, fill: color.sky }))
  })

  // ── Prometheus calls every 15 seconds ──
  scene(ctx, t, q.scrape + 0.2, q.counter, () => {
    place(ctx, { x: 140, y: 270, w: 560, h: 400 }, 'Prometheus', { size: 42, tone: color.sky })
    place(ctx, { x: 1270, y: 270, w: 510, h: 400 }, 'commute-api', { size: 42 })
    const beat = Math.max(0, (t - q.scrape - 0.5) / 1.1)
    const p = beat % 1
    arrow(ctx, [720, 440], [1250, 440], clamp(p * 2.4, 0, 1), { width: 7, stroke: color.gray })
    arrow(ctx, [1250, 540], [720, 540], clamp(p * 2.4 - 1.1, 0, 1), { width: 7 })
    text(ctx, 'GET /metrics', 985, 405, { size: 34, font: MONO, weight: 600, align: 'center', fill: color.gray })
    layer(ctx, { alpha: on(q.fifteen) }, () => chip(ctx, '15초마다', 985, 620, { size: 42, fill: color.sky }))
    text(ctx, 'http_requests_total', 1525, 500, {
      size: 34,
      font: MONO,
      weight: 600,
      align: 'center',
      fill: color.gray,
    })
    const value = (k) => 48210 + k * 180
    text(ctx, value(Math.floor(beat)).toLocaleString('en-US'), 1525, 575, {
      size: 58,
      font: MONO,
      weight: 700,
      align: 'center',
    })
    for (let k = 0; k < 4; k++) {
      const n = Math.floor(beat) - 1 - k
      if (n >= 0)
        text(ctx, value(n).toLocaleString('en-US'), 420, 450 + k * 56, {
          size: 42,
          font: MONO,
          weight: 600,
          align: 'center',
          fill: k ? color.gray : color.sky,
        })
    }
  })

  // ── Counter, then its rate ──
  scene(ctx, t, q.counter + 0.2, q.ratio, () => {
    const wrap = on(q.wrap, 0.6)
    axes(ctx, wrap > 0.5 ? 'rate(http_requests_total[5m])' : 'http_requests_total')
    const last = counted[N]
    layer(ctx, { alpha: 1 - wrap }, () => plot(ctx, (i) => counted[i] / last, on(q.counter + 0.4, 2), color.gray))
    const p = on(q.wrap + 0.3, 1.6)
    if (p > 0) plot(ctx, (i) => (perSecond(i / N) - 5) / 38, p, color.sky)
    layer(ctx, { alpha: during(q.five, q.ratio) }, () =>
      text(ctx, '1초에 12번', G.x + 60, G.y + G.h - 150, { size: 38, weight: 800, fill: color.sky }),
    )
    popIn(ctx, t, q.spike, G.x + G.w * 0.62, 190, () =>
      chip(ctx, '여기 몰렸어요', G.x + G.w * 0.62 + 250, 300, { size: 44, fill: color.warn }),
    )
  })
  note(ctx, t, '그냥 오르는 선: 언제 몰렸는지 안 보여요', q.line + 0.4, q.rate, { y: 830, fill: color.warn })
  note(ctx, t, '최근 5분 동안 1초에 몇 번', q.five, q.spike, { y: 830, fill: color.sky })

  // ── The share of errors ──
  scene(ctx, t, q.ratio + 0.2, q.avg, () => {
    const p = on(q.div, 0.6)
    const card = (x, name, s, tone) => {
      box(ctx, { x, y: 230, w: 480, h: 300, r: 28 }, { fill: color.white, stroke: tone, width: 6, shadow: true })
      text(ctx, name, x + 240, 310, { size: 40, weight: 700, align: 'center', fill: color.gray })
      text(ctx, s, x + 240, 440, { size: 100, weight: 800, align: 'center', fill: tone })
    }
    card(130, '오류 (1초에)', '3', color.warn)
    text(ctx, '÷', 665, 415, { size: 90, weight: 700, align: 'center', fill: color.gray })
    card(720, '전체 (1초에)', '12', color.ink)
    layer(ctx, { alpha: p }, () => {
      text(ctx, '=', 1255, 415, { size: 90, weight: 700, align: 'center', fill: color.gray })
      card(1310, '오류 비율', '25%', color.warn)
    })
  })
  note(ctx, t, '3번이 많은 건지는 전체를 봐야 알아요', q.div + 0.6, q.avg, { y: 690 })

  // ── Ten people waiting ──
  scene(ctx, t, q.avg + 0.2, q.bye, () => {
    const line = on(q.p95, 0.6)
    const base = 690
    for (let i = 0; i < 10; i++) {
      const slow = i === 9
      // Mixed up at first; in order from the fastest once p95 is asked for.
      const seat = [3, 0, 5, 7, 1, 9, 4, 8, 2, 6][i]
      const x = 330 + mix(seat, i, line) * 135
      const grown = slow ? on(q.slow, 0.8) : on(q.nine, 0.5)
      const h = Math.max(12, (slow ? 420 : 14 + i * 1.5) * grown)
      box(ctx, { x, y: base - h, w: 88, h, r: 12 }, { fill: slow ? color.warn : color.sky })
      if (grown > 0.9)
        text(ctx, slow ? '9초' : '0.1', x + 44, slow ? base - h - 18 : base + 46, {
          size: 34,
          weight: 800,
          align: 'center',
          fill: slow ? color.warn : color.gray,
        })
    }
    box(ctx, { x: 290, y: base + 4, w: 1390, h: 5, r: 2 }, { fill: color.faint })
    text(ctx, '열 명이 기다린 시간', 330, 190, { size: 40, weight: 800, fill: color.gray })
    const m = during(q.mean, q.p95)
    layer(ctx, { alpha: m }, () => {
      box(ctx, { x: 290, y: base - 48, w: 1390, h: 6, r: 3 }, { fill: color.ink })
      chip(ctx, '평균 1초', 1560, base - 110, { size: 44 })
    })
    layer(ctx, { alpha: on(q.who) }, () => {
      box(
        ctx,
        { x: 330 + 9 * 135 - 16, y: base - 490, w: 120, h: 510, r: 18 },
        { stroke: color.ink, width: 6, dash: [18, 12] },
      )
      chip(ctx, '95번째 (100명이라면)', 1210, 240, { size: 38 })
    })
  })
  note(ctx, t, '평균만 보면 아무 일 없어 보여요', q.mean + 0.4, q.p95, { y: 820, fill: color.warn })
  note(ctx, t, 'p95 = 9초', q.name, q.bye, { y: 820, fill: color.warn, size: 56 })

  rules(ctx, t, [
    { at: q.r1, head: '늘기만 하는 수', word: 'rate(…[5m])', mono: true },
    { at: q.r2, head: '오류', word: '오류 ÷ 전체' },
    { at: q.r3, head: '시간', word: 'p95' },
  ])
  host(ctx, t, img, '오태식 · 리눅스 서버 담당', q.scrape, q.bye)
}
export const poster = (q) => q.spike + 1

export function sounds(q) {
  return [
    { kind: 'low', at: 0.4 },
    { kind: 'pop', at: q.num },
    ...[0, 1, 2, 3].map((i) => ({ kind: 'tick', at: q.scrape + 1.3 + i * 1.1 })),
    { kind: 'slide', at: q.counter + 0.4 },
    { kind: 'low', at: q.line + 0.4 },
    { kind: 'slide', at: q.wrap + 0.3 },
    { kind: 'thud', at: q.spike },
    { kind: 'pop', at: q.div },
    { kind: 'tick', at: q.nine },
    { kind: 'thud', at: q.slow },
    { kind: 'low', at: q.mean },
    { kind: 'slide', at: q.p95 },
    { kind: 'chime', at: q.name },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 2 },
    { kind: 'pop', at: q.r3, up: 4 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.wrap, mood: 'open' },
  { from: q.slow, mood: 'held' },
  { from: q.name, mood: 'open' },
]
