// 교육 영상 "파티셔닝과 작은 파일" 의 그림. 폴더가 격자로 놓여 있어요:
// 1년 치를 다 읽음 → 날짜 폴더 → 하나만 열기 · 하나만 다시 → 회원 번호로 나누면 30만 개 → 모으기 → 열 고르기.
import script from './partitioning.script.js'
import {
  MONO,
  arrive,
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
    want: 0.4,
    year: w('all', '일 년'),
    split: c.from('split') - 0.2,
    days: w('split', '날짜별로'),
    prune: c.from('prune') - 0.1,
    open: w('prune', '그 폴더만'),
    skip: w('prune', '나머지는'),
    redo: c.from('redo') - 0.1,
    make: w('redo', '그 폴더만'),
    bad: c.from('bad') - 0.2,
    burst: w('bad', '폴더도'),
    small: c.from('small') - 0.1,
    slow: w('small', '파일을 여는'),
    compact: c.from('compact') - 0.2,
    merge: w('compact', '모아서'),
    name: w('compact', '컴팩션'),
    pick: c.from('pick') - 0.2,
    often: w('pick', '자주'),
    kinds: w('pick', '값의'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.1,
    r2: w('end', '회원'),
    total: c.total,
  }
}

function folder(ctx, x, y, w, h, tone, { fill = color.white } = {}) {
  box(ctx, { x, y: y - h * 0.12, w: w * 0.42, h: h * 0.3, r: h * 0.08 }, { fill: tone })
  box(ctx, { x, y, w, h, r: h * 0.1 }, { fill, stroke: tone, width: 5, shadow: true })
}

