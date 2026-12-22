// 교육 영상 "묶어서 세기: GROUP BY · HAVING" 의 그림. 제보 아홉 줄이 끝까지 화면에 남아요:
// 섞인 줄 → 역마다 모임 → 한 묶음이 한 줄 → 되돌아와 WHERE 로 줄을 빼고 → 다시 묶고 → HAVING 으로 묶음을 뺌.
import script from './sql-group.script.js'
import {
  MONO,
  arrive,
  box,
  chip,
  clamp,
  color,
  hexMix,
  layer,
  mix,
  pop,
  query,
  ramp,
  teacher,
  text,
  W,
} from '../draw.js'

export { script }
export const images = {
  sungho: 'src/assets/sprites/sungho-neutral.webp',
  sunghoSmile: 'src/assets/sprites/sungho-smile.webp',
}

/** [station, pm10] of reports 1 to 9 in the company database. */
const ROWS = [
  ['판교', 57],
  ['여의도', 94],
  ['홍대입구', 131],
  ['잠실', 28],
  ['강남', 65],
  ['판교', 102],
  ['여의도', 139],
  ['홍대입구', 36],
  ['잠실', 73],
]
const GROUPS = ['판교', '여의도', '홍대입구', '잠실', '강남']
const LOW = 3
const avg = (rows) => Math.round(rows.reduce((n, r) => n + r[1], 0) / rows.length)

export function cues(c) {
  const w = c.word
  return {
    each: w('nine', '역마다'),
    group: c.from('group') - 0.2,
    gather: w('group', '같은'),
    fold: c.from('fold'),
    one: w('fold', '한 줄이'),
    count: w('fold', '카운트'),
    avg: w('fold', '에이브이지'),
    filter: c.from('filter') - 0.2,
    twice: w('filter', '두 번'),
    where: c.from('where'),
    cut: w('where', '삼십'),
    left: w('where', '잠실은'),
    having: c.from('having'),
    regroup: w('having', '묶음을'),
    two: w('having', '두 건'),
    three: c.from('three'),
    remain: w('three', '세 역이'),
    error: c.from('error') - 0.2,
    red: w('error', '오류'),
    early: w('error', '그때는'),
    bye: c.from('end') - 0.4,
    rule1: c.from('end'),
    rule2: w('end', '묶음을'),
    total: c.total,
  }
}

