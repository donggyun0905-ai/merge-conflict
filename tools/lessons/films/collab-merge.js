// 교육 영상 "브랜치 합치기와 충돌 (merge)" 의 그림. 한 줄의 코드가 처음부터 끝까지 화면에 남아요:
// 한 장 → 두 장 (검정 = release, 하늘 = 이모지) → 같은 자리에서 부딪힘 → 표시 줄 → 다시 한 장.
import script from './collab-merge.script.js'
import {
  MONO,
  arrive,
  between,
  box,
  chip,
  clamp,
  color,
  curve,
  dot,
  face,
  hexMix,
  layer,
  mix,
  pop,
  ramp,
  terminal,
  text,
  widthOf,
  W,
} from '../draw.js'

export { script }
export const images = {
  yuna: 'src/assets/sprites/yuna-neutral.webp',
  yunaSmile: 'src/assets/sprites/yuna-smile.webp',
  devil: 'src/assets/sprites/devil-neutral.webp',
  park: 'src/assets/sprites/park-smile.webp',
}

const OURS = 'release/1.4'
const THEIRS = 'feat/dust-emoji'
const MARKS = [`<<<<<<< ${OURS}`, '=======', `>>>>>>> ${THEIRS}`]

/** The moments the picture turns on, from the recorded lines. */
export function cues(c) {
  const w = c.word
  return {
    say80: w('one', '팔십'),
    good: w('one', '좋음'),
    split: c.from('two') + 0.1,
    devil: c.from('thirty'),
    thirty: w('thirty', '삼십'),
    park: c.from('emoji'),
    emoji: w('emoji', '이모지'),
    same: w('same', '고친 자리'),
    term: c.from('merge'),
    cmd: w('merge', '깃'),
    pills: c.to('merge') - 0.35,
    apart: c.from('apart'),
    slotIn: w('apart', '깃이'),
    back: c.to('apart') + 0.3,
    clash: w('clash', '같은'),
    hit: w('clash', '어느') - 0.05,
    ask: w('ask', '멈추고'),
    name: w('ask', '이게'),
    open: c.from('open') - 0.25,
    line: w('sides', '가운데'),
    ours: w('sides', '위쪽이'),
    theirs: w('sides', '아래쪽이'),
    slot: c.from('both'),
    take30: w('both', '위에서'),
    takeEmoji: w('both', '아래에서'),
    whole: w('both', '한 줄로'),
    count: w('marks', '표시'),
    wipe: w('marks', '지워요'),
    broken: w('marks', '빌드가'),
    fixed: c.to('marks') + 0.4,
    add: c.from('add'),
    // Typed right after `git add`, done as "커밋해요" is said.
    commit: c.from('add') + 1.1,
    graph: c.from('meet') - 0.35,
    join: w('meet', '커밋'),
    bye: c.from('end') - 0.35,
    means: w('end', '두 줄이'),
    total: c.total,
  }
}

