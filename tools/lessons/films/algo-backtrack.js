// 교육 영상 "백트래킹" 의 그림: 비용 표 → 여섯 갈래 나무를 내려갔다 돌아옴 → 접힌 가지 → 고르기와 되돌리기 짝.
import script from './algo-backtrack.script.js'
import { arrive, arrow, box, chip, color, layer, note, text } from '../draw.js'
import { bar, code } from '../interview.js'
import { lecture, table } from '../lecture.js'

export { script }

const COST = [
  ['가은', '4', '2', '8'],
  ['나래', '4', '3', '7'],
  ['다온', '3', '1', '6'],
]
// [x, y, 합, 부모]. 첫 사람 → 둘째 → 셋째.
const N = [
  [960, 150, 0],
  [420, 330, 4, 0],
  [960, 330, 2, 0],
  [1500, 330, 8, 0],
  [280, 520, 7, 1],
  [560, 520, 11, 1],
  [820, 520, 6, 2],
  [1100, 520, 9, 2],
  [1360, 520, 12, 3],
  [1640, 520, 11, 3],
  [280, 710, 13, 4],
  [560, 710, 12, 5],
  [820, 710, 12, 6],
  [1100, 710, 12, 7],
  [1360, 710, 13, 8],
  [1640, 710, 14, 9],
]
const node = (ctx, i, { tone = color.sky, fill = color.white, alpha = 1 } = {}) => {
  const [x, y, v, p] = N[i]
  layer(ctx, { alpha }, () => {
    if (p !== undefined) arrow(ctx, [N[p][0], N[p][1] + 46], [x, y - 48], 1, { width: 6, stroke: tone })
    box(ctx, { x: x - 85, y: y - 44, w: 170, h: 88, r: 22 }, { fill, stroke: tone, width: 6 })
    text(ctx, i ? String(v) : '시작', x, y + 18, {
      size: 46,
      weight: 800,
      align: 'center',
      fill: tone === color.gray ? color.gray : color.ink,
    })
  })
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['모두 해 보되', '안 될 길은 접기'],
  cues: (w) => ({
    six: w('count', '여섯'),
    many: w('count', '사만'),
    pick: w('go', '하나 고르고'),
    down: w('go', '다음 사람'),
    write: w('go', '합을'),
    back: w('undo', '되돌려요'),
    stay: w('undo', '안 그러면'),
    over: w('cut', '이미'),
    fold: w('cut', '통째로'),
    name: w('cut', '가지치기'),
    miss: w('mistake', '빠뜨리는'),
    both: w('mistake', '늘 짝으로'),
  }),
  rules: [
    ['고르고', '고르고 내려간 다음', '꼭 되돌리기', 'used[j] = False'],
    ['안 될', '안 될 길은', '일찍 접기', 'if total >= best: return'],
  ],
  turn: 'cut',
  hard: 'undo',
  poster: (q) => q.fold + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'count', () =>
      table(ctx, t, {
        x: 120,
        y: 450,
        cols: [240, 220, 220, 220],
        head: ['', '일 1', '일 2', '일 3'],
        rows: COST,
        at: 0.8,
        size: 44,
        rh: 88,
      }),
    )
    S('count', 'go', () => {
      const s = { x: 200, w: 1350, left: 300, h: 110 }
      bar(ctx, { ...s, y: 260, name: '3명', p: on(q.six) * 0.01, value: t > q.six ? '6가지' : '' })
      bar(ctx, { ...s, y: 430, name: '8명', p: on(q.many) * 0.04, value: t > q.many ? '40,320가지' : '' })
      bar(ctx, {
        ...s,
        y: 600,
        name: '15명',
        p: on(q.many + 1.2, 1) * 0.72,
        value: t > q.many + 1.4 ? '1조 가지 넘음' : '',
        tone: color.warn,
      })
    })
    S('go', 'mistake', () => {
      const at = { 1: q.pick, 4: q.down, 10: q.write - 0.6, 5: q.back + 0.7, 11: q.back + 1.3 }
      const cut = t > q._cut
      N.forEach((_, i) => {
        if (i === 0) return node(ctx, 0, { tone: color.ink })
        const first = at[i]
        const seen = first !== undefined ? arrive(t, first) : cut ? arrive(t, q._cut + 0.2 + (i % 4) * 0.12) : 0
        if (!seen) return node(ctx, i, { tone: color.faint, alpha: 0.7 })
        // 12 is already written down, so 8 + 4 = 12 folds; so do the leaves that cannot win.
        const dead = i === 8 || i === 14
        const under = i === 14
        if (dead && t > q.over)
          return node(ctx, i, {
            tone: under ? color.gray : color.warn,
            fill: under ? color.white : color.warnSoft,
            alpha: under ? 1 - on(q.fold) * 0.8 : 1,
          })
        const best = i === 11 && t > q.back + 1.3
        node(ctx, i, { fill: best || (i === 10 && t < q.back) ? color.skySoft : color.white, alpha: seen })
      })
      layer(ctx, { alpha: on(q.write) }, () =>
        chip(ctx, `지금까지 가장 작은 합 ${t > q.back + 1.3 ? 12 : 13}`, 960, 850, { size: 44, fill: color.sky }),
      )
      layer(ctx, { alpha: on(q.back) * (1 - on(q._cut)) }, () =>
        arrow(ctx, [172, 700], [172, 540], 1, { width: 10, stroke: color.warn }),
      )
      layer(ctx, { alpha: on(q.back) * (1 - on(q._cut)) }, () =>
        text(ctx, '되돌리기', 85, 630, { size: 30, weight: 800, align: 'center', fill: color.warn }),
      )
    })
    note(ctx, t, '가지치기', q.name, q._mistake, { x: 1360, y: 625, fill: color.warn, size: 40 })
    S('mistake', 'end', () => {
      const lost = t > q.miss && t < q.both
      code(
        ctx,
        [
          'used[j] = True        # 고르고',
          'go(i + 1, total + cost[i][j])',
          lost ? '' : 'used[j] = False       # 되돌리기',
        ],
        340,
        230,
        1240,
        { size: 52, hot: t > q.both ? [0, 2] : [] },
      )
      if (lost) chip(ctx, '빠뜨리면 그 일은 영영 쓴 것', 960, 640, { size: 46, fill: color.warn })
      layer(ctx, { alpha: on(q.both) }, () => chip(ctx, '두 줄은 늘 짝', 960, 640, { size: 50, fill: color.sky }))
    })
  },
  sounds: (q) => [
    { kind: 'pop', at: q.six },
    { kind: 'pop', at: q.many, up: 1 },
    { kind: 'low', at: q.many + 1.2 },
    { kind: 'tick', at: q.pick },
    { kind: 'tick', at: q.down, up: 1 },
    { kind: 'pop', at: q.write, up: 2 },
    { kind: 'slide', at: q.back },
    { kind: 'chime', at: q.back + 1.3, soft: true },
    { kind: 'thud', at: q.over },
    { kind: 'slide', at: q.fold },
    { kind: 'thud', at: q.miss },
    { kind: 'chime', at: q.both },
  ],
})
