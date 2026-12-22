// 면접 깊이 공부 영상의 공통 틀: 질문 카드로 열고, 위에 답의 뼈대를 켜 두고, 끝에 뼈대만 다시 보여 줘요.
// 영상마다 다른 것은 가운데 그림 (body) 이에요.
import {
  MONO,
  arrive,
  box,
  chip,
  clamp,
  color,
  faces,
  hexMix,
  host,
  layer,
  mix,
  popIn,
  ramp,
  scene,
  sheet,
  text,
  timers,
  widthOf,
} from './draw.js'

/** The parts of the answer along the top: the one being told is blue, the told ones stay ticked. */
function rail(ctx, t, parts, from, to) {
  const a = ramp(t, from, 0.5) * (1 - ramp(t, to, 0.4))
  if (a <= 0) return
  const now = parts.findLastIndex((p) => t >= p.at)
  layer(ctx, { alpha: a }, () => {
    const f = { size: 34, weight: 700 }
    const wide = parts.map((p) => widthOf(ctx, p.label, f) + 60)
    let x = 960 - (wide.reduce((s, w) => s + w, 0) + (parts.length - 1) * 44) / 2
    parts.forEach((p, i) => {
      const lit = i === now ? ramp(t, p.at, 0.35) : 0
      if (i) box(ctx, { x: x - 34, y: 97, w: 24, h: 6, r: 3 }, { fill: i <= now ? color.sky : color.faint })
      box(
        ctx,
        { x, y: 68, w: wide[i], h: 64, r: 32 },
        {
          fill: i < now ? color.skySoft : hexMix(color.white, color.sky, lit),
          stroke: i <= now ? color.sky : color.faint,
          width: 3,
        },
      )
      text(ctx, p.label, x + wide[i] / 2, 112, {
        ...f,
        align: 'center',
        fill: i < now ? color.sky : lit > 0.5 ? color.white : color.gray,
      })
      x += wide[i] + 44
    })
  })
}

/** Ways side by side. { at, head, plus, minus, lit (0..1), dim (0..1), draw(ctx, x, y, w) }. */
export function ways(ctx, t, items, { y = 200, h = 560, art = 210 } = {}) {
  const gap = 40
  const w = (1680 - gap * (items.length - 1)) / items.length
  items.forEach((it, i) =>
    layer(ctx, { alpha: arrive(t, it.at) * (1 - (it.dim ?? 0) * 0.65) }, () => {
      const x = 120 + i * (w + gap)
      const lit = it.lit ?? 0
      box(
        ctx,
        { x, y, w, h, r: 28 },
        {
          fill: hexMix(color.white, '#e9f5fd', lit),
          stroke: hexMix(color.faint, color.sky, lit),
          width: 6,
          shadow: true,
        },
      )
      text(ctx, it.head, x + w / 2, y + 74, { size: 46, weight: 800, align: 'center' })
      if (it.draw) it.draw(ctx, x, y + 110, w, art)
      const lines = [
        [it.plus, color.sky, it.plusAt ?? it.at + 0.4],
        [it.minus, color.warn, it.minusAt ?? it.at + 1],
      ].filter(([s]) => s)
      lines.forEach(([s, tone, at], k) =>
        layer(ctx, { alpha: ramp(t, at, 0.4) }, () => {
          const cy = y + h - 60 - (lines.length - 1 - k) * 92
          const size = Math.min(38, (38 * (w - 90)) / widthOf(ctx, s, { size: 38, weight: 700 }))
          chip(ctx, s, x + w / 2, cy, { size, fill: tone })
        }),
      )
    }),
  )
}

/** A bar with its name on the left and a number on the right. `p` (0..1) of the width. */
export function bar(ctx, { x, y, w, h = 60, name, p, value, tone = color.sky, left = 250 }) {
  text(ctx, name, x + left - 24, y + h / 2 + 14, { size: 40, weight: 700, align: 'right' })
  box(ctx, { x: x + left, y, w: Math.max(14, (w - left) * clamp(p)), h, r: 12 }, { fill: tone })
  if (value)
    text(ctx, value, x + left + Math.max(14, (w - left) * clamp(p)) + 22, y + h / 2 + 15, {
      size: 42,
      font: MONO,
      weight: 700,
      fill: tone,
    })
}

/** A black strip of code. */
export function code(ctx, lines, x, y, w, { size = 40, hot = [] } = {}) {
  box(ctx, { x, y, w, h: lines.length * size * 1.6 + 48, r: 20 }, { fill: color.ink })
  lines.forEach((l, i) =>
    text(ctx, l, x + 40, y + 34 + size + i * size * 1.6, {
      size,
      font: MONO,
      weight: 600,
      fill: hot.includes(i) ? color.skyMid : color.white,
    }),
  )
}

