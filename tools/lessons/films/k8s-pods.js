// 교육 영상 "Kubernetes: 파드가 죽고 다시 뜨는 법" 의 그림. 노드 세 대에 파드 세 개, 그다음 파드 하나의 메모리:
// 적어 둔 숫자 → 노드에 앉히기 → 죽으면 다시 → requests 는 자리, limits 는 선 → OOMKilled → 되풀이.
import script from './k8s-pods.script.js'
import {
  MONO,
  arrive,
  box,
  chip,
  clamp,
  color,
  layer,
  mix,
  note,
  place,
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

export function cues(c) {
  const w = c.word
  return {
    three: w('want', '세 개'),
    place: c.from('place') - 0.2,
    seat: w('place', '자리가'),
    node: w('place', '노드예요'),
    die: w('die', '죽으면'),
    fresh: w('die', '새로'),
    match: w('die', '적어 둔'),
    two: c.from('two') - 0.2,
    req: w('two', '리퀘스트'),
    lim: w('two', '리밋'),
    request: c.from('request') - 0.1,
    room: w('request', '이만큼'),
    pending: w('request', '대기'),
    limit: c.from('limit') - 0.1,
    over: w('limit', '넘는 순간'),
    kill: w('limit', '커널이'),
    oom: c.from('oom'),
    code: w('oom', '종료'),
    loop: c.from('loop') - 0.1,
    again: w('loop', '다시'),
    longer: w('loop', '기다리는'),
    bye: c.from('end') - 0.4,
    r1: w('end', '디스크라이브로') - 0.2,
    r2: w('end', '숫자를'),
    total: c.total,
  }
}

const NODE = (i) => ({ x: 90 + i * 600, y: 330, w: 540, h: 400 })

function pod(ctx, cx, cy, tone = color.sky, label = 'commute-api') {
  box(ctx, { x: cx - 180, y: cy - 58, w: 360, h: 116, r: 24 }, { fill: tone, shadow: true })
  text(ctx, label, cx, cy + 14, { size: 38, font: MONO, weight: 700, align: 'center', fill: color.white })
}

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const { on, during } = timers(t)
  const bye = on(q.bye, 0.8)

  // ── What we want ──
  layer(ctx, { alpha: 1 - on(q.place, 0.4) }, () => {
    box(ctx, { x: 110, y: 250, w: 1080, h: 400, r: 26 }, { fill: color.ink })
    ;['kind: Deployment', '  name: commute-api', '  replicas: 3'].forEach((s, i) =>
      layer(ctx, { alpha: on(0.4 + i * 0.4) }, () =>
        text(ctx, s, 170, 350 + i * 110, {
          size: 54,
          font: MONO,
          weight: 600,
          fill: i === 2 && t > q.three ? color.skyMid : color.white,
        }),
      ),
    )
    layer(ctx, { alpha: on(q.three), scale: pop(t, q.three), x: 860, y: 552 }, () =>
      chip(ctx, '항상 세 개', 860, 552, { size: 46, fill: color.sky }),
    )
  })

  // ── The cluster ──
  layer(ctx, { alpha: during(q.place + 0.2, q.two, 0.45) }, () => {
    const gone = on(q.die, 0.5)
    const back = on(q.fresh, 0.7)
    chip(ctx, '원하는 수 3', 780, 200, { size: 44 })
    const live =
      t < q.seat ? 0 : Math.min(3, Math.floor((t - q.seat) / 0.5) + 1) - (t > q.die + 0.3 && t < q.fresh + 0.6 ? 1 : 0)
    chip(ctx, `지금 ${live}`, 1140, 200, { size: 44, fill: live === 3 ? color.sky : color.warn })
    ;[0, 1, 2].forEach((i) => {
      const n = NODE(i)
      place(ctx, n, `node-${i + 1}`, {
        size: 36,
        tone: t > q.node ? color.sky : color.gray,
        lit: during(q.node, q.die),
      })
      const p = arrive(t, q.seat + i * 0.5)
      const cx = n.x + n.w / 2
      const dead = i === 1 ? gone : 0
      layer(ctx, { alpha: p * (1 - dead * 0.4) }, () => {
        pod(
          ctx,
          cx,
          mix(300, i === 1 ? 494 : 540, p),
          dead > 0.5 ? color.warn : color.sky,
          dead > 0.5 ? '죽음' : undefined,
        )
      })
      if (i === 1) layer(ctx, { alpha: back }, () => pod(ctx, cx, mix(760, 646, back), color.sky))
    })
  })
  note(ctx, t, '노드: 파드가 앉는 서버', q.node, q.die, { y: 830, fill: color.sky })
  note(ctx, t, '숫자가 모자라면 알아서 채워요', q.match, q.two, { y: 830, fill: color.sky })

  // ── Two numbers ──
  layer(ctx, { alpha: during(q.two + 0.2, q.request, 0.4) }, () => {
    box(ctx, { x: 320, y: 230, w: 1280, h: 440, r: 26 }, { fill: color.ink })
    const row = (y, s, from, tone, tag) => {
      text(ctx, s, 390, y, { size: 56, font: MONO, weight: 600, fill: t > from ? tone : color.white })
      layer(ctx, { alpha: on(from), scale: pop(t, from), x: 1330, y: y - 18 }, () =>
        chip(ctx, tag, 1330, y - 18, { size: 42, fill: tone === color.skyMid ? color.sky : color.warn }),
      )
    }
    text(ctx, 'resources:', 390, 335, { size: 50, font: MONO, weight: 600, fill: '#b9c7d3' })
    row(455, '  requests: 384Mi', q.req, color.skyMid, '자리 잡기')
    row(575, '  limits:   512Mi', q.lim, '#f0b26a', '넘으면 안 됨')
  })

  // ── requests: is there room? ──
  layer(ctx, { alpha: during(q.request + 0.2, q.limit, 0.4) }, () => {
    const used = [0.96, 0.94, 0.95]
    const wait = on(q.pending, 0.5)
    ;[0, 1, 2].forEach((i) => {
      const x = 760 + i * 370
      place(ctx, { x, y: 210, w: 330, h: 520 }, `node-${i + 1}`, { size: 34, tone: color.gray })
      const h = 370
      box(ctx, { x: x + 60, y: 320, w: 210, h, r: 14 }, { fill: '#eef4f8', stroke: color.faint, width: 4 })
      box(ctx, { x: x + 60, y: 320 + h * (1 - used[i]), w: 210, h: h * used[i], r: 14 }, { fill: color.gray })
      text(ctx, '이미 찬 자리', x + 165, 520, { size: 32, weight: 700, align: 'center', fill: color.white })
      layer(ctx, { alpha: on(q.room + 0.6 + i * 0.35) }, () =>
        chip(ctx, '자리 없음', x + 165, 780, { size: 36, fill: color.warn }),
      )
    })
    layer(ctx, { alpha: arrive(t, q.request + 0.3) }, () => {
      pod(ctx, 360, 420, wait > 0.5 ? color.gray : color.sky)
      text(ctx, 'requests 384Mi', 360, 545, { size: 42, font: MONO, weight: 700, align: 'center', fill: color.sky })
      layer(ctx, { alpha: wait, scale: pop(t, q.pending), x: 360, y: 650 }, () =>
        chip(ctx, 'Pending', 360, 650, { size: 46, font: MONO, fill: color.warn }),
      )
    })
  })

  // ── limits: the line ──
  const meter = during(q.limit + 0.2, q.loop, 0.4)
  layer(ctx, { alpha: meter }, () => {
    const dead = t > q.kill
    const use = dead ? 0 : clamp(0.35 + (t - q.limit) * (0.67 / (q.kill - q.limit)), 0, 1.03)
    const x = 240
    const w = 1440
    const line = x + w * 0.86
    text(ctx, 'commute-api 의 메모리', x, 262, { size: 40, weight: 800 })
    box(ctx, { x, y: 300, w, h: 130, r: 20 }, { fill: color.white, stroke: color.faint, width: 5, shadow: true })
    if (use > 0)
      box(
        ctx,
        { x, y: 300, w: Math.max(40, (line - x) * use), h: 130, r: 20 },
        { fill: use > 0.99 ? color.warn : color.sky },
      )
    box(ctx, { x: line - 5, y: 270, w: 10, h: 190, r: 5 }, { fill: color.warn })
    text(ctx, 'limits 512Mi', line, 245, { size: 36, font: MONO, weight: 700, align: 'center', fill: color.warn })
    if (dead)
      text(ctx, '컨테이너가 죽었어요', x + 540, 382, { size: 46, weight: 800, align: 'center', fill: color.warn })
    layer(ctx, { alpha: on(q.oom - 0.1) }, () =>
      terminal(ctx, t, {
        x: 240,
        y: 520,
        w: 1440,
        size: 38,
        rows: [
          { cmd: 'kubectl describe pod commute-api-7d9f', at: q.oom - 1.2 },
          { out: 'Last State:  Terminated', at: q.oom },
          { out: 'Reason:      OOMKilled', at: q.oom + 0.15, warn: true },
          { out: 'Exit Code:   137', at: q.code, warn: true },
        ],
      }),
    )
  })
  note(ctx, t, '메모리부터 확인', q.code + 0.8, q.loop, { y: 880, fill: color.warn })

  // ── Up, down, up, down ──
  layer(ctx, { alpha: during(q.loop + 0.2, q.bye, 0.4) }, () => {
    const waits = [10, 20, 40]
    let x = 100
    const base = q.again - 0.4
    waits.forEach((s, i) => {
      const at = base + i * 0.9
      const w = 110 + s * 9.5
      layer(ctx, { alpha: arrive(t, at) }, () => {
        box(ctx, { x, y: 350, w: 170, h: 130, r: 22 }, { fill: color.sky, shadow: true })
        text(ctx, '뜸', x + 85, 432, { size: 46, weight: 800, align: 'center', fill: color.white })
      })
      layer(ctx, { alpha: arrive(t, at + 0.3) }, () => {
        box(ctx, { x: x + 184, y: 350, w: 150, h: 130, r: 22 }, { fill: color.warn, shadow: true })
        text(ctx, '죽음', x + 259, 432, { size: 42, weight: 800, align: 'center', fill: color.white })
      })
      layer(ctx, { alpha: on(Math.max(at + 0.5, q.longer + i * 0.3)) }, () => {
        const bw = w * 0.55
        box(ctx, { x: x + 346, y: 392, w: bw, h: 46, r: 23 }, { stroke: color.gray, width: 5, dash: [12, 10] })
        text(ctx, `${s}초`, x + 346 + bw / 2, 372, { size: 36, weight: 800, align: 'center', fill: color.gray })
      })
      x += 346 + w * 0.55 + 14
    })
    layer(ctx, { alpha: on(q.longer), scale: pop(t, q.longer), x: 960, y: 640 }, () =>
      chip(ctx, 'CrashLoopBackOff', 960, 640, { size: 52, font: MONO, fill: color.warn }),
    )
  })
  note(ctx, t, '기다리는 시간이 두 배씩 길어져요', q.longer + 0.7, q.bye, { y: 780 })

  rules(ctx, t, [
    { at: q.r1, head: '1. 왜 죽었는지', word: 'kubectl describe pod', mono: true, code: 'Reason · Exit Code' },
    { at: q.r2, head: '2. 그다음 숫자', word: 'requests · limits', mono: true, code: '실제로 쓰는 만큼 보고 정해요' },
  ])
  teacher(
    ctx,
    t,
    bye > 0 ? img.taesikSmile : img.taesik,
    '오태식 · 리눅스 서버 담당',
    bye > 0 ? bye : 1 - on(q.place, 0.7),
  )
}
export const poster = (q) => q.code + 1

export function sounds(q) {
  return [
    { kind: 'type', at: 0.4, letters: 24 },
    { kind: 'pop', at: q.three },
    ...[0, 1, 2].map((i) => ({ kind: 'pop', at: q.seat + i * 0.5, up: i })),
    { kind: 'tick', at: q.node },
    { kind: 'thud', at: q.die },
    { kind: 'chime', at: q.fresh + 0.3, soft: true },
    { kind: 'pop', at: q.req },
    { kind: 'pop', at: q.lim, up: 2 },
    ...[0, 1, 2].map((i) => ({ kind: 'tick', at: q.room + 0.6 + i * 0.35 })),
    { kind: 'low', at: q.pending },
    { kind: 'thud', at: q.kill },
    { kind: 'tick', at: q.oom },
    { kind: 'low', at: q.code },
    ...[0, 1, 2].map((i) => ({ kind: 'low', at: q.again - 0.1 + i * 0.9 })),
    { kind: 'thud', at: q.longer },
    { kind: 'pop', at: q.r1 },
    { kind: 'chime', at: q.r2, soft: true },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.over, mood: 'held' },
  { from: q.bye, mood: 'open' },
]
