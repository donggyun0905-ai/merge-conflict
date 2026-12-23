// 교육 영상 "Iceberg: 스냅샷과 되돌리기" 의 그림. 위에 스냅샷 목록 셋, 아래에 데이터 파일 넷:
// 배치가 두 번 → 파일은 안 고침 → 스냅샷마다 목록 → 어제 읽기 → "지금" 표시 옮기기 → 6시 데이터 → 다시 넣기 → 정리.
import script from './iceberg.script.js'
import {
  MONO,
  arrive,
  arrow,
  box,
  chip,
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
    first: 0.4,
    twice: w('wrong', '두 번'),
    ask: w('wrong', '어제로'),
    never: c.from('never') - 0.2,
    files: w('never', '이미'),
    snap: c.from('snap') - 0.1,
    add: w('snap', '새 파일을'),
    list: w('snap', '목록을'),
    name: w('snap', '스냅샷'),
    travel: c.from('travel') - 0.1,
    old: w('travel', '어제 표를'),
    back: c.from('back') - 0.1,
    move: w('back', '옛날 목록으로'),
    after: c.from('after') - 0.1,
    six: w('after', '여섯'),
    again: c.from('again') - 0.1,
    refill: w('again', '그 부분만'),
    expire: c.from('expire') - 0.1,
    cut: w('expire', '정리'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.1,
    r2: w('end', '그래서'),
    total: c.total,
  }
}

// The snapshots, and the files each one lists. (A: 어제까지, B: 03시, C: 03시에 또, D: 06시)
const SNAPS = [
  { x: 150, clock: '어제', files: [0] },
  { x: 580, clock: '03:00', files: [0, 1] },
  { x: 1010, clock: '03:05', files: [0, 1, 2] },
  { x: 1440, clock: '06:00', files: [0, 1, 2, 3] },
]
const FILES = ['어제까지', '3시 매출', '3시 매출', '6시 매출']
const SX = 330
const TOP = 250
const FY = 610

