// 교육 영상 "짧은 주소 서비스" 의 그림: 1 대 100 → 번호를 글자로 → 짐작 → 캐시가 받음 → 301 · 302 → 큐로 세기.
import script from './design-shortener.script.js'
import { MONO, arrive, arrow, box, chip, clamp, color, dot, layer, mix, note, text } from '../draw.js'
import { bar } from '../interview.js'
import { card, lecture, table } from '../lecture.js'

export { script }

const stream = (ctx, t, from, a, b, { every = 0.2, len = 0.7, tone = color.sky, r = 14, to = 1e9 } = {}) => {
  for (let s = from; s < Math.min(t, to); s += every) {
    const p = clamp((t - s) / len)
    if (p < 1) dot(ctx, mix(a[0], b[0], p), mix(a[1], b[1], p) + Math.sin(s * 40) * 16, r, tone)
  }
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '백도윤 · CTO',
  title: ['긴 주소를', '일곱 글자로'],
  cues: (w) => ({
    hundred: w('ratio', '백 배예요'),
    num: w('code', '번호를'),
    abc: w('code', '예순두'),
    tri: w('code', '일곱'),
    next: w('guess', '짐작할'),
    rand: w('guess', '무작위로'),
    again: w('guess', '겹치면'),
    hot: w('cache', '인기'),
    still: w('cache', '바뀌지'),
    r1: w('redir', '삼공일은'),
    no: w('redir', '클릭을'),
    r2: w('redir', '삼공이예요'),
    jam: w('count', '한 줄에'),
    queue: w('count', '큐에'),
    sum: w('count', '모아서'),
  }),
  rules: [
    ['읽기가', '읽기가 많으면', '캐시가 받기', '인기 주소 몇 %가 대부분'],
    ['세는', '세는 일은', '뒤로 미루기', '큐 → 1분씩 모아 더하기'],
  ],
  turn: 'cache',
  hard: 'guess',
  poster: (q) => q.hot + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'ratio', () => {
      layer(ctx, { alpha: arrive(t, 0.7) }, () =>
        card(ctx, { x: 120, y: 450, w: 1060, h: 130 }, 'shop.kr/item?id=88213&from=mail&…', '', {
          size: 44,
          tone: color.gray,
        }),
      )
      arrow(ctx, [650, 595], [650, 665], on(1.6), { width: 10 })
      layer(ctx, { alpha: arrive(t, 1.9) }, () =>
        chip(ctx, 'mc.kr/a8Kd2f7', 650, 735, { size: 66, font: MONO, fill: color.sky }),
      )
    })
    S('ratio', 'code', () => {
      const s = { x: 170, w: 1300, left: 300, h: 130 }
      bar(ctx, { ...s, y: 270, name: '만들기', p: 0.01, value: '하루 100만', tone: color.ink })
      bar(ctx, { ...s, y: 470, name: '누르기', p: arrive(t, q.hundred - 0.3, 0.9), value: t > q.hundred ? '1억' : '' })
    })
    S('code', 'cache', () => {
      const g = t > q._guess
      table(ctx, t, {
        x: 420,
        y: 190,
        cols: [480, 600],
        head: ['번호', '짧은 글자'],
        rows: [
          ['1,000,000', t > q.abc ? '4c92' : ''],
          ['1,000,001', t > q.abc ? '4c93' : ''],
          ['1,000,002', t > q.abc ? '4c94' : ''],
        ].map((r, i) => (t > q.rand ? [r[0], ['a8Kd2f7', 'Zp03xQm', 'k7Wb9Ta'][i]] : r)),
        at: q.num - 0.3,
        size: 56,
        rh: 110,
        tint: (i) => (g && t < q.rand && t > q.next && i ? { fill: color.warnSoft, stroke: color.warn } : {}),
      })
    })
    note(ctx, t, '62 × 62 × … 일곱 번 = 3조 개쯤', q.tri, q._guess, { y: 780, fill: color.sky, size: 50 })
    note(ctx, t, '다음 주소를 짐작할 수 있어요', q.next, q.rand, { y: 780, fill: color.warn, size: 50 })
    note(ctx, t, '무작위로 뽑고, 겹치면 다시', q.rand, q._cache, { y: 780, fill: color.sky, size: 50 })
    S('cache', 'redir', () => {
      card(ctx, { x: 120, y: 350, w: 300, h: 190 }, '누르기', '1억 번', { size: 54, tone: color.ink })
      card(ctx, { x: 760, y: 310, w: 420, h: 270 }, '캐시', '인기 주소', { size: 72, fill: color.skySoft })
      card(ctx, { x: 1500, y: 350, w: 300, h: 190 }, 'DB', '', { size: 60, tone: color.ink })
      stream(ctx, t, q._cache + 0.3, [440, 445], [750, 445], { every: 0.07 })
      stream(ctx, t, q._cache + 0.8, [1190, 445], [1490, 445], { every: 0.9, tone: color.gray })
      layer(ctx, { alpha: on(q.hot) }, () =>
        text(ctx, '대부분 여기서 끝', 970, 680, { size: 54, weight: 800, align: 'center', fill: color.sky }),
      )
      layer(ctx, { alpha: on(q.still) }, () =>
        text(ctx, '주소는 바뀌지 않으니 틀릴 걱정도 적어요', 970, 780, {
          size: 44,
          weight: 800,
          align: 'center',
          fill: color.gray,
        }),
      )
    })
    S('redir', 'count', () =>
      [
        ['301', '영원히 옮김', '브라우저가 외워요', q.r1, q.no, '빠르지만 못 세요', color.warn],
        ['302', '잠깐 옮김', '매번 서버로 와요', q.r2 - 0.6, q.r2, '셀 수 있어요', color.sky],
      ].forEach(([a, b, c, at, at2, d, tone], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          const y = 190 + i * 310
          card(ctx, { x: 180, y, w: 440, h: 240 }, a, b, { size: 96, tone })
          text(ctx, c, 700, y + 105, { size: 54, weight: 800 })
          layer(ctx, { alpha: on(at2) }, () => text(ctx, d, 700, y + 185, { size: 54, weight: 800, fill: tone }))
        }),
      ),
    )
    S('count', 'end', () => {
      const later = t > q.queue
      card(ctx, { x: 110, y: 340, w: 320, h: 200 }, '클릭', '', { size: 58, tone: color.ink })
      if (!later) {
        stream(ctx, t, q._count + 0.2, [440, 440], [1180, 440], { every: 0.1, tone: color.warn })
        const n = Math.floor(clamp((t - q._count - 0.6) / 1.8) * 18)
        for (let i = 0; i < n; i++) dot(ctx, 1180 - i * 34, 440, 14, color.warn)
      } else {
        box(
          ctx,
          { x: 640, y: 350, w: 520, h: 180, r: 26 },
          { fill: color.white, stroke: color.sky, width: 7, shadow: true },
        )
        chip(ctx, '큐', 900, 350, { size: 44, fill: color.sky })
        for (let i = 0; i < 9; i++) dot(ctx, 690 + i * 52, 455, 17, color.sky)
        stream(ctx, t, q.queue, [440, 440], [630, 440], { every: 0.1, len: 0.4 })
        layer(ctx, { alpha: on(q.sum) }, () => {
          arrow(ctx, [1175, 440], [1340, 440], 1, { width: 14 })
          text(ctx, '1분마다 한 번', 1265, 315, { size: 38, weight: 800, align: 'center', fill: color.sky })
        })
      }
      box(
        ctx,
        { x: 1370, y: 340, w: 440, h: 200, r: 26 },
        { fill: later ? color.white : color.warnSoft, stroke: later ? color.sky : color.warn, width: 7, shadow: true },
      )
      text(ctx, later ? 'clicks + 4213' : 'clicks + 1', 1590, 460, {
        size: 48,
        font: MONO,
        weight: 800,
        align: 'center',
      })
    })
    note(ctx, t, '인기 주소 한 줄에 줄을 서요', q.jam, q.queue, { y: 740, fill: color.warn, size: 50 })
    note(ctx, t, '답은 먼저, 더하기는 나중에', q.queue + 0.6, q._end - 0.3, { y: 740, fill: color.sky, size: 50 })
  },
  sounds: (q) => [
    { kind: 'pop', at: 1.9 },
    { kind: 'slide', at: q.hundred - 0.3 },
    { kind: 'tick', at: q.num },
    { kind: 'pop', at: q.abc, up: 1 },
    { kind: 'chime', at: q.tri },
    { kind: 'low', at: q.next },
    { kind: 'chime', at: q.rand, soft: true },
    { kind: 'slide', at: q._cache + 0.3 },
    { kind: 'chime', at: q.hot },
    { kind: 'low', at: q.no },
    { kind: 'chime', at: q.r2 },
    { kind: 'thud', at: q.jam },
    { kind: 'slide', at: q.queue },
    { kind: 'chime', at: q.sum },
  ],
})
