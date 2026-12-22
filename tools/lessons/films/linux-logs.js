// 교육 영상 "로그 읽기: grep 과 파이프" 의 그림. 위는 로그 파일, 아래는 셸:
// 140줄 → tail 은 끝 → grep 은 고르기 → 파이프로 잇기 → 13줄, 끝의 3줄 → 원인 → 파일로 저장.
import script from './linux-logs.script.js'
import {
  MONO,
  arrive,
  box,
  chip,
  clamp,
  color,
  curve,
  dot,
  layer,
  mix,
  note,
  pop,
  rules,
  teacher,
  terminal,
  text,
  timers,
  W,
} from '../draw.js'

export { script }
export const images = {
  taesik: 'src/assets/sprites/taesik-neutral.webp',
  taesikSmile: 'src/assets/sprites/taesik-smile.webp',
}

const LOG = '/var/log/commute-api/app.log'
const ERR = (time, st) => `2026-12-04 ${time} ERROR BusApiClient - timeout after 3000ms … (station=${st})`

export function cues(c) {
  const w = c.word
  return {
    n140: w('many', '백사십'),
    nope: w('many', '다 읽을'),
    file: c.from('tail') - 0.3,
    tail: w('tail', '테일'),
    end: w('tail', '맨 끝'),
    look: c.from('grep') - 0.1,
    grep: w('grep', '그렙'),
    left: w('grep', '그 말이'),
    pipe: c.from('pipe') - 0.2,
    joint: w('pipe', '파이프예요'),
    flow: w('pipe', '앞 명령의'),
    count: c.from('count') - 0.1,
    wc: w('count', '줄 수를'),
    n13: w('count', '열세'),
    last: c.from('last') - 0.1,
    three: w('last', '가장'),
    same: c.from('cause'),
    cut: w('cause', '삼 초를'),
    save: c.from('save') - 0.2,
    one: w('save', '파일에'),
    wipe: w('save', '원래'),
    two: w('save', '이어 붙일'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.1,
    r2: w('end', '이어서'),
    r3: w('end', '세어'),
    total: c.total,
  }
}

/** The log as bars, 28 rows in 5 columns, one bar a line; the ERROR lines are the real ones. */
const isError = (i) => i % 11 === 5
function bars(ctx, x, y, w, look) {
  const cw = w / 5
  for (let i = 0; i < 140; i++) {
    const { fill, alpha = 1 } = look(i)
    ctx.globalAlpha *= alpha
    ctx.fillStyle = fill
    ctx.fillRect(x + Math.floor(i / 28) * cw, y + (i % 28) * 15, (cw - 34) * (0.72 + ((i * 37) % 28) / 100), 8)
    ctx.globalAlpha /= alpha || 1
  }
}

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const { on, during } = timers(t)
  const bye = on(q.bye, 0.8)

  // ── The file ──
  const sheet = (x, w, alpha, look) =>
    layer(ctx, { alpha }, () => {
      box(ctx, { x, y: 150, w, h: 530, r: 24 }, { fill: color.white, stroke: color.faint, shadow: true })
      text(ctx, LOG, x + 36, 204, { size: 32, font: MONO, weight: 600, fill: color.gray })
      bars(ctx, x + 36, 236, w - 60, look)
    })
  sheet(90, 1160, 1 - on(q.file, 0.4), (i) => ({
    fill: '#a9b8c4',
    alpha: clamp((t - 0.6) * 60 - i, 0, 1) || 0.001,
  }))
  layer(ctx, { alpha: during(q.n140, q.file), scale: pop(t, q.n140), x: 670, y: 780 }, () =>
    chip(ctx, '140줄', 670, 780, { size: 56 }),
  )
  sheet(160, 1600, during(q.file + 0.2, q.pipe), (i) => {
    const tail = during(q.end, q.look)
    const pick = on(q.grep + 0.5)
    if (pick > 0) return isError(i) ? { fill: color.warn } : { fill: '#a9b8c4', alpha: 1 - on(q.left) * 0.75 }
    return i >= 130 && tail > 0 ? { fill: color.sky } : { fill: '#a9b8c4', alpha: 1 - tail * 0.7 }
  })

  const shell = (from, to, rows, y = 740, size = 38) => {
    const a = arrive(t, from, 0.4) * (1 - on(to, 0.3))
    if (a > 0) layer(ctx, { alpha: a }, () => terminal(ctx, t, { x: 160, y, w: 1600, size, rows }))
  }
  shell(q.tail - 0.3, q.look, [{ cmd: `tail ${LOG}`, at: q.tail }])
  shell(q.grep - 0.3, q.pipe, [{ cmd: `grep ERROR ${LOG}`, at: q.grep }])
  note(ctx, t, '맨 끝 10줄', q.end + 0.2, q.look, { x: 1600, y: 788, size: 36, fill: color.sky })
  note(ctx, t, 'ERROR 가 든 줄만', q.left, q.pipe, { x: 1570, y: 788, size: 36, fill: color.warn })

  // ── The pipe itself ──
  const pipe = during(q.pipe + 0.1, q.same, 0.45)
  layer(ctx, { alpha: pipe }, () => {
    const y = 420
    const back = on(q.last, 0.4)
    const node = (x, w, s, from, tone = color.ink) =>
      layer(ctx, { alpha: arrive(t, from), scale: pop(t, from, 0.5), x: x + w / 2, y }, () => {
        box(ctx, { x, y: y - 75, w, h: 150, r: 24 }, { fill: tone, shadow: true })
        text(ctx, s, x + w / 2, y + 16, { size: 46, font: MONO, weight: 700, align: 'center', fill: color.white })
      })
    curve(ctx, [470, y], [700, y], on(q.joint, 0.4), { stroke: color.skyMid, width: 44 })
    curve(ctx, [1090, y], [1330, y], on(q.wc - 0.3, 0.4), { stroke: color.skyMid, width: 44 })
    // Lines on their way from one command to the next.
    if (t > q.flow)
      for (let i = 0; i < 8; i++) {
        const p = ((t - q.flow) * 0.5 + i / 8) % 1
        if (t - q.flow > i * 0.12) dot(ctx, mix(460, 710, p), y + ((i % 3) - 1) * 9, 7, color.sky)
        if (t > q.wc) dot(ctx, mix(1080, 1340, p), y + ((i % 3) - 1) * 9, 7, color.warn)
      }
    node(130, 340, 'cat app.log', q.pipe + 0.1)
    node(700, 390, 'grep ERROR', q.joint, color.warn)
    layer(ctx, { alpha: 1 - back }, () => node(1330, 340, 'wc -l', q.wc, color.sky))
    if (back > 0) layer(ctx, { alpha: back }, () => node(1330, 340, 'tail -n 3', q.last, color.sky))
    text(ctx, '140줄', 300, y + 135, { size: 40, weight: 700, align: 'center', fill: color.gray })
    layer(ctx, { alpha: on(q.count) }, () =>
      text(ctx, '에러만', 895, y + 135, { size: 40, weight: 700, align: 'center', fill: color.warn }),
    )
    layer(ctx, { alpha: during(q.n13, q.last), scale: pop(t, q.n13), x: 1500, y: y + 152 }, () =>
      chip(ctx, '13줄', 1500, y + 152, { size: 56, fill: color.sky }),
    )
    layer(ctx, { alpha: on(q.three) }, () =>
      text(ctx, '가장 최근 3줄', 1500, y + 135, { size: 40, weight: 700, align: 'center', fill: color.sky }),
    )
  })
  note(ctx, t, '앞의 결과가 뒤로', q.flow, q.count, { y: 700, fill: color.sky })
  shell(q.pipe + 0.2, q.wc - 0.4, [{ cmd: 'cat app.log | grep ERROR', at: q.pipe + 0.3 }], 130, 42)
  shell(q.wc - 0.2, q.last - 0.1, [{ cmd: 'cat app.log | grep ERROR | wc -l', at: q.wc - 0.1 }], 130, 42)
  shell(q.last, q.same, [{ cmd: 'cat app.log | grep ERROR | tail -n 3', at: q.last + 0.1 }], 130, 42)

  // ── What they say ──
  const cause = during(q.same + 0.1, q.save, 0.4)
  layer(ctx, { alpha: cause }, () => {
    box(ctx, { x: 60, y: 260, w: 1800, h: 300, r: 22 }, { fill: color.ink })
    ;[
      ['12:25:55', '강남'],
      ['13:42:18', '판교'],
      ['13:59:41', '여의도'],
    ].forEach(([time, st], i) => {
      const y = 345 + i * 78
      const s = ERR(time, st)
      const f = { size: 32, font: MONO, weight: 600 }
      text(ctx, s, 100, y, { ...f, fill: '#b9c7d3' })
      const at = s.indexOf('timeout')
      const x = 100 + at * 19.2
      layer(ctx, { alpha: on(q.cut) }, () => {
        box(ctx, { x: x - 8, y: y - 36, w: 20 * 19.2 + 16, h: 50, r: 8 }, { fill: color.warn })
        text(ctx, 'timeout after 3000ms', x, y, { ...f, fill: color.white })
      })
    })
  })
  note(ctx, t, '버스 API 가 3초 안에 답하지 않았어요', q.cut + 0.6, q.save, { fill: color.warn, y: 700, size: 46 })

  // ── To a file ──
  const save = during(q.save + 0.1, q.bye, 0.45)
  layer(ctx, { alpha: save }, () => {
    const card = (x, sign, from, title, rows) =>
      layer(ctx, { alpha: arrive(t, from) }, () => {
        box(ctx, { x, y: 190, w: 840, h: 520, r: 28 }, { fill: color.white, stroke: color.faint, shadow: true })
        text(ctx, sign, x + 50, 300, { size: 84, font: MONO, weight: 800, fill: sign === '>' ? color.warn : color.sky })
        text(ctx, title, x + 190, 292, { size: 44, weight: 800 })
        box(ctx, { x: x + 50, y: 350, w: 740, h: 300, r: 18 }, { fill: '#eef4f8' })
        text(ctx, 'errors.txt', x + 80, 402, { size: 32, font: MONO, weight: 600, fill: color.gray })
        rows.forEach(([s, a, p, tone], i) =>
          layer(ctx, { alpha: a }, () => {
            const y = 470 + i * 76
            text(ctx, s, x + 80, y, { size: 38, weight: 700, fill: tone })
            if (p > 0) {
              ctx.fillStyle = color.warn
              ctx.fillRect(x + 76, y - 15, 250 * p, 5)
            }
          }),
        )
      })
    card(90, '>', q.save + 0.1, '새로 써요', [
      ['원래 있던 내용', 1 - on(q.wipe) * 0.45, on(q.wipe), color.gray],
      ['지금 결과', on(q.one), 0, color.ink],
    ])
    card(990, '>>', q.two - 0.1, '뒤에 이어 붙여요', [
      ['원래 있던 내용', 1, 0, color.gray],
      ['지금 결과', on(q.two + 0.5), 0, color.ink],
    ])
  })
  note(ctx, t, 'grep ERROR app.log > errors.txt', q.one, q.bye, { y: 810, font: MONO, size: 40 })

  rules(ctx, t, [
    { at: q.r1, head: '고르고', word: 'grep ERROR', mono: true },
    { at: q.r2, head: '이어서', word: '|', mono: true },
    { at: q.r3, head: '세어 본다', word: 'wc -l', mono: true },
  ])
  teacher(
    ctx,
    t,
    bye > 0 ? img.taesikSmile : img.taesik,
    '오태식 · 리눅스 서버 담당',
    bye > 0 ? bye : 1 - on(q.file, 0.7),
  )
}
export const poster = (q) => q.n13 + 0.8

export function sounds(q) {
  return [
    { kind: 'type', at: 0.6, letters: 34 },
    { kind: 'pop', at: q.n140 },
    { kind: 'type', at: q.tail, letters: 32 },
    { kind: 'slide', at: q.end },
    { kind: 'type', at: q.grep, letters: 36 },
    { kind: 'tick', at: q.left },
    { kind: 'slide', at: q.joint },
    { kind: 'chime', at: q.flow, soft: true },
    { kind: 'pop', at: q.wc, up: 2 },
    { kind: 'chime', at: q.n13, soft: true },
    { kind: 'pop', at: q.last, up: 3 },
    { kind: 'low', at: q.same },
    { kind: 'thud', at: q.cut },
    { kind: 'pop', at: q.save + 0.1 },
    { kind: 'low', at: q.wipe },
    { kind: 'pop', at: q.two, up: 3 },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 2 },
    { kind: 'pop', at: q.r3, up: 4 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.same, mood: 'held' },
  { from: q.cut + 0.6, mood: 'open' },
]
