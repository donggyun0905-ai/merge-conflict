// 교육 영상 "셔플: 분산 처리가 느려지는 곳" 의 그림. 서버 세 대와 주문 줄 (칸) 이 끝까지 남아요.
// 각자 거르기 → 같은 지역끼리 모으려고 서로 주고받음 → 덜 보내기 · 작은 표 복사 → 한 지역에 몰림.
import script from './shuffle.script.js'
import {
  MONO,
  arrive,
  box,
  chip,
  clamp,
  color,
  curve,
  hexMix,
  layer,
  mix,
  pop,
  ramp,
  teacher,
  text,
  W,
} from '../draw.js'

export { script }
export const images = {
  haneul: 'src/assets/sprites/haneul-neutral.webp',
  haneulSmile: 'src/assets/sprites/haneul-smile.webp',
}

const REGION = [
  { name: '서울', fill: color.ink, ink: color.white },
  { name: '부산', fill: color.sky, ink: color.white },
  { name: '대전', fill: color.skySoft, ink: color.ink },
]
/** Orders on each server: the region of each row; -1 is a cancelled one. */
const ROWS = [
  [0, 1, -1, 2, 0, 1, 2, -1],
  [2, 0, 1, -1, 1, 2, 0, 1],
  [1, -1, 2, 0, 2, 0, -1, 0],
]
const REAL = ROWS.flatMap((rows, s) => rows.map((r, i) => ({ s, i, r })))
const KEPT = REAL.filter((o) => o.r >= 0)

export function cues(c) {
  const w = c.word
  return {
    data: w('goal', '주문'),
    three: w('goal', '서버'),
    filter: c.from('filter'),
    drop: w('filter', '거르는'),
    own: w('filter', '각자'),
    group: c.from('group'),
    same: w('group', '같은'),
    homes: w('group', '한 서버에'),
    go: w('shuffle', '서로'),
    name: w('shuffle', '이게'),
    slow: c.from('slow'),
    net: w('slow', '네트워크'),
    disk: w('slow', '디스크'),
    less: c.from('less') - 0.3,
    before: w('less', '줄여요'),
    rows: w('less', '필요한 줄'),
    cols: w('less', '필요한 열'),
    light: w('less', '옮길'),
    copy: c.from('copy') - 0.3,
    small: w('copy', '작은 표를'),
    big: w('copy', '큰 표는'),
    skew: c.from('skew') - 0.3,
    heavy: w('skew', '몰려'),
    alone: w('skew', '그 지역을'),
    bye: c.from('end') - 0.4,
    group2: c.from('end'),
    join2: w('end', '조인이'),
    here: w('end', '여기서'),
    total: c.total,
  }
}

