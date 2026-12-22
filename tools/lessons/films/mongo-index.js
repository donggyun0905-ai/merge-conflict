// 교육 영상 "MongoDB 인덱스" 의 그림: 1200개 읽고 20개 → COLLSCAN · IXSCAN → SORT → 같다 · 정렬 · 범위 → 앞에서 20개.
import script from './mongo-index.script.js'
import { arrive, arrow, box, chip, color, layer, MONO, text } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '문재현 · 캐시 담당',
  title: ['20개 보려고', '1200개를 읽어요'],
  cues: (w) => ({
    num: w('explain', '몇 개를'),
    give: w('explain', '줬는지'),
    ix: w('scan', '아이엑스'),
    heap: w('sort', '모아서'),
    e: w('esr', '같다'),
    s: w('esr', '정렬'),
    r: w('esr', '범위는'),
    order: w('hit', '이미'),
    twenty: w('hit', '앞에서'),
    old: w('drop', '지워요'),
  }),
  rules: [
    ['익스플레인으로', '느리면', 'explain 부터', '읽은 수와 준 수를 비교해요'],
    ['같다', '인덱스 순서는', '같다 → 정렬 → 범위', '{ userId: 1, sentAt: -1 }'],
  ],
  turn: 'explain',
  hard: 'sort',
  poster: (q) => q.twenty + 1,
  body(ctx, t, q, { on, S }) {
    const bars = (y, a, b, pa = 1, pb = 1) => {
      ;[
        ['읽은 문서', a, 1, pa],
        ['준 문서', b, 0, pb],
      ].forEach(([s, n, bad, p], i) => {
        text(ctx, s, 250, y + 75 + i * 170, { size: 50, weight: 700 })
        box(
          ctx,
          { x: 550, y: y + i * 170, w: Math.max(16, (n / 1200) * 900 * p), h: 120, r: 16 },
          { fill: bad && n > 100 ? color.warn : color.sky },
        )
        if (p > 0)
          text(ctx, String(Math.round(n * p)), 590 + (n / 1200) * 900 * p, y + 82 + i * 170, { size: 70, weight: 800 })
      })
    }
    S('ask', 'explain', () => {
      Array.from({ length: 60 }, (_, i) =>
        box(
          ctx,
          { x: 120 + (i % 15) * 70, y: 450 + Math.floor(i / 15) * 84, w: 58, h: 70, r: 10 },
          {
            fill: i < 60 * on(1, 2) ? color.warnSoft : color.white,
            stroke: i === 0 ? color.sky : color.faint,
            width: i === 0 ? 8 : 3,
          },
        ),
      )
    })
    S('explain', 'sort', () => {
      const s = t > q._scan
      code(ctx, [".explain('executionStats')"], 510, 170, 900, { size: 50, hot: [0] })
      if (!s) bars(380, 1200, 20, on(q.num, 0.8), on(q.give))
      else {
        card(ctx, { x: 180, y: 330, w: 740, h: 180 }, 'COLLSCAN', '처음부터 끝까지', { size: 64, tone: color.warn })
        Array.from({ length: 20 }, (_, i) =>
          box(
            ctx,
            { x: 180 + i * 37, y: 560, w: 31, h: 150, r: 6 },
            { fill: i < 20 * on(q._scan + 0.4, 1.6) ? color.warn : color.warnSoft },
          ),
        )
        layer(ctx, { alpha: arrive(t, q.ix) }, () => {
          card(ctx, { x: 1000, y: 330, w: 740, h: 180 }, 'IXSCAN', '인덱스로 바로', { size: 64 })
          Array.from({ length: 20 }, (_, i) =>
            box(
              ctx,
              { x: 1000 + i * 37, y: 560, w: 31, h: 150, r: 6 },
              { fill: i > 11 && i < 15 ? color.sky : color.skySoft },
            ),
          )
        })
      }
    })
    S('sort', 'esr', () => {
      ;['IXSCAN', 'FETCH', 'SORT', 'LIMIT'].forEach((s, i) => {
        const bad = i === 2 && t > q._sort + 0.6
        card(
          ctx,
          { x: 110 + i * 435, y: 220, w: 380, h: 170 },
          s,
          ['userId_1', '1200개', '메모리에서 정렬', '20개'][i],
          { size: 58, tone: bad ? color.warn : color.sky, fill: bad ? color.warnSoft : color.white },
        )
        if (i) arrow(ctx, [60 + i * 435, 305], [105 + i * 435, 305], 1, { width: 8 })
      })
      const p = on(q.heap + 0.3, 1.2)
      const hs = [90, 210, 60, 160, 240, 120, 190, 40, 140, 270]
      const sorted = [...hs].sort((a, b) => b - a)
      hs.forEach((h, i) =>
        layer(ctx, { alpha: arrive(t, q.heap - 0.6) }, () => {
          const to = sorted.indexOf(h)
          box(ctx, { x: 560 + (i + (to - i) * p) * 82, y: 800 - h, w: 66, h, r: 10 }, { fill: color.warn })
        }),
      )
    })
    S('esr', 'drop', () => {
      const h = t > q._hit
      if (!h)
        [
          ['같다', 'userId = 42', q.e],
          ['정렬', 'sentAt 최신순', q.s],
          ['범위', '크다 · 작다', q.r],
        ].forEach(([a, b, at], i) => {
          layer(ctx, { alpha: arrive(t, at) }, () =>
            card(ctx, { x: 130 + i * 580, y: 330, w: 500, h: 230 }, a, b, {
              size: 76,
              tone: i === 2 ? color.ink : color.sky,
            }),
          )
          if (i) arrow(ctx, [60 + i * 580, 445], [122 + i * 580, 445], on(at), { width: 10 })
        })
      else {
        code(ctx, ['{ userId: 1, sentAt: -1 }'], 510, 160, 900, { size: 52, hot: [0] })
        ;['41', '42', '42', '42', '42', '42', '43'].forEach((u, i) => {
          const mine = u === '42'
          const lit = mine && i < 4 && t > q.twenty + (i - 1) * 0.15
          layer(ctx, { alpha: mine ? 1 : 0.35 }, () => {
            box(
              ctx,
              { x: 530, y: 320 + i * 76, w: 860, h: 66, r: 12 },
              { fill: lit ? color.sky : color.white, stroke: mine ? color.sky : color.faint, width: 4 },
            )
            text(ctx, `사용자 ${u}`, 570, 366 + i * 76, { size: 38, weight: 700, fill: lit ? color.white : color.ink })
            layer(ctx, { alpha: mine ? arrive(t, q.order) : 1 }, () =>
              text(ctx, ['', '18:42', '18:40', '18:31', '17:55', '16:02', ''][i], 1180, 366 + i * 76, {
                size: 38,
                weight: 700,
                fill: lit ? color.white : color.ink,
              }),
            )
          })
        })
        layer(ctx, { alpha: arrive(t, q.twenty + 0.4) }, () =>
          chip(ctx, '20개만', 1550, 510, { size: 50, fill: color.sky }),
        )
      }
    })
    S('drop', 'end', () => {
      card(ctx, { x: 310, y: 230, w: 1300, h: 180 }, 'userId, sentAt', '앞부분만 써도 userId 로 찾아요', { size: 64 })
      box(ctx, { x: 733, y: 246, w: 192, h: 90, r: 16 }, { stroke: color.sky, width: 8 })
      layer(ctx, { alpha: 1 - on(q.old) * 0.75 }, () =>
        card(ctx, { x: 310, y: 520, w: 1300, h: 180 }, 'userId', '같은 일을 하는 옛 인덱스', {
          size: 64,
          tone: color.gray,
        }),
      )
      layer(ctx, { alpha: arrive(t, q.old) }, () =>
        chip(ctx, "dropIndex('userId_1')", 960, 780, { size: 48, font: MONO, fill: color.warn }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 1 },
    { kind: 'thud', at: q.num },
    { kind: 'tick', at: q.give },
    { kind: 'pop', at: q.ix },
    { kind: 'low', at: q.heap },
    { kind: 'pop', at: q.e },
    { kind: 'pop', at: q.s, up: 1 },
    { kind: 'pop', at: q.r, up: 2 },
    { kind: 'chime', at: q.twenty },
    { kind: 'thud', at: q.old },
  ],
})
