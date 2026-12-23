// 교육 영상 "공정 데이터" 의 그림: 같은 평균 → 챔버별로 나누기 → 관리도 → 기준 구간 → 여섯 점 연속 → 상관은 단서 → 멈출 범위.
import script from './spc-stats.script.js'
import { arrive, arrow, box, chip, color, dot, layer, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

// Twenty lots in time order, in sigmas: steady for twelve, then a slow climb.
const V = [0.4, -0.6, 0.2, 0.9, -0.3, -0.8, 0.5, 0.1, -0.5, 0.7, -0.2, 0.3, -0.4, -0.1, 0.3, 0.7, 1.1, 1.5, 1.9, 2.6]
const join = (ctx, a, b, stroke) => {
  ctx.save()
  ctx.strokeStyle = stroke
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo(...a)
  ctx.lineTo(...b)
  ctx.stroke()
  ctx.restore()
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['평균은 그대로인데', '불량이 늘었어요'],
  cues: (w) => ({
    split: w('mean', '장비를'),
    alone: w('mean', '한 곳만'),
    dots: w('time', '점을'),
    mid: w('time', '가운데'),
    lim: w('time', '위아래'),
    good: w('base', '괜찮던'),
    wide: w('base', '선이'),
    six: w('rule', '여섯'),
    temp: w('corr', '온도가'),
    clue: w('corr', '단서지'),
    from: w('hold', '흐름이'),
  }),
  rules: [
    ['나눠', '먼저', '장비별로 나눠 보기', '전체 평균은 한 곳의 문제를 숨겨요'],
    ['같이', '같이 움직인 건', '단서일 뿐', '언제부터, 그때 무엇을 바꿨나'],
  ],
  turn: 'time',
  poster: (q) => q.six + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'mean', () =>
      ['지난달', '이번 달'].forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, 0.6 + i * 0.6) }, () =>
          card(ctx, { x: 120 + i * 550, y: 470, w: 500, h: 230 }, '62.0도', `${s} 평균`, { size: 88 }),
        ),
      ),
    )
    S('mean', 'time', () => {
      const p = on(q.split, 0.8)
      const v = [
        [0.5, 0.48, 0.52, 0.47, 0.5, 0.49],
        [0.52, 0.5, 0.46, 0.44, 0.42, 0.4],
        [0.42, 0.46, 0.55, 0.64, 0.74, 0.85],
      ]
      v.forEach((a, k) => {
        const bad = k === 2 && t > q.alone
        layer(ctx, { alpha: k ? p : 1 }, () => {
          box(
            ctx,
            { x: 130 + k * 570, y: 220, w: 520, h: 460, r: 26 },
            { fill: bad ? color.warnSoft : color.white, stroke: bad ? color.warn : color.faint, width: 5 },
          )
          a.forEach((y, i) => dot(ctx, 190 + k * 570 + i * 80, 660 - y * 420, 16, bad ? color.warn : color.sky))
          text(ctx, p > 0.4 ? `챔버 ${'ABC'[k]}` : '전체', 390 + k * 570, 750, {
            size: 50,
            weight: 700,
            align: 'center',
          })
        })
      })
    })
    S('time', 'corr', () => {
      const X = (i) => 220 + i * 78
      const Y = (v) => 500 - v * 95
      const mix = t > q._base ? on(q.wide, 0.7) * (1 - on(q._rule, 0.5)) : 0
      const L = 2.05 + mix * 1.5
      const n = V.length
      layer(ctx, { alpha: arrive(t, q.lim) }, () => {
        box(ctx, { x: 180, y: Y(L), w: 1560, h: 6, r: 3 }, { fill: color.warn })
        box(ctx, { x: 180, y: Y(-L), w: 1560, h: 6, r: 3 }, { fill: color.warn })
        text(ctx, '한계선', 190, Y(L) - 22, { size: 40, weight: 700, fill: color.warn })
      })
      layer(ctx, { alpha: arrive(t, q.mid) }, () =>
        box(ctx, { x: 180, y: Y(0), w: 1560, h: 5, r: 2 }, { fill: color.gray }),
      )
      if (t > q.good && t < q._rule)
        box(
          ctx,
          { x: 180, y: 190, w: 11.6 * 78 + mix * 620, h: 620, r: 20 },
          { stroke: mix > 0.2 ? color.warn : color.sky, width: 6 },
        )
      V.forEach((v, i) => {
        if (i > n * on(q.dots, 1.6)) return
        const hot = i >= 13 && i < 19 && t > q.six + (i - 13) * 0.12
        if (i) join(ctx, [X(i - 1), Y(V[i - 1])], [X(i), Y(v)], hot && i > 13 ? color.warn : color.skyMid)
        dot(ctx, X(i), Y(v), hot ? 19 : 13, hot ? color.warn : color.sky)
      })
    })
    note(ctx, t, '괜찮던 때만', q.good, q.wide, { x: 640, y: 860, fill: color.sky, size: 46 })
    note(ctx, t, '선이 넓어져 못 잡아요', q.wide + 0.3, q._rule, { y: 860, fill: color.warn, size: 46 })
    note(ctx, t, '아직 선 안인데, 여섯 점 연속 오름', q.six + 0.6, q._corr, { y: 860, fill: color.warn, size: 46 })
    S('corr', 'hold', () => {
      box(ctx, { x: 230, y: 180, w: 10, h: 600, r: 5 }, { fill: color.ink })
      box(ctx, { x: 230, y: 780, w: 800, h: 10, r: 5 }, { fill: color.ink })
      text(ctx, '불량', 210, 215, { size: 44, weight: 700, align: 'right' })
      text(ctx, '온도', 1030, 850, { size: 44, weight: 700, align: 'right' })
      ;[0.1, 0.22, 0.3, 0.38, 0.5, 0.58, 0.7, 0.8, 0.92].forEach((x, i) =>
        dot(
          ctx,
          260 + x * 740,
          750 - (x * 0.85 + [0.05, -0.04, 0.06, 0, -0.05, 0.07, -0.02, 0.04, 0][i]) * 520,
          18 * arrive(t, q.temp + i * 0.08),
          color.sky,
        ),
      )
      layer(ctx, { alpha: arrive(t, q.temp + 0.6) }, () =>
        card(ctx, { x: 1160, y: 230, w: 600, h: 220 }, '같이 올랐다', 'r = 0.93', { size: 64 }),
      )
      layer(ctx, { alpha: arrive(t, q.clue) }, () =>
        card(ctx, { x: 1160, y: 520, w: 600, h: 220 }, '단서', '원인이라는 뜻은 아니에요', {
          size: 64,
          tone: color.ink,
        }),
      )
    })
    S('hold', 'end', () => {
      const X = (i) => 220 + i * 78
      if (t > q.from)
        box(
          ctx,
          { x: X(13) - 35, y: 200, w: 7 * 78 - 10, h: 540, r: 20 },
          { fill: color.warnSoft, stroke: color.warn, width: 5 },
        )
      V.forEach((v, i) => dot(ctx, X(i), 500 - v * 95, 15, i >= 13 && t > q.from ? color.warn : color.sky))
      layer(ctx, { alpha: arrive(t, q._hold + 0.3) }, () => {
        arrow(ctx, [X(13), 830], [X(13), 760], 1, { stroke: color.ink })
        chip(ctx, '3월 6일: 부품 교체', X(13) - 40, 860, { size: 44 })
      })
      layer(ctx, { alpha: arrive(t, q.from + 0.3) }, () =>
        chip(ctx, '여기부터 멈추고 다시 검사', 1350, 150, { size: 42, fill: color.warn }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'pop', at: 0.6 },
    { kind: 'pop', at: 1.2 },
    { kind: 'slide', at: q.split },
    { kind: 'low', at: q.alone },
    { kind: 'tick', at: q.dots },
    { kind: 'pop', at: q.lim },
    { kind: 'low', at: q.wide },
    { kind: 'thud', at: q.six + 0.6 },
    { kind: 'pop', at: q.temp },
    { kind: 'low', at: q.clue },
    { kind: 'thud', at: q.from },
  ],
})