export function draw(ctx, t, q, img) {
  sheet(ctx)
  const { on, during } = timers(t)

  scene(ctx, t, -1, q.never, () => {
    const row = (y, at, tone) =>
      layer(ctx, { alpha: arrive(t, at) }, () => {
        box(ctx, { x: 140, y, w: 900, h: 130, r: 24 }, { fill: color.white, stroke: tone, width: 5, shadow: true })
        text(ctx, '03:00 매출', 190, y + 83, { size: 48, weight: 800 })
        text(ctx, '1,840건', 990, y + 83, { size: 48, font: MONO, weight: 700, align: 'right', fill: tone })
      })
    row(240, q.first, color.sky)
    row(400, q.twice, color.warn)
    popIn(ctx, t, q.twice + 0.2, 590, 600, () =>
      chip(ctx, '같은 매출이 두 번', 590, 600, { size: 46, fill: color.warn }),
    )
    popIn(ctx, t, q.ask, 590, 720, () => chip(ctx, '어제로 돌아갈 수 있을까', 590, 720, { size: 46 }))
  })

  scene(ctx, t, q.never + 0.2, q.bye, () => {
    // Where "now" points: the last snapshot, moved back to yesterday's, then to the new one.
    const made = (i) => (i === 0 ? q.never + 0.4 : q.add + (i - 1) * 0.45)
    const cut = on(q.cut, 0.6)
    const refill = on(q.refill, 0.7)
    const moved = on(q.move, 0.8)
    const now = mix(SNAPS[3].x, SNAPS[1].x, moved)
    const reading = during(q.old - 0.1, q.back)
    const lit = t < q.travel ? 3 : reading > 0.4 ? 0 : t < q.move + 0.4 ? 3 : 1

    // Files stay where they are; the list decides which count.
    FILES.forEach((f, i) => {
      const seen = arrive(t, i === 0 ? q.never + 0.4 : made(i))
      const inList = SNAPS[lit].files.includes(i) || (i === 3 && refill > 0.5)
      layer(ctx, { alpha: seen * (inList || t < q.travel ? 1 : 0.4) }, () => {
        const x = SNAPS[i].x
        box(
          ctx,
          { x, y: FY, w: SX, h: 150, r: 20 },
          { fill: inList ? color.skySoft : color.white, stroke: i === 2 ? color.warn : color.sky, width: 5 },
        )
        text(ctx, f, x + SX / 2, FY + 68, { size: 42, weight: 800, align: 'center' })
        text(ctx, `data-0${i === 3 && refill > 0.5 ? 5 : i + 1}.parquet`, x + SX / 2, FY + 118, {
          size: 30,
          font: MONO,
          weight: 600,
          align: 'center',
          fill: color.gray,
        })
      })
    })
    layer(ctx, { alpha: on(q.files) * (1 - on(q.snap)) }, () =>
      chip(ctx, '쓴 파일은 고치지 않아요', 1160, FY + 75, { size: 46, fill: color.sky }),
    )

    SNAPS.forEach((s, i) => {
      const gone = i === 0 ? cut : 0
      layer(ctx, { alpha: arrive(t, q.list - 0.3 + i * 0.15) * (1 - gone * 0.75) }, () => {
        const on1 = lit === i && t > q.travel
        box(
          ctx,
          { x: s.x, y: TOP, w: SX, h: 210, r: 22 },
          { fill: color.white, stroke: on1 ? color.sky : color.gray, width: on1 ? 8 : 4, shadow: true },
        )
        text(ctx, s.clock, s.x + 30, TOP + 66, {
          size: 44,
          font: i ? MONO : undefined,
          weight: 800,
          fill: on1 ? color.sky : color.ink,
        })
        text(ctx, `파일 ${s.files.length}개`, s.x + SX - 30, TOP + 64, {
          size: 34,
          weight: 700,
          align: 'right',
          fill: color.gray,
        })
        s.files.forEach((f) =>
          box(
            ctx,
            { x: s.x + 30 + f * 70, y: TOP + 105, w: 58, h: 70, r: 10 },
            { fill: f === 2 ? color.warn : color.sky },
          ),
        )
        if (gone > 0) box(ctx, { x: s.x - 14, y: TOP + 100, w: (SX + 28) * gone, h: 10, r: 5 }, { fill: color.warn })
      })
    })
    // The list being used points at its files.
    if (t > q.travel)
      SNAPS[lit].files.forEach((f) =>
        arrow(ctx, [SNAPS[lit].x + SX / 2, TOP + 220], [SNAPS[f].x + SX / 2, FY - 12], 1, { width: 6 }),
      )
    if (refill > 0) arrow(ctx, [SNAPS[1].x + SX - 30, TOP + 220], [SNAPS[3].x + SX / 2, FY - 12], refill, { width: 6 })
    layer(ctx, { alpha: arrive(t, q.name) }, () => {
      const x = now + SX / 2
      chip(ctx, '지금', x, TOP - 60, { size: 42 })
    })
    layer(ctx, { alpha: reading }, () =>
      chip(ctx, '어제 표 읽기', SNAPS[0].x + SX / 2, TOP - 60, { size: 42, fill: color.sky }),
    )
    layer(ctx, { alpha: during(q.after + 0.2, q.refill) }, () =>
      chip(ctx, '같이 빠짐', SNAPS[3].x + SX / 2, FY + 205, { size: 40, fill: color.warn }),
    )
  })
  note(ctx, t, '스냅샷: 지금 표는 이 파일들', q.name, q.travel, { y: 850, fill: color.sky, size: 44 })
  note(ctx, t, 'FOR VERSION AS OF 스냅샷 번호', q.old, q.back, { y: 850, fill: color.ink, size: 42 })
  note(ctx, t, '파일은 그대로, 표시만 옮겨요', q.move + 0.5, q.after, { y: 850, fill: color.sky, size: 44 })
  note(ctx, t, '6시 데이터만 다시 넣기', q.refill, q.expire, { y: 850, fill: color.sky, size: 44 })
  note(ctx, t, 'expire_snapshots 뒤에는 못 돌아가요', q.cut, q.bye, { y: 850, fill: color.warn, size: 44 })

  rules(ctx, t, [
    { at: q.r1, head: '목록 보기', word: '고치지 않고 쌓아 둬요', code: '"store_sales$snapshots"' },
    { at: q.r2, head: '되돌리기', word: '표시만 옮겨요', code: 'rollback_to_snapshot' },
  ])
  host(ctx, t, img, '김하늘 · 데이터 엔지니어', q.never, q.bye)
}
export const poster = (q) => q.move + 1.2

export function sounds(q) {
  return [
    { kind: 'pop', at: q.first },
    { kind: 'thud', at: q.twice },
    { kind: 'low', at: q.ask },
    { kind: 'pop', at: q.never + 0.4 },
    ...[0, 1, 2].map((i) => ({ kind: 'pop', at: q.add + i * 0.45, up: i * 2 })),
    ...[0, 1, 2, 3].map((i) => ({ kind: 'tick', at: q.list - 0.3 + i * 0.15 })),
    { kind: 'chime', at: q.name, soft: true },
    { kind: 'slide', at: q.old },
    { kind: 'slide', at: q.move },
    { kind: 'chime', at: q.move + 0.8 },
    { kind: 'low', at: q.after + 0.2 },
    { kind: 'chime', at: q.refill + 0.6, soft: true },
    { kind: 'thud', at: q.cut },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'held' },
  { from: q.never, mood: 'calm' },
  { from: q.back, mood: 'open' },
]
