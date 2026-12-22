// 교육 영상 "HDFS: 블록과 복제" 의 그림. 위는 네임노드, 아래는 데이터노드 여섯 대:
// 큰 파일 → 128MB 블록 셋 → 세 벌씩 나눠 두기 → 한 대 고장 → 남은 걸로 다시 세 벌 → 한 벌짜리는 사라짐 → 작은 파일.
import script from './hdfs-blocks.script.js'
import {
  MONO,
  box,
  chip,
  clamp,
  color,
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
export const images = faces('haneul')

export function cues(c) {
  const w = c.word
  return {
    one: w('big', '안 들어가는'),
    cut: c.from('cut') - 0.2,
    slice: w('cut', '백이십팔'),
    block: w('cut', '이 조각이'),
    three: c.from('three') - 0.2,
    spread: w('three', '서로'),
    name: c.from('name') - 0.1,
    knows: w('name', '네임노드가'),
    down: c.from('down') - 0.1,
    okay: w('down', '괜찮아요'),
    heal: c.from('heal') - 0.1,
    copy: w('heal', '남은 걸'),
    lone: c.from('one') - 0.2,
    lost: w('one', '사라져요'),
    again: w('one', '원본에서'),
    tiny: c.from('tiny') - 0.2,
    heavy: w('tiny', '네임노드가'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.1,
    r2: w('end', '세 벌로'),
    total: c.total,
  }
}

const TONE = [color.sky, color.ink, '#7c8b97']
/** Which node holds which copy: [block, node, slot]. */
const COPIES = [
  [0, 0, 0],
  [0, 3, 0],
  [0, 4, 0],
  [1, 1, 0],
  [1, 3, 1],
  [1, 5, 0],
  [2, 2, 0],
  [2, 4, 1],
  [2, 0, 1],
]
const DOWN = 3
/** After node 4 goes, its two copies are made again here. */
const HEALED = [
  [0, 0, 1, 1],
  [1, 1, 2, 1],
]
const node = (i) => ({ x: 95 + i * 295, y: 440, w: 265, h: 340 })
const seat = (i, k) => ({ x: node(i).x + 34, y: node(i).y + 100 + k * 110, w: 197, h: 92, r: 14 })

function block(ctx, r, b, name = `블록 ${b + 1}`) {
  box(ctx, r, { fill: TONE[b] })
  text(ctx, name, r.x + r.w / 2, r.y + r.h / 2 + 13, { size: 36, weight: 800, align: 'center', fill: color.white })
}

export function draw(ctx, t, q, img) {
  sheet(ctx)
  const { on, during } = timers(t)

  scene(ctx, t, -1, q.cut, () => {
    box(
      ctx,
      { x: 130, y: 250, w: 560, h: 400, r: 28 },
      { fill: color.skySoft, stroke: color.sky, width: 7, shadow: true },
    )
    text(ctx, 'web-logs', 410, 440, { size: 54, font: MONO, weight: 700, align: 'center' })
    text(ctx, '아주 큰 파일', 410, 510, { size: 40, align: 'center', fill: color.gray })
    box(
      ctx,
      { x: 890, y: 400, w: 290, h: 250, r: 24 },
      { fill: color.white, stroke: color.ink, width: 6, shadow: true },
    )
    text(ctx, '서버 한 대', 1035, 540, { size: 44, weight: 800, align: 'center' })
    popIn(ctx, t, q.one, 1035, 330, () => chip(ctx, '안 들어감', 1035, 330, { size: 44, fill: color.warn }))
  })

  // ── Cut into blocks ──
  scene(ctx, t, q.cut + 0.2, q.three, () => {
    const gap = on(q.slice, 0.6) * 60
    for (let b = 0; b < 3; b++) {
      const w = [480, 480, 330][b]
      const x = 285 + [0, 480, 960][b] + (b - 1) * gap
      box(ctx, { x, y: 330, w, h: 220, r: gap > 1 ? 22 : 0 }, { fill: TONE[b] })
      layer(ctx, { alpha: on(q.slice + 0.3) }, () =>
        text(ctx, ['128MB', '128MB', '88MB'][b], x + w / 2, 460, {
          size: 56,
          font: MONO,
          weight: 700,
          align: 'center',
          fill: color.white,
        }),
      )
    }
    text(ctx, 'web-logs · 344MB', 285, 280, { size: 40, font: MONO, weight: 600, fill: color.gray })
  })
  note(ctx, t, '조각 하나 = 블록', q.block, q.three, { y: 690, fill: color.sky, size: 50 })

  // ── Three copies on six machines ──
  const lone = t > q.lone
  scene(ctx, t, q.three + 0.2, q.tiny, () => {
    const dead = lone ? on(q.lone + 1) : on(q.down)
    for (let i = 0; i < 6; i++) {
      const off = i === DOWN ? dead : 0
      box(
        ctx,
        { r: 22, ...node(i) },
        {
          fill: off > 0.5 ? '#e6eaee' : color.white,
          stroke: off > 0.5 ? color.warn : color.faint,
          width: 6,
          shadow: true,
        },
      )
      text(ctx, `서버 ${i + 1}`, node(i).x + 132, node(i).y + 62, {
        size: 36,
        weight: 800,
        align: 'center',
        fill: off > 0.5 ? color.gray : color.ink,
      })
      if (off > 0)
        layer(ctx, { alpha: off }, () =>
          chip(ctx, '고장', node(i).x + 132, node(i).y + 355, { size: 36, fill: color.warn }),
        )
    }
    if (!lone) {
      const blockAt = (b) => ({ x: 560 + b * 280, y: 210, w: 230, h: 100, r: 16 })
      COPIES.forEach(([b, n, k], j) => {
        const p = on(q.spread - 0.8 + j * 0.13, 0.6)
        const a = blockAt(b)
        const z = seat(n, k)
        const r = { x: mix(a.x, z.x, p), y: mix(a.y, z.y, p), w: mix(a.w, z.w, p), h: mix(a.h, z.h, p), r: 14 }
        layer(ctx, { alpha: n === DOWN ? 1 - on(q.down) * 0.75 : 1 }, () => block(ctx, r, b))
      })
      HEALED.forEach(([b, from, to, k], j) => {
        const p = on(q.copy + j * 0.35, 0.8)
        const a = seat(from, 0)
        const z = seat(to, k)
        if (p > 0) block(ctx, { ...z, x: mix(a.x, z.x, p), y: mix(a.y, z.y, p) }, b)
      })
      layer(ctx, { alpha: on(q.name) }, () => {
        box(
          ctx,
          { x: 560, y: 110, w: 800, h: 240, r: 26 },
          { fill: color.white, stroke: color.sky, width: 7, shadow: true },
        )
        text(ctx, '네임노드', 960, 178, { size: 46, weight: 800, align: 'center', fill: color.sky })
        const moved = on(q.copy + 0.8) > 0.5
        ;[
          ['블록 1', moved ? '1 · 2 · 5' : '1 · 4 · 5'],
          ['블록 2', moved ? '2 · 3 · 6' : '2 · 4 · 6'],
          ['블록 3', '3 · 5 · 1'],
        ].forEach(([a, b], i) => {
          text(ctx, a, 700 + i * 260, 250, { size: 36, weight: 800, align: 'center' })
          text(ctx, b, 700 + i * 260, 305, {
            size: 34,
            font: MONO,
            weight: 600,
            align: 'center',
            fill: moved && i < 2 ? color.sky : color.gray,
          })
        })
      })
    } else {
      const r = seat(DOWN, 0)
      layer(ctx, { alpha: 1 - on(q.lost) * 0.8 }, () => {
        box(ctx, r, { fill: color.warn })
        text(ctx, '한 벌', r.x + r.w / 2, r.y + 60, { size: 38, weight: 800, align: 'center', fill: color.white })
      })
      chip(ctx, '복제 1 로 올린 파일', 960, 230, { size: 48 })
      layer(ctx, { alpha: during(q.lost, q.tiny) }, () =>
        chip(ctx, t > q.again ? '원본에서 다시 올리기' : '다른 데 없음', 960, 340, { size: 44, fill: color.warn }),
      )
    }
  })
  note(ctx, t, '블록마다 세 벌', q.spread, q.name, { y: 870, fill: color.sky, size: 46 })
  note(ctx, t, '같은 블록이 두 벌 더 있어요', q.okay, q.heal, { y: 885, fill: color.sky, size: 44 })
  note(ctx, t, '다시 세 벌', q.copy + 1.1, q.lone, { y: 885, fill: color.sky, size: 44 })

  // ── Too many small files ──
  scene(ctx, t, q.tiny + 0.2, q.bye, () => {
    const n = Math.floor(clamp((t - q.tiny - 0.3) / 2, 0, 1) * 260)
    for (let i = 0; i < n; i++)
      box(
        ctx,
        { x: 130 + (i % 20) * 42, y: 240 + Math.floor(i / 20) * 40, w: 32, h: 28, r: 5 },
        { fill: i % 3 ? color.skyMid : color.sky },
      )
    const p = clamp((t - q.tiny - 0.3) / Math.max(1, q.heavy - q.tiny + 0.8), 0, 1)
    box(
      ctx,
      { x: 1150, y: 230, w: 600, h: 520, r: 30 },
      { fill: color.white, stroke: p > 0.9 ? color.warn : color.sky, width: 7, shadow: true },
    )
    text(ctx, '네임노드 메모리', 1450, 310, { size: 44, weight: 800, align: 'center' })
    box(ctx, { x: 1330, y: 360, w: 240, h: 330, r: 20 }, { fill: '#e8eff4' })
    if (p > 0)
      box(ctx, { x: 1330, y: 690 - 320 * p, w: 240, h: 320 * p, r: 20 }, { fill: p > 0.9 ? color.warn : color.sky })
  })
  note(ctx, t, '파일 수만큼 외울 게 늘어요', q.heavy, q.bye, { y: 850, fill: color.warn, size: 46 })

  rules(ctx, t, [
    { at: q.r1, head: '파일은', word: '크게 모아서', code: '하루 한 파일 · Parquet' },
    { at: q.r2, head: '블록은', word: '세 벌로', code: 'hdfs dfs -setrep -w 3' },
  ])
  host(ctx, t, img, '김하늘 · 데이터 엔지니어', q.cut, q.bye)
}
export const poster = (q) => q.okay + 0.6

export function sounds(q) {
  return [
    { kind: 'low', at: q.one },
    { kind: 'thud', at: q.slice },
    { kind: 'pop', at: q.block },
    ...Array.from({ length: 9 }, (_, i) => ({ kind: 'tick', at: q.spread - 0.3 + i * 0.13 })),
    { kind: 'pop', at: q.knows, up: 2 },
    { kind: 'thud', at: q.down },
    { kind: 'chime', at: q.okay, soft: true },
    { kind: 'slide', at: q.copy },
    { kind: 'chime', at: q.copy + 1.1 },
    { kind: 'thud', at: q.lone + 1 },
    { kind: 'low', at: q.lost },
    { kind: 'pop', at: q.again },
    ...Array.from({ length: 8 }, (_, i) => ({ kind: 'tick', at: q.tiny + 0.4 + i * 0.2 })),
    { kind: 'low', at: q.heavy },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.down, mood: 'held' },
  { from: q.copy, mood: 'open' },
  { from: q.tiny, mood: 'calm' },
]