/**
 * o: { script, name (선생님 · 직책), question: [한두 줄], weak: { text, word } (약한 답),
 *      rail: [[줄 id, 이름]], bones: [[끝 줄의 낱말, 이름, 덧붙임]], cues: (word, from) => {…},
 *      body: (ctx, t, q, tools) => void, sounds: (q) => […], poster: (q) => 초 }
 */
export function interview(o) {
  const ids = o.script.lines.map((l) => l.id)
  return {
    images: faces(o.script.teacher),
    cues(c) {
      const q = { ...o.cues(c.word, c.from) }
      // When each line begins: q._id.
      ids.forEach((id) => (q[`_${id}`] = id === ids[0] ? 0.3 : c.from(id) - 0.15))
      q._weak = o.weak ? c.word(ids[0], o.weak.word) : 0
      o.bones.forEach(([w], i) => (q[`_bone${i}`] = c.word('end', w) - 0.1))
      q.total = c.total
      return q
    },
    draw(ctx, t, q, img) {
      sheet(ctx)
      const T = timers(t)
      const bye = q._end - 0.25
      // The question, as an interviewer would put it.
      scene(ctx, t, -1, q[`_${ids[1]}`], () => {
        const tall = o.question.length * 86 + 120
        box(
          ctx,
          { x: 110, y: 200, w: 1110, h: tall, r: 32 },
          { fill: color.white, stroke: color.ink, width: 5, shadow: true },
        )
        chip(ctx, '면접 질문', 270, 200, { size: 38 })
        o.question.forEach((l, i) =>
          text(ctx, l, 170, 330 + i * 86, {
            size: Math.min(64, (64 * 990) / widthOf(ctx, l, { size: 64, weight: 800 })),
            weight: 800,
          }),
        )
        if (o.weak) {
          const y = 200 + tall + 90
          popIn(ctx, t, q._weak, 665, y, () => chip(ctx, o.weak.text, 665, y, { size: 46, fill: color.gray }))
          const cut = T.on(q._weak + 1.1, 0.5)
          const w = widthOf(ctx, o.weak.text, { size: 46, weight: 700 }) + 90
          if (cut > 0) box(ctx, { x: 665 - w / 2, y: y - 4, w: w * cut, h: 9, r: 4 }, { fill: color.warn })
        }
      })
      rail(
        ctx,
        t,
        o.rail.map(([id, label]) => ({ at: q[`_${id}`], label })),
        q[`_${ids[1]}`],
        bye,
      )
      o.body(ctx, t, q, { ...T, S: (a, b, fn) => scene(ctx, t, q[`_${a}`] + 0.2, b ? q[`_${b}`] : bye, fn) })
      // The bones of the answer.
      const n = o.bones.length
      const h = Math.min(150, 680 / n)
      layer(ctx, { alpha: ramp(t, bye + 0.2) }, () => chip(ctx, '답의 뼈대', 230, 120, { size: 38, fill: color.ink }))
      o.bones.forEach(([, label, sub], i) => {
        const at = Math.max(bye + 0.3, q[`_bone${i}`])
        layer(ctx, { alpha: ramp(t, at, 0.4) }, () => {
          const y = 180 + i * h
          box(
            ctx,
            { x: mix(80, 110, arrive(t, at)), y, w: 1090, h: h - 20, r: 22 },
            { fill: color.white, stroke: color.faint, width: 4, shadow: true },
          )
          const mid = y + (h - 20) / 2
          text(ctx, `${i + 1}`, 175, mid + 20, { size: 54, weight: 800, align: 'center', fill: color.sky })
          text(ctx, label, 240, mid + 17, { size: 48, weight: 800 })
          if (sub) text(ctx, sub, 1160, mid + 14, { size: 36, weight: 600, align: 'right', fill: color.gray })
        })
      })
      host(ctx, t, img, o.name, q[`_${ids[1]}`], bye)
    },
    poster: () => 3.4,
    sounds: (q) => [
      { kind: 'thud', at: 0.4 },
      ...(o.weak ? [{ kind: 'low', at: q._weak + 1.1 }] : []),
      ...o.rail.map(([id], i) => ({ kind: 'tick', at: q[`_${id}`], up: i })),
      ...o.bones.map((_, i) => ({ kind: 'pop', at: Math.max(q._end + 0.05, q[`_bone${i}`]), up: i })),
      ...(o.sounds?.(q) ?? []),
    ],
    music: (q) => [
      { from: 0, mood: 'held' },
      { from: q[`_${ids[1]}`], mood: 'calm' },
      { from: q[`_${o.turn ?? 'end'}`], mood: 'open' },
    ],
  }
}
