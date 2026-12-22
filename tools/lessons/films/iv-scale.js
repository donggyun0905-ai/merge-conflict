// 면접 4 "데이터가 10배가 되면" 의 그림: 네 칸짜리 길과 바쁜 정도 → 10배 → 저장이 가장 크게 넘침 → 묶어 넣기 → 처리로 옮겨 감 → 서버 늘리기.
import script from './iv-scale.script.js'
import { MONO, arrive, arrow, box, chip, color, layer, mix, note, popIn, text } from '../draw.js'
import { interview } from '../interview.js'

export { script }

const STAGES = ['받기', '처리', '저장', '보여 주기']
const NOW = [5, 18, 45, 4]

export const { images, cues, draw, poster, sounds, music } = interview({
  script,
  name: '백도윤 · CTO',
  question: ['데이터가 열 배로 늘면,', '어디가 먼저 막힐까요?'],
  weak: { text: '서버를 늘리겠습니다', word: '서버를' },
  rail: [
    ['road', '길 그리기'],
    ['now', '재기'],
    ['ten', '막힐 곳'],
    ['batch', '풀기'],
    ['test', '확인'],
  ],
  bones: [
    ['길을', '길을 그리고', '받기부터 보여 주기까지'],
    ['재고', '재고', '칸마다 얼마나 바쁜지'],
    ['가장', '먼저 막힐 곳부터', '줄이고, 그다음 늘리기'],
  ],
  turn: 'batch',
  cues: (w) => ({
    s0: w('road', '받고'),
    s1: w('road', '처리하고'),
    s2: w('road', '저장하고'),
    s3: w('road', '보여'),
    x10: w('ten', '열 배를'),
    here: w('ten', '여기서는'),
    row: w('why', '한 줄씩'),
    pack: w('batch', '천 줄씩'),
    move: w('next', '이번에는'),
    more: w('split', '서버를'),
  }),
  body(ctx, t, q, { on, S }) {
    S('road', null, () => {
      const grow = on(q.x10, 1)
      const packed = on(q.pack + 0.4, 0.8)
      const spread = on(q.more, 0.8)
      STAGES.forEach((s, i) => {
        const x = 130 + i * 430
        layer(ctx, { alpha: arrive(t, q[`s${i}`]) }, () => {
          let v = mix(NOW[i], NOW[i] * 10, grow)
          if (i === 2) v = mix(v, 40, packed)
          if (i === 1) v = mix(v, 60, spread)
          const over = v > 100
          const worst = (i === 2 && t > q.here && packed < 0.5) || (i === 1 && t > q.move && spread < 0.5)
          if (i === 1 && spread > 0)
            for (let k = 2; k > 0; k--)
              box(
                ctx,
                { x: x + k * 18 * spread, y: 200 - k * 16 * spread, w: 370, h: 420, r: 26 },
                { fill: color.white, stroke: color.sky, width: 4 },
              )
          box(
            ctx,
            { x, y: 200, w: 370, h: 420, r: 26 },
            { fill: color.white, stroke: worst ? color.warn : color.faint, width: worst ? 9 : 5, shadow: true },
          )
          text(ctx, s, x + 185, 270, { size: 48, weight: 800, align: 'center' })
          if (i < 3) arrow(ctx, [x + 376, 410], [x + 424, 410], 1, { width: 7 })
          layer(ctx, { alpha: on(q._now + 0.3 + i * 0.25) }, () => {
            // The gauge: its dashed line is 100%.
            box(ctx, { x: x + 40, y: 460, w: 290, h: 44, r: 10 }, { fill: '#e6eaee' })
            box(
              ctx,
              { x: x + 40, y: 460, w: Math.max(12, 290 * Math.min(1, v / 100)), h: 44, r: 10 },
              { fill: over ? color.warn : color.sky },
            )
            text(ctx, `${Math.round(v)}%`, x + 185, 410, {
              size: 76,
              font: MONO,
              weight: 700,
              align: 'center',
              fill: over ? color.warn : color.ink,
            })
            text(ctx, over ? '못 버텨요' : '바쁜 정도', x + 185, 565, {
              size: 34,
              weight: 700,
              align: 'center',
              fill: over ? color.warn : color.gray,
            })
          })
        })
      })
      // How rows travel to the store: one by one, or a thousand together.
      const trip = on(q.row - 0.2) * (1 - on(q._next))
      layer(ctx, { alpha: trip }, () => {
        const x0 = 560
        const x1 = 1300
        text(ctx, '처리', x0 - 90, 765, { size: 40, weight: 800, align: 'center' })
        text(ctx, '저장', x1 + 90, 765, { size: 40, weight: 800, align: 'center' })
        box(ctx, { x: x0, y: 746, w: x1 - x0, h: 6, r: 3 }, { fill: color.faint })
        const p = ((t - q.row) * (packed > 0.5 ? 0.5 : 1.6)) % 1
        const x = mix(x0, x1 - 60, Math.max(0, p))
        if (packed > 0.5) {
          box(ctx, { x: x - 80, y: 700, w: 200, h: 98, r: 14 }, { fill: color.sky })
          text(ctx, '1,000줄', x + 20, 763, { size: 44, weight: 800, align: 'center', fill: color.white })
        } else {
          box(ctx, { x, y: 726, w: 80, h: 46, r: 10 }, { fill: color.warn })
          text(ctx, '1줄', x + 40, 760, { size: 32, weight: 800, align: 'center', fill: color.white })
        }
      })
      popIn(ctx, t, q.x10, 960, 730, () =>
        layer(ctx, { alpha: 1 - on(q._why) }, () => chip(ctx, '× 10', 960, 730, { size: 76, font: MONO })),
      )
    })
    note(ctx, t, '병목은 없어지지 않고 옮겨 가요', q.move, q._split, { y: 740, fill: color.warn, size: 50 })
    note(ctx, t, '나눌 수 있는 일은 서버를 늘려요', q.more, q._test, { y: 740, fill: color.sky, size: 50 })
    note(ctx, t, '10배를 흉내 낸 데이터로 부하 테스트', q._test + 0.4, q._end - 0.25, { y: 740, size: 50 })
  },
  sounds: (q) => [
    ...[0, 1, 2, 3].map((i) => ({ kind: 'pop', at: q[`s${i}`], up: i })),
    { kind: 'slide', at: q.x10 },
    { kind: 'thud', at: q.here },
    { kind: 'chime', at: q.pack + 0.6 },
    { kind: 'low', at: q.move },
    { kind: 'chime', at: q.more + 0.4 },
  ],
})