/** The line of code. `roll` 80→30, `emoji` 0→1, `body` hides everything but the two changed parts. */
function code(ctx, x, y, size, o) {
  const { ink, roll = 0, emoji = 0, body = 1, chip30 = null, chipEmoji = null, glow80 = 0, glowGood = 0 } = o
  const f = { size, font: MONO, weight: 600 }
  const at = {}
  let cx = x
  const put = (s, alpha = 1) => {
    layer(ctx, { alpha: alpha * body }, () => text(ctx, s, cx, y, { ...f, fill: ink }))
    cx += widthOf(ctx, s, f)
  }
  put('if (pm10 <= ')
  const nw = widthOf(ctx, '80', f)
  at.num = { x: cx + nw / 2, y: y - size * 0.35, w: nw }
  const pad = size * 0.05
  const back = { x: cx - pad, y: y - size * 0.95, w: nw + pad * 2, h: size * 1.24, r: size * 0.2 }
  if (glow80) layer(ctx, { alpha: glow80 }, () => box(ctx, back, { fill: color.skyMid }))
  if (chip30) layer(ctx, { alpha: chip30.alpha }, () => box(ctx, back, { fill: chip30.fill }))
  if (!o.hideNum) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(cx - 8, y - size * 1.0, nw + 16, size * 1.35)
    ctx.clip()
    const numInk = chip30 && chip30.alpha > 0.5 ? chip30.ink : ink
    text(ctx, '80', cx, y - roll * size * 1.4, { ...f, fill: numInk })
    text(ctx, '30', cx, y + (1 - roll) * size * 1.4, { ...f, fill: numInk })
    ctx.restore()
  }
  cx += nw
  put(') return "')
  const gw = widthOf(ctx, '좋음', f)
  if (glowGood)
    layer(ctx, { alpha: glowGood }, () => box(ctx, { ...back, x: cx - pad, w: gw + pad * 2 }, { fill: color.skyMid }))
  put('좋음')
  const ew = widthOf(ctx, ' ', f) + size * 1.25
  at.emoji = { x: cx + widthOf(ctx, ' ', f) + size * 0.6, y: y - size * 0.35 }
  if (emoji > 0) {
    if (chipEmoji)
      layer(ctx, { alpha: chipEmoji.alpha }, () =>
        box(ctx, { ...back, x: at.emoji.x - size * 0.72, w: size * 1.44 }, { fill: chipEmoji.fill }),
      )
    if (!o.hideEmoji) smile(ctx, at.emoji.x, at.emoji.y, size, emoji)
  }
  cx += ew * clamp(emoji)
  put('";')
  at.end = cx
  return at
}
function smile(ctx, x, y, size, p = 1) {
  layer(ctx, { scale: p, x, y }, () =>
    text(ctx, '😀', x, y + size * 0.36, { size, align: 'center', font: "'Noto Color Emoji'", weight: 400 }),
  )
}

/** A card holding the line: `size` is the code's, `words` fades the code out (a pill), `num` shows the line number. */
function card(ctx, r, o) {
  box(ctx, { ...r, r: 20 }, { fill: o.fill, stroke: o.stroke, width: o.width ?? 4, shadow: o.shadow ?? true })
  let at
  layer(ctx, { alpha: o.words ?? 1 }, () => {
    const by = r.y + r.h / 2 + r.size * 0.35
    if (o.num)
      text(ctx, '12', r.x + r.size * 0.55, by, { size: r.size * 0.72, font: MONO, weight: 500, fill: o.numInk })
    at = code(ctx, r.x + r.size * (o.num ? 1.95 : 0.8), by, r.size, o)
  })
  return at
}

