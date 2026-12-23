// 교육 영상 "CDC: 바뀐 것만 보내기" 의 그림. 왼쪽 DB 의 표와 WAL, 오른쪽으로 흘러가는 이벤트:
// 밤마다 통째 복사 → 낮의 일이 사라짐 → WAL → Debezium 이 읽음 → c · u · d → before/after → 멈추면 쌓임.
import script from './cdc.script.js'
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
  popIn,
  rules,
  scene,
  sheet,
  text,
  timers,
} from '../draw.js'

export { script }
export const images = faces('jiyoon')

export function cues(c) {
  const w = c.word
  return {
    table: 0.3,
    copy: w('dump', '통째로'),
    few: w('dump', '몇 줄뿐'),
    lost: c.from('lost') - 0.2,
    twice: w('lost', '두 번'),
    night: w('lost', '밤에는'),
    gone: w('lost', '중간에'),
    wal: c.from('wal') - 0.2,
    diary: w('wal', '일기처럼'),
    name: w('wal', '왈이라고'),
    read: c.from('read') - 0.1,
    send: w('read', '바뀐 줄마다'),
    kinds: c.from('kinds') - 0.1,
    u: w('kinds', '바뀌면'),
    d: w('kinds', '지워지면'),
    before: c.from('before') - 0.2,
    both: w('before', '바뀌기 전과'),
    after: w('before', '바뀐 뒤가'),
    full: c.from('full') - 0.1,
    fix: w('full', '옛날 값을'),
    pause: c.from('pause') - 0.2,
    pile: w('pause', '쌓아'),
    disk: w('pause', '디스크가'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.1,
    r2: w('end', '바뀐'),
    total: c.total,
  }
}

const DB = { x: 90, y: 200, w: 640, h: 600 }
const LOG = ['c  m-901', 'u  m-117', 'd  m-044', 'u  m-117', 'u  m-230', 'c  m-902']

function database(ctx, a = 1) {
  layer(ctx, { alpha: a }, () => {
    box(ctx, { ...DB, r: 28 }, { fill: color.white, stroke: color.ink, width: 5, shadow: true })
    text(ctx, 'PostgreSQL', DB.x + 40, DB.y + 66, { size: 42, weight: 800 })
  })
}

export function draw(ctx, t, q, img) {
  sheet(ctx)
  const { on, during } = timers(t)

  // ── The whole table, every night ──
  scene(ctx, t, -1, q.lost, () => {
    const p = on(q.copy, 1)
    const grid = (x, y, a) =>
      layer(ctx, { alpha: a }, () => {
        box(ctx, { x, y, w: 420, h: 440, r: 22 }, { fill: color.white, stroke: color.gray, width: 4, shadow: true })
        for (let i = 0; i < 9; i++) {
          const hot = i === 2 || i === 6 ? on(q.few) : 0
          box(ctx, { x: x + 30, y: y + 32 + i * 43, w: 360, h: 30, r: 8 }, { fill: hot > 0.5 ? color.sky : '#d5dce2' })
        }
      })
    grid(120, 230, arrive(t, q.table))
    arrow(ctx, [560, 450], [710, 450], p, { width: 9 })
    grid(mix(120, 730, p), 230, p)
    text(ctx, 'members', 330, 730, { size: 40, font: MONO, weight: 700, align: 'center' })
    layer(ctx, { alpha: p }, () =>
      text(ctx, '밤마다 통째로 복사', 940, 730, { size: 40, weight: 800, align: 'center', fill: color.warn }),
    )
    layer(ctx, { alpha: on(q.few) }, () => chip(ctx, '바뀐 건 몇 줄', 330, 810, { size: 40, fill: color.sky }))
  })

  // ── Two changes in a day, one of them seen ──
  scene(ctx, t, q.lost + 0.2, q.wal, () => {
    const y = 430
    box(ctx, { x: 200, y: y - 4, w: 1520, h: 8, r: 4 }, { fill: color.gray })
    const grade = (x, at, clock, label, dim = 0) =>
      layer(ctx, { alpha: arrive(t, at) * (1 - dim * 0.7) }, () => {
        box(ctx, { x: x - 14, y: y - 14, w: 28, h: 28, r: 14 }, { fill: color.ink })
        text(ctx, clock, x, y + 76, { size: 38, font: MONO, weight: 600, align: 'center', fill: color.gray })
        chip(ctx, label, x, y - 90, { size: 48, fill: color.ink })
      })
    const g = on(q.gone)
    grade(320, q.lost + 0.3, '09:00', 'BRONZE', g)
    grade(700, q.twice - 0.1, '11:20', 'SILVER', g)
    grade(1080, q.twice + 0.3, '16:40', 'GOLD')
    layer(ctx, { alpha: arrive(t, q.night) }, () => {
      box(ctx, { x: 1420, y: 250, w: 240, h: 360, r: 24 }, { fill: color.skySoft, stroke: color.sky, width: 5 })
      text(ctx, '밤 복사', 1540, 320, { size: 40, weight: 800, align: 'center', fill: color.sky })
      text(ctx, 'GOLD', 1540, 445, { size: 52, font: MONO, weight: 700, align: 'center' })
      text(ctx, '00:00', 1540, 570, { size: 38, font: MONO, weight: 600, align: 'center', fill: color.gray })
    })
  })
  note(ctx, t, '중간에 SILVER였던 건 아무도 몰라요', q.gone, q.wal, { y: 740, fill: color.warn, size: 48 })

  // ── The write-ahead log, and a reader beside it ──
  const flow = (from, to, fn) => scene(ctx, t, from, to, fn)
  flow(q.wal + 0.2, q.before, () => {
    database(ctx)
    const named = on(q.name)
    text(ctx, '바뀐 내용을 적는 일기', DB.x + 40, DB.y + 130, { size: 36, weight: 700, fill: color.gray })
    layer(ctx, { alpha: named }, () => chip(ctx, 'WAL', DB.x + 530, DB.y + 52, { size: 42, fill: color.sky }))
    LOG.forEach((l, i) =>
      layer(ctx, { alpha: arrive(t, q.diary - 0.4 + i * 0.16) }, () => {
        const y = DB.y + 160 + i * 68
        const at = q.send + i * 0.3
        const hot = during(at - 0.2, at + 0.5)
        box(
          ctx,
          { x: DB.x + 40, y, w: 560, h: 58, r: 10 },
          { fill: hot > 0.4 ? color.skySoft : '#eef2f5', stroke: hot > 0.4 ? color.sky : undefined, width: 4 },
        )
        text(ctx, l, DB.x + 66, y + 41, { size: 34, font: MONO, weight: 600 })
      }),
    )
    layer(ctx, { alpha: arrive(t, q.read) }, () => {
      arrow(ctx, [DB.x + DB.w + 20, 500], [890, 500], on(q.read + 0.2), { width: 8 })
      box(ctx, { x: 900, y: 420, w: 330, h: 160, r: 24 }, { fill: color.ink, shadow: true })
      text(ctx, 'Debezium', 1065, 490, { size: 46, weight: 800, align: 'center', fill: color.white })
      text(ctx, 'CDC', 1065, 545, { size: 36, font: MONO, weight: 700, align: 'center', fill: color.skyMid })
    })
    layer(ctx, { alpha: on(q.send) * (1 - on(q.kinds)) }, () => {
      box(ctx, { x: 1390, y: 330, w: 440, h: 340, r: 24 }, { fill: color.white, stroke: color.sky, width: 5 })
      text(ctx, 'dtv.public.members', 1610, 390, {
        size: 32,
        font: MONO,
        weight: 700,
        align: 'center',
        fill: color.sky,
      })
    })
    layer(ctx, { alpha: 1 - on(q.kinds) }, () => {
      for (let i = 0; i < 6; i++) {
        const p = clamp((t - q.send - i * 0.3) / 0.8, 0, 1)
        if (p <= 0) continue
        const tx = 1470 + (i % 3) * 140
        const ty = 470 + Math.floor(i / 3) * 110
        const [x, y] = [mix(1230, tx, p), mix(500, ty, p)]
        box(ctx, { x: x - 45, y: y - 34, w: 90, h: 68, r: 14 }, { fill: color.sky })
        text(ctx, LOG[i][0], x, y + 14, { size: 40, font: MONO, weight: 700, align: 'center', fill: color.white })
      }
    })
    ;[
      [q.kinds + 0.1, 'c', '새로 생김', 'INSERT'],
      [q.u, 'u', '바뀜', 'UPDATE'],
      [q.d, 'd', '지워짐', 'DELETE'],
    ].forEach(([at, op, ko, sql], i) =>
      popIn(ctx, t, at, 1580, 330 + i * 170, () => {
        const y = 260 + i * 170
        box(
          ctx,
          { x: 1330, y, w: 500, h: 145, r: 22 },
          { fill: color.white, stroke: color.sky, width: 5, shadow: true },
        )
        text(ctx, op, 1400, y + 100, { size: 84, font: MONO, weight: 700, align: 'center', fill: color.sky })
        text(ctx, ko, 1480, y + 65, { size: 42, weight: 800 })
        text(ctx, sql, 1480, y + 115, { size: 34, font: MONO, weight: 600, fill: color.gray })
      }),
    )
  })

  // ── One event ──
  scene(ctx, t, q.before + 0.2, q.pause, () => {
    // The old value is missing until the table is told to log it.
    const missing = on(q.full + 0.2) * (1 - on(q.fix + 0.9))
    const card = (x, at, head, tone, blank) =>
      layer(ctx, { alpha: arrive(t, at) }, () => {
        box(ctx, { x, y: 230, w: 660, h: 330, r: 26 }, { fill: color.white, stroke: tone, width: 6, shadow: true })
        text(ctx, head, x + 40, 300, { size: 44, font: MONO, weight: 700, fill: tone })
        const f = { size: 42, font: MONO, weight: 600 }
        if (blank > 0.5) text(ctx, 'null', x + 40, 420, { ...f, size: 60, fill: color.warn })
        else {
          text(ctx, 'id:    m-117', x + 40, 390, f)
          text(ctx, `grade: ${head === 'before' ? 'SILVER' : 'GOLD'}`, x + 40, 470, { ...f, weight: 700 })
        }
      })
    card(150, q.both - 0.2, 'before', missing > 0.5 ? color.warn : color.gray, missing)
    arrow(ctx, [835, 395], [1085, 395], on(q.after), { width: 10 })
    card(1110, q.after, 'after', color.sky, 0)
    layer(ctx, { alpha: on(q.fix) }, () => {
      box(ctx, { x: 260, y: 640, w: 1400, h: 120, r: 22 }, { fill: color.ink })
      text(ctx, 'ALTER TABLE members REPLICA IDENTITY FULL;', 960, 715, {
        size: 46,
        font: MONO,
        weight: 600,
        align: 'center',
        fill: color.white,
      })
    })
  })

  // ── The reader stops ──
  scene(ctx, t, q.pause + 0.2, q.bye, () => {
    database(ctx)
    const p = clamp((t - q.pile + 0.6) / 3, 0, 1)
    const n = Math.floor(2 + p * 9)
    for (let i = 0; i < n; i++)
      box(
        ctx,
        { x: DB.x + 50, y: DB.y + 530 - i * 41, w: 540, h: 33, r: 8 },
        { fill: i > 7 ? color.warn : color.skyMid },
      )
    arrow(ctx, [DB.x + DB.w + 20, 500], [890, 500], 1, { stroke: color.faint, width: 8 })
    box(ctx, { x: 900, y: 420, w: 330, h: 160, r: 24 }, { fill: '#d5dce2' })
    text(ctx, 'Debezium', 1065, 490, { size: 46, weight: 800, align: 'center', fill: color.gray })
    text(ctx, '멈춤', 1065, 545, { size: 36, weight: 700, align: 'center', fill: color.warn })
    layer(ctx, { alpha: arrive(t, q.pile) }, () => {
      text(ctx, '아직 안 읽은 일기', 1330, 420, { size: 44, weight: 800 })
      text(ctx, '못 버리고 쌓여요', 1330, 485, { size: 44, weight: 800, fill: color.warn })
    })
    popIn(ctx, t, q.disk, 1500, 600, () => chip(ctx, '디스크 가득', 1500, 600, { size: 48, fill: color.warn }))
  })

  rules(ctx, t, [
    { at: q.r1, head: '밤마다', word: '통째로 복사하지 말고', code: 'SELECT * FROM members' },
    { at: q.r2, head: '바뀔 때마다', word: '바뀐 줄만', code: 'WAL → Debezium → Kafka' },
  ])
  host(ctx, t, img, '서지윤 · 스트리밍 담당', q.lost, q.bye)
}
export const poster = (q) => q.d + 0.8

export function sounds(q) {
  return [
    { kind: 'pop', at: q.table },
    { kind: 'slide', at: q.copy },
    { kind: 'tick', at: q.few },
    { kind: 'pop', at: q.twice - 0.1 },
    { kind: 'pop', at: q.twice + 0.3, up: 2 },
    { kind: 'thud', at: q.night },
    { kind: 'low', at: q.gone },
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ kind: 'tick', at: q.diary - 0.4 + i * 0.16 })),
    { kind: 'chime', at: q.name, soft: true },
    { kind: 'pop', at: q.read },
    ...[0, 2, 4].map((i) => ({ kind: 'slide', at: q.send + i * 0.3 })),
    { kind: 'pop', at: q.kinds + 0.1 },
    { kind: 'pop', at: q.u, up: 2 },
    { kind: 'pop', at: q.d, up: 4 },
    { kind: 'pop', at: q.both - 0.2 },
    { kind: 'pop', at: q.after, up: 2 },
    { kind: 'low', at: q.full + 0.2 },
    { kind: 'chime', at: q.fix + 0.9 },
    { kind: 'thud', at: q.pause + 0.3 },
    { kind: 'low', at: q.disk },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'held' },
  { from: q.wal, mood: 'open' },
  { from: q.pause, mood: 'held' },
  { from: q.bye, mood: 'open' },
]
