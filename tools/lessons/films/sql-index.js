// 교육 영상 "느린 쿼리와 인덱스" 의 그림. 왼쪽은 표 (칸 하나가 줄 하나), 오른쪽은 찾아보기 (인덱스).
// 다 읽기 (Seq Scan) → 표가 커짐 → 찾아보기를 만듦 → 적힌 칸으로 바로 감 → 잰 값 → 대신 드는 값.
import script from './sql-index.script.js'
import {
  MONO,
  arrive,
  box,
  chip,
  clamp,
  color,
  curve,
  dot,
  hexMix,
  layer,
  mix,
  pop,
  query,
  ramp,
  teacher,
  text,
  W,
  widthOf,
} from '../draw.js'

export { script }
export const images = {
  sungho: 'src/assets/sprites/sungho-neutral.webp',
  sunghoSmile: 'src/assets/sprites/sungho-smile.webp',
}

const COLS = 20
const ROWS = 12
const CELL = { w: 52, h: 46 }
const GRID = { x: 90, y: 262, w: COLS * CELL.w, h: ROWS * CELL.h }
/** Which rows of the table are 강남 (numbered from 1), and the other stations beside it in the index. */
const HITS = [17, 58, 93, 140, 171, 222]
const INDEX = [
  ['가산디지털단지', '4, 61, 118'],
  ['강남', HITS.join(', ')],
  ['건대입구', '9, 72, 205'],
  ['경복궁', '33, 126'],
  ['고덕', '51, 188'],
]
/** The row put in at the end, for what an index costs. */
const NEW_ROW = 240
const PANEL = { x: 1230, y: 262, w: 610, h: 552 }
const LINE_Y = (i) => PANEL.y + 112 + i * 86

export function cues(c) {
  const w = c.word
  return {
    query: w('slow', '쿼리는'),
    explain: c.from('explain'),
    plan: w('explain', '계획을'),
    seq: c.from('seq'),
    scan: w('seq', '표를'),
    each: c.from('each'),
    throw: w('each', '버려요'),
    grow: w('grow', '커질수록') - 0.4,
    slower: w('grow', '점점'),
    shrink: c.to('grow') + 0.2,
    book: w('book', '찾아보기'),
    order: w('book', '낱말이'),
    page: w('book', '쪽수'),
    index: c.from('index'),
    names: w('index', '역 이름'),
    where: w('index', '어느'),
    create: c.from('create'),
    column: w('create', '스테이션'),
    ask: w('jump', '강남을'),
    jump: w('jump', '적힌'),
    rest: w('jump', '나머지는'),
    bars: c.from('fast') - 0.35,
    before: w('fast', '표로'),
    after: w('fast', '마흔'),
    cost: c.from('cost') - 0.35,
    insert: w('cost', '줄을'),
    fix: w('cost', '찾아보기'),
    pick: c.from('pick'),
    bye: c.from('end') - 0.35,
    total: c.total,
  }
}

const at = (n) => ({
  x: GRID.x + ((n - 1) % COLS) * CELL.w,
  y: GRID.y + Math.floor((n - 1) / COLS) * CELL.h,
})
const mid = (n) => [at(n).x + CELL.w / 2 - 3, at(n).y + CELL.h / 2 - 3]

