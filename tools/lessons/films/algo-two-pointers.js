// 교육 영상 "투 포인터" 의 그림: 숫자 여섯 칸이 끝까지 남고, 구간 틀이 늘었다 줄었다 해요.
import script from './algo-two-pointers.script.js'
import { arrive, arrow, box, chip, clamp, color, layer, mix, note, text } from '../draw.js'
import { cells, lecture } from '../lecture.js'

export { script }

const A = [2, 3, 1, 2, 4, 3]
const X = 330
const W = 180
const GAP = 36
const left = (i) => X + i * (W + GAP)
/** [왼쪽, 오른쪽] at each step of shortest(A, 7). */
const STEPS = [
  [0, 0],
  [0, 1],
  [0, 2],
  [0, 3],
  [1, 3],
  [1, 4],
  [2, 4],
  [3, 4],
  [3, 5],
  [4, 5],
]
const sum = ([a, b]) => A.slice(a, b + 1).reduce((x, y) => x + y, 0)

const row = (ctx, y, vals = A, hot = () => false) =>
  cells(
    ctx,
    vals.map((v, i) => ({
      s: String(v),
      fill: hot(i) ? color.skySoft : color.white,
      stroke: hot(i) ? color.sky : color.faint,
    })),
    { x: X, y, w: W, h: 160, gap: GAP, size: 76, r: 24 },
  )
