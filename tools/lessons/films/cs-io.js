// 교육 영상 "비동기" 의 그림: 시간 줄 하나에 기다림 세 개. 차례로 → 겹쳐서 → 한 명이 다 봄 → 계산에 막힘 → 넘기기 → 요리사.
import script from './cs-io.script.js'
import { arrive, arrow, box, chip, clamp, color, dot, layer, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

const WHO = ['버스', '날씨', '지하철']
const bars = (ctx, starts, p, { x = 420, u = 1900, y = 260 } = {}) => {
  WHO.forEach((s, i) => {
    const top = y + i * 130
    text(ctx, s, x - 40, top + 62, { size: 46, weight: 800, align: 'right' })
    const w = clamp((p - starts[i]) / 0.2) * 0.2 * u
    if (w > 0) {
      box(ctx, { x: x + starts[i] * u, y: top, w, h: 90, r: 16 }, { fill: color.skyMid })
      if (w > 200) text(ctx, '기다림', x + starts[i] * u + w / 2, top + 60, { size: 40, weight: 800, align: 'center' })
    }
  })
  box(ctx, { x, y: y + 410, w: 0.63 * u, h: 8, r: 4 }, { fill: color.ink })
  ;[0, 0.2, 0.4, 0.6].forEach((s) =>
    text(ctx, `${s}초`, x + s * u, y + 470, { size: 38, weight: 700, align: 'center', fill: color.gray }),
  )
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '오태식 · 리눅스 서버 담당',
  title: ['세 번 묻는데', '왜 0.6초일까요?'],
  cues: (w) => ({
    again: w('block', '또 하나'),
    most: w('block', '대부분'),
    over: w('async', '기다림이'),
    all: w('async', '셋 다'),
    first: w('loop', '답이'),
    many: w('loop', '수천'),
    calc: w('trap', '계산을'),
    stuck: w('trap', '나머지가'),
    hand: w('fix', '다른 프로세스에'),
    only: w('fix', '기다리는'),
    one: w('cook', '한 명이'),
    two: w('cook', '두 명이'),
  }),
  rules: [
    ['기다림은', '기다림은', '겹치기', 'await asyncio.gather(…)'],
    ['계산은', '무거운 계산은', '나누기', '다른 프로세스로'],
  ],
  turn: 'async',
  hard: 'trap',
  poster: (q) => q.all + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'block', () =>
      WHO.forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, 0.5 + i * 0.4) }, () =>
          card(ctx, { x: 120 + i * 370, y: 500, w: 340, h: 190 }, s, '0.2초', { size: 54 }),
        ),
      ),
    )
    S('block', 'async', () => bars(ctx, [0, 0.2, 0.4], clamp((t - q._block - 0.2) / 3.6) * 0.6))
    note(ctx, t, '0.6초의 대부분이 기다림', q.most, q._async, { y: 840, fill: color.warn, size: 48 })
    S('async', 'loop', () => {
      bars(ctx, [0, 0.01, 0.02], clamp((t - q._async - 0.8) / 2.2) * 0.23)
      layer(ctx, { alpha: on(q.over) }, () =>
        box(ctx, { x: 410, y: 240, w: 440, h: 395, r: 28 }, { stroke: color.sky, width: 7, dash: [22, 16] }),
      )
    })
    note(ctx, t, '0.2초면 셋 다', q.all, q._loop, { y: 840, fill: color.sky, size: 52 })
    const loop = (blocked) => {
      const c = [960, 440]
      const r = 215
      const n = 12
      const hand = blocked ? -Math.PI / 2 : t * 2.4
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2
        const near = !blocked && Math.abs(((hand - a + Math.PI * 9) % (Math.PI * 2)) - Math.PI) < 0.35
        const hot = blocked && i === 0
        dot(
          ctx,
          c[0] + Math.cos(a) * r,
          c[1] + Math.sin(a) * r,
          near || hot ? 40 : 28,
          hot ? color.warn : blocked ? color.gray : near ? color.sky : color.skyMid,
        )
      }
      dot(ctx, ...c, 84, color.ink)
      text(ctx, '루프', c[0], c[1] + 18, { size: 50, weight: 800, align: 'center', fill: color.white })
      arrow(
        ctx,
        [c[0] + Math.cos(hand) * 92, c[1] + Math.sin(hand) * 92],
        [c[0] + Math.cos(hand) * 172, c[1] + Math.sin(hand) * 172],
        1,
        { width: 9, stroke: blocked ? color.warn : color.sky },
      )
    }
    S('loop', 'trap', () => {
      loop(false)
      layer(ctx, { alpha: on(q.first) }, () =>
        text(ctx, '답이 온 것부터', 1290, 455, { size: 48, weight: 800, fill: color.sky }),
      )
    })
    note(ctx, t, '한 명이 수천 개', q.many, q._trap, { y: 800, fill: color.sky, size: 52 })
    S('trap', 'cook', () => {
      const moved = t > q.hand
      const stuck = t > q.calc && !moved
      loop(stuck)
      layer(ctx, { alpha: on(q.calc) }, () =>
        card(
          ctx,
          { x: moved ? 1420 : 1220, y: moved ? 340 : 170, w: 400, h: 190 },
          '이미지 계산',
          moved ? '다른 프로세스' : '3초',
          { size: 50, tone: moved ? color.ink : color.warn, fill: moved ? color.white : color.warnSoft },
        ),
      )
      if (moved) arrow(ctx, [1220, 440], [1400, 440], on(q.hand), { width: 10 })
    })
    note(ctx, t, '나머지가 모두 멈춰요', q.stuck, q._fix, { y: 800, fill: color.warn, size: 52 })
    note(ctx, t, '루프는 기다리는 일만', q.only, q._cook, { y: 800, fill: color.sky, size: 52 })
    S('cook', 'end', () => {
      ;[
        ['동시성', q.one, 1, 260],
        ['병렬성', q.two, 2, 1040],
      ].forEach(([s, at, n, x]) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          box(
            ctx,
            { x, y: 180, w: 620, h: 560, r: 34 },
            { fill: color.white, stroke: n === 1 ? color.sky : color.ink, width: 6, shadow: true },
          )
          chip(ctx, s, x + 310, 180, { size: 46, fill: n === 1 ? color.sky : color.ink })
          const side = Math.floor(t / 0.7) % 2
          ;['국', '밥'].forEach((f, i) => {
            const hot = n === 2 || side === i
            card(ctx, { x: x + 50 + i * 270, y: 300, w: 250, h: 150 }, f, '', {
              size: 60,
              tone: hot ? color.warn : color.faint,
              fill: hot ? color.warnSoft : color.white,
            })
          })
          for (let k = 0; k < n; k++) {
            const px = n === 2 ? x + 175 + k * 270 : x + 175 + side * 270
            dot(ctx, px, 590, 56, color.ink)
            text(ctx, '요리사', px, 700, { size: 38, weight: 800, align: 'center' })
          }
        }),
      )
      layer(ctx, { alpha: on(q.one) }, () =>
        text(ctx, '번갈아', 570, 830, { size: 48, weight: 800, align: 'center', fill: color.sky }),
      )
      layer(ctx, { alpha: on(q.two) }, () =>
        text(ctx, '같은 순간에', 1350, 830, { size: 48, weight: 800, align: 'center' }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'low', at: q._block + 0.2 },
    { kind: 'low', at: q.again },
    { kind: 'thud', at: q.most },
    { kind: 'slide', at: q.over },
    { kind: 'chime', at: q.all },
    { kind: 'pop', at: q.first },
    { kind: 'pop', at: q.many, up: 1 },
    { kind: 'thud', at: q.calc },
    { kind: 'low', at: q.stuck },
    { kind: 'slide', at: q.hand },
    { kind: 'chime', at: q.only },
    { kind: 'pop', at: q.one },
    { kind: 'pop', at: q.two, up: 1 },
  ],
})
