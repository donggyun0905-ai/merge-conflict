// 면접 14 "왜 우리 회사인가요" 의 그림: 이름을 바꿔 보기 → 세 칸 (해 본 일 · 이 회사의 일 · 할 일) → 잇기 → 꼬리 질문 → 모르는 건 모른다고.
import script from './iv-why-us.script.js'
import { arrive, arrow, box, chip, color, layer, note, popIn, text } from '../draw.js'
import { interview } from '../interview.js'

export { script }

const CELLS = [
  ['did', '해 본 일', ['새벽 배치를 만들며', '늦은 데이터가 다음 일을', '모두 멈추는 걸 봤어요']],
  ['here', '이 회사의 일', ['공고에서 본 문장:', '"매장 데이터를', '10분 안에 모읍니다"']],
  ['add', '할 일', ['처음에는 늦게 오는', '매장을 찾는 알림부터', '맡고 싶어요']],
]

export const { images, cues, draw, poster, sounds, music } = interview({
  script,
  name: '나은비 · 인사 담당',
  question: ['왜 우리 회사이고,', '왜 이 직무인가요?'],
  weak: { text: '업계 1위라서요', word: '업계' },
  rail: [
    ['did', '해 본 일'],
    ['here', '이 회사의 일'],
    ['add', '할 일'],
    ['deep', '꼬리 질문'],
  ],
  bones: [
    ['해 본', '해 본 일', '본 것을 한 장면으로'],
    ['이 회사의', '이 회사의 일', '공고 · 기술 블로그에서'],
    ['할 일', '할 일', '처음에 맡을 작은 것'],
  ],
  turn: 'link',
  cues: (w) => ({
    swap: w('test', '다른 이름'),
    redo: w('test', '다시'),
    post: w('here', '공고와'),
    other: w('deep', '다른 회사'),
    solid: w('deep', '구체적'),
    fake: w('honest', '지어내지'),
    dont: w('honest', '거기까지'),
    but: w('honest', '대신'),
  }),
  body(ctx, t, q, { on, S }) {
    S('test', 'did', () => {
      const names = ['우리 회사', 'A 회사', 'B 회사']
      const k = t < q.swap ? 0 : t < q.swap + 0.7 ? 1 : 2
      box(
        ctx,
        { x: 260, y: 290, w: 1400, h: 270, r: 32 },
        { fill: color.white, stroke: t > q.redo ? color.warn : color.ink, width: 6, shadow: true },
      )
      chip(ctx, names[k], 520, 425, { size: 60, fill: k ? color.warn : color.sky })
      text(ctx, '가 업계를 이끌고 있어서', 700, 446, { size: 60, weight: 800 })
      layer(ctx, { alpha: on(q.redo) }, () =>
        text(ctx, '어디에 붙여도 말이 되면, 아무 데도 안 붙은 답', 960, 690, {
          size: 50,
          weight: 800,
          align: 'center',
          fill: color.warn,
        }),
      )
    })
    S('did', 'honest', () => {
      CELLS.forEach(([id, head, lines], i) => {
        const x = 120 + i * 580
        const lit = id === 'here' && t > q.solid
        layer(ctx, { alpha: arrive(t, q[`_${id}`]) }, () => {
          box(
            ctx,
            { x, y: 230, w: 520, h: 400, r: 30 },
            {
              fill: lit ? '#e9f5fd' : color.white,
              stroke: lit || t > q._link ? color.sky : color.faint,
              width: 7,
              shadow: true,
            },
          )
          text(ctx, head, x + 260, 315, { size: 52, weight: 800, align: 'center', fill: color.sky })
          lines.forEach((l, k) =>
            layer(ctx, { alpha: on(q[`_${id}`] + 0.8 + k * 0.5) }, () =>
              text(ctx, l, x + 260, 415 + k * 72, { size: 42, weight: 700, align: 'center' }),
            ),
          )
        })
        if (i < 2) arrow(ctx, [x + 526, 430], [x + 574, 430], on(q._link + 0.3 + i * 0.4), { width: 9 })
      })
      popIn(ctx, t, q.other, 960, 740, () => chip(ctx, '다른 회사에도 그 일이 있는데요?', 960, 740, { size: 50 }))
    })
    S('honest', null, () => {
      const line = (y, s, tone, at, cut) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          box(ctx, { x: 260, y, w: 1400, h: 150, r: 28 }, { fill: color.white, stroke: tone, width: 6, shadow: true })
          text(ctx, s, 960, y + 95, { size: 50, weight: 800, align: 'center', fill: cut ? color.gray : color.ink })
          if (cut) box(ctx, { x: 600, y: y + 76, w: 720 * on(at + 0.8), h: 8, r: 4 }, { fill: color.warn })
        })
      line(230, '네, 그 기술도 잘 알고 있습니다.', color.warn, q.fake, true)
      line(430, '거기까지는 못 찾아봤습니다.', color.sky, q.dont)
      line(610, '대신, 이렇게 이해했습니다.', color.sky, q.but)
    })
    note(ctx, t, '세 칸이 이어지면 "왜" 의 답이 돼요', q._link + 1.2, q._deep, { y: 760, fill: color.sky, size: 48 })
  },
  sounds: (q) => [
    { kind: 'tick', at: q.swap },
    { kind: 'tick', at: q.swap + 0.7 },
    { kind: 'low', at: q.redo },
    { kind: 'pop', at: q._did },
    { kind: 'pop', at: q._here, up: 1 },
    { kind: 'pop', at: q._add, up: 2 },
    { kind: 'chime', at: q._link + 0.5 },
    { kind: 'thud', at: q.other },
    { kind: 'chime', at: q.solid, soft: true },
    { kind: 'low', at: q.fake + 0.8 },
    { kind: 'pop', at: q.dont },
    { kind: 'pop', at: q.but, up: 2 },
  ],
})
