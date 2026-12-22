// 교육 영상 "두 테이블 잇기: JOIN" 의 그림. 같은 네 줄이 처음부터 끝까지 화면에 남아요:
// 표 둘 → 번호로 짝 → 한 줄로 붙음 → 짝 없는 줄이 빠짐 (JOIN) → 돌아와 NULL (LEFT JOIN) → 그 줄만 (WHERE).
import script from './sql-join.script.js'
import {
  MONO,
  arrive,
  box,
  chip,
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
} from '../draw.js'

export { script }
export const images = {
  sungho: 'src/assets/sprites/sungho-neutral.webp',
  sunghoSmile: 'src/assets/sprites/sungho-smile.webp',
}

/** [제보 id, member_id, station], as in the company database after the mission's setup. */
const REPORTS = [
  [1, 14, '판교'],
  [3, 40, '홍대입구'],
  [301, 9002, '판교'],
  [5, 66, '강남'],
]
/** [id, name, grade] */
const MEMBERS = [
  [14, '정도윤', 'BASIC'],
  [40, '김지호', 'VIP'],
  [66, '조예준', 'BASIC'],
]
/** The report whose member has left, and the one that moves up when it goes. */
const LOST = 2

export function cues(c) {
  const w = c.word
  return {
    noGrade: w('need', '제보 표에는'),
    other: c.from('other') - 0.35,
    gradeCol: w('other', '회원'),
    key: w('key', '회원 번호'),
    keyL: w('key', '제보의'),
    keyR: w('key', '회원의'),
    join: c.from('join'),
    link: w('join', '번호가'),
    glue: w('join', '옆으로'),
    grade: w('grade', '등급이'),
    four: w('count', '네'),
    three: w('count', '세'),
    lost: c.from('lost'),
    noPair: w('lost', '짝이'),
    drop: w('lost', '버려요') - 0.15,
    left: c.from('left'),
    back: w('left', '왼쪽'),
    fill: w('null', '널'),
    where: c.from('where'),
    pick: w('where', '널인'),
    only: c.from('only'),
    choose: c.from('choose') - 0.45,
    inner: c.from('choose'),
    outer: w('choose', '왼쪽'),
    bye: c.from('end') - 0.35,
    total: c.total,
  }
}

const H_ROW = 100
const ROW_Y = (i) => 372 + i * 118
const LW = 760
const RW = 760
const COL_L = [40, 200, 470]
const COL_R = [40, 230, 520]

