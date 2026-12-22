// 교육 영상 "컨슈머 그룹 리밸런스" 의 그림. 왼쪽 파티션 셋, 오른쪽 컨슈머 셋이 끝까지 남아요.
// 나눠 맡음 → 한 대가 빠짐 → poll 사이의 시간 막대 (500초 > 300초) → 쫓겨남이 되풀이 → 100건이면 100초.
import script from './consumer-rebalance.script.js'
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
  ramp,
  teacher,
  text,
  W,
} from '../draw.js'

export { script }
export const images = {
  jiyoon: 'src/assets/sprites/jiyoon-neutral.webp',
  jiyoonSmile: 'src/assets/sprites/jiyoon-smile.webp',
}

export function cues(c) {
  const w = c.word
  return {
    zero: w('zero', '포인트'),
    share: c.from('share') - 0.3,
    lines: w('share', '파티션'),
    leave: c.from('leave'),
    again3: w('leave', '남은'),
    name: w('leave', '이게'),
    poll: c.from('poll') - 0.3,
    take: w('poll', '메시지를'),
    work: w('poll', '다 처리한'),
    call: w('poll', '다시 폴'),
    batch: c.from('batch'),
    each: w('batch', '한 건에'),
    sum: w('batch', '그럼'),
    limit: c.from('limit'),
    mark: w('limit', '삼백'),
    out: w('limit', '내보내요'),
    again: c.from('again'),
    same: w('again', '같은'),
    outAgain: w('again', '또 쫓겨나요'),
    more: c.from('more'),
    useless: w('more', '새 서버도'),
    less: c.from('less') - 0.2,
    hundred: w('less', '백 건'),
    fits: w('less', '넉넉하게'),
    commit: c.from('commit'),
    drain: w('commit', '밀린'),
    bye: c.from('end') - 0.4,
    count: c.from('end') + 0.5,
    time: w('end', '한 건에'),
    total: c.total,
  }
}