const HOME = { x: 120, y: 470, w: 1230, h: 170, size: 56 }
const UP = { x: 420, y: 235, w: 1110, h: 150, size: 48 }
const DOWN = { x: 420, y: 685, w: 1110, h: 150, size: 48 }
const ROW = (i) => ({ x: 700, y: 330 + i * 104, w: 520, h: 84 })
const LEFT = { x: 70, y: 560, w: 520, h: 84, size: 30 }
const RIGHT = { x: 1330, y: 560, w: 520, h: 84, size: 30 }
const PANE = { x: 130, y: 90, w: 1390, h: 806 }
const LINE = (i) => ({ x: 170, y: 122 + i * 116, w: 1310, h: 100 })
const FINAL = { x: 345, y: 420, w: 1230, h: 170, size: 56 }

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)

  // ── The wiki's Git teacher, at the start and the end ──
  const leave = ramp(t, q.split, 0.7)
  const come = ramp(t, q.bye, 0.8)
  const yunaX = leave < 1 ? leave * 700 : (1 - come) * 700
  if (leave < 1 || come > 0) {
    const pic = come > 0 ? img.yunaSmile : img.yuna
    const sway = Math.sin(t * 1.3) * 3
    ctx.drawImage(pic, 1275 + yunaX, 150 + sway, 740, 1110)
    const talk = leave < 1 ? 1 - leave : come
    layer(ctx, { alpha: talk }, () => {
      chip(ctx, '최유나 · Git 담당', 1640 + yunaX, 868, { size: 32, fill: color.ink })
    })
  }

  // ── 1. One line, then two people's copies of it ──
  const apartP = ramp(t, q.split, 0.9)
  const toPill = ramp(t, q.pills, 0.8)
  const opened = ramp(t, q.open, 0.9)
  if (t < q.pills + 0.8) {
    const railIn = ramp(t, q.split + 0.3, 0.9)
    const gone = 1 - ramp(t, q.pills - 0.1, 0.5)
    layer(ctx, { alpha: gone }, () => {
      const base = [150, 535]
      curve(ctx, base, [330, 310], railIn, { stroke: color.ink })
      curve(ctx, base, [330, 760], railIn, { stroke: color.sky })
      if (railIn > 0.95) {
        ctx.fillStyle = color.ink
        ctx.fillRect(328, 306, 92 * clamp((t - q.split - 1) / 0.3), 8)
        ctx.fillStyle = color.sky
        ctx.fillRect(328, 756, 92 * clamp((t - q.split - 1) / 0.3), 8)
      }
      dot(ctx, ...base, 20 * pop(t, q.split + 0.25), color.gray)
      dot(ctx, 340, 310, 20 * pop(t, q.split + 1), color.ink)
      dot(ctx, 340, 760, 20 * pop(t, q.split + 1.1), color.sky)
      const tags = ramp(t, q.split + 0.7, 0.5)
      layer(ctx, { alpha: tags }, () => {
        chip(ctx, OURS, 500, 192, { align: 'left', size: 30, font: MONO, weight: 600 })
        chip(ctx, THEIRS, 500, 642, { align: 'left', size: 30, font: MONO, weight: 600, fill: color.sky })
      })
      // Same line number on both cards: the same place.
      const same = ramp(t, q.same, 0.45)
      layer(ctx, { alpha: same }, () => {
        ctx.save()
        ctx.strokeStyle = color.warn
        ctx.lineWidth = 6
        ctx.setLineDash([4, 16])
        ctx.lineCap = 'round'
        ctx.beginPath()
        ctx.moveTo(462, 390)
        ctx.lineTo(462, mix(390, 680, same))
        ctx.stroke()
        ctx.restore()
        layer(ctx, { scale: pop(t, q.same + 0.25), x: 620, y: 512 }, () =>
          chip(ctx, '둘 다 12번째 줄', 490, 512, { align: 'left', size: 38, fill: color.warnSoft, ink: color.warn }),
        )
      })
    })
  }

  const roll = ramp(t, q.thirty, 0.6)
  const emoji = pop(t, q.emoji, 0.5)
  const dark = ramp(t, q.devil + 0.1, 0.5)
  const blue = ramp(t, q.park + 0.1, 0.5)

  // ── 2. The file both are merged into ──
  if (toPill > 0 && opened < 1) {
    const rowsIn = (i) => arrive(t, q.pills + 0.25 + i * 0.06) * (1 - ramp(t, q.open, 0.45))
    layer(ctx, { alpha: arrive(t, q.pills + 0.2) * (1 - opened) }, () =>
      box(ctx, { x: 640, y: 296, w: 640, h: 568, r: 24 }, { fill: color.white, stroke: color.faint, shadow: true }),
    )
    for (let i = 0; i < 5; i++) {
      const r = ROW(i)
      layer(ctx, { alpha: rowsIn(i) }, () => {
        const here = i === 2 ? ramp(t, q.clash, 0.4) : 0
        box(ctx, r, {
          fill: hexMix('#eef4f8', color.warnSoft, here),
          stroke: here ? color.warn : undefined,
          width: 4 * here || 1,
        })
        text(ctx, String(10 + i), r.x + 24, r.y + 55, { size: 28, font: MONO, weight: 500, fill: color.gray })
        box(ctx, { x: r.x + 84, y: r.y + 34, w: [300, 240, 360, 280, 200][i], h: 16, r: 8 }, { fill: color.faint })
      })
    }
    const label = (s, on, off, o) =>
      layer(ctx, { alpha: ramp(t, on, 0.35) * (1 - ramp(t, off, 0.3)) }, () =>
        chip(ctx, s, 960, 246, { size: 38, ...o }),
      )
    label('서로 다른 줄', q.apart, q.slotIn + 0.45, { fill: color.skySoft, ink: color.ink })
    label('자동으로 합침', q.slotIn + 0.65, q.back, { fill: color.sky })
    label('같은 줄', q.clash, q.name - 0.05, { fill: color.warnSoft, ink: color.warn })
    layer(ctx, { alpha: 1 - ramp(t, q.open, 0.3) }, () =>
      layer(ctx, { scale: pop(t, q.name, 0.5), x: 960, y: 246 }, () =>
        chip(ctx, '충돌 (merge conflict)', 960, 246, { size: 44, fill: color.warn }),
      ),
    )
  }

  // ── 3. The pane with git's marks ──
  const unpane = ramp(t, q.add - 0.45, 0.6)
  if (opened > 0 && unpane < 1) {
    layer(ctx, { alpha: opened * (1 - unpane) }, () =>
      box(ctx, PANE, { fill: color.white, stroke: color.faint, shadow: true }),
    )
    MARKS.forEach((m, i) => {
      const r = LINE([0, 2, 4][i])
      const off = i === 1 ? q.fixed : q.wipe + i * 0.18
      const gone = ramp(t, off, 0.4)
      const last = i === 1 ? ramp(t, q.broken - 0.2, 0.3) * (1 - gone) : 0
      const lit = Math.max(last, i === 1 ? ramp(t, q.line, 0.3) * (1 - ramp(t, q.ours, 0.4)) : 0)
      const show = arrive(t, q.open + 0.35 + i * 0.12)
      layer(ctx, { alpha: show * (1 - gone) }, () => {
        const shake = last ? Math.sin(t * 46) * 5 * Math.max(0, 1 - (t - q.broken) / 0.5) : 0
        box(
          ctx,
          { ...r, x: r.x + shake },
          { fill: hexMix('#f3f6f8', color.warnSoft, lit), stroke: lit ? color.warn : undefined, width: 4 * lit || 1 },
        )
        text(ctx, m, r.x + 40 + shake + gone * 80, r.y + 65, {
          size: 42,
          font: MONO,
          weight: 600,
          fill: hexMix(color.gray, color.warn, Math.max(lit, ramp(t, q.count, 0.4))),
        })
        const n = pop(t, q.count + 0.15 + i * 0.28)
        layer(ctx, { scale: n, x: r.x + r.w - 60, y: r.y + 50 }, () => {
          dot(ctx, r.x + r.w - 60, r.y + 50, 30, color.warn, color.warnSoft)
          text(ctx, String(i + 1), r.x + r.w - 60, r.y + 62, {
            size: 34,
            weight: 800,
            fill: color.white,
            align: 'center',
          })
        })
        if (gone > 0) {
          ctx.fillStyle = color.warn
          ctx.fillRect(r.x + 30, r.y + 48, (r.w - 160) * clamp((t - off) / 0.2), 6)
        }
      })
    })
    // Who each side is.
    const side = (s, who, i, on, ring) => {
      const y = LINE(i).y + 50
      const off = 1 - ramp(t, q.whole + 0.2, 0.4)
      layer(ctx, { alpha: ramp(t, q.open + 0.5, 0.4) * off }, () => face(ctx, img[who], 1620, y, 62, ring))
      layer(ctx, { alpha: ramp(t, on, 0.35) * off }, () =>
        text(ctx, s, 1698, y + 11, { size: 30, weight: 800, fill: ring }),
      )
    }
    side('지금 브랜치', 'devil', 1, q.ours, color.ink)
    side('가져온 브랜치', 'park', 3, q.theirs, color.sky)
    // The build, watching the marks.
    const bad = ramp(t, q.broken, 0.2)
    const good = ramp(t, q.fixed + 0.25, 0.3)
    layer(ctx, { alpha: bad * (1 - unpane), scale: mix(0.9, 1, pop(t, q.broken)), x: 1700, y: 404 }, () =>
      layer(ctx, { scale: good ? mix(1, pop(t, q.fixed + 0.25), 0.4) : 1, x: 1700, y: 404 }, () =>
        chip(ctx, good > 0.5 ? '빌드 성공' : '빌드 실패', 1715, 404, {
          size: 42,
          fill: good > 0.5 ? color.sky : color.warn,
        }),
      ),
    )
  }

  // ── The two cards, from copies to pills to the lines between the marks ──
  const used = ramp(t, q.whole + 0.15, 0.55)
  if (t < q.whole + 0.8) {
    const slotIn = ramp(t, q.slotIn, 0.8) * (1 - ramp(t, q.back, 0.6))
    const meet = clamp((t - q.clash) / (q.hit - q.clash)) ** 2.2
    const jolt = t > q.hit ? Math.exp(-(t - q.hit) * 6) * Math.sin((t - q.hit) * 34) * 26 : 0
    const rest = t > q.hit ? 14 * arrive(t, q.hit, 0.4) : 0
    const place = (first, pill, sideRow, sign) => {
      let r = between(HOME, first, apartP)
      r = between(r, pill, toPill)
      const lane = { ...ROW(sideRow), size: 30 }
      r = between(r, lane, slotIn)
      const touch = { ...ROW(2), size: 30, x: sign < 0 ? 960 - 520 : 960 }
      if (t > q.clash) {
        r = between(pill, touch, meet)
        r.x += sign * (rest + Math.abs(jolt))
      }
      r = between(r, { ...LINE(sign < 0 ? 1 : 3), size: 46 }, opened)
      return between(r, { ...LINE(5), size: 46 }, used)
    }
    const words = Math.max(1 - ramp(t, q.pills, 0.45), ramp(t, q.open + 0.35, 0.45))
    const ours = place(UP, LEFT, 1, -1)
    const theirs = place(DOWN, RIGHT, 3, 1)
    const pulse = (on) => ramp(t, on, 0.25)
    const fill80 = pulse(q.say80) * (1 - pulse(q.good))
    const fillGood = pulse(q.good) * (1 - pulse(q.split - 0.1))
    const drawOne = (r, o) => layer(ctx, { alpha: 1 - used }, () => card(ctx, r, { words, num: toPill < 0.5, ...o }))
    if (apartP > 0)
      drawOne(theirs, {
        fill: hexMix(color.white, color.skySoft, blue),
        stroke: hexMix(color.faint, color.sky, blue),
        ink: color.ink,
        numInk: hexMix(color.gray, color.warn, ramp(t, q.same, 0.3)),
        emoji,
      })
    drawOne(ours, {
      fill: hexMix(color.white, color.ink, dark),
      stroke: hexMix(color.faint, color.ink, dark),
      ink: hexMix(color.ink, color.white, dark),
      numInk: dark > 0.5 ? hexMix('#9aa7b2', '#f0b26a', ramp(t, q.same, 0.3)) : color.gray,
      roll,
      chip30: { alpha: roll * (1 - ramp(t, q.pills, 0.4)), fill: color.white, ink: color.ink },
      glow80: fill80,
      glowGood: fillGood,
    })
    // Their owners: beside the cards, then riding on the pills.
    const ride = (img1, from, r, ring, on) => {
      const p = pop(t, on)
      const x = mix(from.x, r.x + r.w / 2, toPill)
      const y = mix(from.y, r.y - 78, toPill)
      const rad = mix(100, 58, toPill)
      if (slotIn > 0.02) return layer(ctx, { alpha: 1 - clamp(slotIn * 3) }, () => face(ctx, img1, x, y, rad, ring))
      layer(ctx, { alpha: clamp(p * 3), scale: p, x, y }, () => face(ctx, img1, x, y, rad, ring))
    }
    layer(ctx, { alpha: 1 - ramp(t, q.clash, 0.4) }, () => {
      ride(img.devil, { x: 1680, y: 300 }, ours, color.ink, q.devil)
      ride(img.park, { x: 1680, y: 750 }, theirs, color.sky, q.park)
    })
    const names = 1 - ramp(t, q.pills - 0.1, 0.3)
    layer(ctx, { alpha: names * ramp(t, q.devil + 0.15, 0.3) }, () =>
      text(ctx, '마도진 실장', 1680, 446, { size: 32, weight: 700, align: 'center' }),
    )
    layer(ctx, { alpha: names * ramp(t, q.park + 0.15, 0.3) }, () =>
      text(ctx, '박지훈 대리', 1680, 896, { size: 32, weight: 700, align: 'center', fill: color.sky }),
    )
    // Two halves of one place, and nobody to choose.
    layer(
      ctx,
      { alpha: ramp(t, q.ask, 0.25) * (1 - ramp(t, q.open, 0.3)), scale: pop(t, q.ask), x: 960, y: 580 },
      () => {
        dot(ctx, 960, 580, 62, color.warn, color.white)
        text(ctx, '?', 960, 608, { size: 80, weight: 800, fill: color.white, align: 'center' })
      },
    )
  }
  if (t < q.pills)
    layer(ctx, { alpha: 1 - ramp(t, q.split, 0.4) }, () =>
      chip(ctx, 'src/DustGrade.java', HOME.x, 420, {
        align: 'left',
        size: 32,
        font: MONO,
        weight: 600,
        fill: color.skySoft,
        ink: color.ink,
      }),
    )

  // ── 4. The new line, built from both ──
  const slotAlpha = ramp(t, q.slot, 0.4)
  if (slotAlpha > 0) {
    const rise = ramp(t, q.add - 0.45, 0.8)
    const toGraph = ramp(t, q.graph, 0.9)
    const home = ramp(t, q.bye, 0.9)
    let r = between({ ...LINE(5), size: 46 }, FINAL, rise)
    r = between(r, { x: 1010, y: 465, w: 830, h: 124, size: 38 }, toGraph)
    r = between(r, HOME, home)
    const whole = ramp(t, q.whole, 0.5)
    const by = r.y + r.h / 2 + r.size * 0.35
    const x0 = r.x + r.size * 0.8
    layer(ctx, { alpha: slotAlpha }, () => {
      box(
        ctx,
        { ...r, r: 20 },
        {
          fill: color.white,
          stroke: whole > 0.5 ? color.ink : color.gray,
          width: 4,
          dash: whole > 0.5 ? undefined : [14, 12],
          shadow: rise > 0,
        },
      )
      layer(ctx, { alpha: 1 - ramp(t, q.take30, 0.3) }, () =>
        text(ctx, '새로 쓸 줄', r.x + 40, by, { size: 36, weight: 600, fill: color.gray }),
      )
    })
    const fly30 = ramp(t, q.take30 + 0.25, 0.75)
    const flyE = ramp(t, q.takeEmoji + 0.25, 0.75)
    const at = code(ctx, x0, by, r.size, {
      ink: color.ink,
      roll: 1,
      emoji: 1,
      body: whole,
      hideNum: fly30 < 1,
      hideEmoji: flyE < 1,
      chip30: { alpha: fly30 < 1 ? 0 : 1, fill: color.ink, ink: color.white },
      chipEmoji: { alpha: flyE < 1 ? 0 : 1, fill: color.skyMid },
    })
    const arc = (p) => -Math.sin(p * Math.PI) * 40
    if (fly30 > 0 && fly30 < 1) {
      const from = LINE(1)
      const sx = from.x + 46 * 0.8 + (at.num.x - x0)
      const x = mix(sx, at.num.x, fly30) - arc(fly30) * 2
      const y = mix(from.y + 50, by - r.size * 0.35, fly30)
      const pad = r.size * 0.05
      box(
        ctx,
        { x: x - at.num.w / 2 - pad, y: y - r.size * 0.6, w: at.num.w + pad * 2, h: r.size * 1.24, r: 9 },
        { fill: color.ink, stroke: color.white, width: 4, shadow: true },
      )
      text(ctx, '30', x, y + r.size * 0.35, {
        size: r.size,
        font: MONO,
        weight: 600,
        fill: color.white,
        align: 'center',
      })
    }
    if (flyE > 0 && flyE < 1) {
      const y = mix(LINE(3).y + 50, by - r.size * 0.35, flyE)
      const x = at.emoji.x - arc(flyE)
      box(
        ctx,
        { x: x - r.size * 0.72, y: y - r.size * 0.6, w: r.size * 1.44, h: r.size * 1.24, r: 9 },
        { fill: color.skyMid, stroke: color.white, width: 4, shadow: true },
      )
      smile(ctx, x, y, r.size)
    }
    // At the end: what each part was for.
    const meant = ramp(t, q.means, 0.5)
    const meant2 = ramp(t, q.means + 0.45, 0.5)
    const tie = (s, tx, p, fill, ink) =>
      layer(ctx, { alpha: p }, () => {
        const y = mix(r.y - 60, r.y - 96, p)
        ctx.fillStyle = fill
        ctx.fillRect(tx - 3, y + 28, 6, by - r.size * 0.95 - y - 28)
        chip(ctx, s, tx, y, { size: 38, fill, ink })
      })
    if (home > 0) {
      tie('기준 바로잡기', at.num.x, meant, color.ink, color.white)
      tie('이모지 붙이기', at.emoji.x, meant2, color.skyMid, color.ink)
    }
  }

  // ── 5. The two paths meet in one commit ──
  const graphIn = ramp(t, q.graph + 0.2, 0.5) * (1 - ramp(t, q.bye, 0.45))
  if (graphIn > 0) {
    layer(ctx, { alpha: graphIn }, () => {
      const base = [150, 527]
      const a = [500, 340]
      const b = [500, 714]
      const m = [905, 527]
      const out = ramp(t, q.graph + 0.2, 0.7)
      const into = ramp(t, q.join - 0.5, 0.75)
      curve(ctx, base, a, out, { stroke: color.ink, width: 10 })
      curve(ctx, base, b, out, { stroke: color.sky, width: 10 })
      curve(ctx, a, m, into, { stroke: color.ink, width: 10 })
      curve(ctx, b, m, into, { stroke: color.sky, width: 10 })
      dot(ctx, ...base, 22, color.gray)
      const c = pop(t, q.graph + 0.7)
      dot(ctx, ...a, 26 * c, color.ink)
      dot(ctx, ...b, 26 * c, color.sky)
      layer(ctx, { scale: c, x: 500, y: 230 }, () => face(ctx, img.devil, 500, 236, 68, color.ink))
      layer(ctx, { scale: c, x: 500, y: 818 }, () => face(ctx, img.park, 500, 818, 68, color.sky))
      dot(ctx, ...m, 36 * pop(t, q.join + 0.2, 0.5), color.ink, color.skyMid)
      layer(ctx, { alpha: ramp(t, q.join + 0.45, 0.35) }, () =>
        chip(ctx, '부모가 둘인 merge 커밋', 1425, 676, { size: 36, fill: color.skySoft, ink: color.ink }),
      )
    })
  }

  // ── The terminal, when something is typed ──
  const strip = (on, off, rows) => {
    const p = arrive(t, on, 0.45) * (1 - ramp(t, off, 0.35))
    if (p <= 0) return
    layer(ctx, { alpha: p }, () => terminal(ctx, t, { x: 260, y: mix(0, 40, p), w: 1400, rows, size: 36 }))
  }
  strip(q.term, q.open - 0.1, [
    { cmd: `git merge ${THEIRS}`, at: q.cmd },
    { out: 'CONFLICT (content): Merge conflict in src/DustGrade.java', at: q.hit + 0.35, warn: true },
  ])
  strip(q.add - 0.1, q.graph + 0.1, [
    { cmd: 'git add src/DustGrade.java', at: q.add },
    { cmd: `git commit -m "merge: ${THEIRS} into ${OURS}"`, at: q.commit },
  ])
}
/** The still shown before it plays. */
export const poster = (q) => q.name + 1

