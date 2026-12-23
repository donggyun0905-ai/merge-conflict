// 교육 영상 "네트워크 기초" 의 그림. 왼쪽은 web-01, 오른쪽은 db-01, 사이에 이름 · 길 · 문:
// 어디서 끊겼나 → 이름 (DNS) → 길 (방화벽, 한참 기다림) → 문 (포트, 바로 거절) → nc 로 두드리기.
import script from './linux-network.script.js'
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
  note,
  place,
  popIn,
  rules,
  scene,
  sheet,
  terminal,
  text,
  timers,
} from '../draw.js'

export { script }
export const images = faces('taesik')

export function cues(c) {
  const w = c.word
  return {
    what: w('no', '어디가'),
    three: c.from('three') - 0.2,
    a: w('three', '이름'),
    b: w('three', '길'),
    c: w('three', '문'),
    name: c.from('name') - 0.1,
    dns: w('name', '디엔에스'),
    dig: w('name', '디그로'),
    unknown: c.from('unknown') - 0.1,
    typo: w('unknown', '오타이거나'),
    road: c.from('road') - 0.1,
    wall: w('road', '방화벽이'),
    timeout: c.from('timeout'),
    waitEnd: w('timeout', '시간 초과로'),
    port: c.from('port') - 0.1,
    empty: w('port', '듣고'),
    refused: w('port', '바로'),
    compare: c.from('compare') - 0.2,
    fast: w('compare', '프로그램을'),
    slow: w('compare', '방화벽을'),
    nc: c.from('nc') - 0.2,
    knock: w('nc', '두드려'),
    ok: w('nc', '확인할'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.1,
    r2: w('end', '길'),
    r3: w('end', '문'),
    total: c.total,
  }
}

const STOPS = [
  ['이름', 'DNS', 700],
  ['길', '방화벽', 960],
  ['문', '포트', 1220],
]

export function draw(ctx, t, q, img) {
  sheet(ctx)
  const { on } = timers(t)

  scene(ctx, t, -1, q.three, () => {
    place(ctx, { x: 90, y: 310, w: 380, h: 260 }, 'web-01', { size: 40 })
    place(ctx, { x: 860, y: 310, w: 380, h: 260 }, 'db-01', { size: 40, tone: color.sky })
    arrow(ctx, [490, 450], [840, 450], on(0.6, 0.6), { stroke: color.warn, dash: [18, 16] })
    popIn(ctx, t, q.what, 665, 450, () => chip(ctx, '?', 665, 450, { size: 70, fill: color.warn }))
  })

  // ── The three places it can break ──
  scene(ctx, t, q.three + 0.2, q.compare, () => {
    place(ctx, { x: 70, y: 400, w: 380, h: 300 }, 'web-01', { size: 40 })
    place(ctx, { x: 1470, y: 400, w: 380, h: 300 }, 'db-01', { size: 40, tone: color.sky })
    const step = t < q.name ? -1 : t < q.road ? 0 : t < q.port ? 1 : 2
    const reach = step < 0 ? 0 : step === 0 ? 700 : step === 1 ? 960 : 1220
    if (step >= 0) {
      const from = [q.name, q.road, q.port][step]
      arrow(ctx, [465, 560], [reach - 105, 560], on(from + 0.2, 0.7), { stroke: step === 0 ? color.sky : color.warn })
    }
    STOPS.forEach(([name, sub, x], i) => {
      const lit = step === i
      layer(ctx, { alpha: arrive(t, [q.a, q.b, q.c][i]) }, () => {
        box(
          ctx,
          { x: x - 90, y: 450, w: 180, h: 220, r: 24 },
          { fill: lit ? color.sky : i < step ? color.skySoft : color.white, stroke: color.sky, width: 5, shadow: true },
        )
        text(ctx, name, x, 560, { size: 56, weight: 800, align: 'center', fill: lit ? color.white : color.ink })
        text(ctx, sub, x, 622, { size: 32, weight: 600, align: 'center', fill: lit ? color.white : color.gray })
      })
    })
    // Port: nobody behind the door.
    layer(ctx, { alpha: on(q.empty) }, () => {
      text(ctx, '5432', 1660, 560, { size: 54, font: MONO, weight: 700, align: 'center' })
      text(ctx, '듣는 프로그램 없음', 1660, 630, { size: 34, weight: 700, align: 'center', fill: color.warn })
    })
  })
  const shell = (from, to, rows) =>
    scene(ctx, t, from, to, () => terminal(ctx, t, { x: 310, y: 90, w: 1300, size: 38, rows }), 0.3)
  shell(q.name, q.unknown, [
    { cmd: 'dig +short db-01.dativus.internal', at: q.dig - 0.6 },
    { out: '10.20.3.31', at: q.dig + 0.9 },
  ])
  shell(q.unknown, q.road, [
    { cmd: 'ping bd-01', at: q.unknown + 0.1 },
    { out: 'Name or service not known', at: q.unknown + 0.7, warn: true },
  ])
  shell(q.road + 0.2, q.port, [
    { cmd: 'nc -zv db-01 5432', at: q.wall - 0.3 },
    { out: '… timed out', at: q.waitEnd, warn: true },
  ])
  shell(q.port, q.compare, [
    { cmd: 'nc -zv db-01 5432', at: q.port + 0.2 },
    { out: 'Connection refused', at: q.refused, warn: true },
  ])
  note(ctx, t, '이름 → 주소', q.dns, q.unknown, { y: 800, fill: color.sky })
  note(ctx, t, '오타이거나, 없는 서버', q.typo, q.road, { y: 800, fill: color.warn })
  scene(ctx, t, q.timeout, q.port, () => {
    const s = Math.min(1, (t - q.timeout) / (q.waitEnd - q.timeout))
    box(ctx, { x: 660, y: 770, w: 600, h: 40, r: 20 }, { fill: color.white, stroke: color.gray, width: 4 })
    box(ctx, { x: 664, y: 774, w: Math.max(32, 592 * s), h: 32, r: 16 }, { fill: color.warn })
    text(ctx, s < 1 ? '대답을 기다리는 중' : '시간 초과', 960, 870, {
      size: 40,
      weight: 800,
      align: 'center',
      fill: color.warn,
    })
  })
  note(ctx, t, '기다릴 것도 없이 바로 거절', q.refused + 0.2, q.compare, { y: 800, fill: color.warn })

  // ── Fast or slow ──
  scene(ctx, t, q.compare + 0.2, q.nc, () => {
    const card = (x, at, head, err, look) =>
      layer(ctx, { alpha: arrive(t, at) }, () => {
        box(ctx, { x, y: 230, w: 780, h: 440, r: 30 }, { fill: color.white, stroke: color.faint, shadow: true })
        text(ctx, head, x + 390, 330, { size: 56, weight: 800, align: 'center' })
        text(ctx, err, x + 390, 410, { size: 38, font: MONO, weight: 600, align: 'center', fill: color.warn })
        arrow(ctx, [x + 390, 440], [x + 390, 520], 1, { width: 7 })
        chip(ctx, look, x + 390, 590, { size: 46, fill: color.sky })
      })
    card(140, q.compare + 0.3, '바로 거절되면', 'Connection refused', '프로그램이 떠 있나')
    card(1000, q.slow - 1.4, '한참 기다리면', 'timed out', '방화벽이 막나')
  })

  // ── Knock ──
  scene(ctx, t, q.nc + 0.2, q.bye, () =>
    terminal(ctx, t, {
      x: 260,
      y: 300,
      w: 1400,
      size: 50,
      rows: [
        { cmd: 'nc -zv db-01 5432', at: q.knock - 0.3 },
        { out: 'Connection to db-01 5432', at: q.ok - 0.4 },
        { out: 'port [tcp/postgresql] succeeded!', at: q.ok - 0.3 },
      ],
    }),
  )
  note(ctx, t, '이제 앱도 붙을 수 있어요', q.ok, q.bye, { y: 700, fill: color.sky, size: 48 })

  rules(ctx, t, [
    { at: q.r1, head: '1. 이름', word: 'dig', mono: true },
    { at: q.r2, head: '2. 길', word: 'nc · ufw status', mono: true },
    { at: q.r3, head: '3. 문', word: 'ss -tlnp', mono: true },
  ])
  host(ctx, t, img, '오태식 · 리눅스 서버 담당', q.three, q.bye)
}
export const poster = (q) => q.waitEnd + 0.8

export function sounds(q) {
  return [
    { kind: 'low', at: 0.8 },
    { kind: 'pop', at: q.what },
    { kind: 'pop', at: q.a },
    { kind: 'pop', at: q.b, up: 1 },
    { kind: 'pop', at: q.c, up: 2 },
    { kind: 'slide', at: q.name + 0.2 },
    { kind: 'type', at: q.dig - 0.6, letters: 30 },
    { kind: 'chime', at: q.dig + 0.9, soft: true },
    { kind: 'low', at: q.unknown + 0.7 },
    { kind: 'thud', at: q.wall },
    { kind: 'low', at: q.waitEnd },
    { kind: 'slide', at: q.port + 0.2 },
    { kind: 'thud', at: q.refused },
    { kind: 'pop', at: q.compare + 0.3 },
    { kind: 'pop', at: q.slow - 1.4, up: 2 },
    { kind: 'type', at: q.knock - 0.3, letters: 17 },
    { kind: 'chime', at: q.ok },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 2 },
    { kind: 'pop', at: q.r3, up: 4 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.wall, mood: 'held' },
  { from: q.nc, mood: 'open' },
]
