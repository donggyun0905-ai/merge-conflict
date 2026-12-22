// 교육 영상 "Traceback 읽기" 의 그림: 맨 아래 줄부터 → 줄 번호 → 온 길 → 0 으로 넣은 평균과 건너뛴 평균.
import script from './python-traceback.script.js'
import { arrive, box, color, layer, MONO, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

const LINES = [
  'Traceback (most recent call last):',
  '  File "daily_stats.py", line 33, in <module>',
  '    result = summarize(load(SRC))',
  '  File "daily_stats.py", line 25, in summarize',
  "    total += int(row['delay_min'])",
  "ValueError: invalid literal for int(): ''",
]
/** The traceback; hot is the line to light (with the source line under it). */
const trace = (ctx, x, y, w, size, lh, hot, alpha) =>
  layer(ctx, { alpha }, () => {
    box(ctx, { x, y, w, h: LINES.length * lh + 50, r: 24 }, { fill: color.ink })
    LINES.forEach((s, i) => {
      const lit = hot === i || (hot === 1 && i === 2) || (hot === 3 && i === 4)
      const top = y + 25 + i * lh
      if (lit) box(ctx, { x: x + 14, y: top + 2, w: w - 28, h: lh - 4, r: 10 }, { fill: color.sky })
      text(ctx, s, x + 40, top + lh / 2 + size * 0.35, {
        size,
        font: MONO,
        weight: 700,
        fill: hot < 0 ? color.warnSoft : lit ? color.white : color.gray,
      })
    })
  })

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '박지훈 · 백엔드 개발자',
  title: ['빨간 글이 와르르,', '어디부터 읽을까요?'],
  cues: (w) => ({
    kind: w('last', '어떤'),
    empty: w('mean', '빈 글자를'),
    where: w('line', '이십오'),
    path: w('up', '거기까지'),
    gone: w('zero', '에러는'),
    off: w('zero', '평균이'),
    unk: w('skip', '모르는'),
    skip: w('skip', '건너뛰는'),
  }),
  rules: [
    ['아래에서', '읽는 순서는', '맨 아래 줄부터', '에러 종류 → 줄 번호 → 온 길'],
    ['에러를', '고칠 때는', '빈 값의 뜻부터', '모르는 값은 0 이 아니에요'],
  ],
  turn: 'last',
  poster: (q) => q.where + 1,
  body(ctx, t, q, { S }) {
    S('ask', 'last', () => trace(ctx, 110, 430, 1100, 32, 58, -1, arrive(t, 0.4)))
    S('last', 'zero', () => {
      const hot = t > q._up ? 1 : t > q._line ? 3 : 5
      trace(ctx, 160, 190, 1600, 46, 88, hot, 1)
      if (hot === 5 && t > q.empty) box(ctx, { x: 1268, y: 640, w: 74, h: 76, r: 12 }, { stroke: color.warn, width: 8 })
    })
    note(ctx, t, '빈 글자는 숫자가 아니에요', q.empty, q._line, { y: 830, fill: color.warn, size: 50 })
    note(ctx, t, '25번째 줄로 가요', q.where, q._up, { y: 830, fill: color.sky, size: 50 })
    note(ctx, t, '온 길: 필요할 때만', q.path, q._zero, { y: 830, fill: color.gray, size: 50 })
    S('zero', 'end', () => {
      const sk = t > q._skip
      ;['6', '', '9', '3'].forEach((v, i) => {
        const e = v === ''
        const out = e && t > q.skip
        layer(ctx, { alpha: out ? 0.3 : 1 }, () =>
          card(
            ctx,
            { x: 200 + i * 390, y: 200, w: 350, h: 190 },
            e ? (sk ? '모름' : t > q._zero + 0.8 ? '0' : '빈칸') : `${v}분`,
            '',
            { size: 74, tone: e ? color.warn : color.sky, fill: e ? color.warnSoft : color.white },
          ),
        )
      })
      layer(ctx, { alpha: arrive(t, q.off) * (t > q.skip ? 0.35 : 1) }, () => {
        text(ctx, '18 ÷ 4', 560, 560, { size: 64, align: 'center', weight: 700, fill: color.gray })
        text(ctx, '4.5분', 560, 710, { size: 130, align: 'center', weight: 800, fill: color.warn })
      })
      layer(ctx, { alpha: arrive(t, q.skip) }, () => {
        text(ctx, '18 ÷ 3', 1360, 560, { size: 64, align: 'center', weight: 700, fill: color.gray })
        text(ctx, '6분', 1360, 710, { size: 130, align: 'center', weight: 800, fill: color.sky })
      })
    })
  },
  sounds: (q) => [
    { kind: 'thud', at: 0.4 },
    { kind: 'pop', at: q.kind },
    { kind: 'low', at: q.empty },
    { kind: 'pop', at: q.where },
    { kind: 'tick', at: q.path },
    { kind: 'low', at: q.off },
    { kind: 'chime', at: q.skip },
  ],
})