function cells(ctx, x, y, cols, values, o = {}) {
  values.forEach((v, i) =>
    text(ctx, String(v), x + cols[i], y + 64, {
      size: 40,
      font: MONO,
      weight: 600,
      fill: o.inks?.[i] ?? color.ink,
    }),
  )
}
function head(ctx, x, y, w, name, cols, names, inks) {
  chip(ctx, name, x, y - 74, { align: 'left', size: 34, fill: inks.tag })
  names.forEach((n, i) =>
    text(ctx, n, x + cols[i], y, { size: 30, font: MONO, weight: 600, fill: inks[i] ?? color.gray }),
  )
}

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)

  const other = ramp(t, q.other, 0.8)
  const glue = ramp(t, q.glue, 0.8)
  const drop = ramp(t, q.drop, 0.6)
  const back = ramp(t, q.back, 0.7)
  const gone = drop * (1 - back)
  const fill = ramp(t, q.fill - 0.35, 0.6)
  const only = ramp(t, q.only - 0.15, 0.7)
  const choose = ramp(t, q.choose, 0.6)
  const bye = ramp(t, q.bye, 0.8)
  const stage = 1 - choose

  // ── The two tables ──
  // Apart: left 90, right 1070. Glued: one wide row in the middle.
  const lx = mix(90, 200, glue)
  const rx = mix(1070 + (1 - other) * 900, 200 + LW, glue)
  layer(ctx, { alpha: stage * ramp(t, 0.1, 0.6) }, () => {
    const keyL = ramp(t, q.keyL, 0.35)
    const keyR = ramp(t, q.keyR, 0.35)
    const none = ramp(t, q.noGrade, 0.4) * (1 - other)
    head(ctx, lx, 330, LW, '제보 commute_reports', COL_L, ['id', 'member_id', 'station'], {
      tag: color.ink,
      1: hexMix(color.gray, color.sky, keyL),
    })
    layer(ctx, { alpha: none }, () => {
      box(ctx, { x: 890, y: 290, w: 270, h: 554, r: 20 }, { stroke: color.gray, dash: [14, 12], width: 4 })
      text(ctx, '등급?', 1025, 582, { size: 48, weight: 800, fill: color.gray, align: 'center' })
    })
    if (other > 0)
      head(ctx, rx, 330, RW, '회원 members', COL_R, ['id', 'name', 'grade'], {
        tag: color.sky,
        0: hexMix(color.gray, color.sky, keyR),
        2: hexMix(color.gray, color.sky, ramp(t, q.gradeCol, 0.4)),
      })

    // Where a report's row stands: the last one moves up when the lost one goes.
    const rowOf = (i) => (i > LOST ? i - gone : i)
    // Lines between equal numbers.
    const links = 1 - glue
    if (links > 0)
      REPORTS.forEach(([, m], i) => {
        const j = MEMBERS.findIndex((r) => r[0] === m)
        if (j < 0) return
        const p = ramp(t, q.link + i * 0.14, 0.5)
        layer(ctx, { alpha: links }, () => {
          const from = [lx + LW, ROW_Y(i) + H_ROW / 2]
          const to = [rx, ROW_Y(j) + H_ROW / 2]
          curve(ctx, from, to, p, { stroke: color.sky })
          if (p > 0) dot(ctx, ...from, 13, color.sky)
          if (p > 0.95) dot(ctx, ...to, 13, color.sky)
        })
      })
    // A dangling end on the row with no partner.
    layer(ctx, { alpha: ramp(t, q.link + 0.5, 0.4) * links }, () => {
      const y = ROW_Y(LOST) + H_ROW / 2
      curve(ctx, [lx + LW, y], [lx + LW + 90, y], 1, { stroke: color.warn })
      dot(ctx, lx + LW + 90, y, 13, color.warn)
    })

    REPORTS.forEach((r, i) => {
      const lost = i === LOST
      const y = ROW_Y(mix(rowOf(i), lost ? 1 : rowOf(i), only)) + (lost ? gone * 90 : 0)
      const alpha = arrive(t, 0.25 + i * 0.1) * (lost ? 1 - gone : 1 - only)
      layer(ctx, { alpha }, () => {
        const warn = lost ? ramp(t, q.lost, 0.35) * (1 - back) : 0
        const hot = lost ? ramp(t, q.pick, 0.35) : 0
        box(
          ctx,
          { x: lx, y, w: LW, h: H_ROW, r: 16 },
          {
            fill: hexMix(color.white, color.warnSoft, warn),
            stroke: hexMix(hot > 0.5 ? color.sky : color.ink, color.warn, warn),
            width: 4,
            shadow: true,
          },
        )
        const pill = keyL * (1 - ramp(t, q.four, 0.4))
        layer(ctx, { alpha: Math.max(pill, warn) }, () =>
          box(
            ctx,
            { x: lx + COL_L[1] - 16, y: y + 20, w: 130, h: 60, r: 12 },
            { fill: warn ? color.white : color.skySoft },
          ),
        )
        cells(ctx, lx, y, COL_L, r, { inks: [color.gray] })
      })
    })

    MEMBERS.forEach((r, j) => {
      const i = REPORTS.findIndex((x) => x[1] === r[0])
      const y = ROW_Y(mix(j, rowOf(i), glue))
      layer(ctx, { alpha: arrive(t, q.other + 0.3 + j * 0.1) * (1 - only) }, () => {
        const graded = ramp(t, q.grade, 0.4) * (1 - ramp(t, q.four, 0.4))
        const first = ramp(t, q.gradeCol, 0.4) * (1 - ramp(t, q.key, 0.4))
        box(
          ctx,
          { x: rx, y, w: RW, h: H_ROW, r: 16 },
          { fill: color.skySoft, stroke: color.sky, width: 4, shadow: true },
        )
        layer(ctx, { alpha: keyR * (1 - ramp(t, q.four, 0.4)) }, () =>
          box(ctx, { x: rx + COL_R[0] - 16, y: y + 20, w: 82, h: 60, r: 12 }, { fill: color.white }),
        )
        layer(ctx, { alpha: Math.max(graded, first) }, () =>
          box(ctx, { x: rx + COL_R[2] - 16, y: y + 20, w: 156, h: 60, r: 12 }, { fill: color.skyMid }),
        )
        cells(ctx, rx, y, COL_R, r)
      })
    })

    // The empty right side: a hole first, then NULL written in it.
    if (glue > 0.9) {
      const y = ROW_Y(mix(LOST, 1, only)) + gone * 90
      const hole = ramp(t, q.noPair, 0.35) * (1 - gone)
      layer(ctx, { alpha: hole }, () => {
        box(
          ctx,
          { x: rx, y, w: RW, h: H_ROW, r: 16 },
          { fill: '#eef2f5', stroke: ramp(t, q.back, 0.1) ? color.gray : color.warn, width: 4, dash: [14, 12] },
        )
        layer(ctx, { alpha: 1 - ramp(t, q.back - 0.1, 0.2) }, () =>
          text(ctx, '짝이 없음', rx + RW / 2, y + 64, { size: 38, weight: 700, fill: color.warn, align: 'center' }),
        )
        COL_R.forEach((cx, k) => {
          const p = pop(t, q.fill + k * 0.16)
          layer(ctx, { alpha: Math.min(1, fill * 2), scale: p, x: rx + cx + 48, y: y + 50 }, () =>
            chip(ctx, 'NULL', rx + cx + 48, y + 50, { size: 34, font: MONO, fill: color.gray }),
          )
        })
      })
    }
  })

  // ── How many rows: before and after ──
  const tally = (s, on, off, o) =>
    layer(ctx, { alpha: stage * ramp(t, on, 0.3) * (1 - ramp(t, off, 0.3)), scale: pop(t, on), x: 960, y: 890 }, () =>
      chip(ctx, s, 960, 890, { size: 40, ...o }),
    )
  tally('제보 4줄', q.four, q.three, { fill: color.skySoft, ink: color.ink })
  tally('제보 4줄, 결과 3줄', q.three, q.back, { fill: color.warn })
  tally('제보 4줄, 결과 4줄', q.back + 0.4, q.where, { fill: color.sky })
  tally('탈퇴한 회원의 제보', q.only + 0.35, q.choose, { fill: color.sky })

  // ── The query, growing with the story ──
  const bar = ramp(t, q.join - 0.35, 0.5) * stage
  layer(ctx, { alpha: bar }, () =>
    query(ctx, t, {
      x: 200,
      y: 40,
      w: 1520,
      h: mix(88, 142, ramp(t, q.where - 0.1, 0.4)),
      size: 36,
      parts: [
        { s: 'FROM commute_reports r ', on: q.join - 0.3 },
        { s: 'LEFT ', on: q.left + 0.1, hot: true },
        { s: 'JOIN ', on: q.join, hot: true },
        { s: 'members m ', on: q.join + 0.1 },
        { s: 'ON m.id = r.member_id', on: q.link },
        { s: 'WHERE m.id IS NULL', on: q.where, line: 1, hot: true },
      ],
    }),
  )

  // ── Side by side: what each keeps ──
  if (choose > 0) {
    const panel = (x, w, title, note, on, keep) =>
      layer(ctx, { alpha: ramp(t, on, 0.45) }, () => {
        box(ctx, { x, y: 170, w, h: 700, r: 26 }, { fill: color.white, stroke: color.faint, shadow: true })
        text(ctx, title, x + w / 2, 262, { size: 56, font: MONO, weight: 700, align: 'center' })
        text(ctx, note, x + w / 2, 322, { size: 34, weight: 600, fill: color.gray, align: 'center' })
        const half = (w - 80) / 2
        REPORTS.forEach((r, i) => {
          const y = 366 + i * 118
          const lost = i === LOST
          const a = arrive(t, on + 0.2 + i * 0.09)
          layer(ctx, { alpha: a }, () => {
            const off = lost && !keep
            box(
              ctx,
              { x: x + 40, y, w: half, h: 90, r: 14 },
              off
                ? { stroke: color.faint, width: 4, dash: [12, 12] }
                : { fill: color.white, stroke: color.ink, width: 4 },
            )
            text(ctx, String(r[1]), x + 40 + half / 2, y + 58, {
              size: 36,
              font: MONO,
              align: 'center',
              fill: off ? '#b4c0ca' : color.ink,
            })
            if (off) return
            box(
              ctx,
              { x: x + 40 + half, y, w: half, h: 90, r: 14 },
              lost
                ? { fill: '#eef2f5', stroke: color.gray, width: 4, dash: [12, 12] }
                : { fill: color.skySoft, stroke: color.sky, width: 4 },
            )
            const m = MEMBERS.find((v) => v[0] === r[1])
            text(ctx, m ? m[2] : 'NULL', x + 40 + half * 1.5, y + 58, {
              size: 36,
              font: MONO,
              align: 'center',
              fill: m ? color.ink : color.gray,
            })
          })
        })
      })
    const w = mix(780, 560, bye)
    panel(mix(150, 70, bye), w, 'JOIN', '짝이 있는 줄만', q.inner, false)
    panel(mix(990, 670, bye), w, 'LEFT JOIN', '왼쪽 줄은 모두', q.outer, true)
  }

  // ── The DBA, at the start and the end ──
  teacher(ctx, t, bye > 0 ? img.sunghoSmile : img.sungho, '윤성호 · DBA', bye > 0 ? bye : 1 - other)
}

export const poster = (q) => q.fill + 1.2

export function sounds(q) {
  return [
    { kind: 'low', at: q.noGrade },
    { kind: 'slide', at: q.other },
    { kind: 'tick', at: q.keyL },
    { kind: 'tick', at: q.keyR },
    { kind: 'type', at: q.join - 0.2, letters: 24 },
    ...[0, 1, 2].map((i) => ({ kind: 'pop', at: q.link + i * 0.14 + 0.1, up: i * 2 })),
    { kind: 'slide', at: q.glue },
    { kind: 'chime', at: q.glue + 0.7, soft: true },
    { kind: 'tick', at: q.four },
    { kind: 'low', at: q.three },
    { kind: 'slide', at: q.drop },
    { kind: 'type', at: q.left + 0.1, letters: 5 },
    { kind: 'slide', at: q.back },
    ...[0, 1, 2].map((i) => ({ kind: 'pop', at: q.fill + i * 0.16 })),
    { kind: 'type', at: q.where, letters: 18 },
    { kind: 'chime', at: q.only + 0.35 },
    { kind: 'pop', at: q.inner },
    { kind: 'pop', at: q.outer, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.three, mood: 'held' },
  { from: q.back, mood: 'open' },
]
