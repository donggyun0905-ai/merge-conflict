// Drawing helpers for lesson films: time, easing, text and the game's look on a 1920 × 1080 canvas.
export const W = 1920
export const H = 1080
/** Captions sit under this line; films keep everything above it. */
export const FLOOR = 930

export const color = {
  paper: '#f3f9fd',
  white: '#ffffff',
  ink: '#121417',
  gray: '#6b7782',
  faint: '#d5e2ec',
  sky: '#2f8fd0',
  skyMid: '#8fcdf0',
  skySoft: '#cfe8f8',
  warn: '#b7741f',
  warnSoft: '#f7ebd8',
}
export const SANS = "'Pretendard Variable', Pretendard, sans-serif"
export const MONO = "'JetBrains Mono', D2Coding, 'Pretendard Variable', 'Noto Color Emoji', monospace"

export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const mix = (a, b, p) => a + (b - a) * p
/** 0 → 1 over `len` seconds from `from`, eased at both ends. */
export const ramp = (t, from, len = 0.6) => {
  const p = clamp((t - from) / len)
  return p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2
}
/** 0 → 1, fast then settling (things that arrive). */
export const arrive = (t, from, len = 0.5) => 1 - (1 - clamp((t - from) / len)) ** 3
/** 0 → 1 with a small overshoot (things that pop in). */
export const pop = (t, from, len = 0.45) => {
  const p = clamp((t - from) / len)
  return p === 0 ? 0 : 1 + 2.4 * (p - 1) ** 3 + 1.4 * (p - 1) ** 2
}
/** Rects ({ x, y, w, h, … }) part way between two others, number by number. */
export const between = (a, b, p) => Object.fromEntries(Object.keys(a).map((k) => [k, mix(a[k], b[k], p)]))

export function hexMix(a, b, p) {
  const n = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const [x, y] = [n(a), n(b)]
  return `rgb(${x.map((v, i) => Math.round(mix(v, y[i], p))).join(',')})`
}

/** Draw with an opacity, and optionally scaled about a point; the state is put back after. */
export function layer(ctx, { alpha = 1, scale = 1, x = 0, y = 0 }, draw) {
  if (alpha <= 0.002 || scale <= 0.002) return
  ctx.save()
  ctx.globalAlpha *= clamp(alpha)
  if (scale !== 1) {
    ctx.translate(x, y)
    ctx.scale(scale, scale)
    ctx.translate(-x, -y)
  }
  draw()
  ctx.restore()
}

export function box(ctx, { x, y, w, h, r = 18 }, { fill, stroke, width = 3, dash, shadow } = {}) {
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2))
  if (shadow) {
    // A fading box would show its own shadow through itself, so the shadow goes first.
    ctx.shadowColor = `rgba(28, 74, 110, ${0.16 * ctx.globalAlpha ** 4})`
    ctx.shadowBlur = 34
    ctx.shadowOffsetY = 12
  }
  if (fill) {
    ctx.fillStyle = fill
    ctx.fill()
  }
  ctx.shadowColor = 'transparent'
  if (stroke) {
    ctx.strokeStyle = stroke
    ctx.lineWidth = width
    if (dash) ctx.setLineDash(dash)
    ctx.stroke()
  }
  ctx.restore()
}

export function text(ctx, s, x, y, { size = 36, weight = 600, fill = color.ink, align = 'left', font = SANS } = {}) {
  ctx.font = `${weight} ${size}px ${font}`
  // A hair of spacing turns off the code font's joined glyphs, so <= stays two characters as typed.
  ctx.letterSpacing = font === MONO ? '0.01px' : '0px'
  ctx.fillStyle = fill
  ctx.textAlign = align
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(s, x, y)
}
export function widthOf(ctx, s, { size = 36, weight = 600, font = SANS } = {}) {
  ctx.font = `${weight} ${size}px ${font}`
  ctx.letterSpacing = font === MONO ? '0.01px' : '0px'
  return ctx.measureText(s).width
}

/** A rounded label around its text; `x` is its middle unless `align` says left. */
export function chip(ctx, s, x, y, o = {}) {
  const { size = 32, fill = color.ink, ink = color.white, stroke, align = 'center', font = SANS, weight = 700 } = o
  const w = widthOf(ctx, s, { size, weight, font }) + size * 1.3
  const h = size * 1.75
  const left = align === 'center' ? x - w / 2 : x
  box(ctx, { x: left, y: y - h / 2, w, h, r: h / 2 }, { fill, stroke })
  text(ctx, s, left + size * 0.65, y + size * 0.36, { size, weight, fill: ink, font })
  return { x: left, y: y - h / 2, w, h }
}

/** A person's face in a ring (their sprite, cropped to the head). */
export function face(ctx, img, x, y, r, ring) {
  ctx.save()
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = color.skySoft
  ctx.fill()
  ctx.clip()
  const s = (r * 2) / 430
  ctx.drawImage(img, x - 400 * s, y - 215 * s, 800 * s, 1200 * s)
  ctx.restore()
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.strokeStyle = ring
  ctx.lineWidth = Math.max(4, r * 0.09)
  ctx.stroke()
}