/** The table as tiles. `read` = how many rows have been opened so far; a hit stays lit once found. */
function table(ctx, { read = 0, found = 0, dim = 0, last = 1, put = false }) {
  for (let n = 1; n <= COLS * ROWS; n++) {
    const { x, y } = at(n)
    const hit = HITS.includes(n) || (n === NEW_ROW && put)
    const seen = n <= read
    const lit = hit ? Math.max(seen ? 1 : 0, found) : 0
    const near = clamp(1 - (read - n) / 10) * (seen && read < COLS * ROWS ? 1 : 0)
    ctx.fillStyle = lit
      ? hexMix('#dfe9f0', color.sky, lit)
      : hexMix(hexMix6(seen ? '#c3d0da' : '#dfe9f0', '#edf3f7', dim), color.ink, near * 0.75)
    const alpha = ctx.globalAlpha
    if (n === NEW_ROW) ctx.globalAlpha *= clamp(last)
    ctx.beginPath()
    ctx.roundRect(x, y, CELL.w - 6, CELL.h - 6, 8)
    ctx.fill()
    ctx.globalAlpha = alpha
  }
}
/** hexMix gives rgb(); mixing twice needs hex back. */
function hexMix6(a, b, p) {
  const n = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
  const [x, y] = [n(a), n(b)]
  return `#${x
    .map((v, i) =>
      Math.round(mix(v, y[i], p))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const leave = ramp(t, q.plan - 0.2, 0.8)
  const bye = ramp(t, q.bye, 0.8)
  const bars = ramp(t, q.bars, 0.6) * (1 - ramp(t, q.cost, 0.5))
  const field = 1 - bars

  // ── The table, read from top to bottom ──
  const all = COLS * ROWS
  const scan = all * (0.12 * clamp((t - q.scan) / (q.each - q.scan)) + 0.88 * clamp((t - q.each) / (q.grow - q.each)))
  const grown = ramp(t, q.grow, 0.9) * (1 - ramp(t, q.shrink, 0.7))
  const afterScan = ramp(t, q.shrink, 0.7)
  const found = ramp(t, q.jump + 0.55, 0.3)
  layer(ctx, { alpha: field * ramp(t, 0.2, 0.7) }, () => {
    layer(ctx, { alpha: 1 - grown }, () =>
      chip(ctx, 'commute_reports', GRID.x, GRID.y - 46, { align: 'left', size: 32, font: MONO, weight: 600 }),
    )
    layer(ctx, { alpha: 1 - Math.max(grown, bye) }, () =>
      text(ctx, '칸 하나 = 제보 한 줄', GRID.x + GRID.w - 6, GRID.y - 34, {
        size: 32,
        weight: 600,
        fill: color.gray,
        align: 'right',
      }),
    )
    // Growing: the same table shrinks to one of nine, and the reading goes on through all of them.
    const s = mix(1, 1 / 3, grown)
    ctx.save()
    ctx.beginPath()
    ctx.rect(GRID.x - 4, GRID.y - 4, GRID.w + 8, GRID.h + 8)
    ctx.clip()
    const n = grown > 0 ? 9 : 1
    for (let k = 0; k < n; k++) {
      ctx.save()
      ctx.translate(GRID.x + (k % 3) * GRID.w * s, GRID.y + Math.floor(k / 3) * GRID.h * s)
      ctx.scale(s, s)
      ctx.translate(-GRID.x, -GRID.y)
      const big = clamp((t - q.grow - 0.5) / (q.shrink - q.grow - 0.3)) * all * 5
      const read = k === 0 ? (afterScan ? 0 : scan) : clamp(big - (k - 1) * all, 0, all)
      if (k)
        layer(ctx, { alpha: grown }, () => {
          table(ctx, { read })
        })
      else
        table(ctx, {
          read,
          found,
          dim: ramp(t, q.rest, 0.4) * (1 - ramp(t, q.bars, 0.4)),
          last: t < q.cost ? 1 : pop(t, q.insert + 0.75),
          put: t > q.cost,
        })
      ctx.restore()
    }
    ctx.restore()

    const under = GRID.y + GRID.h + 52
    const note = (s, on, off, o) =>
      layer(ctx, { alpha: ramp(t, on, 0.3) * (1 - ramp(t, off, 0.3)) }, () =>
        chip(ctx, s, GRID.x, under, { align: 'left', size: 38, ...o }),
      )
    const count = Math.min(all, Math.floor(scan))
    note(`연 줄 ${count} · 찾은 줄 ${HITS.filter((h) => h <= count).length}`, q.scan + 0.2, q.grow - 0.1, {
      fill: color.skySoft,
      ink: color.ink,
    })
    note('줄이 늘면 읽을 것도 늘어요', q.slower, q.shrink, { fill: color.warn })
    note(`연 줄 ${HITS.length} · 찾은 줄 ${HITS.length}`, q.jump + 0.8, q.bars, { fill: color.sky })
    note('INSERT 한 번에 두 곳을 고쳐요', q.fix, q.pick, { fill: color.warn })
  })

  // ── The plan's answer ──
  const planIn = arrive(t, q.plan) * (1 - ramp(t, q.shrink, 0.4))
  layer(ctx, { alpha: planIn }, () => {
    box(
      ctx,
      { x: PANEL.x, y: 262, w: PANEL.w, h: 236, r: 22 },
      { fill: color.white, stroke: color.faint, shadow: true },
    )
    text(ctx, 'QUERY PLAN', PANEL.x + 36, 322, { size: 28, font: MONO, fill: color.gray })
    const hot = ramp(t, q.seq, 0.35)
    const f = { size: 36, font: MONO, weight: 700 }
    layer(ctx, { alpha: hot }, () =>
      box(
        ctx,
        { x: PANEL.x + 26, y: 344, w: widthOf(ctx, 'Seq Scan', f) + 20, h: 54, r: 10 },
        { fill: color.warnSoft },
      ),
    )
    text(ctx, 'Seq Scan', PANEL.x + 36, 384, { ...f, fill: hexMix(color.ink, color.warn, hot) })
    text(ctx, 'on commute_reports', PANEL.x + 36, 448, { size: 34, font: MONO })
    layer(ctx, { alpha: ramp(t, q.scan, 0.4) }, () =>
      text(ctx, '처음부터 끝까지 다 읽기', PANEL.x + 36, 560, { size: 38, weight: 700, fill: color.warn }),
    )
  })

  // ── The index: first a book's, then the table's ──
  const panel = arrive(t, q.book - 0.3, 0.6) * field
  const isDb = ramp(t, q.names - 0.1, 0.6)
  layer(ctx, { alpha: panel * (1 - bye) }, () => {
    const made = pop(t, q.column)
    box(ctx, { ...PANEL, r: 22 }, { fill: color.white, stroke: isDb > 0.5 ? color.sky : color.faint, shadow: true })
    const title = (s, a, o) =>
      layer(ctx, { alpha: a }, () => text(ctx, s, PANEL.x + 36, PANEL.y + 64, { size: 36, weight: 800, ...o }))
    title('찾아보기 (책 뒤)', 1 - isDb, {})
    title('인덱스 (station)', isDb * (t < q.column ? 1 : 0), { fill: color.sky })
    if (t >= q.column) title('idx_reports_station', made, { fill: color.sky, font: MONO, size: 34 })
    const WORDS = [
      ['가지', '12, 88'],
      ['감자', '31, 40, 97'],
      ['고구마', '56'],
      ['당근', '23, 71'],
      ['무', '9, 64'],
    ]
    const rowAt = (rows, i, on, alpha, page) => {
      const y = LINE_Y(i)
      layer(ctx, { alpha: alpha * arrive(t, on + i * 0.09) }, () => {
        text(ctx, rows[i][0], PANEL.x + 36, y + 42, { size: 36, weight: 700 })
        layer(ctx, { alpha: ramp(t, page + i * 0.07, 0.35) }, () =>
          text(ctx, rows[i][1], PANEL.x + PANEL.w - 36, y + 42, {
            size: rows[i][1].length > 16 ? 26 : 30,
            font: MONO,
            fill: color.gray,
            align: 'right',
          }),
        )
      })
      ctx.fillStyle = color.faint
      if (i) ctx.fillRect(PANEL.x + 30, y - 12, PANEL.w - 60, 2)
    }
    const hot = ramp(t, q.ask, 0.3) * (1 - ramp(t, q.bars, 0.3))
    const fix = ramp(t, q.fix, 0.35) * (1 - ramp(t, q.pick, 0.4))
    layer(ctx, { alpha: Math.max(hot, fix) }, () =>
      box(
        ctx,
        { x: PANEL.x + 16, y: LINE_Y(1) - 8, w: PANEL.w - 32, h: 74, r: 14 },
        { fill: hot > fix ? color.skySoft : color.warnSoft },
      ),
    )
    const now = INDEX.map((r, i) =>
      i === 1 && t > q.fix + 0.3 ? [r[0], `${HITS.slice(0, 3).join(', ')}, …, ${NEW_ROW}`] : r,
    )
    for (let i = 0; i < 5; i++) {
      if (isDb < 1) rowAt(WORDS, i, q.order - 0.1, 1 - isDb, q.page)
      if (isDb > 0) rowAt(now, i, q.names, isDb, q.where)
    }
  })

  // From the index's line to the very rows it names.
  const beams = 1 - ramp(t, q.bars - 0.1, 0.3)
  if (t > q.jump && beams > 0)
    layer(ctx, { alpha: beams }, () => {
      const from = [PANEL.x + 16, LINE_Y(1) + 29]
      HITS.forEach((n, i) => {
        const p = ramp(t, q.jump + i * 0.07, 0.6)
        curve(ctx, from, mid(n), p, { stroke: color.sky, width: 5 })
        if (p > 0.95) dot(ctx, ...mid(n), 15, color.sky)
      })
      dot(ctx, ...from, 13, color.sky)
    })

  // ── A new row goes to both places ──
  const put = ramp(t, q.insert, 0.8)
  if (t > q.cost && t < q.pick + 0.5) {
    const [nx, ny] = mid(NEW_ROW)
    const away = 1 - ramp(t, q.pick, 0.4)
    layer(ctx, { alpha: away }, () => {
      if (put < 1)
        layer(ctx, { alpha: arrive(t, q.cost + 0.2) }, () =>
          chip(ctx, '강남', nx, mix(210, ny, put), { size: 34, fill: color.sky }),
        )
      else dot(ctx, nx, ny, 17, color.sky)
      const p = ramp(t, q.fix - 0.15, 0.6)
      curve(ctx, [nx, ny], [PANEL.x + 16, LINE_Y(1) + 29], p, { stroke: color.warn, width: 6 })
    })
  }

  // ── Which columns are worth one ──
  const pick = ramp(t, q.pick + 0.2, 0.5) * (1 - bye)
  layer(ctx, { alpha: pick }, () => {
    chip(ctx, 'WHERE 에 자주 나오는 컬럼', GRID.x, GRID.y + GRID.h + 52, { align: 'left', size: 38, fill: color.sky })
  })

  // ── What was measured ──
  if (bars > 0)
    layer(ctx, { alpha: bars }, () => {
      box(ctx, { x: 210, y: 230, w: 1500, h: 600, r: 28 }, { fill: color.white, stroke: color.faint, shadow: true })
      text(ctx, '100만 줄에서 1,667줄 찾기', 280, 318, { size: 40, weight: 700, fill: color.gray })
      const row = (y, name, ms, len, on, fill) => {
        const p = ramp(t, on, 0.9)
        text(ctx, name, 280, y, { size: 42, weight: 800 })
        box(ctx, { x: 280, y: y + 28, w: 1060, h: 78, r: 14 }, { fill: '#eef3f7' })
        box(ctx, { x: 280, y: y + 28, w: Math.max(3, len * p), h: 78, r: 14 }, { fill })
        layer(ctx, { alpha: ramp(t, on + 0.4, 0.4) }, () =>
          text(ctx, ms, 1650, y + 86, { size: 52, font: MONO, weight: 700, align: 'right', fill }),
        )
      }
      row(410, '다 읽기 (Seq Scan)', '99.9ms', 1060, q.before - 0.3, color.warn)
      row(620, '인덱스로', '2.5ms', 27, q.after - 0.2, color.sky)
    })

  // ── The query on top ──
  const making = ramp(t, q.create - 0.2, 0.35) * (1 - ramp(t, q.ask - 0.5, 0.35))
  const bar = ramp(t, q.query - 0.3, 0.5) * (1 - making)
  const bx = mix(90, 200, leave * (1 - bye))
  const bw = mix(1130, 1520, leave * (1 - bye))
  layer(ctx, { alpha: bar }, () => {
    query(ctx, t, {
      x: bx,
      y: mix(20, 40, leave * (1 - bye)),
      w: bw,
      h: mix(142, 88, leave * (1 - bye)),
      size: 34,
      parts: [
        { s: 'EXPLAIN ', on: q.explain, hot: true },
        { s: 'SELECT * FROM commute_reports ', on: q.query - 0.2 },
        ...(leave * (1 - bye) > 0.5
          ? [{ s: "WHERE station = '강남';", on: 0 }]
          : [{ s: "WHERE station = '강남';", on: q.query, line: 1 }]),
      ],
    })
  })
  layer(ctx, { alpha: making }, () =>
    query(ctx, t, {
      x: 200,
      y: 40,
      w: 1520,
      h: 88,
      size: 34,
      parts: [
        { s: 'CREATE INDEX ', on: q.create, hot: true },
        { s: 'idx_reports_station ', on: q.create + 0.25 },
        { s: 'ON commute_reports ', on: q.create + 0.5 },
        { s: '(station);', on: q.column - 0.2, hot: true },
      ],
    }),
  )
  if (t < q.query)
    layer(ctx, { alpha: arrive(t, 0.6) * (1 - ramp(t, q.query - 0.3, 0.3)) }, () =>
      chip(ctx, '역별 화면 로딩 5초', GRID.x, 100, { align: 'left', size: 44, fill: color.warn }),
    )

  layer(ctx, { alpha: ramp(t, q.bye + 0.6, 0.5) }, () =>
    chip(ctx, '느리다 → EXPLAIN → 자주 찾는 컬럼에 인덱스', GRID.x, GRID.y + GRID.h + 52, {
      align: 'left',
      size: 38,
      fill: color.sky,
    }),
  )
  teacher(ctx, t, bye > 0 ? img.sunghoSmile : img.sungho, '윤성호 · DBA', bye > 0 ? bye : 1 - leave)
}
export const poster = (q) => q.rest + 0.2

export function sounds(q) {
  return [
    { kind: 'low', at: 0.8 },
    { kind: 'type', at: q.query, letters: 26 },
    { kind: 'type', at: q.explain, letters: 8 },
    { kind: 'pop', at: q.plan },
    { kind: 'low', at: q.seq },
    { kind: 'type', at: q.each, letters: 60 },
    { kind: 'slide', at: q.grow },
    { kind: 'slide', at: q.shrink },
    { kind: 'pop', at: q.book - 0.2 },
    { kind: 'tick', at: q.page },
    { kind: 'slide', at: q.names - 0.1 },
    { kind: 'type', at: q.create, letters: 30 },
    { kind: 'chime', at: q.column + 0.1, soft: true },
    { kind: 'tick', at: q.ask },
    ...HITS.map((_, i) => ({ kind: 'pop', at: q.jump + 0.5 + i * 0.07, up: i })),
    { kind: 'slide', at: q.bars },
    { kind: 'thud', at: q.before + 0.5 },
    { kind: 'chime', at: q.after + 0.3 },
    { kind: 'slide', at: q.insert },
    { kind: 'low', at: q.fix },
    { kind: 'pop', at: q.pick + 0.2 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.grow, mood: 'held' },
  { from: q.jump, mood: 'open' },
]