const SERVER = (s) => ({ x: 90 + s * 600, y: 200, w: 540, h: 620 })
const TILE = { w: 214, h: 84 }
/** Where a row lies on its first server, and after the shuffle (packed under its region). */
const before = (o) => ({ x: SERVER(o.s).x + 42 + (o.i % 2) * 242, y: 330 + Math.floor(o.i / 2) * 112 })
const nth = new Map()
for (const o of KEPT) {
  const k = [...nth.keys()].filter((x) => x.r === o.r).length
  nth.set(o, k)
}
const after = (o) => ({ x: SERVER(o.r).x + 42 + (nth.get(o) % 2) * 242, y: 330 + Math.floor(nth.get(o) / 2) * 112 })

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const on = (from, len = 0.35) => ramp(t, from, len)
  const during = (from, to, len = 0.35) => on(from, len) * (1 - on(to, len))
  const tile = (o, x, y, p = {}) => {
    const r = REGION[o.r]
    const { w = TILE.w, h = TILE.h, size = 34 } = p
    box(
      ctx,
      { x, y, w, h, r: 14 },
      r
        ? { fill: r.fill, stroke: o.r === 2 ? color.sky : undefined, width: 3, shadow: p.lift }
        : { fill: '#e8edf1', stroke: color.gray, width: 3, dash: [10, 8] },
    )
    text(ctx, r ? r.name : '취소', x + w / 2, y + h / 2 + size * 0.35, {
      size,
      weight: 700,
      align: 'center',
      fill: r ? r.ink : color.gray,
    })
  }
  const frame = (s, name, tone = color.ink) => {
    const r = SERVER(s)
    box(ctx, { ...r, r: 26 }, { fill: color.white, stroke: color.faint, width: 4, shadow: true })
    chip(ctx, name, r.x + r.w / 2, r.y + 66, { size: 38, fill: tone })
  }
  const bottom = (s, from, to, o) =>
    layer(ctx, { alpha: during(from, to), scale: pop(t, from), x: 960, y: 880 }, () =>
      chip(ctx, s, 960, 880, { size: 42, ...o }),
    )

  // ── 1. Rows on three servers, then every row to its region's server ──
  const field = 1 - on(q.less, 0.5)
  if (field > 0) {
    const leave = on(q.three - 0.6, 0.7)
    layer(ctx, { alpha: field }, () => {
      for (let s = 0; s < 3; s++)
        layer(ctx, { alpha: s ? on(q.three - 0.6 + s * 0.12, 0.5) : arrive(t, 0.3) }, () => {
          frame(s, `서버 ${s + 1}`)
          layer(ctx, { alpha: on(q.homes + s * 0.15) }, () => {
            const r = SERVER(s)
            text(ctx, `${REGION[s].name} 모으기`, r.x + r.w / 2, r.y + r.h - 28, {
              size: 34,
              weight: 700,
              align: 'center',
              fill: color.gray,
            })
          })
        })
      REAL.forEach((o) => {
        const a = before(o)
        const shown = o.s ? on(q.three - 0.4 + o.s * 0.12 + o.i * 0.03) : arrive(t, 0.5 + o.i * 0.06)
        if (o.r < 0) {
          const p = on(q.drop + o.i * 0.04, 0.5)
          layer(ctx, { alpha: shown * (1 - p) }, () => tile(o, a.x, a.y + p * 60))
          return
        }
        const b = after(o)
        const k = KEPT.indexOf(o)
        const p = on(q.go + (k % 7) * 0.12, 1.1)
        const lift = o.s === o.r ? 0 : Math.sin(p * Math.PI) * -70
        layer(ctx, { alpha: shown }, () => tile(o, mix(a.x, b.x, p), mix(a.y, b.y, p) + lift, { lift: p > 0 && p < 1 }))
      })
    })
    layer(ctx, { alpha: field }, () => {
      bottom('취소된 주문은 각자 지워요', q.drop + 0.2, q.own, { fill: color.skySoft, ink: color.ink })
      bottom('서로 기다리지 않음', q.own, q.group, { fill: color.sky })
      bottom('GROUP BY region', q.group + 0.1, q.go - 0.1, { fill: color.ink, font: MONO })
      bottom('셔플 (shuffle)', q.name, q.slow, { fill: color.warn })
      bottom('네트워크', q.net, q.disk - 0.1, { fill: color.warn })
      bottom('네트워크 + 디스크: 대개 여기서 느려요', q.disk, q.less, { fill: color.warn })
    })
    teacher(ctx, t, img.haneul, '김하늘 · 데이터 엔지니어', 1 - leave)
  }

  // ── 2. Send less: rows and columns cut before the move ──
  const less = during(q.less + 0.1, q.copy, 0.5)
  if (less > 0)
    layer(ctx, { alpha: less }, () => {
      const cut = on(q.rows, 0.5)
      const slim = on(q.cols, 0.5)
      const go = on(q.light, 1.1)
      frame(0, '서버 1')
      frame(2, '서울을 모으는 서버')
      text(ctx, 'region', 110 + 20, 330, { size: 28, font: MONO, fill: color.gray })
      text(ctx, 'amount', 110 + 180, 330, { size: 28, font: MONO, fill: color.gray })
      layer(ctx, { alpha: 1 - slim }, () => text(ctx, '주소 · 메모 …', 440, 330, { size: 28, fill: color.gray }))
      const amounts = [12, 30, 8, 45, 27]
      amounts.forEach((n, i) => {
        const gone = i % 2 ? cut : 0
        const stay = i % 2 ? 0 : go
        const y = 352 + i * 86
        const x = 110 + stay * 1200
        layer(ctx, { alpha: arrive(t, q.less + 0.3 + i * 0.07) * (1 - gone) }, () => {
          box(ctx, { x, y, w: 150, h: 68, r: 12 }, { fill: i % 2 ? '#dfe6ec' : color.ink })
          text(ctx, i % 2 ? '취소' : REGION[0].name, x + 75, y + 46, {
            size: 32,
            weight: 700,
            fill: i % 2 ? color.gray : color.white,
            align: 'center',
          })
          box(ctx, { x: x + 158, y, w: 140, h: 68, r: 12 }, { fill: i % 2 ? '#dfe6ec' : color.skyMid })
          text(ctx, `${n}천`, x + 228, y + 46, { size: 32, weight: 700, align: 'center' })
          layer(ctx, { alpha: 1 - slim }, () =>
            box(ctx, { x: x + 306, y, w: 194 * (1 - slim), h: 68, r: 12 }, { fill: '#dfe6ec' }),
          )
        })
      })
      text(ctx, '옮길 양', 960, 400, { size: 40, weight: 700, align: 'center', fill: color.gray })
      const load = 1 - 0.55 * cut - 0.2 * slim
      box(ctx, { x: 790, y: 430, w: 340, h: 60, r: 14 }, { fill: '#e6eef4' })
      box(ctx, { x: 790, y: 430, w: 340 * load, h: 60, r: 14 }, { fill: load > 0.6 ? color.warn : color.sky })
      curve(ctx, [680, 560], [1240, 560], on(q.light - 0.2, 0.7), { stroke: color.sky })
    })
  bottom('보내기 전에 거르기', q.rows, q.cols, { fill: color.sky })
  bottom('필요한 열만 고르기', q.cols, q.copy, { fill: color.sky })

  // ── 3. Broadcast join: the small table goes everywhere, the big one stays ──
  const copy = during(q.copy + 0.1, q.skew, 0.5)
  if (copy > 0)
    layer(ctx, { alpha: copy }, () => {
      const sent = on(q.small, 0.9)
      for (let s = 0; s < 3; s++) {
        const r = SERVER(s)
        box(ctx, { ...r, y: 370, h: 450, r: 26 }, { fill: color.white, stroke: color.faint, width: 4, shadow: true })
        chip(ctx, `서버 ${s + 1}`, r.x + r.w / 2, 426, { size: 34 })
        for (let k = 0; k < 6; k++)
          box(
            ctx,
            { x: r.x + 40, y: 480 + k * 52, w: 250, h: 40, r: 9 },
            { fill: hexMix('#cfdbe4', color.ink, on(q.big)) },
          )
        text(ctx, '큰 표', r.x + 165, 806, { size: 30, weight: 700, fill: color.gray, align: 'center' })
        const x = mix(870, r.x + 330, sent)
        const y = mix(120, 550, sent)
        layer(ctx, { alpha: s === 1 ? 1 : clamp(sent * 5) }, () => {
          for (let k = 0; k < 3; k++) box(ctx, { x, y: y + k * 52, w: 170, h: 40, r: 9 }, { fill: color.sky })
          text(ctx, '작은 표', x + 85, y + 186, { size: 30, weight: 700, fill: color.sky, align: 'center' })
        })
      }
    })
  bottom('큰 표는 셔플 없음 (broadcast join)', q.big, q.skew, { fill: color.sky })

  // ── 4. Skew: one server gets most of it ──
  const skew = during(q.skew + 0.1, q.bye, 0.5)
  if (skew > 0)
    layer(ctx, { alpha: skew }, () => {
      const COUNT = [18, 4, 3]
      const T = [1, 0.24, 0.18]
      const run = clamp((t - q.alone + 0.6) / (q.bye - q.alone + 0.4))
      for (let s = 0; s < 3; s++) {
        const r = SERVER(s)
        const done = run >= T[s]
        frame(s, `서버 ${s + 1} · ${REGION[s].name}`, s ? color.sky : color.ink)
        for (let k = 0; k < COUNT[s]; k++) {
          const p = arrive(t, q.heavy - 0.5 + k * 0.04)
          const worked = k < Math.floor((run / T[s]) * COUNT[s])
          layer(ctx, { alpha: p }, () =>
            box(
              ctx,
              { x: r.x + 42 + (k % 3) * 156, y: 696 - Math.floor(k / 3) * 70 - (1 - p) * 60, w: 144, h: 58, r: 11 },
              { fill: worked ? '#dfe9f0' : REGION[s].fill, stroke: s === 2 && !worked ? color.sky : undefined },
            ),
          )
        }
        layer(ctx, { alpha: on(q.alone - 0.5) }, () => {
          if (done && s)
            text(ctx, '끝, 기다리는 중', r.x + r.w / 2, 430, {
              size: 38,
              weight: 700,
              align: 'center',
              fill: color.gray,
            })
        })
      }
    })
  bottom('서버 1 이 끝나야 전체가 끝나요', q.alone + 0.6, q.bye, { fill: color.warn })

  // ── Where to expect it ──
  const bye = on(q.bye, 0.8)
  const sql = (y, s, hot, from) =>
    layer(ctx, { alpha: on(from) }, () => {
      box(ctx, { x: 90, y, w: 1060, h: 130, r: 20 }, { fill: color.ink })
      text(ctx, hot, 140, y + 84, { size: 50, font: MONO, weight: 700, fill: color.skyMid })
      text(ctx, s, 400, y + 84, { size: 50, font: MONO, fill: color.white })
      layer(ctx, { alpha: on(q.here), scale: pop(t, q.here), x: 1010, y: y + 65 }, () =>
        chip(ctx, '셔플', 1010, y + 65, { size: 42, fill: color.warn }),
      )
    })
  sql(300, 'region', 'GROUP BY', q.group2)
  sql(480, 'users u ON …', 'JOIN', q.join2 - 0.2)
  if (bye > 0) teacher(ctx, t, img.haneulSmile, '김하늘 · 데이터 엔지니어', bye)
}
export const poster = (q) => q.name - 0.35

export function sounds(q) {
  return [
    { kind: 'slide', at: q.three - 0.6 },
    { kind: 'low', at: q.drop },
    { kind: 'chime', at: q.own, soft: true },
    { kind: 'type', at: q.group + 0.1, letters: 15 },
    { kind: 'slide', at: q.go },
    { kind: 'slide', at: q.go + 0.4 },
    ...[0, 1, 2, 3, 4].map((i) => ({ kind: 'pop', at: q.go + 0.9 + i * 0.13, up: i })),
    { kind: 'thud', at: q.name },
    { kind: 'low', at: q.disk },
    { kind: 'slide', at: q.less },
    { kind: 'tick', at: q.rows },
    { kind: 'tick', at: q.cols },
    { kind: 'slide', at: q.light },
    { kind: 'slide', at: q.small },
    { kind: 'chime', at: q.big, soft: true },
    { kind: 'type', at: q.heavy - 0.5, letters: 18 },
    { kind: 'low', at: q.alone + 0.6 },
    { kind: 'pop', at: q.group2 },
    { kind: 'pop', at: q.join2, up: 2 },
    { kind: 'chime', at: q.here },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.slow, mood: 'held' },
  { from: q.less, mood: 'open' },
]
