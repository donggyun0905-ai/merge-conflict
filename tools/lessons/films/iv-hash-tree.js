// 면접 13 "해시와 트리" 의 그림: 이름 → 계산 → 칸 → 겹치면 줄 세우기 → 나무 내려가기 → 3월 1일 ~ 7일 → 왜 DB 는 트리인가.
import script from './iv-hash-tree.script.js'
import { MONO, arrive, arrow, box, chip, color, dot, layer, note, popIn, text } from '../draw.js'
import { interview, ways } from '../interview.js'

export { script }

// Where each day of March lands when its slot is computed instead of ordered.
const MIXED = [11, 3, 27, 7, 19, 1, 30, 14, 5, 22, 9, 2, 25, 6, 17, 4]
const SORTED = [...MIXED].sort((a, b) => a - b)

export const { images, cues, draw, poster, sounds, music } = interview({
  script,
  name: '문재현 · 캐시 담당',
  question: ['해시가 더 빠른데, 왜', 'DB 인덱스는 보통 트리일까요?'],
  rail: [
    ['hash', '해시'],
    ['tree', '트리'],
    ['range', '범위로 찾기'],
    ['why', '언제 무엇을'],
  ],
  bones: [
    ['하나만', '하나만 콕: 해시', '캐시 · 사전'],
    ['범위와', '범위와 순서: 트리', 'DB 인덱스'],
  ],
  turn: 'range',
  cues: (w) => ({
    calc: w('hash', '계산해서'),
    slot: w('hash', '몇 번 칸'),
    same: w('clash', '같은 칸에'),
    grow: w('clash', '칸을 늘려서'),
    down: w('tree', '갈림길을'),
    twenty: w('tree', '스무'),
    mixed: w('range', '뒤섞여'),
    all: w('range', '다 뒤져야'),
    next: w('sorted', '옆으로'),
    base: w('why', '기본이'),
    cache: w('use', '캐시라면'),
  }),
  body(ctx, t, q, { on, S }) {
    S('hash', 'tree', () => {
      const grow = on(q.grow, 0.6)
      const n = grow > 0.5 ? 8 : 5
      const h = 560 / n
      const put = (y, name, at, slot) => {
        layer(ctx, { alpha: arrive(t, at) }, () => {
          chip(ctx, name, 330, y, { size: 50 })
          arrow(ctx, [450, y], [640, 480 + (y - 480) * 0.35], on(at + 0.3), { width: 7 })
        })
        arrow(ctx, [980, 480 + (y - 480) * 0.35], [1130, 220 + h * slot + h / 2], on(at + 0.8), { width: 7 })
      }
      for (let i = 0; i < n; i++) {
        box(
          ctx,
          { x: 1210, y: 220 + i * h, w: 560, h: h - 12, r: 12 },
          { fill: color.white, stroke: color.faint, width: 4 },
        )
        text(ctx, `${i}`, 1175, 220 + i * h + h / 2 + 12, {
          size: 32,
          font: MONO,
          weight: 600,
          align: 'right',
          fill: color.gray,
        })
      }
      layer(ctx, { alpha: on(q.calc) }, () => {
        box(ctx, { x: 650, y: 380, w: 320, h: 200, r: 26 }, { fill: color.ink })
        text(ctx, '계산', 810, 470, { size: 50, weight: 800, align: 'center', fill: color.white })
        text(ctx, 'hash()', 810, 535, { size: 40, font: MONO, weight: 700, align: 'center', fill: color.skyMid })
      })
      const s1 = 3
      const s2 = grow > 0.5 ? 6 : 3
      put(340, '하늘', q._hash + 0.2, s1)
      if (t > q._clash) put(620, '지윤', q._clash + 0.1, s2)
      const card = (slot, k, s, at, tone) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          const y = 220 + slot * h + (h - 12) / 2
          chip(ctx, s, 1330 + k * 170, y, { size: grow > 0.5 ? 30 : 40, fill: tone })
        })
      card(s1, 0, '하늘', q.slot, color.sky)
      card(s2, grow > 0.5 ? 0 : 1, '지윤', Math.max(q.same, q._clash + 1), grow > 0.5 ? color.sky : color.warn)
    })
    note(ctx, t, '대개 한 번에 찾아요', q.slot + 0.8, q._clash, { y: 850, fill: color.sky, size: 46 })
    note(ctx, t, '같은 칸이면 줄을 세워요', q.same, q.grow, { y: 850, fill: color.warn, size: 46 })
    note(ctx, t, '칸을 늘려 다시 나눠요', q.grow + 0.2, q._tree, { y: 850, fill: color.sky, size: 46 })
    S('tree', 'range', () => {
      const at = (l, i) => [960 + ((i + 0.5) / 2 ** l - 0.5) * 1500, 240 + l * 150]
      const path = [0, 1, 2, 5]
      for (let l = 0; l < 4; l++)
        for (let i = 0; i < 2 ** l; i++) {
          const hot = path[l] === i && t > q.down + l * 0.4
          layer(ctx, { alpha: arrive(t, q._tree + 0.2 + l * 0.2) }, () => {
            if (l) {
              const [px, py] = at(l - 1, i >> 1)
              arrow(ctx, [px, py + 44], [at(l, i)[0], at(l, i)[1] - 44], 1, {
                width: hot ? 9 : 4,
                stroke: hot ? color.sky : color.faint,
              })
            }
            dot(ctx, ...at(l, i), 34, hot ? color.sky : '#c3ccd4')
          })
        }
    })
    note(ctx, t, '100만 개면 스무 번쯤', q.twenty, q._range, { y: 830, fill: color.sky, size: 48 })
    S('range', 'why', () => {
      const row = (y, head, days, at, order) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          text(ctx, head, 130, y + 62, { size: 48, weight: 800 })
          days.forEach((d, i) => {
            const hit = d <= 7
            const seen = order ? hit && t > q.next + i * 0.14 : t > q.all
            box(
              ctx,
              { x: 290 + i * 94, y, w: 84, h: 100, r: 14 },
              {
                fill: hit ? color.sky : color.white,
                stroke: seen && !hit ? color.warn : hit ? color.sky : color.faint,
                width: 5,
              },
            )
            text(ctx, `${d}`, 332 + i * 94, y + 65, {
              size: 42,
              font: MONO,
              weight: 700,
              align: 'center',
              fill: hit ? color.white : color.gray,
            })
            if (seen) dot(ctx, 332 + i * 94, y + 130, 9, order ? color.sky : color.warn)
          })
        })
      text(ctx, '3월 1일부터 7일까지', 960, 240, { size: 56, weight: 800, align: 'center' })
      row(310, '해시', MIXED, q._range + 0.4, false)
      row(560, '트리', SORTED, q._sorted, true)
    })
    note(ctx, t, '16칸을 다 뒤져야 해요', q.all, q._sorted, { y: 800, fill: color.warn, size: 48 })
    note(ctx, t, '옆으로 읽다가 9일에서 멈춰요', q.next + 0.9, q._why, { y: 800, fill: color.sky, size: 48 })
    S('why', null, () => {
      const now = t > q._use ? 0 : 1
      ways(ctx, t, [
        {
          at: q._why + 0.1,
          head: '해시',
          lit: now === 0 ? 1 : 0,
          dim: now === 0 ? 0 : 1,
          plus: '키 하나로 꺼내는 캐시',
          plusAt: q.cache,
          minus: '범위 · 순서는 못 해요',
          minusAt: q._why + 0.5,
          draw: (c, x, y, w) =>
            text(c, 'GET user:117', x + w / 2, y + 130, { size: 54, font: MONO, weight: 700, align: 'center' }),
        },
        {
          at: q._why + 0.2,
          head: '트리',
          lit: now,
          dim: now ? 0 : 1,
          plus: 'BETWEEN · ORDER BY 가 되니까',
          plusAt: q.base,
          minus: '하나 찾기는 조금 더 걸려요',
          minusAt: q.base + 1,
          draw(c, x, y, w) {
            text(c, 'WHERE at BETWEEN …', x + w / 2, y + 100, { size: 48, font: MONO, weight: 700, align: 'center' })
            text(c, 'ORDER BY at', x + w / 2, y + 180, { size: 48, font: MONO, weight: 700, align: 'center' })
          },
        },
      ])
      popIn(ctx, t, q.base, 1390, 830, () =>
        layer(ctx, { alpha: 1 - on(q._use) }, () => chip(ctx, 'DB 인덱스의 기본', 1390, 830, { size: 42 })),
      )
    })
  },
  sounds: (q) => [
    { kind: 'slide', at: q.calc },
    { kind: 'pop', at: q.slot },
    { kind: 'low', at: q.same },
    { kind: 'chime', at: q.grow, soft: true },
    ...[0, 1, 2, 3].map((i) => ({ kind: 'tick', at: q.down + i * 0.4, up: i })),
    { kind: 'chime', at: q.twenty },
    { kind: 'low', at: q.all },
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => ({ kind: 'tick', at: q.next + i * 0.14, up: i })),
    { kind: 'chime', at: q.base },
    { kind: 'pop', at: q.cache },
  ],
})
