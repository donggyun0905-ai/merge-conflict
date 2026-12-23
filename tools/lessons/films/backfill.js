// 교육 영상 "백필과 멱등성" 의 그림: 두 배가 된 매출 → 덧붙이기 → 엘리베이터 버튼 → 날짜 칸 바꾸기 → 한 달 다시 채우기.
import script from './backfill.script.js'
import { arrive, box, chip, color, dot, layer, note, text } from '../draw.js'
import { code } from '../interview.js'
import { lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['다시 돌렸더니', '매출이 두 배'],
  cues: (w) => ({
    half: w('append', '반쯤'),
    dup: w('append', '또'),
    press: w('idem', '엘리베이터'),
    cell: w('over', '칸을'),
    swap: w('over', '통째로'),
    cut: w('tx', '중간에'),
    out: w('arg', '밖에서'),
    today: w('arg', '오늘을'),
    month: w('fill', '지난'),
    name: w('fill', '백필이에요'),
  }),
  rules: [
    ['칸으로', '다시 돌려도', '결과가 같게', '날짜 칸을 통째로 바꾸기'],
    ['날짜는', '날짜는', '밖에서 받기', 'daily.py --date 2026-03-04'],
  ],
  turn: 'idem',
  hard: 'append',
  poster: (q) => q.name + 0.6,
  body(ctx, t, q, { on, S }) {
    S('ask', 'append', () => {
      ;[
        ['그제', 0.42],
        ['어제', 0.44 + on(1.6, 0.8) * 0.44],
      ].forEach(([d, v], i) => {
        box(
          ctx,
          { x: 200 + i * 400, y: 800 - v * 440, w: 300, h: v * 440, r: 18 },
          { fill: i && t > 1.6 ? color.warn : color.sky },
        )
        text(ctx, d, 350 + i * 400, 865, { size: 46, weight: 700, align: 'center' })
      })
    })
    S('append', 'idem', () => {
      const block = (y, h, s, tone) => {
        box(
          ctx,
          { x: 610, y, w: 700, h, r: 20 },
          { fill: tone ? color.warnSoft : color.skySoft, stroke: tone ? color.warn : color.sky, width: 6 },
        )
        text(ctx, s, 960, y + h / 2 + 18, { size: 50, weight: 700, align: 'center' })
      }
      chip(ctx, '3월 4일', 960, 830, { size: 46 })
      layer(ctx, { alpha: arrive(t, q.half) }, () => block(620, 150, '첫 번째: 반쯤 들어감', 0))
      layer(ctx, { alpha: arrive(t, q.dup) }, () =>
        block(300 - (1 - arrive(t, q.dup)) * 80, 300, '두 번째: 같은 날이 또', 1),
      )
    })
    S('idem', 'over', () => {
      box(
        ctx,
        { x: 300, y: 210, w: 460, h: 560, r: 40 },
        { fill: color.white, stroke: color.ink, width: 8, shadow: true },
      )
      const n = t > q.press ? Math.min(3, 1 + Math.floor((t - q.press) / 0.35)) : 0
      dot(ctx, 530, 490, 120, n ? color.sky : color.faint)
      text(ctx, '5', 530, 535, { size: 130, weight: 800, align: 'center', fill: n ? color.white : color.ink })
      text(ctx, `${n}번 눌러도`, 1230, 440, { size: 80, weight: 800, align: 'center' })
      layer(ctx, { alpha: arrive(t, q.press + 0.9) }, () =>
        text(ctx, '5층에 한 번', 1230, 580, { size: 100, weight: 800, align: 'center', fill: color.sky }),
      )
    })
    S('over', 'fill', () => {
      const x = t > q._tx
      ;['3월 2일', '3월 3일', '3월 4일', '3월 5일'].forEach((d, i) => {
        const me = i === 2
        const p = me ? on(q.swap, 0.7) : 0
        layer(ctx, { alpha: arrive(t, q.cell + i * 0.1) }, () => {
          box(
            ctx,
            { x: 140 + i * 420, y: 200, w: 380, h: 260, r: 24 },
            { fill: color.white, stroke: me ? color.sky : color.faint, width: 6 },
          )
          text(ctx, d, 330 + i * 420, 265, { size: 44, weight: 700, align: 'center' })
          if (p < 1)
            box(
              ctx,
              { x: 180 + i * 420, y: 300 + (me ? p * 170 : 0), w: 300, h: 120, r: 14 },
              { fill: me ? color.warnSoft : color.skyMid },
            )
          if (p > 0)
            layer(ctx, { alpha: p }, () =>
              box(ctx, { x: 180 + i * 420, y: 300 - (1 - p) * 120, w: 300, h: 120, r: 14 }, { fill: color.sky }),
            )
        })
      })
      if (x && t < q._arg) {
        code(ctx, ['BEGIN;', "DELETE … WHERE dt = '2026-03-04';", 'INSERT … ;', 'COMMIT;'], 460, 510, 1000, {
          size: 40,
          hot: [0, 3],
        })
        layer(ctx, { alpha: arrive(t, q.cut) }, () =>
          chip(ctx, '끊기면 처음으로', 1650, 660, { size: 40, fill: color.sky }),
        )
      }
      if (t > q._arg) {
        layer(ctx, { alpha: arrive(t, q.out) }, () =>
          code(ctx, ['python3 daily.py --date 2026-03-04'], 360, 530, 1200, { size: 48, hot: [0] }),
        )
        layer(ctx, { alpha: arrive(t, q.today) }, () => {
          code(ctx, ['date = today()'], 360, 690, 720, { size: 48 })
          chip(ctx, '지난 날은 못 돌려요', 1340, 742, { size: 42, fill: color.warn })
        })
      }
    })
    S('fill', 'end', () =>
      Array.from({ length: 28 }, (_, i) => {
        const lit = t > q.month + i * 0.07
        box(
          ctx,
          { x: 330 + (i % 7) * 184, y: 200 + Math.floor(i / 7) * 145, w: 166, h: 128, r: 18 },
          { fill: lit ? color.sky : color.white, stroke: color.faint, width: 4 },
        )
        text(ctx, String(i + 1), 413 + (i % 7) * 184, 282 + Math.floor(i / 7) * 145, {
          size: 48,
          weight: 700,
          align: 'center',
          fill: lit ? color.white : color.gray,
        })
      }),
    )
    note(ctx, t, '백필 (backfill)', q.name, q._end, { y: 845, fill: color.ink, size: 50 })
  },
  sounds: (q) => [
    { kind: 'thud', at: 1.8 },
    { kind: 'low', at: q.half },
    { kind: 'thud', at: q.dup },
    { kind: 'tick', at: q.press },
    { kind: 'tick', at: q.press + 0.35 },
    { kind: 'tick', at: q.press + 0.7 },
    { kind: 'slide', at: q.swap },
    { kind: 'chime', at: q.swap + 0.6, soft: true },
    { kind: 'pop', at: q.out },
    { kind: 'low', at: q.today },
    { kind: 'slide', at: q.month },
    { kind: 'chime', at: q.name },
  ],
})
