// 교육 영상 "행 저장과 열 저장" 의 그림. 위는 주문 표, 아래는 디스크에 놓인 순서:
// 행으로 적으면 금액을 보려고 다 읽음 → 열로 모으면 금액만 → 압축 · 최소와 최대 → 한 건은 행이 편함.
import script from './columnar-storage.script.js'
import {
  MONO,
  arrive,
  box,
  chip,
  clamp,
  color,
  layer,
  mix,
  note,
  pop,
  rules,
  teacher,
  text,
  timers,
  W,
} from '../draw.js'

export { script }
export const images = {
  haneul: 'src/assets/sprites/haneul-neutral.webp',
  haneulSmile: 'src/assets/sprites/haneul-smile.webp',
}

const HEAD = ['번호', '날짜', '주소', '금액']
const ROWS = [
  ['101', '12-01', '수원', '12,000'],
  ['102', '12-01', '수원', '8,500'],
  ['103', '12-02', '판교', '31,000'],
  ['104', '12-02', '강남', '4,900'],
]
const TINT = ['#e3e8ec', '#d3dce3', '#c3cfd8', color.sky]

export function cues(c) {
  const w = c.word
  return {
    sum: w('ask', '금액만'),
    row: c.from('row') - 0.2,
    lay: w('row', '주문 번호'),
    all: c.from('all'),
    read: w('all', '처음부터'),
    readEnd: c.to('all'),
    col: c.from('col') - 0.1,
    gather: w('col', '같은'),
    only: c.from('only'),
    skip: w('only', '나머지는'),
    pack: c.from('pack') - 0.2,
    city: w('pack', '같은 도시가'),
    short: w('pack', '도시 하나와'),
    range: c.from('range') - 0.2,
    mm: w('range', '가장'),
    miss: w('range', '찾는'),
    but: c.from('but') - 0.2,
    one: w('but', '통째로'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.2,
    r2: w('end', '열 몇'),
    total: c.total,
  }
}

const COLS = [180, 200, 180, 230]
function table(ctx, x, y, hot, line = -1) {
  const w = 790
  box(ctx, { x, y, w, h: 420, r: 24 }, { fill: color.white, stroke: color.faint, shadow: true })
  let cx = x
  HEAD.forEach((h, c) => {
    if (c === 3 && hot > 0)
      layer(ctx, { alpha: hot }, () =>
        box(ctx, { x: cx + 6, y: y + 12, w: COLS[c] - 18, h: 396, r: 16 }, { fill: color.skySoft }),
      )
    text(ctx, h, cx + COLS[c] / 2, y + 62, { size: 34, weight: 700, align: 'center', fill: color.gray })
    ROWS.forEach((r, i) =>
      text(ctx, r[c], cx + COLS[c] / 2, y + 142 + i * 78, {
        size: 38,
        font: MONO,
        weight: 600,
        align: 'center',
        fill: c === 3 && hot > 0.5 ? color.sky : color.ink,
      }),
    )
    cx += COLS[c]
  })
  if (line >= 0)
    box(ctx, { x: x + 12, y: y + 92 + line * 78, w: w - 24, h: 72, r: 14 }, { stroke: color.sky, width: 6 })
}

/** The 16 cells as they lie on disk: `p` moves them from row order to column order. */
const CELL = { w: 106, h: 96 }
const spot = (k) => 112 + k * CELL.w
function disk(ctx, y, p, seen, look = () => ({})) {
  ROWS.forEach((r, i) =>
    r.forEach((v, c) => {
      const from = i * 4 + c
      const k = mix(from, c * 4 + i, p)
      const o = look(Math.round(p > 0.5 ? c * 4 + i : from), c)
      layer(ctx, { alpha: seen(from) * (o.alpha ?? 1) }, () => {
        const lift = Math.sin(p * Math.PI) * (c - 1.5) * 34
        box(
          ctx,
          { x: spot(k) + 3, y: y + lift, w: CELL.w - 6, h: CELL.h, r: 12 },
          { fill: TINT[c], stroke: o.read ? color.ink : undefined, width: 5 },
        )
        text(ctx, v, spot(k) + CELL.w / 2, y + lift + 58, {
          size: 25,
          font: MONO,
          weight: 700,
          align: 'center',
          fill: c === 3 ? color.white : color.ink,
        })
      })
    }),
  )
}

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const { on, during } = timers(t)
  const bye = on(q.bye, 0.8)

  const intro = 1 - on(q.pack, 0.4)
  const shift = on(q.row, 0.7)
  layer(ctx, { alpha: intro }, () => {
    table(ctx, mix(240, 565, shift), mix(250, 90, shift), on(q.sum))
    if (shift > 0) {
      const p = on(q.gather, 1.2)
      layer(ctx, { alpha: shift }, () => {
        text(ctx, '디스크에 놓인 순서', 112, 610, { size: 34, weight: 700, fill: color.gray })
        layer(ctx, { alpha: 1 - on(q.col) }, () => chip(ctx, 'CSV · 행 저장', 1650, 598, { size: 38 }))
        layer(ctx, { alpha: on(q.col) }, () => chip(ctx, 'Parquet · 열 저장', 1620, 598, { size: 38, fill: color.sky }))
      })
      const head = clamp((t - q.read) / Math.max(0.5, q.readEnd - q.read - 0.2), 0, 1) * 16
      const reading = t > q.all && t < q.col
      const part = on(q.only)
      disk(
        ctx,
        650,
        p,
        (k) => on(q.lay + k * 0.13, 0.25),
        (k, c) => ({
          read: (reading && k < head) || (part > 0.5 && c === 3),
          alpha: c === 3 ? 1 : 1 - on(q.skip) * 0.7,
        }),
      )
    }
  })
  note(ctx, t, '16칸을 다 읽어요', q.read + 1, q.col, { y: 840, fill: color.warn })
  note(ctx, t, '4칸만 읽어요', q.skip, q.pack, { y: 840, fill: color.sky })

  // ── Packing ──
  layer(ctx, { alpha: during(q.pack + 0.2, q.range, 0.45) }, () => {
    const p = on(q.short, 0.7)
    text(ctx, '주소 열', 960, 250, { size: 42, weight: 800, align: 'center', fill: color.gray })
    for (let i = 0; i < 5; i++)
      layer(ctx, { alpha: arrive(t, q.pack + 0.4 + i * 0.15) * (1 - p) }, () => {
        const x = mix(280 + i * 280, 840, p)
        box(ctx, { x, y: 320, w: 240, h: 140, r: 22 }, { fill: color.white, stroke: color.sky, width: 5, shadow: true })
        text(ctx, '수원', x + 120, 408, { size: 54, weight: 800, align: 'center' })
      })
    layer(ctx, { alpha: p, scale: pop(t, q.short + 0.3), x: 960, y: 390 }, () => {
      box(
        ctx,
        { x: 660, y: 310, w: 600, h: 160, r: 26 },
        { fill: color.skySoft, stroke: color.sky, width: 7, shadow: true },
      )
      text(ctx, '수원 × 5', 960, 414, { size: 72, weight: 800, align: 'center', fill: color.sky })
    })
  })
  note(ctx, t, '같은 값이 이어지면 짧게 적어요', q.short + 0.6, q.range, { y: 620, fill: color.sky, size: 46 })

  // ── The smallest and the largest of each piece ──
  layer(ctx, { alpha: during(q.range + 0.2, q.but, 0.45) }, () => {
    const miss = on(q.miss, 0.5)
    layer(ctx, { alpha: miss }, () => {
      text(ctx, '찾는 값', 690, 212, { size: 40, weight: 700, align: 'right', fill: color.gray })
      chip(ctx, '금액 > 100,000', 960, 200, { size: 48, font: MONO })
    })
    ;[
      ['조각 1', '500', '48,000', false],
      ['조각 2', '900', '230,000', true],
      ['조각 3', '1,200', '77,000', false],
    ].forEach(([name, lo, hi, hit], i) => {
      const x = 130 + i * 570
      layer(ctx, { alpha: arrive(t, q.range + 0.3 + i * 0.2) * (hit ? 1 : 1 - miss * 0.5) }, () => {
        box(
          ctx,
          { x, y: 300, w: 520, h: 380, r: 28 },
          { fill: color.white, stroke: hit && miss > 0.5 ? color.sky : color.faint, width: 7, shadow: true },
        )
        text(ctx, name, x + 260, 370, { size: 44, weight: 800, align: 'center' })
        layer(ctx, { alpha: on(q.mm + i * 0.1) }, () => {
          const line = (y, a, b) => {
            text(ctx, a, x + 50, y, { size: 36, weight: 700, fill: color.gray })
            text(ctx, b, x + 470, y, { size: 44, font: MONO, weight: 700, align: 'right', fill: color.sky })
          }
          line(460, '가장 작은 값', lo)
          line(535, '가장 큰 값', hi)
        })
        layer(ctx, { alpha: on(q.miss + 0.5) }, () =>
          chip(ctx, hit ? '열어 봄' : '건너뜀', x + 260, 618, { size: 40, fill: hit ? color.sky : color.gray }),
        )
      })
    })
  })

  // ── One order, whole ──
  layer(ctx, { alpha: during(q.but + 0.2, q.bye, 0.45) }, () => {
    table(ctx, 565, 70, 0, 1)
    const order = (y, name, good, column) => {
      text(ctx, name, 112, y - 20, { size: 36, weight: 800, fill: good ? color.sky : color.gray })
      disk(
        ctx,
        y,
        column ? 1 : 0,
        () => 1,
        (k) => {
          const mine = column ? k % 4 === 1 : k >= 4 && k < 8
          const lit = on(q.one)
          return { read: mine && lit > 0.5, alpha: mine ? 1 : 1 - lit * 0.7 }
        },
      )
    }
    order(560, '행 저장: 한곳에 붙어 있어요', true, false)
    order(740, '열 저장: 네 군데에 흩어져요', false, true)
  })

  rules(ctx, t, [
    { at: q.r1, head: '한 건씩 다루면', word: '행 저장', code: 'PostgreSQL · CSV' },
    { at: q.r2, head: '열 몇 개로 많이 계산하면', word: '열 저장', code: 'Parquet' },
  ])
  teacher(
    ctx,
    t,
    bye > 0 ? img.haneulSmile : img.haneul,
    '김하늘 · 데이터 엔지니어',
    bye > 0 ? bye : 1 - on(q.row, 0.7),
  )
}
export const poster = (q) => q.skip + 1

export function sounds(q) {
  return [
    { kind: 'pop', at: q.sum },
    { kind: 'slide', at: q.row },
    ...Array.from({ length: 8 }, (_, i) => ({ kind: 'tick', at: q.lay + i * 0.26 })),
    { kind: 'slide', at: q.read },
    { kind: 'low', at: q.read + 1 },
    { kind: 'slide', at: q.gather },
    { kind: 'chime', at: q.gather + 1.1, soft: true },
    { kind: 'pop', at: q.only },
    { kind: 'chime', at: q.skip },
    ...[0, 1, 2, 3, 4].map((i) => ({ kind: 'tick', at: q.pack + 0.4 + i * 0.15 })),
    { kind: 'slide', at: q.short },
    { kind: 'pop', at: q.mm },
    { kind: 'tick', at: q.miss + 0.5 },
    { kind: 'pop', at: q.one },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.all, mood: 'held' },
  { from: q.gather, mood: 'open' },
]
