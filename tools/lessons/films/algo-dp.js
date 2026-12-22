// 교육 영상 "동적 계획법" 의 그림: 계단 → 마지막 걸음 → 같은 계산이 되풀이되는 나무 → 적어 둔 표 → 50칸.
import script from './algo-dp.script.js'
import { MONO, arrive, arrow, box, chip, color, dot, layer, note, text } from '../draw.js'
import { bar } from '../interview.js'
import { cells, lecture } from '../lecture.js'

export { script }

const stairs = (ctx, x, y, s, up, hot = []) => {
  for (let i = 1; i <= 5; i++) {
    const h = i * up
    const lit = hot.includes(i)
    box(
      ctx,
      { x: x + (i - 1) * s, y: y - h, w: s - 8, h, r: 10 },
      { fill: lit ? color.skySoft : color.white, stroke: lit ? color.sky : color.faint, width: lit ? 6 : 4 },
    )
    text(ctx, String(i), x + (i - 0.5) * s - 4, y - 24, {
      size: 40,
      weight: 800,
      align: 'center',
      fill: lit ? color.sky : color.gray,
    })
  }
}
const stepTop = (i, x, y, s, up) => [x + (i - 0.5) * s - 4, y - i * up - 34]
// [칸, x, y, 부모]
const TREE = [
  [5, 960, 170],
  [4, 600, 310, 0],
  [3, 1320, 310, 0],
  [3, 400, 460, 1],
  [2, 800, 460, 1],
  [2, 1180, 460, 2],
  [1, 1460, 460, 2],
  [2, 300, 610, 3],
  [1, 500, 610, 3],
]

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['계단 다섯 칸', '오르는 방법은 몇 가지?'],
  cues: (w) => ({
    four: w('back', '네 번째'),
    three: w('back', '세 번째'),
    five: w('rule', '다섯 번째'),
    plus: w('rule', '네 번째'),
    again3: w('waste', '세 번째 칸을'),
    again2: w('waste', '두 번째 칸을'),
    write: w('memo', '적어'),
    read: w('memo', '읽기만'),
    fill: w('table', '하나'),
    slow: w('big', '수백억'),
    fast: w('big', '쉰 번이에요'),
  }),
  rules: [
    ['작은', '작은 문제의 답이', '또 쓰이면', 'f(5) = f(4) + f(3)'],
    ['적어', '그 답을', '적어 두고 쌓기', '1 · 2 · 3 · 5 · 8'],
  ],
  turn: 'memo',
  hard: 'waste',
  poster: (q) => q.again2 + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'back', () => stairs(ctx, 140, 860, 200, 84))
    S('back', 'waste', () => {
      const at = [300, 760, 260, 100]
      stairs(ctx, ...at, [...(t > q.four ? [4] : []), ...(t > q.three ? [3] : []), ...(t > q._rule ? [5] : [])])
      const goal = stepTop(5, ...at)
      dot(ctx, ...goal, 26, color.ink)
      const [a, b] = [stepTop(4, ...at), stepTop(3, ...at)]
      arrow(ctx, [a[0], a[1] - 10], [goal[0] - 40, goal[1] + 6], on(q.four + 0.3), { width: 10 })
      arrow(ctx, [b[0], b[1] - 10], [goal[0] - 40, goal[1] - 22], on(q.three + 0.3), { width: 10, stroke: color.warn })
      layer(ctx, { alpha: on(q.four + 0.4) }, () => chip(ctx, '한 칸', 1206, 430, { size: 34, fill: color.sky }))
      layer(ctx, { alpha: on(q.three + 0.4) }, () => chip(ctx, '두 칸', 1020, 280, { size: 34, fill: color.warn }))
    })
    note(ctx, t, 'f(5) = f(4) + f(3)', q.plus, q._waste, { y: 850, size: 52, font: MONO })
    S('waste', 'memo', () => {
      TREE.forEach(([, x, y, p], i) => {
        if (p === undefined) return
        const [, px, py] = TREE[p]
        layer(ctx, { alpha: arrive(t, q._waste + 0.2 + i * 0.13) }, () =>
          arrow(ctx, [px, py + 48], [x, y - 52], 1, { width: 5, stroke: color.gray }),
        )
      })
      TREE.forEach(([n, x, y], i) =>
        layer(ctx, { alpha: arrive(t, q._waste + 0.2 + i * 0.13) }, () => {
          const bad = (n === 3 && t > q.again3) || (n === 2 && t > q.again2)
          box(
            ctx,
            { x: x - 80, y: y - 45, w: 160, h: 90, r: 20 },
            { fill: bad ? color.warnSoft : color.white, stroke: bad ? color.warn : color.sky, width: 6 },
          )
          text(ctx, `f(${n})`, x, y + 16, {
            size: 44,
            font: MONO,
            weight: 700,
            align: 'center',
            fill: bad ? color.warn : color.ink,
          })
        }),
      )
    })
    note(ctx, t, 'f(3) 두 번', q.again3, q._memo, { x: 700, y: 790, fill: color.warn })
    note(ctx, t, 'f(2) 세 번', q.again2, q._memo, { x: 1220, y: 790, fill: color.warn })
    const row = (vals, fresh) =>
      cells(
        ctx,
        vals.map((v, i) => ({
          s: v,
          fill: v && i === fresh ? color.sky : v ? color.skySoft : color.white,
          stroke: v ? color.sky : color.faint,
          ink: i === fresh ? color.white : color.ink,
        })),
        { x: 460, y: 400, w: 180, h: 180, gap: 25, size: 76, r: 28 },
      )
    const heads = () =>
      [1, 2, 3, 4, 5].forEach((n, i) =>
        text(ctx, `f(${n})`, 550 + i * 205, 370, {
          size: 40,
          font: MONO,
          weight: 700,
          align: 'center',
          fill: color.gray,
        }),
      )
    S('memo', 'table', () => {
      heads()
      row(['1', '2', t > q.write ? '3' : '', '', ''], t > q.write && t < q.read ? 2 : -1)
      layer(ctx, { alpha: on(q.read) }, () => {
        arrow(ctx, [960, 720], [960, 600], 1, { width: 10 })
        chip(ctx, 'f(3) 이 또 필요하면 읽기만', 960, 770, { size: 44, fill: color.sky })
      })
    })
    S('table', 'big', () => {
      heads()
      const n = Math.max(0, Math.min(5, 1 + Math.floor((t - q.fill) / 0.55)))
      row(
        ['1', '2', '3', '5', '8'].map((v, i) => (i < n ? v : '')),
        n - 1,
      )
      if (n >= 3)
        layer(ctx, { alpha: on(q.fill + 1.1) }, () => {
          const c = 550 + (n - 1) * 205
          arrow(ctx, [c - 205, 660], [c - 20, 600], 1, { width: 8 })
          arrow(ctx, [c - 410, 660], [c - 45, 600], 1, { width: 8 })
          text(ctx, '앞의 두 칸을 더해요', 960, 750, { size: 46, weight: 800, align: 'center', fill: color.sky })
        })
    })
    S('big', 'end', () => {
      text(ctx, '50칸이면', 960, 200, { size: 64, weight: 800, align: 'center' })
      const b = { x: 160, w: 1500, left: 430, h: 90 }
      bar(ctx, {
        ...b,
        y: 320,
        name: '그냥 계산',
        p: arrive(t, q.slow, 1) * 0.6,
        value: t > q.slow ? '수백억 번' : '',
        tone: color.warn,
      })
      bar(ctx, { ...b, y: 490, name: '적어 두기', p: on(q.fast) * 0.02, value: t > q.fast ? '50번' : '' })
    })
  },
  sounds: (q) => [
    { kind: 'pop', at: q.four },
    { kind: 'pop', at: q.three, up: 2 },
    { kind: 'chime', at: q.plus, soft: true },
    { kind: 'low', at: q.again3 },
    { kind: 'low', at: q.again2 },
    { kind: 'chime', at: q.write },
    ...[0, 1, 2, 3, 4].map((i) => ({ kind: 'pop', at: q.fill + i * 0.55, up: i })),
    { kind: 'thud', at: q.slow },
    { kind: 'chime', at: q.fast },
  ],
})