const frame = (ctx, y, a, b, tone = color.sky) =>
  box(ctx, { x: a - 16, y: y - 18, w: b - a + 32, h: 196, r: 32 }, { stroke: tone, width: 10 })

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['구간의 합,', '다시 더하지 않기'],
  cues: (w) => ({
    every: w('naive', '매번'),
    in: w('slide', '들어온'),
    out: w('slide', '나간'),
    g0: w('grow', '이, 삼'),
    over: w('grow', '넘었어요'),
    cut: w('shrink', '왼쪽을'),
    found: w('shrink', '사와 삼'),
    fwd: w('once', '앞으로만'),
    minus: w('neg', '음수가'),
    lost: w('neg', '합이'),
  }),
  rules: [
    ['구간을', '알맞은 구간 하나', '투 포인터', '값이 모두 양수일 때'],
    ['구간 합을', '구간 합을 여러 번', '누적 합', 'prefix[b] - prefix[a]'],
  ],
  turn: 'slide',
  hard: 'naive',
  poster: (q) => q.found + 1,
  body(ctx, t, q, { on, S }) {
    const y = 330
    S('ask', 'naive', () => {
      cells(
        ctx,
        A.map((v) => ({ s: String(v), stroke: color.sky })),
        { x: 120, y: 500, w: 150, h: 150, gap: 26, size: 70, r: 22 },
      )
      layer(ctx, { alpha: on(2) }, () => chip(ctx, '더해서 7 이상, 가장 짧게', 630, 750, { size: 44, fill: color.sky }))
    })
    S('naive', 'slide', () => {
      row(ctx, 200)
      const n = Math.floor(clamp((t - q._naive - 0.3) / 3.6) * 21)
      let k = 0
      for (let a = 0; a < 6; a++)
        for (let b = a; b < 6; b++, k++)
          if (k < n)
            box(ctx, { x: left(a), y: 400 + k * 17, w: left(b) + W - left(a), h: 10, r: 5 }, { fill: color.warn })
      layer(ctx, { alpha: on(q.every) }, () =>
        text(ctx, '구간 21개를 모두 처음부터 더해요', 960, 830, {
          size: 48,
          weight: 800,
          align: 'center',
          fill: color.warn,
        }),
      )
    })
    S('slide', 'grow', () => {
      const p = on(q.in - 0.2, 0.9)
      row(ctx, y)
      frame(ctx, y, mix(left(0), left(1), p), mix(left(2), left(3), p) + W)
      layer(ctx, { alpha: on(q.in) }, () => {
        text(ctx, '들어옴 +2', left(3) + W / 2, 600, { size: 50, weight: 800, align: 'center', fill: color.sky })
      })
      layer(ctx, { alpha: on(q.out) }, () => {
        text(ctx, '나감 -2', left(0) + W / 2, 600, { size: 50, weight: 800, align: 'center', fill: color.warn })
        text(ctx, '3 과 1 은 그대로', (left(1) + left(2) + W) / 2, 690, {
          size: 46,
          weight: 800,
          align: 'center',
          fill: color.gray,
        })
      })
    })
    S('grow', 'once', () => {
      const n =
        t < q._shrink
          ? Math.min(3, Math.max(0, Math.floor((t - q.g0) / ((q.over - q.g0) / 3.6))))
          : Math.min(9, 3 + Math.max(0, Math.floor((t - q.cut) / ((q.found - q.cut) / 6)) + 1) * (t > q.cut ? 1 : 0))
      const [a, b] = STEPS[n]
      const s = sum([a, b])
      const ok = s >= 7
      const best = Math.min(...STEPS.slice(0, n + 1).map((x) => (sum(x) >= 7 ? x[1] - x[0] + 1 : 99)))
      row(ctx, y, A, (i) => i >= a && i <= b)
      frame(ctx, y, left(a), left(b) + W, ok ? color.sky : color.ink)
      chip(ctx, '왼쪽', left(a) + W / 2, 265, { size: 34, fill: color.ink })
      if (a !== b) chip(ctx, '오른쪽', left(b) + W / 2, 265, { size: 34, fill: color.ink })
      text(ctx, `합 ${s}`, 700, 680, { size: 84, weight: 800, align: 'center', fill: ok ? color.sky : color.ink })
      text(ctx, best < 99 ? `가장 짧은 길이 ${best}` : '아직 없음', 1230, 675, {
        size: 56,
        weight: 800,
        align: 'center',
        fill: best < 99 ? color.sky : color.gray,
      })
    })
    note(ctx, t, '7 이상: 이제 왼쪽을 줄여요', q.over, q.cut + 0.6, { y: 810, fill: color.sky, size: 44 })
    note(ctx, t, '4 + 3 = 7, 두 칸', q.found, q._once, { y: 810, fill: color.sky, size: 48 })
    S('once', 'neg', () => {
      row(ctx, y)
      ;['왼쪽', '오른쪽'].forEach((s, i) => {
        const at = 610 + i * 120
        text(ctx, s, 290, at + 14, { size: 42, weight: 800, align: 'right' })
        arrow(ctx, [X, at], [left(i ? 5 : 4) + W, at], arrive(t, q.fwd + i * 0.3, 1.2), {
          width: 12,
          stroke: i ? color.sky : color.ink,
        })
      })
    })
    S('neg', 'end', () => {
      const vals = [2, 3, 1, -5, 4, 3]
      row(ctx, y, vals, () => false)
      layer(ctx, { alpha: on(q.minus) }, () => frame(ctx, y, left(3), left(3) + W, color.warn))
      layer(ctx, { alpha: on(q.lost - 0.8) }, () => {
        text(ctx, '2 + 3 + 1 = 6', 620, 640, { size: 56, weight: 800, align: 'center' })
        arrow(ctx, [860, 622], [1010, 622], on(q.lost), { width: 10, stroke: color.warn })
        layer(ctx, { alpha: on(q.lost) }, () =>
          text(ctx, '넓혔더니 1', 1230, 640, { size: 56, weight: 800, align: 'center', fill: color.warn }),
        )
      })
    })
    note(ctx, t, '음수가 있으면 누적 합과 해시로', q.lost + 1.2, q._end - 0.3, { y: 810, fill: color.ink, size: 44 })
  },
  sounds: (q) => [
    { kind: 'low', at: q._naive + 0.4 },
    { kind: 'thud', at: q.every },
    { kind: 'pop', at: q.in, up: 1 },
    { kind: 'pop', at: q.out },
    { kind: 'tick', at: q.g0 },
    { kind: 'chime', at: q.over, soft: true },
    { kind: 'slide', at: q.cut },
    { kind: 'chime', at: q.found },
    { kind: 'slide', at: q.fwd },
    { kind: 'low', at: q.minus },
    { kind: 'thud', at: q.lost },
  ],
})
