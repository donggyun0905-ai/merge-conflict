// 교육 영상 "1:1" 의 그림: 퇴근 시각과 밤 호출 → 한 주와 두 주 → 여는 말 → 듣기 → 순번 바꾸기 → 이름표 붙이지 않기.
import script from './lead-one-on-one.script.js'
import { arrive, box, chip, color, layer, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '한결 · 팀장',
  title: ['잘하던 팀원이', '그만두겠대요'],
  cues: (w) => ({
    late: w('sign', '연달아'),
    call: w('sign', '몰리는'),
    one: w('week', '한 주만'),
    two: w('week', '두 주가'),
    no: w('open', '들이밀지는'),
    how: w('open', '요즘'),
    first: w('hear', '해결책을'),
    swap: w('do', '밤 호출'),
    less: w('do', '일을 하나'),
    calm: w('label', '불안만'),
  }),
  rules: [
    ['숫자로', '알아챌 때는', '두 주 넘게 이어지나', '늦은 퇴근 · 몰리는 밤 호출'],
    ['말로', '만났을 때는', '열린 질문, 그리고 듣기', '끝나면 하나는 바로 바꿔요'],
  ],
  turn: 'open',
  poster: (q) => q.how + 1,
  body(ctx, t, q, { on, S }) {
    const nights = [0.2, 0.25, 0.85, 0.2, 0.22, 0.78, 0.82, 0.9, 0.86, 0.94]
    S('ask', 'sign', () =>
      layer(ctx, { alpha: arrive(t, 0.5) }, () =>
        card(ctx, { x: 120, y: 480, w: 1000, h: 220 }, '"다음 달까지만 할게요"', '', { size: 66, tone: color.warn }),
      ),
    )
    S('sign', 'open', () => {
      const w = t > q._week
      text(ctx, '늦은 퇴근 (주마다)', 200, 215, { size: 46, weight: 700, fill: color.gray })
      nights.forEach((v, i) => {
        const run = i >= 5
        const lit = w ? (t > q.two ? run : t > q.one && i === 2) : v > 0.5
        const h = v * 440 * on(q.late - 0.6 + i * 0.08)
        box(
          ctx,
          { x: 200 + i * 104, y: 730 - h, w: 84, h, r: 12 },
          { fill: lit ? color.warn : v > 0.5 && w ? color.skyMid : color.sky },
        )
      })
      box(ctx, { x: 190, y: 736, w: 1050, h: 8, r: 4 }, { fill: color.ink })
      if (!w)
        layer(ctx, { alpha: arrive(t, q.call) }, () => {
          text(ctx, '밤 호출', 1360, 215, { size: 46, weight: 700, fill: color.gray })
          ;[
            ['지훈', 11],
            ['유나', 2],
            ['태식', 1],
          ].forEach(([n, v], i) => {
            text(ctx, n, 1360, 330 + i * 130, { size: 46, weight: 700 })
            box(ctx, { x: 1480, y: 286 + i * 130, w: v * 26, h: 62, r: 10 }, { fill: i ? color.sky : color.warn })
          })
        })
    })
    note(ctx, t, '한 주: 지켜보기', q.one, q.two, { x: 1520, y: 400, fill: color.ink, size: 48 })
    note(ctx, t, '두 주 넘게: 말 걸기', q.two, q._open, { x: 1520, y: 400, fill: color.warn, size: 48 })
    S('open', 'do', () => {
      const h = t > q._hear
      layer(ctx, { alpha: arrive(t, q.no) * (t > q.how ? 0.3 : 1) }, () =>
        card(ctx, { x: 160, y: 200, w: 900, h: 170 }, '"야근이 31시간이네요"', '', { size: 56, tone: color.gray }),
      )
      layer(ctx, { alpha: arrive(t, q.how) }, () =>
        card(ctx, { x: 160, y: 430, w: 900, h: 170 }, '"요즘 어때요?"', '', { size: 66 }),
      )
      if (h) {
        layer(ctx, { alpha: arrive(t, q._hear + 0.3) }, () =>
          card(ctx, { x: 860, y: 660, w: 900, h: 170 }, '"사실은 요즘…"', '', { size: 66, tone: color.ink }),
        )
        layer(ctx, { alpha: arrive(t, q.first) }, () =>
          chip(ctx, '해결책은 나중에', 1480, 510, { size: 48, fill: color.warn }),
        )
      }
    })
    S('do', 'label', () => {
      const p = on(q.swap + 0.3, 0.8)
      ;[
        ['지훈', 11, 4],
        ['유나', 2, 5],
        ['태식', 1, 5],
      ].forEach(([n, a, b], i) => {
        text(ctx, n, 330, 300 + i * 160, { size: 54, weight: 800 })
        box(
          ctx,
          { x: 520, y: 245 + i * 160, w: (a + (b - a) * p) * 80, h: 90, r: 14 },
          { fill: i || p > 0.9 ? color.sky : color.warn },
        )
      })
      text(ctx, '밤 호출 순번', 330, 200, { size: 44, weight: 700, fill: color.gray })
      layer(ctx, { alpha: arrive(t, q.less) }, () =>
        chip(ctx, '맡은 일 하나 넘기기', 960, 780, { size: 52, fill: color.sky }),
      )
    })
    S('label', 'end', () =>
      ['지훈', '유나', '태식', '하늘'].forEach((n, i) => {
        const tag = i && t > q._label + 0.8 && t < q.calm + 0.4
        card(ctx, { x: 140 + i * 420, y: 340, w: 380, h: 220 }, n, i ? (tag ? '위험?' : '평소대로') : '이야기 중', {
          size: 64,
          tone: tag ? color.warn : i ? color.gray : color.sky,
          fill: tag ? color.warnSoft : color.white,
        })
      }),
    )
    note(ctx, t, '신호가 있는 사람만', q.calm + 0.4, q._end, { y: 700, fill: color.sky, size: 50 })
  },
  sounds: (q) => [
    { kind: 'low', at: 0.5 },
    { kind: 'tick', at: q.late },
    { kind: 'tick', at: q.call, up: 1 },
    { kind: 'thud', at: q.two },
    { kind: 'low', at: q.no },
    { kind: 'chime', at: q.how },
    { kind: 'pop', at: q._hear + 0.3 },
    { kind: 'slide', at: q.swap + 0.3 },
    { kind: 'pop', at: q.less },
    { kind: 'chime', at: q.calm + 0.4, soft: true },
  ],
})
