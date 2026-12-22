// 면접 6 "느린 쿼리를 고치는 순서" 의 그림: 단계마다 걸린 시간 → 가장 긴 하나 → 예상과 실제 → 방법 셋 → 다시 재기.
import script from './iv-slow-query.script.js'
import { MONO, arrive, box, chip, color, layer, note, popIn, text } from '../draw.js'
import { bar, code, interview, ways } from '../interview.js'

export { script }

const STEPS = [
  ['Seq Scan orders', 0.86, '3.9초'],
  ['Hash Join', 0.05, '0.2초'],
  ['Sort', 0.025, '0.1초'],
]

export const { images, cues, draw, poster, sounds, music } = interview({
  script,
  name: '윤성호 · DBA',
  question: ['느린 쿼리를', '어떻게 고치나요?'],
  weak: { text: '인덱스를 겁니다', word: '인덱스를' },
  rail: [
    ['measure', '재기'],
    ['big', '찾기'],
    ['ways', '고르기'],
    ['after', '다시 재기'],
  ],
  bones: [
    ['재고', '재고', 'EXPLAIN ANALYZE'],
    ['찾고', '찾고', '가장 긴 단계 하나'],
    ['고르고', '고르고', '인덱스 · 쿼리 · 미리 계산'],
    ['다시', '다시 잰다', '4.2초 → 0.1초'],
  ],
  turn: 'ways',
  cues: (w) => ({
    bars: w('measure', '단계마다'),
    one: w('big', '하나를'),
    rest: w('big', '나머지는'),
    real: w('gap', '백만'),
    stat: w('gap', '통계가'),
    idx: w('ways', '수백만'),
    rows: w('less', '필요'),
    fix: w('less', '쿼리를'),
    old: w('pre', '대신'),
    now: w('after', '사 점'),
    done: w('after', '영 점'),
  }),
  body(ctx, t, q, { on, S }) {
    S('measure', 'gap', () => {
      code(ctx, ['EXPLAIN ANALYZE SELECT …'], 200, 190, 1520, { size: 46, hot: [0] })
      STEPS.forEach(([name, p, value], i) => {
        const a = on(q.bars + i * 0.25, 0.7)
        const hot = i === 0 && t > q.one
        layer(ctx, { alpha: a * (i && t > q.rest ? 0.45 : 1) }, () =>
          bar(ctx, {
            x: 100,
            y: 380 + i * 125,
            w: 1500,
            h: 84,
            left: 420,
            name,
            p: p * a,
            value,
            tone: hot ? color.warn : color.sky,
          }),
        )
      })
      layer(ctx, { alpha: on(q.one + 0.2) }, () => chip(ctx, '여기부터', 1000, 422, { size: 42 }))
    })
    note(ctx, t, '나머지는 고쳐도 티가 안 나요', q.rest, q._gap, { y: 810, fill: color.gray, size: 46 })
    S('gap', 'ways', () => {
      const side = (x, at, head, n, tone) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          box(ctx, { x, y: 230, w: 740, h: 300, r: 28 }, { fill: color.white, stroke: tone, width: 6, shadow: true })
          text(ctx, head, x + 370, 310, { size: 46, weight: 700, align: 'center', fill: color.gray })
          text(ctx, n, x + 370, 440, { size: 88, font: MONO, weight: 700, align: 'center', fill: tone })
        })
      side(180, q._gap + 0.4, '예상한 줄', '100', color.sky)
      side(1000, q.real, '실제 줄', '1,000,000', color.warn)
      layer(ctx, { alpha: arrive(t, q.stat) }, () => {
        text(ctx, '통계가 낡았어요. 다시 모으면 길을 바꿔요.', 960, 640, { size: 48, weight: 800, align: 'center' })
        code(ctx, ['ANALYZE orders;'], 660, 690, 600, { size: 44, hot: [0] })
      })
    })
    S('ways', 'after', () => {
      const cell = (c, x, y, w, h, fill) => box(c, { x, y, w, h, r: 6 }, { fill })
      ways(ctx, t, [
        {
          at: q.idx,
          head: '인덱스',
          plus: '몇 줄만 찾을 때',
          minus: '넣을 때마다 고쳐요',
          minusAt: q.idx + 2.2,
          draw(c, x, y, w) {
            for (let i = 0; i < 48; i++)
              cell(
                c,
                x + w / 2 - 232 + (i % 12) * 39,
                y + 30 + Math.floor(i / 12) * 48,
                32,
                38,
                i === 17 || i === 30 ? color.sky : '#d5dce2',
              )
          },
        },
        {
          at: q.rows,
          head: '쿼리 고치기',
          plus: '필요한 열만, 한 번에',
          plusAt: q.fix,
          minus: '코드를 손봐야 해요',
          minusAt: q.fix + 0.8,
          draw(c, x, y, w) {
            const f = { size: 42, font: MONO, weight: 700, align: 'center' }
            text(c, 'SELECT *', x + w / 2, y + 90, { ...f, fill: color.gray })
            layer(c, { alpha: on(q.fix) }, () => {
              box(c, { x: x + w / 2 - 120, y: y + 72, w: 240, h: 8, r: 4 }, { fill: color.warn })
              text(c, 'SELECT id, total', x + w / 2, y + 170, { ...f, fill: color.sky })
            })
          },
        },
        {
          at: q._pre,
          head: '미리 계산',
          plus: '매번 같은 큰 합계',
          minus: '조금 옛날 값이에요',
          minusAt: q.old,
          draw(c, x, y) {
            for (let i = 0; i < 12; i++)
              cell(c, x + 60 + (i % 3) * 44, y + 30 + Math.floor(i / 3) * 48, 36, 38, '#d5dce2')
            text(c, '→', x + 240, y + 135, { size: 60, weight: 800, fill: color.sky })
            box(c, { x: x + 320, y: y + 60, w: 170, h: 120, r: 16 }, { fill: color.sky })
            text(c, '합계', x + 405, y + 137, { size: 46, weight: 800, align: 'center', fill: color.white })
          },
        },
      ])
    })
    S('after', null, () => {
      bar(ctx, {
        x: 200,
        y: 280,
        w: 1400,
        h: 100,
        name: '고치기 전',
        p: 0.9 * on(q.now, 0.6),
        value: '4.2초',
        tone: color.gray,
      })
      if (t > q.done - 0.1) bar(ctx, { x: 200, y: 450, w: 1400, h: 100, name: '고친 뒤', p: 0.022, value: '0.1초' })
      popIn(ctx, t, q.done + 0.7, 960, 700, () =>
        chip(ctx, '같은 방법으로 잰 전과 뒤', 960, 700, { size: 50, fill: color.sky }),
      )
    })
  },
  sounds: (q) => [
    ...[0, 1, 2].map((i) => ({ kind: 'slide', at: q.bars + i * 0.25 })),
    { kind: 'thud', at: q.one },
    { kind: 'low', at: q.real },
    { kind: 'chime', at: q.stat, soft: true },
    { kind: 'pop', at: q.idx },
    { kind: 'pop', at: q.rows, up: 1 },
    { kind: 'pop', at: q._pre, up: 2 },
    { kind: 'slide', at: q.now },
    { kind: 'chime', at: q.done },
  ],
})