/** What is heard, when: the mixer (audio.mjs) knows these sounds. */
export function sounds(q) {
  const type = (at, s) => ({ kind: 'type', at, letters: s.length })
  return [
    { kind: 'slide', at: q.split },
    { kind: 'pop', at: q.devil },
    { kind: 'tick', at: q.thirty + 0.2 },
    { kind: 'pop', at: q.park, up: 3 },
    { kind: 'tick', at: q.emoji + 0.1 },
    { kind: 'low', at: q.same },
    type(q.cmd, `git merge ${THEIRS}`),
    { kind: 'slide', at: q.pills },
    { kind: 'slide', at: q.slotIn },
    { kind: 'chime', at: q.slotIn + 0.65, soft: true },
    { kind: 'thud', at: q.hit },
    { kind: 'low', at: q.ask },
    { kind: 'slide', at: q.open },
    { kind: 'pop', at: q.take30 + 0.25 },
    { kind: 'pop', at: q.takeEmoji + 0.25, up: 3 },
    { kind: 'tick', at: q.whole + 0.2 },
    ...[0, 1, 2].map((i) => ({ kind: 'tick', at: q.count + 0.15 + i * 0.28 })),
    { kind: 'slide', at: q.wipe },
    { kind: 'low', at: q.broken },
    { kind: 'chime', at: q.fixed + 0.25 },
    type(q.add, 'git add src/DustGrade.java'),
    type(q.commit, `git commit -m "merge: ${THEIRS} into ${OURS}"`),
    { kind: 'slide', at: q.graph },
    { kind: 'chime', at: q.join + 0.2 },
  ]
}
/** The bed of music: calm, held back while git waits for an answer, open again once the build passes. */
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.hit, mood: 'held' },
  { from: q.fixed + 0.25, mood: 'open' },
]
