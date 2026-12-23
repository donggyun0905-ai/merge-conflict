// 면접 10 "프로세스와 스레드" 의 그림: 집 두 채 (프로세스) 와 그 안의 사람들 (스레드) → 같은 값을 동시에 → 옆집은 멀쩡 → 언제 무엇을.
import script from './iv-process.script.js'
import { MONO, arrive, arrow, box, chip, color, dot, layer, note, popIn, text } from '../draw.js'
import { interview, ways } from '../interview.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = interview({
  script,
  name: '박지훈 · 백엔드 개발자',
  question: ['프로세스와 스레드의', '차이는요?'],
  rail: [
    ['house', '무엇이 다른가'],
    ['good', '좋은 점과 나쁜 점'],
    ['wait', '언제 쓰나'],
    ['real', '실제 예'],
  ],
  bones: [
    ['같이', '스레드: 같이 쓰기', '빠르고 위험해요'],
    ['따로', '프로세스: 따로 쓰기', '무겁고 안전해요'],
  ],
  turn: 'wait',
  cues: (w) => ({
    mem: w('house', '메모리가'),
    share: w('people', '냉장고도'),
    light: w('good', '가볍고'),
    clash: w('bad', '동시에'),
    fall: w('bad', '집 전체가'),
    alive: w('iso', '옆집은'),
    send: w('iso', '따로 보내야'),
    net: w('wait', '네트워크를'),
    thread: w('wait', '스레드예요'),
    proc: w('calc', '프로세스예요'),
    one: w('calc', '한 번에'),
    tab: w('real', '여러'),
    stop: w('real', '하나가'),
  }),
  body(ctx, t, q, { on, S }) {
    S('house', 'wait', () => {
      const fallen = on(q.fall) * (1 - on(q._iso - 0.2, 0.3)) + on(q._iso + 0.2)
      ;[0, 1].forEach((k) =>
        layer(ctx, { alpha: arrive(t, q._house + 0.2 + k * 0.35) }, () => {
          const x = 200 + k * 860
          const dead = k === 0 ? fallen : 0
          box(
            ctx,
            { x, y: 220, w: 660, h: 480, r: 30 },
            {
              fill: dead > 0.5 ? '#e6eaee' : color.white,
              stroke: dead > 0.5 ? color.warn : color.ink,
              width: 7,
              shadow: true,
              dash: dead > 0.5 ? [18, 14] : undefined,
            },
          )
          chip(ctx, `프로세스 ${k + 1}`, x + 330, 220, { size: 42, fill: dead > 0.5 ? color.warn : color.ink })
          // The memory of this house.
          layer(ctx, { alpha: on(q.mem) }, () => {
            box(
              ctx,
              { x: x + 170, y: 300, w: 320, h: 120, r: 18 },
              { fill: color.skySoft, stroke: color.sky, width: 5 },
            )
            const bad = k === 0 && t > q.clash
            text(ctx, bad ? 'count = ?' : 'count = 5', x + 330, 375, {
              size: 44,
              font: MONO,
              weight: 700,
              align: 'center',
              fill: bad ? color.warn : color.ink,
            })
          })
          for (let i = 0; i < (k ? 1 : 2); i++) {
            const tx = k ? x + 330 : x + 190 + i * 280
            layer(ctx, { alpha: arrive(t, q._people + 0.2 + i * 0.3) }, () => {
              dot(ctx, tx, 580, 40, dead > 0.5 ? color.gray : color.sky)
              text(ctx, `스레드 ${i + 1}`, tx, 670, { size: 36, weight: 700, align: 'center' })
              arrow(ctx, [tx, 532], [x + 330 + (k ? 0 : (i - 0.5) * 120), 430], on(q.share + i * 0.2), {
                width: 6,
                stroke: k === 0 && t > q.clash ? color.warn : color.sky,
              })
            })
          }
        }),
      )
      layer(ctx, { alpha: on(q.send) }, () => {
        arrow(ctx, [866, 460], [1054, 460], 1, { width: 8, dash: [18, 14] })
        chip(ctx, '보내기', 960, 400, { size: 36, fill: color.sky })
      })
    })
    note(ctx, t, '가볍고, 나누기 쉬워요', q.light, q._bad, { y: 800, fill: color.sky, size: 48 })
    note(ctx, t, '동시에 고치면 꼬여요', q.clash, q.fall, { y: 800, fill: color.warn, size: 48 })
    note(ctx, t, '하나가 무너지면 집 전체가', q.fall + 0.2, q._iso, { y: 800, fill: color.warn, size: 48 })
    note(ctx, t, '옆집은 멀쩡해요', q.alive, q._wait, { y: 800, fill: color.sky, size: 48 })
    S('wait', 'real', () => {
      const now = t > q._calc ? 1 : 0
      ways(ctx, t, [
        {
          at: q._wait + 0.2,
          head: '기다리는 일이 많으면',
          lit: now ? 0 : 1,
          plus: '스레드',
          plusAt: q.thread,
          draw(c, x, y, w) {
            for (let i = 0; i < 3; i++) {
              const run = 90
              box(c, { x: x + 60, y: y + 25 + i * 75, w: w - 120, h: 50, r: 10 }, { fill: '#e6eaee' })
              layer(c, { alpha: on(q.net) }, () =>
                box(c, { x: x + 60 + i * 110, y: y + 25 + i * 75, w: run, h: 50, r: 10 }, { fill: color.sky }),
              )
              text(c, '기다림', x + w - 90, y + 62 + i * 75, {
                size: 32,
                weight: 700,
                align: 'right',
                fill: color.gray,
              })
            }
          },
        },
        {
          at: q._calc,
          head: '계산이 많으면',
          lit: now,
          plus: '프로세스',
          plusAt: q.proc,
          minus: '보통 파이썬은 한 번에 한 스레드만',
          minusAt: q.one,
          draw(c, x, y, w) {
            for (let i = 0; i < 3; i++)
              box(
                c,
                { x: x + 60, y: y + 25 + i * 75, w: (w - 120) * on(q._calc + 0.5, 1.2), h: 50, r: 10 },
                { fill: color.ink },
              )
          },
        },
      ])
    })
    S('real', null, () => {
      ;['메일', '영상', '지도', '문서'].forEach((s, i) =>
        popIn(ctx, t, q.tab + i * 0.18, 345 + i * 410, 440, () => {
          const dead = i === 1 ? on(q.stop + 0.2) : 0
          const x = 170 + i * 410
          box(
            ctx,
            { x, y: 290, w: 350, h: 300, r: 26 },
            {
              fill: dead > 0.5 ? '#e6eaee' : color.white,
              stroke: dead > 0.5 ? color.warn : color.sky,
              width: 6,
              shadow: true,
            },
          )
          text(ctx, s, x + 175, 425, {
            size: 60,
            weight: 800,
            align: 'center',
            fill: dead > 0.5 ? color.gray : color.ink,
          })
          text(ctx, dead > 0.5 ? '멈춤' : '프로세스', x + 175, 510, {
            size: 38,
            weight: 700,
            align: 'center',
            fill: dead > 0.5 ? color.warn : color.sky,
          })
        }),
      )
    })
    note(ctx, t, '나머지 탭은 살아 있어요', q.stop + 0.8, q._end - 0.25, { y: 730, fill: color.sky, size: 48 })
  },
  sounds: (q) => [
    { kind: 'pop', at: q._house + 0.2 },
    { kind: 'pop', at: q._house + 0.55, up: 2 },
    { kind: 'chime', at: q.mem, soft: true },
    { kind: 'slide', at: q.share },
    { kind: 'low', at: q.clash },
    { kind: 'thud', at: q.fall },
    { kind: 'chime', at: q.alive },
    { kind: 'slide', at: q.send },
    { kind: 'pop', at: q.thread },
    { kind: 'pop', at: q.proc, up: 2 },
    { kind: 'thud', at: q.stop + 0.2 },
  ],
})
