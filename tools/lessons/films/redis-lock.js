// 교육 영상 "분산 락과 중복 발급" 의 그림. 왼쪽 A 서버, 오른쪽 B 서버, 가운데 Redis 가 끝까지 남아요.
// 같은 한 장을 둘이 봄 → 락 (NX · PX) → 3초를 넘김 → 남의 락을 지움 → 토큰을 보고 지움 (Lua).
import script from './redis-lock.script.js'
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
  query,
  ramp,
  teacher,
  text,
  W,
} from '../draw.js'

export { script }
export const images = {
  jaehyun: 'src/assets/sprites/jaehyun-neutral.webp',
  jaehyunSmile: 'src/assets/sprites/jaehyun-smile.webp',
}

const TOKEN = { a: 'A-7f3', b: 'B-2c9' }

export function cues(c) {
  const w = c.word
  return {
    out: w('over', '백세'),
    servers: c.from('look') - 0.3,
    last: w('look', '마지막'),
    see: w('look', '동시에'),
    both: c.from('both'),
    give: w('both', '둘 다 내'),
    lock: c.from('lock'),
    slot: w('lock', '락을'),
    takeA: w('lock', '락을 잡은'),
    work: w('lock', '쿠폰을'),
    nx: c.from('nx'),
    bounce: w('nx', '늦게'),
    wait: w('nx', '기다려요'),
    px: c.from('px'),
    three: w('px', '삼 초'),
    dead: w('px', '잡은'),
    open: w('px', '영영'),
    slow: c.from('slow'),
    expire: w('slow', '락이'),
    takeB: w('slow', '새로'),
    wrong: c.from('wrong'),
    del: w('wrong', '그냥'),
    lost: w('wrong', '지워져요') - 0.2,
    token: c.from('token'),
    write: w('token', '내 토큰을'),
    check: w('token', '풀 때는'),
    lua: c.from('lua'),
    once: w('lua', '루아'),
    bye: c.from('end') - 0.45,
    rule1: c.from('end'),
    rule2: w('end', '풀 때는'),
    total: c.total,
  }
}

