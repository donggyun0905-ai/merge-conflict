// 면접 7 "데이터 쏠림 풀기" 의 그림: 한 서버만 길게 → 서버를 늘려도 그대로 → 키 세어 보기 → 복사 · 맡기기 · 솔팅.
import script from './iv-skew.script.js'
import { MONO, arrive, arrow, box, chip, color, layer, mix, note, text } from '../draw.js'
import { bar, interview, ways } from '../interview.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = interview({
  script,
  name: '김하늘 · 데이터 엔지니어',
  question: ['데이터가 한쪽으로 쏠리면', '어떻게 푸나요?'],
  rail: [
    ['why', '왜 느린지'],
    ['look', '세어 보기'],
    ['cast', '복사'],
    ['aqe', '맡기기'],
    ['salt', '솔팅'],
  ],
  bones: [
    ['세어', '세어 보고', '빈 값이면 거르기'],
    ['복사하고', '복사하고', '셔플이 없어져요'],
    ['맡기고', '맡기고', 'AQE'],
    ['그래도', '그래도 안 되면 솔팅', '한 번 더 합치기'],
  ],
  turn: 'look',
  cues: (w) => ({
    heavy: w('why', '한 키가'),
    alone: w('why', '그 서버만'),
    add: w('more', '서버를'),
    no: w('more', '안 돼요'),
    empty: w('look', '빈 값이'),
    out: w('look', '걸러'),
    gone: w('cast', '셔플이'),
    cut: w('aqe', '큰 조각을'),
    num: w('salt', '번호를'),
    ten: w('salt', '열 개로'),
    twice: w('price', '한 번 더'),
    big: w('price', '반대쪽'),
  }),
  body(ctx, t, q, { on, S }) {
    S('why', 'look', () => {
      const extra = on(q.add, 0.6)
      const n = extra > 0 ? 8 : 4
      const w = mix(1500 / 4, 1500 / 8, extra)
      for (let i = 0; i < n; i++) {
        const x = 210 + i * w
        const hot = i === 1
        const load = hot ? mix(130, 440, on(q.heavy, 0.9)) : mix(130, i < 4 ? 90 : 0, extra)
        layer(ctx, { alpha: i < 4 ? arrive(t, q._why + 0.2 + i * 0.12) : extra }, () => {
          const h = i < 4 ? load : 70 * extra
          box(
            ctx,
            { x: x + 20, y: 680 - h, w: w - 40, h, r: 14 },
            { fill: hot && t > q.heavy ? color.warn : color.skyMid },
          )
          text(ctx, `서버 ${i + 1}`, x + w / 2, 740, { size: 36, weight: 700, align: 'center', fill: color.gray })
        })
      }
      layer(ctx, { alpha: on(q.heavy + 0.5) }, () =>
        text(ctx, '강남점', 210 + w * 1.5, 480, {
          size: mix(48, 40, extra),
          weight: 800,
          align: 'center',
          fill: color.white,
        }),
      )
    })
    note(ctx, t, '이 서버만 끝까지 남아요', q.alone, q._more, { y: 820, fill: color.warn, size: 48 })
    note(ctx, t, '키 하나는 여전히 한 곳으로', q.no, q._look, { y: 820, fill: color.warn, size: 48 })
    S('look', 'cast', () => {
      const out = on(q.out, 0.6)
      text(ctx, 'SELECT store, count(*) … GROUP BY store', 960, 230, {
        size: 40,
        font: MONO,
        weight: 600,
        align: 'center',
        fill: color.gray,
      })
      ;[
        ['(빈 값)', 0.85, '2,050만'],
        ['강남점', 0.17, '410만'],
        ['역삼점', 0.034, '82만'],
        ['판교점', 0.033, '79만'],
      ].forEach(([name, p, v], i) => {
        const a = on(q._look + 0.3 + i * 0.2, 0.7)
        layer(ctx, { alpha: a * (i ? 1 : 1 - out * 0.7) }, () =>
          bar(ctx, {
            x: 180,
            y: 290 + i * 115,
            w: 1450,
            h: 78,
            name,
            p: p * a,
            value: v,
            tone: i === 0 && t > q.empty ? color.warn : color.sky,
          }),
        )
      })
      layer(ctx, { alpha: out }, () => chip(ctx, '먼저 걸러 내요', 1000, 329, { size: 42 }))
    })
    S('cast', null, () => {
      const now = ['cast', 'aqe', 'salt'].findLastIndex((id) => t > q[`_${id}`])
      ways(ctx, t, [
        {
          at: q._cast,
          head: '작은 표 복사',
          lit: now === 0 ? 1 : 0,
          plus: '셔플이 없어져요',
          plusAt: q.gone,
          minus: '작은 표일 때만',
          minusAt: q.gone + 1.2,
          draw(c, x, y, w) {
            box(c, { x: x + w / 2 - 70, y: y + 20, w: 140, h: 56, r: 12 }, { fill: color.sky })
            text(c, '작은 표', x + w / 2, y + 60, { size: 32, weight: 800, align: 'center', fill: color.white })
            for (let i = 0; i < 3; i++) {
              const cx = x + w / 2 + (i - 1) * 155
              arrow(c, [x + w / 2, y + 82], [cx, y + 140], on(q._cast + 0.7 + i * 0.15), { width: 5 })
              box(
                c,
                { x: cx - 65, y: y + 148, w: 130, h: 62, r: 12 },
                { fill: color.white, stroke: color.gray, width: 4 },
              )
              text(c, `서버 ${i + 1}`, cx, y + 190, { size: 30, weight: 700, align: 'center' })
            }
          },
        },
        {
          at: q._aqe,
          head: '스파크에 맡기기',
          lit: now === 1 ? 1 : 0,
          plus: 'JOIN 의 큰 조각을 쪼개요',
          plusAt: q.cut,
          minus: '집계 쏠림은 못 풀어요',
          minusAt: q.cut + 1.4,
          draw(c, x, y, w) {
            const p = on(q.cut, 0.7)
            for (let k = 0; k < 4; k++)
              box(
                c,
                { x: x + w / 2 - 200 - 15 * p + k * (100 + 10 * p), y: y + 40, w: 100, h: 70, r: p > 0.2 ? 12 : 0 },
                { fill: color.warn },
              )
            text(c, 'spark.sql.adaptive', x + w / 2, y + 165, { size: 32, font: MONO, weight: 700, align: 'center' })
            text(c, '.skewJoin.enabled', x + w / 2, y + 207, { size: 32, font: MONO, weight: 700, align: 'center' })
          },
        },
        {
          at: q._salt,
          head: '솔팅',
          lit: now === 2 ? 1 : 0,
          plus: '키 하나를 열로 나눠요',
          plusAt: q.ten,
          minus: t > q.big ? '반대쪽 표가 열 배로' : '한 번 더 합쳐야 해요',
          minusAt: q.twice,
          draw(c, x, y, w) {
            const n = t > q.num ? 3 : 1
            for (let i = 0; i < n; i++)
              layer(c, { alpha: i ? on(q.num + i * 0.2) : 1 }, () => {
                box(c, { x: x + w / 2 - 150, y: y + 15 + i * 66, w: 300, h: 56, r: 12 }, { fill: color.ink })
                text(c, n > 1 ? `강남점_${i}` : '강남점', x + w / 2, y + 55 + i * 66, {
                  size: 36,
                  font: MONO,
                  weight: 700,
                  align: 'center',
                  fill: color.white,
                })
              })
            layer(c, { alpha: on(q.ten) }, () =>
              text(c, '…  강남점_9', x + w / 2, y + 245, {
                size: 34,
                font: MONO,
                weight: 700,
                align: 'center',
                fill: color.gray,
              }),
            )
          },
        },
      ])
    })
    note(ctx, t, '쉬운 것부터, 솔팅은 마지막에', q.big + 1.2, q._end - 0.25, { y: 830, size: 46 })
  },
  sounds: (q) => [
    { kind: 'slide', at: q.heavy },
    { kind: 'low', at: q.alone },
    { kind: 'pop', at: q.add },
    { kind: 'low', at: q.no },
    { kind: 'thud', at: q.empty },
    { kind: 'chime', at: q.out },
    { kind: 'pop', at: q._cast },
    { kind: 'chime', at: q.gone, soft: true },
    { kind: 'pop', at: q._aqe, up: 1 },
    { kind: 'slide', at: q.cut },
    { kind: 'pop', at: q._salt, up: 2 },
    { kind: 'tick', at: q.num },
    { kind: 'low', at: q.twice },
  ],
})