/** Part `p` of a cubic curve, as commit lines are drawn. */
export function curve(ctx, [x0, y0], [x1, y1], p, { stroke, width = 8 }) {
  if (p <= 0) return
  const mid = (x0 + x1) / 2
  ctx.save()
  ctx.beginPath()
  const n = 48
  for (let i = 0; i <= n * p; i++) {
    const u = i / n
    const v = 1 - u
    const x = v ** 3 * x0 + 3 * v * v * u * mid + 3 * v * u * u * mid + u ** 3 * x1
    const y = v ** 3 * y0 + 3 * v * v * u * y0 + 3 * v * u * u * y1 + u ** 3 * y1
    if (i) ctx.lineTo(x, y)
    else ctx.moveTo(x, y)
  }
  ctx.strokeStyle = stroke
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke()
  ctx.restore()
}
/** A straight line with a head, drawn up to part `p`. */
export function arrow(ctx, [x0, y0], [x1, y1], p, { stroke = color.sky, width = 8, dash } = {}) {
  if (p <= 0) return
  const a = Math.atan2(y1 - y0, x1 - x0)
  const x = mix(x0, x1, p)
  const y = mix(y0, y1, p)
  const h = width * 3.2
  ctx.save()
  ctx.strokeStyle = stroke
  ctx.fillStyle = stroke
  ctx.lineWidth = width
  ctx.lineCap = 'round'
  if (dash) ctx.setLineDash(dash)
  ctx.beginPath()
  ctx.moveTo(x0, y0)
  ctx.lineTo(x - Math.cos(a) * h * 0.7, y - Math.sin(a) * h * 0.7)
  ctx.stroke()
  ctx.beginPath()
  ctx.moveTo(x, y)
  ctx.lineTo(x - Math.cos(a - 0.5) * h, y - Math.sin(a - 0.5) * h)
  ctx.lineTo(x - Math.cos(a + 0.5) * h, y - Math.sin(a + 0.5) * h)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}
export function dot(ctx, x, y, r, fill, ring = color.white) {
  if (r <= 0) return
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = fill
  ctx.fill()
  ctx.lineWidth = r * 0.3
  ctx.strokeStyle = ring
  ctx.stroke()
}

/** The terminal: a black strip whose command types itself; `out` lines follow. rows: { cmd | out, at, warn }. */
export function terminal(ctx, t, { x, y, w, rows, size = 34, prompt = '$' }) {
  const from = x + size * (1.7 + prompt.length * 0.6)
  const lh = size * 1.6
  const seen = rows.filter((r) => t >= r.at)
  // It grows a line as each row comes.
  const h = lh * (1 + rows.slice(1).reduce((n, r) => n + arrive(t, r.at - 0.15, 0.3), 0)) + size * 0.9
  box(ctx, { x, y, w, h, r: 16 }, { fill: color.ink })
  seen.forEach((r) => {
    const by = y + size * 0.45 + lh * rows.indexOf(r) + size * 1.12
    if (r.cmd) {
      const n = Math.floor((t - r.at) * TYPE_SPEED)
      text(ctx, prompt, x + size, by, { size, font: MONO, weight: 700, fill: color.skyMid })
      const s = r.cmd.slice(0, n)
      text(ctx, s, from, by, { size, font: MONO, weight: 500, fill: color.white })
      if (n < r.cmd.length) {
        ctx.fillStyle = color.skyMid
        ctx.fillRect(from + widthOf(ctx, s, { size, font: MONO, weight: 500 }) + 3, by - size * 0.85, 4, size * 1.1)
      }
    } else text(ctx, r.out, x + size, by, { size, font: MONO, weight: 600, fill: r.warn ? '#f0b26a' : '#b9c7d3' })
  })
  return h
}
/** The film's teacher at the right edge, `p` of the way in (0 = off the picture), with their name. */
export function teacher(ctx, t, img, name, p) {
  if (p <= 0) return
  const x = (1 - p) * 700
  ctx.drawImage(img, 1275 + x, 150 + Math.sin(t * 1.3) * 3, 740, 1110)
  layer(ctx, { alpha: p }, () => chip(ctx, name, 1640 + x, 868, { size: 32 }))
}

/** `on(from)` = 0 → 1 from a moment; `during(from, to)` = in, then out again. */
export const timers = (t) => {
  const on = (from, len = 0.35) => ramp(t, from, len)
  return { on, during: (from, to, len = 0.35) => on(from, len) * (1 - on(to, len)) }
}

/** A label under the picture, there from one moment to another. */
export function note(ctx, t, s, from, to, { x = 960, y = 870, size = 42, ...o } = {}) {
  const { during } = timers(t)
  layer(ctx, { alpha: during(from, to), scale: pop(t, from), x, y }, () => chip(ctx, s, x, y, { size, ...o }))
}

