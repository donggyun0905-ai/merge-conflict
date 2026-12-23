// 교육 영상 "힙" 의 그림: 줄 세우기 → 나무 하나 (맨 위가 가장 작음) → 새 값이 올라감 → 세 칸짜리 힙으로 상위 3건.
import script from './algo-heap.script.js'
import { arrive, arrow, box, chip, color, dot, layer, mix, note, text } from '../draw.js'
import { code } from '../interview.js'
import { cells, lecture } from '../lecture.js'

export { script }

const SPOT = [
  [960, 230],
  [660, 420],
  [1260, 420],
  [500, 620],
  [820, 620],
  [1100, 620],
]
const node = (ctx, x, y, s, tone = color.sky, fill = color.white, r = 66) => {
  dot(ctx, x, y, r, fill, tone)
  text(ctx, String(s), x, y + 20, { size: 54, weight: 800, align: 'center' })
}
const edges = (ctx, n, spots = SPOT) => {
  for (let i = 1; i < n; i++) {
    const p = spots[(i - 1) >> 1]
    ctx.save()
    ctx.strokeStyle = color.skyMid
    ctx.lineWidth = 7
    ctx.beginPath()
    ctx.moveTo(...p)
    ctx.lineTo(...spots[i])
    ctx.stroke()
    ctx.restore()
  }
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['끝없이 오는 요청 중', '가장 느린 세 건'],
  cues: (w) => ({
    again: w('sort', '전부'),
    rule: w('heap', '부모가'),
    small: w('heap', '맨 위가'),
    put: w('push', '맨 아래에'),
    up: w('push', '자리를'),
    twenty: w('push', '스무'),
    three: w('top', '칸이'),
    third: w('top', '맨 위가'),
    swap: w('swap', '바꾸고'),
    drop: w('swap', '아니면'),
    mem: w('swap', '메모리는'),
    minus: w('neg', '부호를'),
  }),
  rules: [
    ['한 번', '한 번 줄 세우면 끝', '정렬', 'sorted(a)'],
    ['넣고', '넣고 빼며 늘 맨 앞', '힙', 'heappush · heappop'],
  ],
  turn: 'heap',
  hard: 'sort',
  poster: (q) => q.small + 0.6,
  body(ctx, t, q, { on, S }) {
    S('ask', 'sort', () => {
      ;['0.2초', '3.1초', '0.9초', '5.4초', '0.4초'].forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, 0.8 + i * 0.35) }, () =>
          chip(ctx, s, 230 + (i % 3) * 330, 500 + Math.floor(i / 3) * 140, {
            size: 48,
            fill: i === 1 || i === 3 ? color.warn : color.gray,
          }),
        ),
      )
    })
    S('sort', 'heap', () => {
      const k = Math.floor(Math.max(0, t - q.again) / 0.7)
      for (let i = 0; i < 24; i++) {
        const mixed = ((i * 7 + k * 5) % 24) + 1
        const settled = ((t - q.again) % 0.7) / 0.7 > 0.5
        const h = 40 + (t > q.again && settled ? i + 1 : mixed) * 17
        box(
          ctx,
          { x: 330 + i * 53, y: 720 - h, w: 42, h, r: 8 },
          { fill: settled && t > q.again ? color.skyMid : color.warn },
        )
      }
    })
    note(ctx, t, '새로 올 때마다 전부 다시', q.again, q._heap, { y: 810, fill: color.warn, size: 48 })
    S('heap', 'top', () => {
      const vals = [1, 4, 3, 9, 7]
      const pushing = t > q.put
      edges(ctx, pushing ? 6 : 5)
      vals.forEach((v, i) => {
        if (pushing && (i === 0 || i === 2)) return
        node(
          ctx,
          ...SPOT[i],
          v,
          i === 0 && t > q.small ? color.ink : color.sky,
          i === 0 && t > q.small ? color.skySoft : color.white,
        )
      })
      if (pushing) {
        // 2 climbs past 3 and stops under 1.
        const p = on(q.up, 0.7)
        node(ctx, ...SPOT[0], 1, color.ink, color.skySoft)
        node(ctx, mix(SPOT[2][0], SPOT[5][0], p), mix(SPOT[2][1], SPOT[5][1], p), 3)
        layer(ctx, { alpha: on(q.put) }, () =>
          node(ctx, mix(SPOT[5][0], SPOT[2][0], p), mix(SPOT[5][1], SPOT[2][1], p), 2, color.warn, color.warnSoft),
        )
      }
      layer(ctx, { alpha: on(q.rule) * (1 - on(q._push)) }, () => {
        text(ctx, '부모 < 자식', 1560, 340, { size: 52, weight: 800, align: 'center', fill: color.sky })
      })
    })
    note(ctx, t, '맨 위가 늘 가장 작아요', q.small, q._push, { y: 800, fill: color.ink, size: 48 })
    note(ctx, t, '100만 개라도 스무 번쯤', q.twenty - 0.4, q._top, { y: 800, fill: color.sky, size: 48 })
    S('top', 'neg', () => {
      const spots = [
        [1300, 290],
        [1130, 520],
        [1470, 520],
      ]
      const swapped = t > q.swap
      const drop = t > q.drop
      const p = on(q._swap + 0.3, 0.8)
      box(ctx, { x: 980, y: 170, w: 640, h: 470, r: 40 }, { stroke: color.sky, width: 6, dash: [22, 16] })
      chip(ctx, '세 칸짜리 힙', 1300, 170, { size: 38, fill: color.sky })
      edges(ctx, 3, spots)
      const vals = swapped ? [3.1, 5.4, 4.2] : [2.0, 5.4, 3.1]
      vals.forEach((v, i) =>
        layer(ctx, { alpha: arrive(t, q.three + i * 0.15) }, () =>
          node(ctx, ...spots[i], v.toFixed(1), i ? color.sky : color.ink, i ? color.white : color.skySoft, 76),
        ),
      )
      layer(ctx, { alpha: on(q.third) }, () => chip(ctx, '3등', 1500, 270, { size: 38 }))
      if (t > q._swap && !drop)
        layer(ctx, { alpha: p * (1 - on(q.swap + 0.5)) }, () => {
          node(ctx, mix(200, 620, p), 400, '4.2', color.warn, color.warnSoft, 76)
          text(ctx, '4.2 > 2.0', 480, 560, { size: 46, weight: 800, align: 'center', fill: color.warn })
        })
      if (drop) {
        const d = on(q.drop, 0.6)
        layer(ctx, { alpha: d }, () => {
          node(ctx, 520, mix(330, 430, d), '0.9', color.gray, color.white, 76)
          text(ctx, '3등보다 빠르니 버려요', 520, 600, { size: 44, weight: 800, align: 'center', fill: color.gray })
        })
      }
    })
    note(ctx, t, '메모리는 언제나 세 칸', q.mem, q._neg, { y: 800, fill: color.sky, size: 48 })
    S('neg', 'end', () => {
      code(ctx, ['heappush(heap, -x)     # 뒤집어 넣고', 'largest = -heappop(heap)   # 다시 뒤집기'], 300, 200, 1320, {
        size: 48,
        hot: t > q.minus ? [0, 1] : [],
      })
      layer(ctx, { alpha: on(q.minus) }, () => {
        cells(
          ctx,
          ['9', '4', '1'].map((s) => ({ s, stroke: color.sky })),
          { x: 340, y: 560, w: 150, h: 150, gap: 24, size: 70 },
        )
        arrow(ctx, [880, 635], [1030, 635], 1, { width: 10 })
        cells(
          ctx,
          ['-9', '-4', '-1'].map((s, i) => ({ s, stroke: color.sky, fill: i ? color.white : color.skySoft })),
          { x: 1070, y: 560, w: 150, h: 150, gap: 24, size: 70 },
        )
        text(ctx, '가장 작은 -9 가 먼저 나와요', 1330, 790, { size: 40, weight: 800, align: 'center', fill: color.sky })
      })
    })
  },
  sounds: (q) => [
    { kind: 'tick', at: 1.15 },
    { kind: 'tick', at: 1.85, up: 1 },
    { kind: 'low', at: q.again },
    { kind: 'low', at: q.again + 0.7 },
    { kind: 'pop', at: q.rule },
    { kind: 'chime', at: q.small },
    { kind: 'tick', at: q.put },
    { kind: 'slide', at: q.up },
    { kind: 'pop', at: q.three },
    { kind: 'pop', at: q.third, up: 1 },
    { kind: 'slide', at: q.swap },
    { kind: 'low', at: q.drop },
    { kind: 'chime', at: q.mem, soft: true },
    { kind: 'chime', at: q.minus },
  ],
})
