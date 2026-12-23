// 교육 영상 "요청 제한: 토큰 버킷" 의 그림. 가운데 양동이에 토큰 다섯 개:
// 한 고객의 폭주 → 양동이 → 요청 하나에 토큰 하나 → 비면 429 → 1초에 두 개씩 → 지난 시간만큼 한꺼번에 → 고객마다.
import script from './python-rate-limit.script.js'
import {
  MONO,
  arrow,
  box,
  chip,
  color,
  curve,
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
export const images = faces('park')

export function cues(c) {
  const w = c.word
  return {
    all: w('flood', '다른'),
    bucket: c.from('bucket') - 0.2,
    five: w('bucket', '다섯'),
    spend: c.from('spend') - 0.1,
    use: w('spend', '토큰을'),
    pass: w('spend', '통과'),
    empty: c.from('empty') - 0.1,
    code429: w('empty', '사이구'),
    refill: c.from('refill') - 0.1,
    two: w('refill', '두 개씩'),
    full: w('refill', '가득'),
    burst: c.from('burst') - 0.2,
    okay: w('burst', '받아'),
    block: w('burst', '막아요'),
    code: c.from('code') - 0.2,
    come: w('code', '요청이'),
    once: w('code', '한꺼번에'),
    each: c.from('each') - 0.2,
    share: w('each', '하나를'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.2,
    r2: w('end', '채우는'),
    total: c.total,
  }
}

function bucket(ctx, x, y, n, { s = 1, tone = color.sky } = {}) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(s, s)
  ctx.beginPath()
  ctx.moveTo(-170, -190)
  ctx.lineTo(-130, 170)
  ctx.quadraticCurveTo(-126, 190, -106, 190)
  ctx.lineTo(106, 190)
  ctx.quadraticCurveTo(126, 190, 130, 170)
  ctx.lineTo(170, -190)
  ctx.closePath()
  ctx.fillStyle = color.white
  ctx.fill()
  ctx.strokeStyle = n >= 1 ? color.ink : color.warn
  ctx.lineWidth = 9
  ctx.lineJoin = 'round'
  ctx.stroke()
  const seat = [
    [-62, 130],
    [62, 130],
    [-62, 20],
    [62, 20],
    [0, -90],
  ]
  seat.forEach(([dx, dy], i) => {
    const p = Math.min(1, Math.max(0, n - i))
    if (p > 0) layer(ctx, { alpha: p }, () => dot(ctx, dx, dy, 44, tone))
  })
  ctx.restore()
}

export function draw(ctx, t, q, img) {
  sheet(ctx)
  const { on } = timers(t)

  scene(ctx, t, -1, q.bucket, () => {
    const client = (y, name, many) => {
      chip(ctx, name, 200, y, { size: 42, fill: many ? color.warn : color.ink })
      const n = many ? 9 : 2
      for (let i = 0; i < n; i++) {
        const p = (t * (many ? 0.9 : 0.35) + i / n) % 1
        dot(ctx, mix(330, 860, p), y + (many ? ((i % 3) - 1) * 26 : 0), 13, many ? color.warn : color.sky)
      }
    }
    client(300, '고객 A', true)
    client(480, '고객 B', false)
    client(620, '고객 C', false)
    box(
      ctx,
      { x: 890, y: 250, w: 330, h: 420, r: 28 },
      { fill: color.white, stroke: t > q.all ? color.warn : color.ink, width: 7, shadow: true },
    )
    text(ctx, '서버', 1055, 400, { size: 56, weight: 800, align: 'center' })
    popIn(ctx, t, q.all, 1055, 510, () => chip(ctx, '모두 느림', 1055, 510, { size: 44, fill: color.warn }))
  })

  // ── One bucket ──
  scene(ctx, t, q.bucket + 0.2, q.burst, () => {
    // Five tokens: one goes at `use`, the rest while it empties, then two come back each second.
    let n = Math.min(5, Math.max(0, (t - q.five + 0.4) * 6))
    if (t > q.use) n = 4
    if (t > q.empty) n = Math.max(0, 4 - Math.floor((t - q.empty) / 0.22))
    const e = q.empty + 0.9
    if (t > q.two) n = Math.min(5, Math.floor((t - q.two) / 0.5))
    bucket(ctx, 960, 470, n)
    layer(ctx, { alpha: on(q.five) }, () =>
      text(ctx, `토큰 ${Math.floor(n)} / 5`, 960, 735, {
        size: 46,
        weight: 800,
        align: 'center',
        fill: n >= 1 ? color.sky : color.warn,
      }),
    )
    const req = (at, y, ok) => {
      const p = on(at, 0.5)
      if (p <= 0) return
      layer(ctx, { alpha: p }, () => {
        chip(ctx, '요청', mix(150, 420, p), y, { size: 42 })
        arrow(ctx, [540, y], [760, y], on(at + 0.3, 0.3))
      })
      const out = on(at + 0.6, 0.4)
      if (ok) arrow(ctx, [1160, y], [1380, y], out)
      layer(ctx, { alpha: out }, () =>
        chip(ctx, ok ? '통과' : '429', 1530, y, {
          size: 52,
          font: ok ? undefined : MONO,
          fill: ok ? color.sky : color.warn,
        }),
      )
    }
    if (t < q.empty) req(q.spend + 0.1, 470, true)
    else if (t < q.refill) req(e - 0.4, 470, false)
    layer(ctx, { alpha: on(q.two) }, () => {
      const p = ((t - q.two) / 0.5) % 1
      if (n < 5) dot(ctx, 960, mix(130, 330, p), 36, color.sky)
      text(ctx, '1초에 2개', 1270, 230, { size: 46, weight: 800, align: 'center', fill: color.sky })
    })
  })
  note(ctx, t, 'Too Many Requests', q.code429, q.refill, { y: 840, fill: color.warn, font: MONO, size: 44 })
  note(ctx, t, '가득 차면 더 쌓이지 않아요', q.full, q.burst, { y: 840, fill: color.sky })

  // ── A burst and a flood: requests as bars, passed or not ──
  scene(ctx, t, q.burst + 0.2, q.code, () => {
    const lane = (y, name, at, n, pass, tag, good) => {
      text(ctx, name, 200, y - 30, { size: 40, weight: 800 })
      for (let i = 0; i < n; i++)
        layer(ctx, { alpha: on(at + i * 0.06, 0.2) }, () =>
          box(ctx, { x: 200 + i * 62, y, w: 44, h: 120, r: 10 }, { fill: pass(i) ? color.sky : color.warn }),
        )
      layer(ctx, { alpha: on(good ? q.okay : q.block) }, () =>
        chip(ctx, tag, 1630, y + 60, { size: 42, fill: good ? color.sky : color.warn }),
      )
    }
    lane(260, '새로고침 네 번', q.burst + 0.3, 4, () => true, '모두 통과', true)
    lane(540, '계속 쏟아짐', q.okay + 0.2, 20, (i) => i < 5 || i % 5 === 4, '대부분 거절', false)
  })
  note(ctx, t, '처음 다섯 번, 그다음은 1초에 두 번만', q.block + 0.4, q.code, { y: 780 })

  // ── The code ──
  scene(ctx, t, q.code + 0.2, q.each, () => {
    curve(ctx, [240, 270], [1680, 270], 1, { stroke: color.faint })
    const tick = (x, s, tone, at) =>
      layer(ctx, { alpha: on(at) }, () => {
        dot(ctx, x, 270, 20, tone)
        text(ctx, s, x, 215, { size: 38, weight: 700, align: 'center', fill: tone })
      })
    tick(360, '지난 요청', color.gray, q.code + 0.3)
    tick(1500, '지금 요청', color.sky, q.come)
    layer(ctx, { alpha: on(q.come + 0.3) }, () =>
      text(ctx, '1.5초 지남 → 토큰 3개', 930, 350, { size: 46, weight: 800, align: 'center', fill: color.sky }),
    )
    layer(ctx, { alpha: on(q.once - 0.6) }, () => {
      box(ctx, { x: 200, y: 430, w: 1520, h: 290, r: 22 }, { fill: color.ink })
      const f = { size: 40, font: MONO, weight: 600 }
      text(ctx, 'tokens = min(capacity,', 250, 515, { ...f, fill: color.white })
      text(ctx, 'tokens + (now - last) * refill_per_sec)', 250 + 13 * 24, 585, { ...f, fill: color.skyMid })
      text(ctx, 'last = now', 250, 660, { ...f, fill: color.white })
    })
  })

  // ── One each ──
  scene(ctx, t, q.each + 0.2, q.bye, () => {
    const one = on(q.share, 0.5)
    layer(ctx, { alpha: 1 - one }, () =>
      ['A', 'B', 'C'].forEach((s, i) => {
        const x = 400 + i * 560
        bucket(ctx, x, 430, i === 0 ? 0 : 5, { s: 0.85 })
        chip(ctx, `고객 ${s}`, x, 680, { size: 42, fill: i === 0 ? color.warn : color.sky })
      }),
    )
    layer(ctx, { alpha: one }, () => {
      bucket(ctx, 960, 400, 0)
      ;['A', 'B', 'C'].forEach((s, i) => chip(ctx, `고객 ${s}`, 680 + i * 280, 680, { size: 42, fill: color.warn }))
    })
  })
  note(ctx, t, 'A 만 잠깐 막혀요', q.each + 0.6, q.share, { y: 810, fill: color.sky })
  note(ctx, t, 'A 때문에 모두 막혀요', q.share + 0.4, q.bye, { y: 810, fill: color.warn })

  rules(ctx, t, [
    { at: q.r1, head: '양동이 크기', word: '잠깐 봐줄 양', code: 'capacity = 5' },
    { at: q.r2, head: '채우는 속도', word: '평소에 허락할 양', code: 'refill_per_sec = 2' },
  ])
  host(ctx, t, img, '박지훈 · 백엔드', q.bucket, q.bye)
}
export const poster = (q) => q.code429 + 0.6

export function sounds(q) {
  return [
    { kind: 'thud', at: q.all },
    ...[0, 1, 2, 3, 4].map((i) => ({ kind: 'pop', at: q.five - 0.3 + i * 0.16, up: i })),
    { kind: 'slide', at: q.spend + 0.4 },
    { kind: 'chime', at: q.pass, soft: true },
    ...[0, 1, 2, 3].map((i) => ({ kind: 'tick', at: q.empty + 0.22 * (i + 1) })),
    { kind: 'thud', at: q.code429 },
    ...[1, 2, 3, 4, 5].map((i) => ({ kind: 'pop', at: q.two + i * 0.5, up: i })),
    { kind: 'chime', at: q.okay, soft: true },
    { kind: 'low', at: q.block },
    { kind: 'pop', at: q.come },
    { kind: 'type', at: q.once - 0.6, letters: 30 },
    { kind: 'low', at: q.share },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'held' },
  { from: q.bucket, mood: 'calm' },
  { from: q.code, mood: 'open' },
]