/** What to remember, beside the teacher at the end. items: { at, head, word, code?, mono? }, two or three. */
export function rules(ctx, t, items) {
  const h = items.length > 2 ? 200 : 270
  items.forEach(({ at, head, word, code, mono }, i) =>
    layer(ctx, { alpha: ramp(t, at, 0.45) }, () => {
      const x = mix(60, 110, arrive(t, at))
      const y = (items.length > 2 ? 160 : 190) + i * (h + (items.length > 2 ? 30 : 50))
      const top = items.length > 2 ? 64 : 92
      box(ctx, { x, y, w: 1080, h, r: 26 }, { fill: color.white, stroke: color.faint, shadow: true })
      text(ctx, head, x + 56, y + top, { size: 40, weight: 700, fill: color.gray })
      text(ctx, word, x + 56, y + top + 76, {
        size: 56,
        weight: 800,
        fill: color.sky,
        font: mono ? MONO : SANS,
      })
      // Words in Korean read better in the plain font.
      if (code && items.length < 3)
        text(ctx, code, x + 56, y + top + 134, {
          size: 34,
          font: /[가-힣]/.test(code) ? SANS : MONO,
          fill: color.gray,
        })
    }),
  )
}

/** A machine or a place: a white card with its name on top; `lit` (0..1) turns it blue. */
export function place(ctx, r, name, { lit = 0, tone = color.ink, under, size = 38, stroke } = {}) {
  box(
    ctx,
    { r: 26, ...r },
    {
      fill: hexMix(color.white, '#e9f5fd', lit),
      stroke: stroke ?? hexMix(color.faint, color.sky, lit),
      width: 5,
      shadow: true,
    },
  )
  if (name) chip(ctx, name, r.x + r.w / 2, r.y + 60, { size, fill: tone })
  if (under) text(ctx, under, r.x + r.w / 2, r.y + 128, { size: 30, align: 'center', fill: color.gray })
}

/** A query in a black strip. parts: { s, on, off?, line?, hot? }: each opens its own room when it comes. */
export function query(ctx, t, { x, y, w, h, parts, size = 34 }) {
  box(ctx, { x, y, w, h, r: 16 }, { fill: color.ink })
  const f = { size, font: MONO, weight: 600 }
  const lines = [0, 1].map((n) => parts.filter((p) => (p.line ?? 0) === n))
  lines.forEach((row, n) => {
    let cx = x + size
    for (const p of row) {
      const here = arrive(t, p.on, 0.45) * (p.off === undefined ? 1 : 1 - ramp(t, p.off, 0.4))
      if (here <= 0) continue
      const full = widthOf(ctx, p.s, f)
      layer(ctx, { alpha: here ** 2 }, () =>
        text(ctx, p.s, cx, y + size * 1.55 + n * size * 1.55, { ...f, fill: p.hot ? color.skyMid : color.white }),
      )
      cx += full * here
    }
  })
}

/** Letters a second in the terminal. */
export const TYPE_SPEED = 30

/** When each line of the script is said, and the moment a word in it is reached (by its share of the letters). */
export function clock(script, lengths, lead = 0.7) {
  const lines = []
  let t = lead
  for (const l of script.lines) {
    const len = lengths[l.id] ?? 3
    lines.push({ ...l, start: t, end: t + len, len })
    t += len + l.gap
  }
  const byId = Object.fromEntries(lines.map((l) => [l.id, l]))
  return {
    lines,
    total: t,
    from: (id) => byId[id].start,
    to: (id) => byId[id].end,
    word: (id, w) => {
      const said = byId[id].say ?? byId[id].text
      const at = said.indexOf(w)
      if (at < 0) throw new Error(`${id}: "${w}" 가 대사에 없어요`)
      return byId[id].start + (at / said.length) * byId[id].len
    },
  }
}

/** The teacher's two pictures, for a film's `images`. */
export const faces = (who) => ({
  calm: `src/assets/sprites/${who}-neutral.webp`,
  smile: `src/assets/sprites/${who}-smile.webp`,
})
/** An empty sheet to draw on. */
export function sheet(ctx) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, H)
}
/** The teacher opens the film, walks off at `leave` and is back, smiling, at `bye`. */
export function host(ctx, t, img, name, leave, bye) {
  const back = ramp(t, bye, 0.8)
  teacher(ctx, t, back > 0 ? img.smile : img.calm, name, back > 0 ? back : 1 - ramp(t, leave, 0.7))
}
/** One part of the film: fades in at `from` and out at `to`. */
export function scene(ctx, t, from, to, fn, len = 0.45) {
  layer(ctx, { alpha: timers(t).during(from, to, len) }, fn)
}
/** Pops in at `at` around its own middle. */
export function popIn(ctx, t, at, x, y, fn) {
  layer(ctx, { alpha: ramp(t, at, 0.35), scale: pop(t, at), x, y }, fn)
}
