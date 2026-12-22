// 교육 영상 "Docker: 이미지와 층" 의 그림. 왼쪽은 Dockerfile, 오른쪽은 쌓인 층:
// 묶음 하나로 컨테이너 여럿 → 한 줄이 한 층 → 캐시 → 코드 먼저면 위가 다 다시 → 순서를 바꾸면 맨 위만.
import script from './docker-images.script.js'
import {
  MONO,
  arrive,
  arrow,
  box,
  chip,
  color,
  layer,
  mix,
  note,
  pop,
  rules,
  teacher,
  text,
  timers,
  W,
} from '../draw.js'

export { script }
export const images = {
  haneul: 'src/assets/sprites/haneul-neutral.webp',
  haneulSmile: 'src/assets/sprites/haneul-smile.webp',
}

const BASE = ['FROM python:3.12-slim', 'python 3.12']
const REQ = ['COPY requirements.txt .', '패키지 목록']
const PIP = ['RUN pip install -r requirements.txt', '설치한 패키지']
const CODE = ['COPY . .', '내 코드']
/** Bottom layer first. The badly ordered file puts the code before the packages. */
const GOOD = [BASE, REQ, PIP, CODE]
const BAD = [BASE, CODE, PIP]

export function cues(c) {
  const w = c.word
  return {
    code: w('same', '코드와'),
    env: w('same', '실행'),
    wrap: w('same', '통째로'),
    image: c.from('image') - 0.2,
    run: w('image', '이미지로'),
    many: w('image', '하나하나가'),
    layer: c.from('layer') - 0.2,
    line: w('layer', '도커파일의'),
    cache: c.from('cache') - 0.1,
    keep: w('cache', '바뀌지'),
    name: w('cache', '캐시예요'),
    below: c.from('below'),
    change: w('below', '한 층이'),
    up: w('below', '그 위에'),
    slow: c.from('slow') - 0.2,
    edit: w('slow', '한 줄만'),
    pip: w('slow', '패키지를'),
    order: c.from('order') - 0.1,
    swap: w('order', '잘 안'),
    late: w('order', '자주'),
    fast: c.from('fast') - 0.1,
    top: w('fast', '맨 위'),
    secret: c.from('secret') - 0.2,
    leak: w('secret', '누구나'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.2,
    r2: w('end', '이것만'),
    total: c.total,
  }
}

const L = { x: 1080, w: 740, h: 112, base: 720 }
const slot = (i) => L.base - L.h - i * (L.h + 14)

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const { on, during } = timers(t)
  const bye = on(q.bye, 0.8)

  // ── Everything in one parcel ──
  layer(ctx, { alpha: 1 - on(q.image, 0.4) }, () => {
    const wrap = on(q.wrap, 0.5)
    layer(ctx, { alpha: wrap }, () => {
      box(
        ctx,
        { x: 200, y: 250, w: 940, h: 420, r: 32 },
        { fill: color.skySoft, stroke: color.sky, width: 7, shadow: true },
      )
      chip(ctx, '이미지', 670, 250, { size: 44, fill: color.sky })
    })
    const part = (x, from, a, b) =>
      layer(ctx, { alpha: arrive(t, from), scale: pop(t, from, 0.5), x: x + 195, y: 460 }, () => {
        box(ctx, { x, y: 350, w: 390, h: 230, r: 24 }, { fill: color.white, stroke: color.faint, shadow: true })
        text(ctx, a, x + 195, 450, { size: 46, weight: 800, align: 'center' })
        text(ctx, b, x + 195, 520, { size: 32, font: MONO, align: 'center', fill: color.gray })
      })
    part(255, q.code, '코드', 'app.py')
    part(695, q.env, '실행 환경', 'python 3.12')
  })

  // ── One image, many containers ──
  layer(ctx, { alpha: during(q.image + 0.2, q.layer, 0.4) }, () => {
    box(
      ctx,
      { x: 170, y: 340, w: 480, h: 280, r: 28 },
      { fill: color.skySoft, stroke: color.sky, width: 7, shadow: true },
    )
    text(ctx, '이미지', 410, 465, { size: 56, weight: 800, align: 'center' })
    text(ctx, 'commute-api:1.0', 410, 535, { size: 36, font: MONO, align: 'center', fill: color.gray })
    ;[0, 1, 2].forEach((i) => {
      const at = q.run + 0.3 + i * 0.45
      const y = 240 + i * 180
      arrow(ctx, [670, 480], [1130, y + 70], on(at, 0.5), { width: 6 })
      layer(ctx, { alpha: arrive(t, at + 0.3) }, () => {
        box(
          ctx,
          { x: 1150, y, w: 560, h: 140, r: 22 },
          { fill: color.white, stroke: color.ink, width: 5, shadow: true },
        )
        text(ctx, `컨테이너 ${i + 1}`, 1190, y + 84, { size: 42, weight: 800 })
        layer(ctx, { alpha: on(q.many + i * 0.1) }, () =>
          chip(ctx, '실행 중', 1620, y + 70, { size: 32, fill: color.sky }),
        )
      })
    })
  })

  // ── The Dockerfile and its layers ──
  const stack = during(q.layer + 0.2, q.secret, 0.45)
  layer(ctx, { alpha: stack }, () => {
    const bad = t >= q.slow && t < q.order
    const flip = on(q.swap, 0.9)
    const fixing = t >= q.order
    const rows = bad || (fixing && flip < 1) ? BAD : GOOD
    // The file.
    box(ctx, { x: 80, y: 170, w: 840, h: 530, r: 24 }, { fill: color.ink })
    text(ctx, 'Dockerfile', 120, 232, { size: 34, font: MONO, weight: 700, fill: color.skyMid })
    const swap = (i) => {
      // While the order is being fixed, the code line slides down and the package line up.
      if (!fixing || flip >= 1) return i
      return i === 1 ? mix(1, 3, flip) : i === 2 ? mix(1.99, 2, flip) : i
    }
    const seen = (i) => (t < q.slow ? arrive(t, q.line + i * 0.35) : on((bad ? q.slow : q.order - 1) + 0.1))
    rows.forEach((r, i) =>
      layer(ctx, { alpha: seen(i) }, () =>
        text(ctx, r[0], 120, 330 + swap(i) * 100, {
          size: 34,
          font: MONO,
          weight: 600,
          fill: r === CODE && t > q.slow ? '#f0b26a' : color.white,
        }),
      ),
    )
    if (fixing && flip > 0 && flip < 1)
      layer(ctx, { alpha: flip }, () =>
        text(ctx, REQ[0], 120, 430, { size: 34, font: MONO, weight: 600, fill: color.white }),
      )

    // The layers, from the bottom up.
    text(ctx, '쌓인 층', L.x + L.w / 2, 206, { size: 36, weight: 800, align: 'center', fill: color.gray })
    // The package list gets a layer of its own once the order is right.
    if (fixing && flip > 0 && flip < 1)
      layer(ctx, { alpha: flip }, () => {
        box(ctx, { x: L.x, y: slot(1), w: L.w, h: L.h, r: 18 }, { fill: color.white, stroke: color.faint, width: 5 })
        text(ctx, REQ[1], L.x + 36, slot(1) + 70, { size: 40, weight: 800 })
      })
    rows.forEach((r, i) => {
      const y = slot(swap(i))
      const reuse = Math.max(during(q.keep + i * 0.12, q.below), fixing && i < 3 ? on(q.fast + 0.2 + i * 0.1) : 0)
      const redo = bad
        ? i >= 1
          ? on(i === 1 ? q.edit : q.pip)
          : 0
        : fixing
          ? i === 3
            ? on(q.top)
            : 0
          : i === 1
            ? during(q.change, q.slow)
            : i > 1
              ? during(q.up + (i - 2) * 0.2, q.slow)
              : 0
      layer(ctx, { alpha: seen(i) }, () => {
        box(
          ctx,
          { x: L.x, y, w: L.w, h: L.h, r: 18 },
          {
            fill: redo > 0.5 ? color.warnSoft : reuse > 0.5 ? color.skySoft : color.white,
            stroke: redo > 0.5 ? color.warn : reuse > 0.5 ? color.sky : color.faint,
            width: 5,
            shadow: true,
          },
        )
        text(ctx, r[1], L.x + 36, y + 70, { size: 40, weight: 800 })
        const tag = redo > 0.5 ? (i === (fixing ? 3 : 1) ? '바뀜' : '다시 만듦') : reuse > 0.5 ? '그대로' : ''
        if (tag)
          layer(ctx, { alpha: Math.max(redo, reuse) }, () =>
            chip(ctx, tag, L.x + L.w - 118, y + L.h / 2, {
              size: 34,
              fill: redo > 0.5 ? color.warn : color.sky,
            }),
          )
      })
    })
  })
  note(ctx, t, '한 줄이 층 하나', q.line + 1.2, q.cache, { y: 810, fill: color.sky })
  note(ctx, t, '바뀌지 않은 층은 캐시에서', q.name, q.below, { y: 810, fill: color.sky })
  note(ctx, t, '바뀐 층부터 위로 모두 다시', q.up + 0.4, q.slow, { y: 810, fill: color.warn })
  note(ctx, t, '코드 한 줄 때문에 패키지까지', q.pip + 0.2, q.order, { y: 810, fill: color.warn })
  note(ctx, t, '자주 바뀌는 것을 맨 위로', q.late, q.fast, { y: 810, fill: color.sky })
  note(ctx, t, '코드 층 하나만', q.top + 0.2, q.secret, { y: 810, fill: color.sky })

  // ── No secrets in a layer ──
  layer(ctx, { alpha: during(q.secret + 0.2, q.bye, 0.45) }, () => {
    const row = (y, s, tag, warn, a = 1) =>
      layer(ctx, { alpha: a }, () => {
        box(
          ctx,
          { x: 360, y, w: 1200, h: 116, r: 18 },
          {
            fill: warn ? color.warnSoft : color.white,
            stroke: warn ? color.warn : color.faint,
            width: 5,
            shadow: true,
          },
        )
        text(ctx, s, 400, y + 72, { size: 38, font: MONO, weight: 600 })
        if (tag) chip(ctx, tag, 1440, y + 58, { size: 34, fill: color.warn })
      })
    row(210, 'COPY . .', '', false)
    row(342, 'ENV DB_PASSWORD=…', '비밀번호', true)
    row(474, 'FROM python:3.12-slim', '', false)
    layer(ctx, { alpha: on(q.leak - 0.4) }, () => {
      box(ctx, { x: 360, y: 650, w: 1200, h: 100, r: 16 }, { fill: color.ink })
      text(ctx, '$', 396, 713, { size: 40, font: MONO, weight: 700, fill: color.skyMid })
      text(ctx, 'docker history commute-api:1.0', 440, 713, { size: 40, font: MONO, weight: 600, fill: color.white })
    })
  })
  note(ctx, t, '받은 사람은 누구나 볼 수 있어요', q.leak, q.bye, { y: 840, fill: color.warn })

  rules(ctx, t, [
    { at: q.r1, head: '아래에', word: '잘 안 바뀌는 것', code: 'FROM · 패키지 목록 · 설치' },
    { at: q.r2, head: '맨 위에', word: '자주 바뀌는 것', code: 'COPY . .' },
  ])
  teacher(
    ctx,
    t,
    bye > 0 ? img.haneulSmile : img.haneul,
    '김하늘 · 데이터 엔지니어',
    bye > 0 ? bye : 1 - on(q.image, 0.7),
  )
}
export const poster = (q) => q.top + 1

export function sounds(q) {
  return [
    { kind: 'pop', at: q.code },
    { kind: 'pop', at: q.env, up: 2 },
    { kind: 'chime', at: q.wrap, soft: true },
    ...[0, 1, 2].map((i) => ({ kind: 'pop', at: q.run + 0.6 + i * 0.45, up: i })),
    ...[0, 1, 2, 3].map((i) => ({ kind: 'tick', at: q.line + i * 0.35 })),
    { kind: 'chime', at: q.name, soft: true },
    { kind: 'low', at: q.change },
    { kind: 'thud', at: q.up },
    { kind: 'low', at: q.edit },
    { kind: 'thud', at: q.pip },
    { kind: 'slide', at: q.swap },
    { kind: 'pop', at: q.late },
    { kind: 'chime', at: q.top },
    { kind: 'low', at: q.secret + 0.2 },
    { kind: 'thud', at: q.leak },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.change, mood: 'held' },
  { from: q.swap, mood: 'open' },
]