const LANE = (i) => ({ x: 90, y: 250 + i * 200, w: 700, h: 150 })
const CONS = (i) => ({ x: 1130, y: 250 + i * 200, w: 700, h: 150 })

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const on = (from, len = 0.35) => ramp(t, from, len)
  const during = (from, to, len = 0.35) => on(from, len) * (1 - on(to, len))

  // ── Three servers up, nothing done ──
  const intro = 1 - on(q.share, 0.6)
  layer(ctx, { alpha: intro }, () => {
    text(ctx, 'point-settler', 150, 280, { size: 44, font: MONO, weight: 700, fill: color.gray })
    for (let i = 0; i < 3; i++)
      layer(ctx, { alpha: arrive(t, 0.4 + i * 0.35), scale: pop(t, 0.4 + i * 0.35), x: 270 + i * 330, y: 390 }, () =>
        chip(ctx, `서버 ${i + 1} 켜짐`, 290 + i * 330, 390, { size: 44, fill: color.sky }),
      )
    layer(ctx, { alpha: on(q.zero) }, () => {
      text(ctx, '두 시간 동안 적립', 150, 580, { size: 48, weight: 700, fill: color.gray })
      text(ctx, '0건', 150, 730, { size: 130, weight: 800, fill: color.warn })
    })
  })

  // ── 1. Who reads which partition ──
  const groupView = on(q.share, 0.6) * (1 - on(q.poll, 0.5))
  const gone = on(q.leave + 0.5, 0.5)
  if (groupView > 0)
    layer(ctx, { alpha: groupView }, () => {
      chip(ctx, 'point-events', 90, 190, { align: 'left', size: 34, font: MONO })
      chip(ctx, '컨슈머 그룹', 1130, 190, { align: 'left', size: 34, fill: color.sky })
      const owner = (i) => (i === 2 ? 1 : i)
      for (let i = 0; i < 3; i++) {
        const l = LANE(i)
        const c = CONS(i)
        layer(ctx, { alpha: arrive(t, q.share + 0.2 + i * 0.1) }, () => {
          box(ctx, { ...l, r: 20 }, { fill: color.white, stroke: color.ink, width: 4, shadow: true })
          text(ctx, `파티션 ${i}`, l.x + 34, l.y + 56, { size: 34, weight: 700 })
          for (let k = 0; k < 9; k++) {
            const x = l.x + 34 + k * 70 - ((t * 46) % 70)
            layer(ctx, { alpha: clamp((x - l.x - 14) / 40) * clamp((l.x + l.w - 70 - x) / 40) }, () =>
              box(ctx, { x, y: l.y + 80, w: 54, h: 44, r: 10 }, { fill: color.skyMid }),
            )
          }
        })
        const off = i === 2 ? gone : 0
        layer(ctx, { alpha: arrive(t, q.share + 0.4 + i * 0.1) * (1 - off * 0.6) }, () => {
          box(
            ctx,
            { ...c, r: 20 },
            { fill: off > 0.5 ? '#eef2f5' : color.skySoft, stroke: off > 0.5 ? color.gray : color.sky, width: 4 },
          )
          text(ctx, `컨슈머 ${i + 1}`, c.x + 40, c.y + 90, { size: 42, weight: 800 })
          layer(ctx, { alpha: off }, () => text(ctx, '빠짐', c.x + 480, c.y + 90, { size: 38, fill: color.gray }))
        })
        // The line to its owner: the last partition's owner changes.
        const from = [l.x + l.w, l.y + l.h / 2]
        const first = on(q.lines + i * 0.12, 0.6) * (i === 2 ? 1 - gone : 1)
        layer(ctx, { alpha: i === 2 ? 1 - gone : 1 }, () =>
          curve(ctx, from, [c.x, c.y + c.h / 2], first, { stroke: color.sky }),
        )
        if (i === 2)
          curve(ctx, from, [1130, CONS(owner(2)).y + 110], on(q.again3, 0.8), { stroke: color.warn, width: 9 })
      }
      layer(ctx, { alpha: on(q.name), scale: pop(t, q.name), x: 960, y: 880 }, () =>
        chip(ctx, '리밸런스: 파티션 다시 나누기', 960, 880, { size: 42, fill: color.warn }),
      )
    })

  // ── 2. One consumer's round, against the group's patience ──
  const round = on(q.poll + 0.1, 0.6) * (1 - on(q.bye, 0.5))
  if (round > 0)
    layer(ctx, { alpha: round }, () => {
      const small = on(q.less, 0.5)
      // Which try this is, and how far the work has come (0..500 seconds).
      const tries = [
        { from: q.batch, out: q.out },
        { from: q.same, out: q.outAgain },
        { from: q.more + 0.3, out: q.useless + 0.7 },
      ]
      const n = tries.findLastIndex((x) => t >= x.from)
      const now = n < 0 ? null : tries[n]
      const kicked = now && !small ? on(now.out, 0.3) : 0

      // The consumer.
      const c = { x: 90, y: 160, w: 560, h: 330 }
      const shake = kicked && t < now.out + 0.5 ? Math.sin(t * 50) * 6 * (1 - (t - now.out) / 0.5) : 0
      box(
        ctx,
        { ...c, x: c.x + shake, r: 26 },
        {
          fill: hexMix(color.skySoft, '#eef2f5', kicked),
          stroke: kicked > 0.5 ? color.gray : color.sky,
          width: 5,
          shadow: true,
        },
      )
      text(ctx, t > q.more + 0.3 && !small ? '새로 늘린 컨슈머 4' : '컨슈머 1', c.x + 44, c.y + 78, {
        size: 44,
        weight: 800,
      })
      const state = (s, a, o) =>
        layer(ctx, { alpha: a }, () => chip(ctx, s, c.x + 44, c.y + 160, { align: 'left', size: 38, ...o }))
      state('메시지 가져오기', during(q.take, q.work), { fill: color.ink })
      state('처리하는 중', Math.max(during(q.work, q.call), on(q.batch) * (1 - kicked) * (1 - on(q.commit))), {
        fill: color.sky,
      })
      state('다시 poll()', during(q.call, q.batch), { fill: color.ink, font: MONO })
      state('쫓겨남', kicked, { fill: color.warn })
      state('커밋 완료', on(q.commit), { fill: color.sky })
      layer(ctx, { alpha: on(q.batch) }, () => {
        text(ctx, 'max.poll.records', c.x + 44, c.y + 250, { size: 32, font: MONO, fill: color.gray })
        const lit = Math.max(during(q.batch, q.each), on(q.hundred))
        text(ctx, small > 0.5 ? '100' : '500', c.x + c.w - 44, c.y + 256, {
          size: 50 + lit * 10,
          font: MONO,
          weight: 700,
          align: 'right',
          fill: lit > 0.5 ? color.sky : color.ink,
        })
      })

      // The round itself: take, work, call again.
      const ring = during(q.poll + 0.3, q.batch)
      layer(ctx, { alpha: ring }, () => {
        const steps = ['poll()', '처리', '커밋', 'poll()']
        const lit = [q.take, q.work, q.call - 0.3, q.call]
        steps.forEach((s, i) => {
          const x = 860 + i * 270
          if (i) curve(ctx, [x - 168, 325], [x - 85, 325], on(lit[i] - 0.2, 0.3), { stroke: color.sky })
          const a = on(lit[i], 0.25)
          chip(ctx, s, x, 325, {
            size: 40,
            font: i % 3 ? undefined : MONO,
            fill: hexMix('#dfe9f0', color.ink, a),
            ink: a > 0.5 ? color.white : color.gray,
          })
        })
      })

      // 500 messages, 1 second each.
      layer(ctx, { alpha: on(q.batch) }, () => {
        const per = 25
        const used = small > 0.5 ? 4 : 20
        const speed = small > 0.5 ? clamp((t - q.hundred) / (q.fits - q.hundred + 0.6)) : workOf(t, q, now) / 500
        for (let k = 0; k < 20; k++) {
          const x = 760 + (k % 10) * 108
          const y = 180 + Math.floor(k / 10) * 116
          const a = k < used ? 1 : 1 - small
          const done = clamp(speed * used - k)
          layer(ctx, { alpha: a * arrive(t, q.batch + k * 0.02) }, () => {
            box(ctx, { x, y, w: 92, h: 92, r: 14 }, { fill: hexMix('#dfe9f0', color.skyMid, done) })
            text(ctx, String(per), x + 46, y + 58, { size: 32, font: MONO, align: 'center', fill: color.ink })
          })
        }
        layer(ctx, { alpha: on(q.each) }, () =>
          text(ctx, `${small > 0.5 ? 100 : 500}건 × 1초`, 760, 464, { size: 44, weight: 800 }),
        )
        layer(ctx, { alpha: on(q.sum) }, () =>
          text(ctx, `= ${small > 0.5 ? 100 : 500}초`, 1070, 464, {
            size: 44,
            weight: 800,
            fill: small > 0.5 ? color.sky : color.warn,
          }),
        )
      })

      // The time since the last poll, on a scale of 500 seconds.
      layer(ctx, { alpha: on(q.sum - 0.2) }, () => {
        const b = { x: 90, y: 610, w: 1740, h: 84 }
        const at = (s) => b.x + (b.w * s) / 500
        text(ctx, '마지막 poll 부터 지난 시간', b.x, b.y - 30, { size: 36, weight: 700, fill: color.gray })
        box(ctx, { ...b, r: 18 }, { fill: '#e6eef4' })
        const spent = small > 0.5 ? 100 * clamp((t - q.hundred) / (q.fits - q.hundred + 0.6)) : workOf(t, q, now)
        const over = spent > 300
        if (spent > 6) box(ctx, { ...b, w: (b.w * spent) / 500, r: 18 }, { fill: over ? color.warn : color.sky })
        if (!small || small > 0.5)
          layer(ctx, { alpha: small > 0.5 ? on(q.fits) : during(q.sum, q.mark) }, () =>
            text(ctx, small > 0.5 ? '100초에 끝' : '500초', small > 0.5 ? at(100) + 24 : at(500) - 24, b.y + 57, {
              size: 40,
              weight: 800,
              align: small > 0.5 ? 'left' : 'right',
              fill: small > 0.5 ? color.sky : color.white,
            }),
          )
        const m = on(q.mark, 0.35)
        layer(ctx, { alpha: m }, () => {
          ctx.fillStyle = color.ink
          ctx.fillRect(at(300) - 4, b.y - 22, 8, b.h + 44)
          chip(ctx, '300초까지만 기다림', at(300), b.y + b.h + 58, { size: 36 })
          text(ctx, 'max.poll.interval.ms', at(300) + 230, b.y + b.h + 70, { size: 30, font: MONO, fill: color.gray })
        })
      })

      const say = (s, from, to, o) =>
        layer(ctx, { alpha: during(from, to), scale: pop(t, from), x: 330, y: 880 }, () =>
          chip(ctx, s, 90, 880, { align: 'left', size: 40, ...o }),
        )
      say('커밋 없이 쫓겨남', q.out, q.again, { fill: color.warn })
      say('같은 500건을 처음부터', q.same, q.outAgain - 0.1, { fill: color.warnSoft, ink: color.warn })
      say('쫓겨남 → 리밸런스 → 쫓겨남 …', q.outAgain, q.more, { fill: color.warn })
      say('컨슈머 4대도 결과는 같아요', q.useless, q.less, { fill: color.warn })
      say('100초 < 300초', q.fits, q.commit, { fill: color.sky })
      // What had piled up, going down at last.
      layer(ctx, { alpha: during(q.commit + 0.2, q.bye) }, () => {
        text(ctx, '밀린 적립', 90, 892, { size: 40, weight: 800 })
        const left = 1 - 0.55 * clamp((t - q.drain) / (q.bye - q.drain))
        box(ctx, { x: 290, y: 856, w: 640, h: 48, r: 14 }, { fill: '#e6eef4' })
        box(ctx, { x: 290, y: 856, w: 640 * left, h: 48, r: 14 }, { fill: color.skyMid })
      })
    })

  // ── The sum to do first ──
  const bye = on(q.bye, 0.8)
  layer(ctx, { alpha: bye }, () => {
    const part = (s, note, x, from, tone) =>
      layer(ctx, { alpha: on(from), scale: pop(t, from), x: x + 230, y: 400 }, () => {
        box(ctx, { x, y: 300, w: 460, h: 210, r: 26 }, { fill: color.white, stroke: tone, width: 5, shadow: true })
        text(ctx, s, x + 230, 400, { size: 54, weight: 800, align: 'center' })
        text(ctx, note, x + 230, 464, { size: 28, font: MONO, align: 'center', fill: color.gray })
      })
    part('가져오는 건수', 'max.poll.records', 90, q.count, color.sky)
    layer(ctx, { alpha: on(q.time) }, () => text(ctx, '×', 610, 428, { size: 70, weight: 800, align: 'center' }))
    part('한 건 시간', '초', 670, q.time, color.sky)
    layer(ctx, { alpha: on(q.time + 0.9) }, () => {
      text(ctx, '<', 130, 672, { size: 80, font: MONO, weight: 800, fill: color.sky })
      text(ctx, 'max.poll.interval.ms 의 절반', 220, 664, { size: 46, weight: 800 })
    })
  })
  teacher(
    ctx,
    t,
    bye > 0 ? img.jiyoonSmile : img.jiyoon,
    '서지윤 · 스트리밍 담당',
    bye > 0 ? bye : 1 - on(q.share, 0.7),
  )
}

