// 교육 영상 "Sorted Set 랭킹" 의 그림: 매번 다시 세우기 → 넣을 때 제자리 → 상위 열 명 → 내 순위 → 겹쳐서 주간 → 수명.
import script from './redis-zset.script.js'
import { arrive, arrow, box, chip, color, layer, MONO, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '문재현 · 캐시 담당',
  title: ['열 때마다', '십만 명 줄 세우기'],
  cues: (w) => ({
    put: w('keep', '넣을'),
    plus: w('add', '삼천이백'),
    go: w('add', '바로'),
    ten: w('top', '앞에서'),
    mine: w('rank', '내 순위도'),
    zero: w('rank', '영부터'),
    lay: w('union', '날짜별'),
    sum: w('union', '더해져요'),
    life: w('ttl', '수명을'),
    free: w('ttl', '메모리가'),
  }),
  rules: [
    ['볼 때', '랭킹은', '넣을 때 세우기', 'ZINCRBY · ZREVRANGE'],
    ['그리고', '지난 랭킹은', '수명 붙이기', 'EXPIRE walk:day:… 604800'],
  ],
  turn: 'keep',
  poster: (q) => q.go + 1.4,
  body(ctx, t, q, { on, S }) {
    S('ask', 'keep', () => {
      const k = Math.floor(t * 2.2) % 3
      ;[320, 180, 260, 120, 300, 90, 220, 150].forEach((_, i, a) =>
        box(
          ctx,
          { x: 130 + i * 128, y: 800 - a[(i + k * 3) % 8], w: 104, h: a[(i + k * 3) % 8], r: 12 },
          { fill: color.gray },
        ),
      )
    })
    S('keep', 'union', () => {
      const p = on(q.go, 0.8)
      const people = [
        ['김민지', 11200, 0],
        ['박서준', 9800, 1],
        ['나', 0, 0],
        ['이도윤', 8100, 2],
        ['최하은', 7400, 3],
      ]
      const code1 =
        t > q._rank
          ? 'ZREVRANK walk:day 나'
          : t > q._top
            ? 'ZREVRANGE walk:day 0 9'
            : t > q._add
              ? 'ZINCRBY walk:day 3200 나'
              : ''
      if (code1) chip(ctx, code1, 960, 170, { size: 46, font: MONO })
      people.forEach(([n, s, slot]) => {
        const me = n === '나'
        const score = me ? (t > q.plus ? 9900 : 6700) : s
        const pos = me ? 4 - 3 * p : slot === 0 ? 0 : slot + p * (slot > 0 ? 1 : 0)
        const y = 250 + pos * 116
        const lit = (t > q.ten && t < q._rank) || (me && t > q._add)
        layer(ctx, { alpha: arrive(t, q.put - 0.4 + (me ? 0.5 : slot * 0.12)) }, () => {
          box(
            ctx,
            { x: 460, y, w: 1000, h: 102, r: 18 },
            { fill: lit ? color.skySoft : color.white, stroke: lit ? color.sky : color.faint, width: 5 },
          )
          text(ctx, n, 580, y + 68, { size: 50, weight: 700 })
          text(ctx, score.toLocaleString(), 1410, y + 68, {
            size: 52,
            weight: 800,
            align: 'right',
            fill: me ? color.sky : color.ink,
          })
        })
      })
      if (t > q.go + 0.8)
        [0, 1, 2, 3, 4].forEach((i) =>
          text(ctx, String(i), 420, 320 + i * 116, { size: 46, weight: 700, align: 'right', fill: color.gray }),
        )
      layer(ctx, { alpha: t > q._add && t < q.go ? arrive(t, q.plus) : 0 }, () =>
        chip(ctx, '+3,200', 1600, 765, { size: 48, fill: color.sky }),
      )
      layer(ctx, { alpha: arrive(t, q.zero) }, () =>
        chip(ctx, '1  →  화면에는 2위', 1690, 418, { size: 36, fill: color.warn }),
      )
    })
    S('union', 'ttl', () => {
      const p = on(q.sum - 0.5, 0.8)
      ;['월', '화', '수', '목', '금'].forEach((d, i) =>
        layer(ctx, { alpha: arrive(t, q.lay + i * 0.15) * (1 - p * 0.75) }, () =>
          card(
            ctx,
            { x: 110 + i * 345 + p * (690 - i * 345) * 0.2, y: 200, w: 310, h: 180 },
            d,
            ['3,200', '8,100', '5,400', '9,900', '6,300'][i],
            { size: 60 },
          ),
        ),
      )
      layer(ctx, { alpha: p }, () => {
        arrow(ctx, [960, 400], [960, 500], 1, { width: 12 })
        card(ctx, { x: 560, y: 520, w: 800, h: 240 }, '32,900', '이번 주의 나', { size: 110 })
      })
      layer(ctx, { alpha: arrive(t, q.sum) }, () => chip(ctx, 'ZUNIONSTORE', 960, 830, { size: 44, font: MONO }))
    })
    S('ttl', 'end', () => {
      ;['3월 1일', '3월 2일', '3월 3일', '오늘'].forEach((d, i) => {
        const gone = i < 3 ? on(q.free + i * 0.25) : 0
        layer(ctx, { alpha: 1 - gone * 0.88 }, () =>
          card(
            ctx,
            { x: 130 + i * 430, y: 290, w: 380, h: 210 },
            d,
            t > q.life ? (i === 3 ? '7일 남음' : `${i}일 남음`) : '랭킹',
            { size: 60, tone: i === 3 ? color.sky : color.gray },
          ),
        )
      })
      layer(ctx, { alpha: arrive(t, q.life) }, () =>
        chip(ctx, 'EXPIRE  7일', 960, 640, { size: 54, font: MONO, fill: color.sky }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 0.8 },
    { kind: 'pop', at: q.put },
    { kind: 'tick', at: q.plus },
    { kind: 'slide', at: q.go },
    { kind: 'chime', at: q.ten },
    { kind: 'tick', at: q.zero },
    { kind: 'slide', at: q.lay },
    { kind: 'chime', at: q.sum },
    { kind: 'pop', at: q.life },
    { kind: 'low', at: q.free },
  ],
})
