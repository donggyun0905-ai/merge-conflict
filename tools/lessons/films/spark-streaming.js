// 교육 영상 "스트리밍: 창과 워터마크" 의 그림. 가로는 데이터가 잰 시각 (08:40 ~ 09:40), 10분마다 칸:
// 늦게 온 데이터 → 잰 시각의 창에 → 끝없이 기다리면 상태가 참 → 가장 늦은 시각 − 10분 = 워터마크 → 창 닫기 → 버리기.
import script from './spark-streaming.script.js'
import {
  MONO,
  arrive,
  arrow,
  box,
  chip,
  clamp,
  color,
  dot,
  faces,
  host,
  layer,
  mix,
  note,
  popIn,
  rules,
  scene,
  sheet,
  text,
  timers,
} from '../draw.js'

export { script }
export const images = faces('jiyoon')

export function cues(c) {
  const w = c.word
  return {
    measured: 0.3,
    came: w('late', '아홉 시 십이'),
    ask: w('late', '몇 시'),
    event: c.from('event') - 0.2,
    not: w('event', '도착한'),
    yes: w('event', '잰 시각으로'),
    window: c.from('window') - 0.2,
    put: w('window', '잰 시각에'),
    name: w('window', '창이라고'),
    forever: c.from('forever') - 0.1,
    fill: w('forever', '끝없이'),
    mark: c.from('mark') - 0.1,
    latest: w('mark', '가장 늦은'),
    minus: w('mark', '십 분을'),
    wm: w('mark', '워터마크'),
    close: c.from('close') - 0.1,
    out: w('close', '결과를'),
    drop: c.from('drop') - 0.1,
    gone: w('drop', '버려요'),
    trade: c.from('trade') - 0.2,
    slow: w('trade', '결과가'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.2,
    r2: w('end', '워터마크는'),
    total: c.total,
  }
}

/** Minutes after 08:40 → the x on the line. */
const X = (m) => 150 + m * 27
const hhmm = (m) =>
  `${String(8 + Math.floor((40 + m) / 60)).padStart(2, '0')}:${String((40 + m) % 60).padStart(2, '0')}`
const TOP = 300
const BOT = 640

export function draw(ctx, t, q, img) {
  sheet(ctx)
  const { on, during } = timers(t)

  scene(ctx, t, -1, q.event, () => {
    box(ctx, { x: 120, y: 240, w: 1060, h: 330, r: 28 }, { fill: color.white, stroke: color.faint, shadow: true })
    const row = (y, at, a, b, tone) =>
      layer(ctx, { alpha: arrive(t, at) }, () => {
        text(ctx, a, 180, y, { size: 46, weight: 700, fill: color.gray })
        text(ctx, b, 1120, y, { size: 70, font: MONO, weight: 700, align: 'right', fill: tone })
      })
    row(370, q.measured, '잰 시각', '09:05', color.sky)
    row(500, q.came, '도착한 시각', '09:12', color.ink)
    popIn(ctx, t, q.ask, 650, 690, () => chip(ctx, '어느 통계에?', 650, 690, { size: 50 }))
  })
  scene(ctx, t, q.event + 0.2, q.window, () => {
    box(ctx, { x: 360, y: 250, w: 1200, h: 330, r: 24 }, { fill: color.ink })
    const f = { size: 48, font: MONO, weight: 600 }
    text(ctx, '{ "station": "강남", "pm10": 42,', 410, 360, { ...f, fill: '#b9c7d3' })
    const hot = on(q.yes)
    if (hot > 0) box(ctx, { x: 460, y: 432, w: 710 * hot, h: 76, r: 12 }, { fill: color.sky })
    text(ctx, '"ts": "2026-03-04 09:05"', 410 + 2 * 28.8, 487, { ...f, fill: color.white })
    text(ctx, '}', 1190, 487, { ...f, fill: '#b9c7d3' })
  })
  note(ctx, t, '도착한 시각 말고, 데이터 안의 시각', q.yes, q.window, { y: 700, fill: color.sky, size: 48 })

  // ── The line of event time ──
  scene(ctx, t, q.window + 0.2, q.trade, () => {
    // How far the newest event has got, in minutes after 08:40.
    const newest = mix(39, 49, on(q.latest - 0.2, 0.7))
    const mark = newest - 10
    const wm = on(q.minus, 0.6)
    const closed = on(q.close + 0.3)
    for (let k = 0; k < 6; k++) {
      const m = k * 10
      const shut = wm > 0 && m + 10 <= (t > q.close ? 39 : 0) ? closed : 0
      layer(ctx, { alpha: arrive(t, q.window + 0.3 + k * 0.1) }, () => {
        box(
          ctx,
          { x: X(m) + 5, y: TOP, w: 260, h: BOT - TOP, r: 18 },
          {
            fill: shut > 0.5 ? '#e6eaee' : color.white,
            stroke: shut > 0.5 ? color.gray : k === 2 && during(q.put, q.forever) > 0.5 ? color.sky : color.faint,
            width: 5,
          },
        )
        text(ctx, hhmm(m), X(m), BOT + 50, { size: 32, font: MONO, weight: 600, align: 'center', fill: color.gray })
        if (shut > 0)
          layer(ctx, { alpha: shut }, () =>
            text(ctx, '닫힘', X(m) + 135, TOP + 50, { size: 34, weight: 800, align: 'center', fill: color.gray }),
          )
        if (k < 3)
          layer(ctx, { alpha: on(q.out + k * 0.15) }, () =>
            chip(ctx, '결과 나감', X(m) + 135, TOP - 45, { size: 32, fill: color.sky }),
          )
      })
    }
    text(ctx, hhmm(60), X(60), BOT + 50, { size: 32, font: MONO, weight: 600, align: 'center', fill: color.gray })

    // Events already in their windows.
    ;[
      [4, 0],
      [16, 1],
      [18, 0],
      [27, 1],
      [33, 0],
      [36, 2],
      [39, 1],
    ].forEach(([m, r], i) =>
      layer(ctx, { alpha: on(q.window + 0.7 + i * 0.06) }, () => dot(ctx, X(m), 440 + r * 60, 17, color.skyMid)),
    )
    const drop = on(q.put, 0.8)
    if (drop > 0) {
      dot(ctx, mix(X(32), X(25), drop), mix(240, 440, drop), 24, color.sky)
      layer(ctx, { alpha: during(q.put, q.forever) }, () =>
        text(ctx, '09:05', X(25), 400, { size: 32, font: MONO, weight: 700, align: 'center', fill: color.sky }),
      )
    }
    // The newest event and the line ten minutes behind it.
    layer(ctx, { alpha: on(q.latest - 0.2) }, () => {
      dot(ctx, X(newest), 440, 24, color.ink)
      text(ctx, '09:29', X(newest) + 36, 452, { size: 34, font: MONO, weight: 700 })
    })
    layer(ctx, { alpha: wm }, () => {
      const x = mix(X(newest), X(mark), wm)
      box(ctx, { x: x - 6, y: TOP - 70, w: 12, h: BOT - TOP + 90, r: 6 }, { fill: color.warn })
      arrow(ctx, [X(newest), 560], [x + 12, 560], 1, { stroke: color.warn, width: 7 })
      text(ctx, '− 10분', (X(newest) + x) / 2, 610, { size: 36, weight: 800, align: 'center', fill: color.warn })
      layer(ctx, { alpha: on(q.wm) }, () =>
        chip(ctx, '워터마크 09:19', x + 170, TOP - 92, { size: 40, fill: color.warn }),
      )
    })
    // Too late.
    const late = on(q.drop + 0.3, 0.7)
    if (late > 0) {
      const g = on(q.gone, 0.6)
      layer(ctx, { alpha: 1 - g * 0.75 }, () => {
        dot(ctx, X(7), mix(180, 520, late) + g * 60, 26, color.warn)
        text(ctx, '08:47', X(7) + 40, mix(180, 520, late) + g * 60 + 12, {
          size: 36,
          font: MONO,
          weight: 700,
          fill: color.warn,
        })
      })
    }
    // What has to be kept while windows stay open.
    layer(ctx, { alpha: during(q.fill - 0.2, q.mark) }, () => {
      const p = clamp((t - q.fill) / Math.max(0.6, q.mark - q.fill - 0.3), 0, 1)
      box(ctx, { x: 560, y: 740, w: 800, h: 56, r: 28 }, { fill: color.white, stroke: color.gray, width: 5 })
      box(ctx, { x: 565, y: 745, w: Math.max(46, 790 * p), h: 46, r: 23 }, { fill: color.warn })
      text(ctx, '붙들고 있는 메모리', 960, 860, { size: 42, weight: 800, align: 'center', fill: color.warn })
    })
  })
  note(ctx, t, '창 (window): 10분짜리 칸', q.name, q.forever, { y: 800, fill: color.sky, size: 46 })
  note(ctx, t, '선이 창의 끝을 지나면 닫아요', q.close + 0.2, q.drop, { y: 800, fill: color.sky, size: 46 })
  note(ctx, t, '워터마크보다 이르니 버려요', q.gone, q.trade, { y: 800, fill: color.warn, size: 46 })

  // ── Long or short ──
  scene(ctx, t, q.trade + 0.2, q.bye, () => {
    const card = (x, at, head, a, b, good) =>
      layer(ctx, { alpha: arrive(t, at) }, () => {
        box(ctx, { x, y: 230, w: 780, h: 440, r: 30 }, { fill: color.white, stroke: color.faint, shadow: true })
        text(ctx, head, x + 390, 330, { size: 52, weight: 800, align: 'center' })
        chip(ctx, a, x + 390, 440, { size: 44, fill: good ? color.sky : color.warn })
        chip(ctx, b, x + 390, 560, { size: 44, fill: good ? color.warn : color.sky })
      })
    card(140, q.trade + 0.3, '넉넉하게 기다리면', '덜 버려요', '결과가 늦어요', true)
    card(1000, q.slow - 0.3, '짧게 기다리면', '더 버려요', '결과가 빨라요', false)
  })

  rules(ctx, t, [
    { at: q.r1, head: '창', word: '잰 시각으로 나누는 칸', code: 'window("ts", "10 minutes")' },
    { at: q.r2, head: '워터마크', word: '언제까지 기다릴지', code: 'withWatermark("ts", "10 minutes")' },
  ])
  host(ctx, t, img, '서지윤 · 스트리밍 담당', q.event, q.bye)
}
export const poster = (q) => q.close + 0.8

export function sounds(q) {
  return [
    { kind: 'pop', at: q.measured },
    { kind: 'pop', at: q.came, up: 2 },
    { kind: 'low', at: q.ask },
    { kind: 'chime', at: q.yes, soft: true },
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ kind: 'tick', at: q.window + 0.3 + i * 0.1 })),
    { kind: 'slide', at: q.put },
    { kind: 'low', at: q.fill },
    { kind: 'pop', at: q.latest },
    { kind: 'slide', at: q.minus },
    { kind: 'thud', at: q.close + 0.3 },
    { kind: 'chime', at: q.out },
    { kind: 'slide', at: q.drop + 0.3 },
    { kind: 'low', at: q.gone },
    { kind: 'pop', at: q.trade + 0.3 },
    { kind: 'pop', at: q.slow - 0.3, up: 2 },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.forever, mood: 'held' },
  { from: q.wm, mood: 'open' },
]