const TILE = { w: 330, h: 88 }
const LOOSE = (i) => ({ x: 90 + (i % 3) * 360, y: 330 + Math.floor(i / 3) * 122 })
const COL = (g) => ({ x: 80 + g * 356, y: 300 })
const inGroup = (i) => ROWS.slice(0, i).filter((r) => r[0] === ROWS[i][0]).length

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const on = (from, len = 0.35) => ramp(t, from, len)
  const during = (from, to, len = 0.35) => on(from, len) * (1 - on(to, len))
  const bye = on(q.bye, 0.8)
  const stage = 1 - on(q.error, 0.5)

  // Rows gather twice: once whole, once after WHERE took one away.
  const gathered = clamp(on(q.gather, 0.9) - on(q.filter, 0.8) + on(q.regroup - 0.5, 0.8))
  const folded = clamp(during(q.one - 0.2, q.filter - 0.1, 0.6) + on(q.regroup + 0.5, 0.6))
  const cut = on(q.cut, 0.5)
  const second = t > q.filter + 0.5
  const kick = on(q.three, 0.6)

  layer(ctx, { alpha: stage }, () => {
    // ── The groups' frames ──
    GROUPS.forEach((g, k) => {
      const c = COL(k)
      layer(ctx, { alpha: gathered }, () => {
        const out = second && k > 2 ? kick : 0
        layer(ctx, { alpha: 1 - out * 0.75 }, () => {
          box(
            ctx,
            { x: c.x, y: c.y - 30, w: 340, h: mix(320, 330, folded), r: 22 },
            { fill: '#eaf4fb', stroke: color.skyMid, width: 4 },
          )
          text(ctx, g, c.x + 170, c.y + 30, { size: 40, weight: 800, align: 'center' })
          const rows = ROWS.filter((r, i) => r[0] === g && !(second && i === LOW))
          layer(ctx, { alpha: folded }, () => {
            const line = (y, name, v, hot) => {
              text(ctx, name, c.x + 34, y, { size: 32, font: MONO, fill: color.gray })
              text(ctx, String(v), c.x + 306, y + 4, {
                size: 50,
                font: MONO,
                weight: 700,
                align: 'right',
                fill: hexMix(color.ink, color.sky, hot),
              })
            }
            const tally = second ? on(q.two) : during(q.count, q.avg)
            layer(ctx, { alpha: second ? 1 : on(q.count) }, () => line(c.y + 130, 'count', rows.length, tally))
            layer(ctx, { alpha: second ? 1 : on(q.avg) }, () =>
              line(c.y + 220, 'avg', avg(rows), second ? 0 : on(q.avg)),
            )
          })
        })
        layer(ctx, { alpha: out, scale: pop(t, q.three + 0.2), x: c.x + 170, y: c.y + 350 }, () =>
          chip(ctx, '1건이라 빠짐', c.x + 170, c.y + 350, { size: 34, fill: color.warn }),
        )
      })
    })

    // ── The nine rows ──
    ROWS.forEach(([station, pm], i) => {
      const a = LOOSE(i)
      const g = GROUPS.indexOf(station)
      const n = inGroup(i) - (second && station === '잠실' && i !== LOW ? 1 : 0)
      const b = { x: COL(g).x + 20, y: COL(g).y + 60 + n * 104 }
      const lost = i === LOW ? cut : 0
      const x = mix(a.x, b.x, gathered)
      const y = mix(a.y, b.y, gathered) + lost * 40
      const w = mix(TILE.w, 300, gathered)
      layer(ctx, { alpha: arrive(t, 0.3 + i * 0.09) * (1 - folded) * (1 - lost) }, () => {
        const low = i === LOW ? on(q.where + 0.3) * (second ? 1 : 0) : 0
        box(
          ctx,
          { x, y, w, h: TILE.h, r: 16 },
          {
            fill: hexMix(color.white, color.warnSoft, low),
            stroke: hexMix(color.ink, color.warn, low),
            width: 4,
            shadow: true,
          },
        )
        text(ctx, station, x + 26, y + 58, { size: 36, weight: 700 })
        text(ctx, String(pm), x + w - 26, y + 58, {
          size: 36,
          font: MONO,
          align: 'right',
          fill: hexMix(color.gray, color.warn, low),
        })
      })
    })
  })

  const note = (s, from, to, o) =>
    layer(ctx, { alpha: during(from, to), scale: pop(t, from), x: 960, y: 870 }, () =>
      chip(ctx, s, 960, 870, { size: 42, ...o }),
    )
  note('9줄 → 5줄: 역마다 한 줄', q.one + 0.3, q.filter - 0.1, { fill: color.sky })
  note('줄 → WHERE → 묶기 → HAVING', q.twice, q.where, { fill: color.ink })
  note('잠실: 2줄 → 1줄', q.left, q.having, { fill: color.warn })
  note('세 역만 남음', q.remain, q.error, { fill: color.sky })

  // ── The query, growing ──
  const bar = on(q.group - 0.1, 0.4) * (1 - on(q.bye, 0.4))
  const wrong = on(q.error + 0.2)
  layer(ctx, { alpha: bar * (1 - wrong) }, () =>
    query(ctx, t, {
      x: 90,
      y: 40,
      w: 1740,
      h: mix(88, 142, on(q.filter)),
      size: 34,
      parts: [
        { s: 'SELECT station', on: q.group },
        { s: ', count(*)', on: q.count, hot: t < q.filter },
        { s: ', round(avg(pm10))', on: q.avg, hot: t < q.filter },
        { s: ' FROM commute_reports ', on: q.group + 0.1 },
        ...(t < q.filter + 0.2
          ? [{ s: 'GROUP BY station', on: q.group + 0.3, hot: true }]
          : [
              { s: 'WHERE pm10 >= 30 ', on: q.where + 0.2, line: 1, hot: true },
              { s: 'GROUP BY station ', on: q.filter + 0.2, line: 1 },
              { s: 'HAVING count(*) >= 2', on: q.two - 0.3, line: 1, hot: true },
            ]),
      ],
    }),
  )

  // ── count in WHERE ──
  const err = during(q.error + 0.2, q.bye, 0.45)
  layer(ctx, { alpha: err }, () => {
    box(ctx, { x: 210, y: 200, w: 1500, h: 250, r: 24 }, { fill: color.ink })
    text(ctx, 'WHERE count(*) >= 2', 270, 300, { size: 50, font: MONO, weight: 600, fill: color.white })
    layer(ctx, { alpha: on(q.red) }, () =>
      text(ctx, 'ERROR: aggregate functions are not allowed in WHERE', 270, 390, {
        size: 38,
        font: MONO,
        weight: 600,
        fill: '#f0b26a',
      }),
    )
    const steps = ['줄', 'WHERE', '묶기 · 세기', 'HAVING', '결과']
    const xs = [330, 600, 950, 1300, 1590]
    steps.forEach((s, i) =>
      layer(ctx, { alpha: arrive(t, q.red + 0.4 + i * 0.12) }, () => {
        const here = i === 1 ? on(q.early) : 0
        chip(ctx, s, xs[i], 620, {
          size: 42,
          fill: here > 0.5 ? color.warn : i === 2 ? color.sky : i === 0 || i === 4 ? color.gray : color.ink,
        })
      }),
    )
    layer(ctx, { alpha: on(q.early), scale: pop(t, q.early), x: 600, y: 740 }, () =>
      chip(ctx, '아직 세기 전', 600, 730, { size: 40, fill: color.warnSoft, ink: color.warn }),
    )
  })

  const rule = (y, from, head, word, code) =>
    layer(ctx, { alpha: on(from, 0.45) }, () => {
      const x = mix(60, 110, arrive(t, from))
      box(ctx, { x, y, w: 1060, h: 270, r: 26 }, { fill: color.white, stroke: color.faint, shadow: true })
      text(ctx, head, x + 56, y + 92, { size: 42, weight: 700, fill: color.gray })
      text(ctx, word, x + 56, y + 172, { size: 62, font: MONO, weight: 800, fill: color.sky })
      text(ctx, code, x + 56, y + 228, { size: 34, font: MONO, fill: color.gray })
    })
  rule(190, q.rule1, '묶기 전, 줄을 거르면', 'WHERE', 'WHERE pm10 >= 30')
  rule(510, q.rule2, '묶은 뒤, 묶음을 거르면', 'HAVING', 'HAVING count(*) >= 2')

  teacher(ctx, t, bye > 0 ? img.sunghoSmile : img.sungho, '윤성호 · DBA', bye > 0 ? bye : 1 - on(q.group, 0.7))
}
export const poster = (q) => q.remain + 0.5

export function sounds(q) {
  return [
    { kind: 'type', at: 0.4, letters: 24 },
    { kind: 'type', at: q.group, letters: 30 },
    { kind: 'slide', at: q.gather },
    { kind: 'chime', at: q.one + 0.3, soft: true },
    { kind: 'tick', at: q.count },
    { kind: 'tick', at: q.avg },
    { kind: 'slide', at: q.filter },
    { kind: 'tick', at: q.where + 0.2 },
    { kind: 'low', at: q.cut },
    { kind: 'slide', at: q.regroup - 0.4 },
    { kind: 'tick', at: q.two },
    { kind: 'low', at: q.three + 0.2 },
    { kind: 'chime', at: q.remain },
    { kind: 'thud', at: q.red },
    { kind: 'pop', at: q.early },
    { kind: 'pop', at: q.rule1 },
    { kind: 'pop', at: q.rule2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.where, mood: 'held' },
  { from: q.remain, mood: 'open' },
]