/** Seconds of work so far: up to the full 500 while it is only being counted, then stopped at 300 each try. */
function workOf(t, q, now) {
  if (!now) return 0
  if (now.from === q.batch && t < q.limit) return 500 * clamp((t - q.sum + 0.2) / 1.2)
  if (now.from === q.batch) return mix(500, 310, ramp(t, q.mark, 0.5))
  return 310 * clamp((t - now.from) / (now.out - now.from))
}
export const poster = (q) => q.out + 0.5

export function sounds(q) {
  return [
    ...[0, 1, 2].map((i) => ({ kind: 'pop', at: 0.45 + i * 0.35, up: i })),
    { kind: 'low', at: q.zero },
    { kind: 'slide', at: q.share },
    ...[0, 1, 2].map((i) => ({ kind: 'tick', at: q.lines + 0.3 + i * 0.12 })),
    { kind: 'low', at: q.leave + 0.5 },
    { kind: 'slide', at: q.again3 },
    { kind: 'pop', at: q.name },
    { kind: 'slide', at: q.poll },
    { kind: 'tick', at: q.take },
    { kind: 'tick', at: q.work },
    { kind: 'tick', at: q.call },
    { kind: 'type', at: q.batch, letters: 20 },
    { kind: 'slide', at: q.sum },
    { kind: 'tick', at: q.mark },
    { kind: 'thud', at: q.out },
    { kind: 'thud', at: q.outAgain },
    { kind: 'thud', at: q.useless + 0.7 },
    { kind: 'slide', at: q.less },
    { kind: 'chime', at: q.fits },
    { kind: 'chime', at: q.commit, soft: true },
    { kind: 'pop', at: q.count },
    { kind: 'pop', at: q.time, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.limit, mood: 'held' },
  { from: q.hundred, mood: 'open' },
]