export function draw(ctx, t, q, img) {
  sheet(ctx)
  const { on } = timers(t)

  scene(ctx, t, -1, q.split, () => {
    layer(ctx, { alpha: on(q.want) }, () => chip(ctx, "WHERE dt = '2026-03-04'", 640, 250, { size: 44, font: MONO }))
    box(ctx, { x: 200, y: 360, w: 880, h: 250, r: 26 }, { fill: color.white, stroke: color.faint, shadow: true })
    text(ctx, 'sales.csv · 1년 치', 250, 430, { size: 42, weight: 800 })
    const p = clamp((t - q.want - 0.8) / 2.6, 0, 1)
    box(ctx, { x: 250, y: 480, w: 780, h: 70, r: 14 }, { fill: '#e3ebf1' })
    if (p > 0) box(ctx, { x: 250, y: 480, w: Math.max(28, 780 * p), h: 70, r: 14 }, { fill: color.warn })
    box(ctx, { x: 390, y: 470, w: 12, h: 90, r: 4 }, { fill: color.sky })
    layer(ctx, { alpha: on(q.year) }, () => chip(ctx, '365일 치를 다 읽음', 640, 720, { size: 48, fill: color.warn }))
  })

  // ── A folder a day ──
  scene(ctx, t, q.split + 0.2, q.bad, () => {
    const opened = on(q.open)
    const skip = on(q.skip)
    const redo = on(q.redo)
    for (let i = 0; i < 12; i++) {
      const x = 170 + (i % 4) * 410
      const y = 210 + Math.floor(i / 4) * 200
      const hit = i === 3
      layer(ctx, { alpha: arrive(t, q.days - 0.5 + i * 0.07) * (hit ? 1 : 1 - skip * 0.6) }, () => {
        folder(ctx, x, y, 350, 140, hit && opened > 0.5 ? color.sky : color.gray, {
          fill: hit && opened > 0.5 ? color.skySoft : color.white,
        })
        text(ctx, `dt=2026-03-${String(i + 1).padStart(2, '0')}`, x + 175, y + 68, {
          size: 34,
          font: MONO,
          weight: 700,
          align: 'center',
        })
        if (hit && redo > 0) {
          const p = clamp((t - q.make + 0.3) / 1.2, 0, 1)
          layer(ctx, { alpha: redo }, () => {
            box(ctx, { x: x + 40, y: y + 92, w: 270, h: 22, r: 11 }, { fill: color.white })
            if (p > 0) box(ctx, { x: x + 40, y: y + 92, w: Math.max(22, 270 * p), h: 22, r: 11 }, { fill: color.sky })
          })
        }
      })
    }
  })
  note(ctx, t, '폴더 하나만 열어요', q.open, q.redo, { y: 860, fill: color.sky, size: 46 })
  note(ctx, t, '틀린 날만 다시 만들어요', q.make, q.bad, { y: 860, fill: color.sky, size: 46 })

  // ── A folder a member ──
  scene(ctx, t, q.bad + 0.2, q.compact, () => {
    const n = Math.floor(clamp((t - q.bad - 0.4) / Math.max(1, q.burst - q.bad), 0, 1) ** 2 * 480)
    for (let i = 0; i < Math.max(6, n); i++) {
      const x = 130 + (i % 40) * 42
      const y = 230 + Math.floor(i / 40) * 40
      box(ctx, { x, y, w: 34, h: 26, r: 5 }, { fill: color.white, stroke: color.warn, width: 3 })
    }
    text(ctx, 'user_id=1, user_id=2, user_id=3 …', 130, 190, { size: 40, font: MONO, weight: 700, fill: color.gray })
    layer(ctx, { alpha: on(q.burst) }, () => chip(ctx, '폴더 300,000개', 1560, 178, { size: 46, fill: color.warn }))
  })
  scene(ctx, t, q.slow, q.compact, () => {
    const bar = (y, name, w, tone) => {
      text(ctx, name, 400, y + 38, { size: 38, weight: 700, align: 'right' })
      box(ctx, { x: 430, y, w: Math.max(30, w * on(q.slow, 0.9)), h: 52, r: 12 }, { fill: tone })
    }
    bar(770, '파일 여는 시간', 1100, color.warn)
    bar(845, '읽는 시간', 160, color.sky)
  })

  // ── Compaction ──
  scene(ctx, t, q.compact + 0.2, q.pick, () => {
    const p = on(q.merge, 1)
    for (let i = 0; i < 48; i++) {
      const x = mix(180 + (i % 8) * 80, 1240 + (i % 8) * 50, p)
      const y = mix(270 + Math.floor(i / 8) * 70, 340 + Math.floor(i / 8) * 45, p)
      layer(ctx, { alpha: 1 - on(q.merge + 0.8, 0.3) }, () =>
        box(ctx, { x, y, w: 60, h: 48, r: 8 }, { fill: color.white, stroke: color.warn, width: 4 }),
      )
    }
    arrow(ctx, [860, 470], [1120, 470], p)
    layer(ctx, { alpha: on(q.merge + 0.8) }, () => {
      box(
        ctx,
        { x: 1190, y: 290, w: 520, h: 360, r: 28 },
        { fill: color.skySoft, stroke: color.sky, width: 7, shadow: true },
      )
      text(ctx, '큰 파일 하나', 1450, 465, { size: 56, weight: 800, align: 'center' })
      text(ctx, '512MB', 1450, 540, { size: 42, font: MONO, weight: 600, align: 'center', fill: color.gray })
      text(ctx, '작은 파일 수천 개', 480, 470, { size: 40, weight: 700, align: 'center', fill: color.gray })
    })
  })
  note(ctx, t, '컴팩션 (compaction)', q.name, q.pick, { y: 780, fill: color.sky, size: 46 })

  // ── Which column ──
  scene(ctx, t, q.pick + 0.2, q.bye, () => {
    const cols = [
      ['dt (날짜)', '매번', '365', true],
      ['region (지역)', '자주', '17', true],
      ['user_id (회원)', '가끔', '300,000', false],
    ]
    text(ctx, '열', 230, 230, { size: 38, weight: 700, fill: color.gray })
    layer(ctx, { alpha: on(q.often) }, () =>
      text(ctx, '거르는 조건에', 960, 230, { size: 38, weight: 700, align: 'center', fill: color.gray }),
    )
    layer(ctx, { alpha: on(q.kinds) }, () =>
      text(ctx, '값의 종류', 1420, 230, { size: 38, weight: 700, align: 'center', fill: color.gray }),
    )
    cols.forEach(([name, often, kinds, ok], i) => {
      const y = 270 + i * 170
      layer(ctx, { alpha: arrive(t, q.pick + 0.3 + i * 0.15) }, () => {
        const done = on(q.kinds + 0.8) > 0.5
        box(
          ctx,
          { x: 170, y, w: 1580, h: 140, r: 24 },
          { fill: color.white, stroke: done ? (ok ? color.sky : color.warn) : color.faint, width: 6, shadow: true },
        )
        text(ctx, name, 230, y + 86, { size: 44, font: MONO, weight: 700 })
        layer(ctx, { alpha: on(q.often) }, () =>
          text(ctx, often, 960, y + 88, { size: 46, weight: 800, align: 'center' }),
        )
        layer(ctx, { alpha: on(q.kinds) }, () =>
          text(ctx, kinds, 1420, y + 88, { size: 46, weight: 800, align: 'center', fill: ok ? color.sky : color.warn }),
        )
      })
    })
  })

  rules(ctx, t, [
    { at: q.r1, head: '좋아요', word: '날짜 · 지역', code: '값이 수십 ~ 수천 개' },
    { at: q.r2, head: '안 돼요', word: '회원 번호 · 주문 번호', code: '폴더가 수십만 개' },
  ])
  host(ctx, t, img, '김하늘 · 데이터 엔지니어', q.split, q.bye)
}
export const poster = (q) => q.skip + 0.6

export function sounds(q) {
  return [
    { kind: 'type', at: q.want, letters: 23 },
    { kind: 'thud', at: q.year },
    ...Array.from({ length: 6 }, (_, i) => ({ kind: 'tick', at: q.days - 0.5 + i * 0.14 })),
    { kind: 'pop', at: q.open },
    { kind: 'chime', at: q.skip, soft: true },
    { kind: 'slide', at: q.make },
    ...Array.from({ length: 8 }, (_, i) => ({ kind: 'tick', at: q.burst - 1.4 + i * 0.16 })),
    { kind: 'thud', at: q.burst },
    { kind: 'low', at: q.slow },
    { kind: 'slide', at: q.merge },
    { kind: 'chime', at: q.merge + 0.9 },
    { kind: 'tick', at: q.often },
    { kind: 'tick', at: q.kinds },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.bad, mood: 'held' },
  { from: q.compact, mood: 'open' },
]
