// 위키 영상의 공통 틀: 선생님이 열고, 가운데 그림 (body) 이 나오고, 끝에 기억할 것 두세 개.
// 영상마다 쓰는 것은 cues · body · rules · sounds 뿐이에요. 줄이 시작하는 때는 q._<줄 id>.
import { arrive, box, chip, color, faces, host, layer, rules, scene, sheet, text, timers } from './draw.js'

/**
 * o: { script, name (선생님 · 직책), title: [한두 줄], sub, cues: (word, from) => {…},
 *      body: (ctx, t, q, { on, during, S }) => void, rules: [[끝 줄의 낱말, 머리, 말, 코드?]],
 *      turn (음악이 밝아지는 줄), poster: (q) => 초, sounds: (q) => […] }
 */
export function lecture(o) {
  const ids = o.script.lines.map((l) => l.id)
  return {
    images: faces(o.script.teacher),
    cues(c) {
      const q = { ...o.cues(c.word, c.from) }
      ids.forEach((id) => (q[`_${id}`] = id === ids[0] ? 0.3 : c.from(id) - 0.15))
      o.rules.forEach(([w], i) => (q[`_rule${i}`] = c.word('end', w) - 0.1))
      q.total = c.total
      return q
    },
    draw(ctx, t, q, img) {
      sheet(ctx)
      const T = timers(t)
      const bye = q._end - 0.25
      const second = q[`_${ids[1]}`]
      o.body(ctx, t, q, {
        ...T,
        // A scene from one line to another (null: until the teacher is back).
        S: (a, b, fn) => scene(ctx, t, a === ids[0] ? -1 : q[`_${a}`] + 0.2, b ? q[`_${b}`] : bye, fn),
      })
      if (o.title)
        scene(ctx, t, -1, second, () => {
          text(ctx, o.title[0], 120, 250, { size: 76, weight: 800 })
          if (o.title[1]) text(ctx, o.title[1], 120, 345, { size: 76, weight: 800, fill: color.sky })
        })
      rules(
        ctx,
        t,
        o.rules.map(([, head, word, code], i) => ({ at: Math.max(bye + 0.2, q[`_rule${i}`]), head, word, code })),
      )
      host(ctx, t, img, o.name, second, bye)
    },
    poster: o.poster,
    sounds: (q) => [
      { kind: 'slide', at: 0.4 },
      ...o.rules.map((_, i) => ({ kind: 'pop', at: Math.max(q._end, q[`_rule${i}`]), up: i })),
      ...o.sounds(q),
    ],
    music: (q) => [
      { from: 0, mood: 'calm' },
      ...(o.hard ? [{ from: q[`_${o.hard}`], mood: 'held' }] : []),
      { from: q[`_${o.turn}`], mood: 'open' },
    ],
  }
}

/** A row of numbered cells. cells: { s, fill?, ink?, stroke?, alpha? }. */
export function cells(ctx, list, { x, y, w = 96, h = 96, gap = 12, size = 40, r = 16 }) {
  list.forEach((c, i) =>
    layer(ctx, { alpha: c.alpha ?? 1 }, () => {
      const left = x + i * (w + gap)
      box(ctx, { x: left, y, w, h, r }, { fill: c.fill ?? color.white, stroke: c.stroke ?? color.faint, width: 4 })
      text(ctx, c.s, left + w / 2, y + h / 2 + size * 0.36, {
        size,
        weight: 800,
        align: 'center',
        fill: c.ink ?? color.ink,
      })
    }),
  )
}

/** A table: a dark head and rows of cells. cols: widths. tint(i) → { fill, ink, alpha } for a row. */
export function table(ctx, t, { x, y, cols, head, rows, at = 0, size = 36, rh = 70, tint = () => ({}) }) {
  const w = cols.reduce((a, b) => a + b, 0)
  const row = (vals, top, ink) => {
    let cx = x
    vals.forEach((v, i) => {
      text(ctx, v, cx + 24, top + rh / 2 + size * 0.36, { size, weight: 700, fill: ink })
      cx += cols[i]
    })
  }
  box(ctx, { x, y, w, h: rh, r: 14 }, { fill: color.ink })
  row(head, y, color.white)
  rows.forEach((vals, i) => {
    const { fill = color.white, ink = color.ink, alpha = 1, stroke = color.faint } = tint(i)
    layer(ctx, { alpha: arrive(t, at + i * 0.08) * alpha }, () => {
      const top = y + (i + 1) * (rh + 8)
      box(ctx, { x, y: top, w, h: rh, r: 12 }, { fill, stroke, width: 3 })
      row(vals, top, ink)
    })
  })
}

/** A small card with a title and one line under it. */
export function card(ctx, { x, y, w, h = 150 }, head, sub, { tone = color.sky, fill = color.white, size = 44 } = {}) {
  box(ctx, { x, y, w, h, r: 24 }, { fill, stroke: tone, width: 6, shadow: true })
  text(ctx, head, x + w / 2, y + (sub ? h / 2 - 8 : h / 2 + size * 0.36), { size, weight: 800, align: 'center' })
  if (sub) {
    const small = Math.min(size * 0.78, 46)
    text(ctx, sub, x + w / 2, y + h / 2 + Math.max(46, small * 1.2), {
      size: small,
      weight: 700,
      align: 'center',
      fill: color.gray,
    })
  }
}

export { chip }
