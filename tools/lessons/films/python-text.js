// 교육 영상 "정규식" 의 그림: 같은 모양의 로그 줄 → 모양을 적기 → 괄호로 꺼내기 → 진짜 괄호 → None → 글자와 숫자.
import script from './python-text.script.js'
import { arrive, arrow, box, chip, color, layer, MONO, note, text } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '박지훈 · 백엔드 개발자',
  title: ['로그 만 줄에서', '필요한 것만 뽑기'],
  cues: (w) => ({
    s1: w('shape', '방식'),
    s2: w('shape', '주소'),
    s3: w('shape', '상태'),
    s4: w('shape', '괄호 안의'),
    one: w('digit', '숫자 하나'),
    many: w('digit', '여러 개'),
    g1: w('group', '일 번'),
    g2: w('group', '이 번'),
    esc: w('paren', '앞에'),
    miss: w('none', '못 찾으면'),
    str: w('text', '글자예요'),
    num: w('text', '인트로'),
  }),
  rules: [
    ['괄호로', '꺼낼 때는', '괄호로 감싸기', '(\\S+)  →  m.group(1)'],
    ['못 찾은', '못 찾으면', 'None 부터 거르기', 'if m is None: return None'],
  ],
  turn: 'shape',
  poster: (q) => q.g2 + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'shape', () => {
      ;[
        'GET /api/bus 200 (53ms)',
        'POST /api/seat 201 (118ms)',
        'GET /api/dust 200 (41ms)',
        'GET /api/bus 504 (3000ms)',
      ].forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, 0.4 + i * 0.25) }, () =>
          text(ctx, s, 130, 500 + i * 85, { size: 50, font: MONO, weight: 700, fill: color.gray }),
        ),
      )
    })
    S('shape', 'none', () => {
      const parts = [
        ['GET', q.s1, '방식'],
        ['/api/bus', q.s2, '주소'],
        ['200', q.s3, '상태'],
        ['(53ms)', q.s4, '시간'],
      ]
      const X = [160, 480, 980, 1300]
      const W = [270, 450, 270, 460]
      parts.forEach(([s, at, n], i) => {
        const lit = t > at
        box(
          ctx,
          { x: X[i], y: 190, w: W[i], h: 150, r: 20 },
          { fill: lit ? color.skySoft : color.white, stroke: lit ? color.sky : color.faint, width: 5 },
        )
        text(ctx, s, X[i] + W[i] / 2, 288, { size: 62, font: MONO, weight: 700, align: 'center' })
        layer(ctx, { alpha: arrive(t, at) * (1 - on(q._digit)) }, () =>
          text(ctx, n, X[i] + W[i] / 2, 420, { size: 48, weight: 700, align: 'center', fill: color.sky }),
        )
      })
      if (t > q._digit) {
        const g = t > q._group
        const pats = [
          ['GET', q._digit + 0.3],
          [g ? '(\\S+)' : '\\S+', q._digit + 0.3],
          [t > q.many || t > q._group ? '\\d+' : '\\d', q.one - 0.2],
          [t > q.esc ? '\\((\\d+)ms\\)' : g ? '((\\d+)ms)' : '(\\d+ms)', q._digit + 0.3],
        ]
        pats.forEach(([s, at], i) =>
          layer(ctx, { alpha: arrive(t, at) }, () => {
            const hot = (i === 2 && !g) || (g && t < q._paren && (i === 1 || i === 3)) || (i === 3 && t > q._paren)
            arrow(ctx, [X[i] + W[i] / 2, 440], [X[i] + W[i] / 2, 355], 1, {
              width: 7,
              stroke: hot ? color.sky : color.faint,
            })
            chip(ctx, s, X[i] + W[i] / 2, 500, { size: 48, font: MONO, fill: hot ? color.sky : color.ink })
          }),
        )
        if (g && t < q._paren) {
          layer(ctx, { alpha: arrive(t, q.g1) }, () =>
            card(ctx, { x: 480, y: 630, w: 450, h: 180 }, '/api/bus', '1번', { size: 58 }),
          )
          layer(ctx, { alpha: arrive(t, q.g2) }, () =>
            card(ctx, { x: 1300, y: 630, w: 460, h: 180 }, '53', '2번', { size: 72 }),
          )
        }
      }
    })
    note(ctx, t, '숫자 하나', q.one, q.many, { x: 1115, y: 640, fill: color.ink, size: 46 })
    note(ctx, t, '숫자 여러 개', q.many, q._group, { x: 1115, y: 640, fill: color.sky, size: 46 })
    note(ctx, t, '역빗금이 붙으면, 진짜 괄호 글자', q.esc, q._none, { x: 1240, y: 680, fill: color.sky, size: 48 })
    S('none', 'text', () => {
      code(ctx, ['--- 서버 다시 시작 ---'], 310, 200, 1300, { size: 54 })
      layer(ctx, { alpha: arrive(t, q.miss) }, () => {
        arrow(ctx, [960, 330], [960, 430], 1, { stroke: color.warn })
        chip(ctx, 'None', 960, 490, { size: 66, font: MONO, fill: color.warn })
        code(ctx, ['if m is None:', '    return None'], 560, 600, 800, { size: 52, hot: [0, 1] })
      })
    })
    S('text', 'end', () => {
      layer(ctx, { alpha: arrive(t, q.str - 0.5) }, () =>
        card(ctx, { x: 180, y: 290, w: 640, h: 290 }, "'53' + '41'", "'5341'", { size: 84, tone: color.warn }),
      )
      arrow(ctx, [840, 435], [1080, 435], on(q.num), { width: 11 })
      layer(ctx, { alpha: arrive(t, q.num) }, () => {
        text(ctx, 'int( )', 960, 385, { size: 46, font: MONO, weight: 700, align: 'center' })
        card(ctx, { x: 1100, y: 290, w: 640, h: 290 }, '53 + 41', '94', { size: 84 })
      })
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 0.4 },
    { kind: 'tick', at: q.s1 },
    { kind: 'tick', at: q.s2, up: 1 },
    { kind: 'tick', at: q.s3, up: 2 },
    { kind: 'tick', at: q.s4, up: 3 },
    { kind: 'pop', at: q.many },
    { kind: 'pop', at: q.g1 },
    { kind: 'chime', at: q.g2 },
    { kind: 'pop', at: q.esc },
    { kind: 'thud', at: q.miss },
    { kind: 'chime', at: q.num },
  ],
})