const A = { x: 90, y: 240, w: 440, h: 560 }
const B = { x: 1390, y: 240, w: 440, h: 560 }
const R = { x: 640, y: 240, w: 640, h: 560 }
const SLOT = { x: 690, y: 548, w: 540, h: 96 }

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const on = (from, len = 0.35) => ramp(t, from, len)
  const during = (from, to, len = 0.35) => on(from, len) * (1 - on(to, len))

  // ── 100 coupons, 103 given ──
  const intro = 1 - on(q.servers, 0.6)
  layer(ctx, { alpha: intro }, () => {
    text(ctx, '봄 선착순 쿠폰', 150, 300, { size: 48, weight: 700, fill: color.gray })
    text(ctx, '100장', 150, 440, { size: 120, weight: 800 })
    layer(ctx, { alpha: on(q.out - 0.25) }, () => {
      text(ctx, '나간 쿠폰', 150, 580, { size: 48, weight: 700, fill: color.gray })
      text(ctx, '103장', 150, 720, { size: 120, weight: 800, fill: color.warn })
    })
    layer(ctx, { scale: pop(t, q.out + 0.5), x: 640, y: 680 }, () =>
      chip(ctx, '3명이 두 장씩', 660, 680, { size: 44, fill: color.warnSoft, ink: color.warn }),
    )
  })

  const bye = on(q.bye, 0.8)
  const stage = on(q.servers, 0.7) * (1 - on(q.bye, 0.5))
  if (stage > 0)
    layer(ctx, { alpha: stage }, () => {
      const dead = during(q.dead, q.slow - 0.1)
      const working = Math.max(during(q.work, q.dead), during(q.slow, q.del - 0.2))
      // ── Redis ──
      box(ctx, { ...R, r: 26 }, { fill: color.white, stroke: color.faint, shadow: true })
      text(ctx, 'Redis', R.x + 50, R.y + 76, { size: 44, weight: 800 })
      const locked = on(q.lock, 0.5)
      layer(ctx, { alpha: 1 - 0.6 * on(q.slot) }, () => {
        text(ctx, 'coupon:spring:remaining', R.x + 50, R.y + 156, { size: 30, font: MONO, fill: color.gray })
        const glow = during(q.last, q.lock)
        text(ctx, '1', R.x + R.w - 60, R.y + 160, {
          size: 52 + glow * 14,
          font: MONO,
          weight: 700,
          align: 'right',
          fill: glow > 0.5 ? color.sky : color.ink,
        })
      })
      ctx.fillStyle = color.faint
      ctx.fillRect(R.x + 40, R.y + 196, R.w - 80, 3)
      layer(ctx, { alpha: on(q.slot - 0.1) * locked }, () => {
        text(ctx, 'lock:coupon', SLOT.x, SLOT.y - 28, { size: 34, font: MONO, weight: 700 })
        box(ctx, { ...SLOT, r: 18 }, { fill: '#f3f6f8', stroke: color.gray, width: 4, dash: [14, 12] })
      })

      // ── The two servers ──
      const server = (r, name, tone, state) => {
        box(ctx, { ...r, r: 26 }, { fill: color.white, stroke: tone, width: 5, shadow: true })
        chip(ctx, name, r.x + r.w / 2, r.y + 66, { size: 38, fill: tone })
        for (const s of state)
          layer(ctx, { alpha: s.a }, () =>
            chip(ctx, s.s, r.x + r.w / 2, r.y + (s.y ?? 220), {
              size: s.size ?? 36,
              fill: s.fill ?? color.skySoft,
              ink: s.ink ?? color.ink,
              font: s.font,
            }),
          )
      }
      const warnTone = { fill: color.warnSoft, ink: color.warn }
      const first = during(q.see, q.lock - 0.1)
      const gave = during(q.give, q.lock - 0.1)
      layer(ctx, { alpha: 1 - dead * 0.55 }, () =>
        server(A, 'A 서버', color.ink, [
          { s: '남은 쿠폰 1장', a: first },
          { s: '쿠폰 1장 발급', a: gave, y: 330, fill: color.ink, ink: color.white },
          { s: '쿠폰 내주는 중', a: working },
          { s: `내 토큰 ${TOKEN.a}`, a: during(q.write, q.bye), y: 220, fill: color.ink, ink: color.white },
          { s: '3초를 넘겼어요', a: during(q.expire, q.wrong), y: 330, ...warnTone },
          { s: '이제 끝! DEL', a: during(q.wrong, q.token), y: 330, fill: color.ink, ink: color.white },
          { s: '내 것이 아니네', a: during(q.check + 1.2, q.lua), y: 330 },
        ]),
      )
      layer(ctx, { alpha: dead }, () =>
        chip(ctx, '서버 꺼짐', A.x + A.w / 2, A.y + 220, { size: 40, fill: color.gray }),
      )
      server(B, 'B 서버', color.sky, [
        { s: '남은 쿠폰 1장', a: first },
        { s: '쿠폰 1장 발급', a: gave, y: 330, fill: color.sky, ink: color.white },
        { s: '기다리는 중', a: during(q.wait - 0.3, q.takeB) },
        { s: '쿠폰 내주는 중', a: during(q.takeB + 0.4, q.write) },
        { s: `내 토큰 ${TOKEN.b}`, a: during(q.write, q.bye), y: 220, fill: color.sky, ink: color.white },
        { s: '내 락이 없어졌어요', a: during(q.lost, q.token), y: 330, ...warnTone },
      ])

      // Both read the same one at the same moment.
      const seeing = during(q.last, q.both + 0.6)
      layer(ctx, { alpha: seeing }, () => {
        const p = on(q.last + 0.15, q.see - q.last)
        curve(ctx, [R.x, R.y + 150], [A.x + A.w, A.y + 220], p, { stroke: color.ink })
        curve(ctx, [R.x + R.w, R.y + 150], [B.x, B.y + 220], p, { stroke: color.sky })
      })
      layer(ctx, { alpha: gave, scale: pop(t, q.give + 0.25), x: 960, y: 690 }, () =>
        chip(ctx, '한 장이 두 번 나감', 960, 690, { size: 42, fill: color.warn }),
      )

      // ── Whose token is in the lock ──
      const seat = { x: SLOT.x + SLOT.w / 2, y: SLOT.y + SLOT.h / 2 }
      const tokenChip = (who, p, alpha, back = 0) => {
        const from = who === 'a' ? { x: A.x + A.w / 2, y: A.y + 440 } : { x: B.x + B.w / 2, y: B.y + 440 }
        const go = p * (1 - back)
        layer(ctx, { alpha: alpha * clamp(p * 6) }, () =>
          chip(ctx, TOKEN[who], mix(from.x, seat.x, go), mix(from.y, seat.y, go), {
            size: 44,
            font: MONO,
            fill: who === 'a' ? color.ink : color.sky,
          }),
        )
      }
      // First round: A holds it, B bounces off, A dies and the time runs out.
      tokenChip('a', on(q.takeA, 0.7), 1 - on(q.open, 0.3))
      const hit = clamp((t - q.bounce) / 0.5) * 0.52
      const back = on(q.bounce + 0.5, 0.5)
      if (t > q.bounce) tokenChip('b', hit * (1 - back) + 0.001, 1 - on(q.bounce + 0.8, 0.3))
      layer(ctx, { alpha: during(q.bounce + 0.45, q.px), scale: pop(t, q.bounce + 0.45), x: 960, y: 700 }, () =>
        chip(ctx, '이미 있음: B 는 못 잡아요', 960, 706, { size: 36, ...warnTone }),
      )
      // Second round: A again, out of time, then B's.
      const second = q.slow + 0.05
      tokenChip('a', on(second, 0.45), t > second ? 1 - on(q.expire + 0.35, 0.3) : 0)
      const bHeld = Math.max(1 - on(q.lost, 0.3), on(q.token, 0.4))
      tokenChip('b', t > q.takeB - 0.3 ? on(q.takeB - 0.3, 0.6) : 0, bHeld)

      // How long is left of the three seconds.
      const bar = (a, left) =>
        layer(ctx, { alpha: a }, () => {
          const y = SLOT.y + SLOT.h + 40
          box(ctx, { x: SLOT.x, y, w: SLOT.w, h: 26, r: 13 }, { fill: '#e8eff4' })
          if (left > 0.02)
            box(ctx, { x: SLOT.x, y, w: SLOT.w * left, h: 26, r: 13 }, { fill: left < 0.3 ? color.warn : color.sky })
          text(ctx, left > 0.01 ? `${(left * 3).toFixed(1)}초 뒤 풀림` : '시간이 다 됐어요', seat.x, y + 76, {
            size: 34,
            weight: 700,
            align: 'center',
            fill: left < 0.3 ? color.warn : color.gray,
          })
        })
      bar(during(q.px + 0.2, q.open + 0.1), 1 - clamp((t - q.three) / (q.open - q.three)))
      if (t > second) bar(during(second + 0.3, q.takeB - 0.2, 0.3), 1 - clamp((t - second - 0.3) / (q.expire - second)))
      layer(ctx, { alpha: during(q.open + 0.2, q.slow - 0.2) }, () =>
        chip(ctx, '저절로 풀렸어요', 960, 706, { size: 38, fill: color.sky }),
      )

      // ── A deletes what is not its own ──
      layer(ctx, { alpha: during(q.del - 0.1, q.token) }, () =>
        curve(ctx, [A.x + A.w, A.y + 330], [SLOT.x, seat.y], on(q.del, 0.5), { stroke: color.warn, width: 9 }),
      )
      layer(ctx, { alpha: during(q.lost, q.token), scale: pop(t, q.lost), x: 960, y: 706 }, () =>
        chip(ctx, '남의 락을 지웠어요', 960, 706, { size: 40, fill: color.warn }),
      )
      // ── …and now looks first ──
      layer(ctx, { alpha: during(q.check, q.lua - 0.1) }, () => {
        curve(ctx, [A.x + A.w, A.y + 220], [SLOT.x, seat.y], on(q.check, 0.5), { stroke: color.ink })
        layer(ctx, { alpha: on(q.check + 0.6) }, () =>
          chip(ctx, `${TOKEN.b} ≠ ${TOKEN.a}: 지우지 않음`, 960, 706, {
            size: 36,
            fill: color.skySoft,
            ink: color.ink,
          }),
        )
      })
      layer(ctx, { alpha: during(q.once - 0.1, q.bye) }, () => {
        box(ctx, { x: SLOT.x, y: 672, w: SLOT.w, h: 92, r: 18 }, { fill: color.skySoft, stroke: color.sky, width: 4 })
        text(ctx, '읽기 + 비교 + 지우기 = 한 번', 960, 731, { size: 36, weight: 800, align: 'center' })
      })
    })

  // ── The command on top ──
  const line = (from, to, parts, h = 88) => {
    const a = during(from, to, 0.3)
    if (a > 0) layer(ctx, { alpha: a }, () => query(ctx, t, { x: 260, y: 40, w: 1400, h, size: 38, parts }))
  }
  line(q.takeB - 0.5, q.wrong - 0.1, [{ s: `SET lock:coupon ${TOKEN.b} NX PX 3000`, on: 0 }])
  line(q.takeA - 0.4, q.takeB - 0.5, [
    { s: `SET lock:coupon ${TOKEN.a} `, on: q.takeA - 0.3 },
    { s: 'NX ', on: q.nx, hot: true },
    { s: 'PX 3000', on: q.px, hot: true },
  ])
  line(q.wrong + 0.2, q.token, [{ s: 'DEL lock:coupon', on: q.wrong + 0.3 }])
  line(
    q.check - 0.2,
    q.bye - 0.1,
    [
      { s: "if redis.call('get', KEYS[1]) == ARGV[1]", on: q.check },
      { s: "then return redis.call('del', KEYS[1]) else return 0 end", on: q.check + 0.5, line: 1 },
    ],
    150,
  )

  // ── The two rules ──
  const rule = (y, from, head, note, code) =>
    layer(ctx, { alpha: on(from, 0.45) }, () => {
      const x = mix(60, 110, arrive(t, from))
      box(ctx, { x, y, w: 1080, h: 270, r: 26 }, { fill: color.white, stroke: color.faint, shadow: true })
      text(ctx, head, x + 56, y + 92, { size: 42, weight: 700, fill: color.gray })
      text(ctx, note, x + 56, y + 166, { size: 58, weight: 800, fill: hexMix(color.ink, color.sky, on(from + 0.3)) })
      text(ctx, code, x + 56, y + 224, { size: 34, font: MONO, fill: color.gray })
    })
  rule(190, q.rule1, '잡을 때', '비어 있을 때만', `SET lock:coupon <내 토큰> NX PX 3000`)
  rule(510, q.rule2, '풀 때', '내 것만', '토큰을 비교하고 DEL (Lua)')

  teacher(
    ctx,
    t,
    bye > 0 ? img.jaehyunSmile : img.jaehyun,
    '문재현 · Redis 담당',
    bye > 0 ? bye : 1 - on(q.servers, 0.7),
  )
}
export const poster = (q) => q.lost + 0.7

export function sounds(q) {
  return [
    { kind: 'low', at: q.out },
    { kind: 'slide', at: q.servers },
    { kind: 'pop', at: q.see },
    { kind: 'pop', at: q.see + 0.08, up: 3 },
    { kind: 'thud', at: q.give + 0.25 },
    { kind: 'slide', at: q.slot },
    { kind: 'pop', at: q.takeA + 0.5 },
    { kind: 'tick', at: q.nx },
    { kind: 'low', at: q.bounce + 0.45 },
    { kind: 'tick', at: q.px },
    { kind: 'low', at: q.dead },
    { kind: 'chime', at: q.open + 0.2, soft: true },
    { kind: 'slide', at: q.slow },
    { kind: 'tick', at: q.expire + 0.35 },
    { kind: 'pop', at: q.takeB + 0.2, up: 3 },
    { kind: 'slide', at: q.del },
    { kind: 'thud', at: q.lost },
    { kind: 'pop', at: q.token, up: 3 },
    { kind: 'type', at: q.check, letters: 40 },
    { kind: 'chime', at: q.once, soft: true },
    { kind: 'pop', at: q.rule1 },
    { kind: 'pop', at: q.rule2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.slow, mood: 'held' },
  { from: q.token, mood: 'open' },
]
