// 교육 영상 "채용" 의 그림: 전원 만점 → 경우 하나 → 끝의 세 경우 → 갈린 표 → 근거 → 면접 질문 → 묻지 않을 것.
import script from './lead-hiring.script.js'
import { arrive, arrow, box, chip, color, layer, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '나은비 · 인사 담당',
  title: ['전원 만점,', '다 잘한 걸까요?'],
  cues: (w) => ({
    pass: w('one', '누구나'),
    e1: w('edge', '아무것도'),
    e2: w('edge', '마지막'),
    e3: w('edge', '딱'),
    f1: w('split', '두 명은'),
    f2: w('split', '한 명은'),
    ev: w('why', '누가'),
    how: w('deep', '어떤 입력에서'),
    n1: w('no', '결혼했는지'),
    n2: w('no', '고향이'),
    n3: w('no', '부모님'),
    law: w('no', '법으로'),
  }),
  rules: [
    ['끝에', '가를 때는', '끝에 있는 경우로', '빈 입력 · 마지막 하나 · 딱 같은 값'],
    ['일과', '면접에서는', '일과 상관없는 건 묻지 않기', '채용절차법 제4조의3'],
  ],
  turn: 'edge',
  poster: (q) => q.f2 + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'one', () =>
      ['가', '나', '다', '라'].forEach((n, i) =>
        layer(ctx, { alpha: arrive(t, 0.5 + i * 0.2) }, () =>
          card(ctx, { x: 120 + i * 270, y: 480, w: 250, h: 210 }, '100', `지원자 ${n}`, { size: 80 }),
        ),
      ),
    )
    S('one', 'deep', () => {
      const wide = t > q._edge
      const cols = [
        ['보통 입력', q._one, [1, 1, 1, 1]],
        ['빈 입력', q.e1, [1, 0, 1, 0]],
        ['마지막 하나', q.e2, [1, 1, 1, 1]],
        ['딱 같은 값', q.e3, [1, 1, 0, 1]],
      ]
      cols.forEach(([h, at, r], c) => {
        const x = 420 + c * 340
        layer(ctx, { alpha: arrive(t, at) }, () => {
          chip(ctx, h, x + 150, 220, { size: 44, fill: c ? color.sky : color.ink })
          r.forEach((ok, i) => {
            const shown = c === 0 ? t > q.pass : t > q.f1 && (ok || c !== 3 || t > q.f2)
            box(
              ctx,
              { x, y: 280 + i * 125, w: 300, h: 108, r: 18 },
              {
                fill: shown ? (ok ? color.skySoft : color.warnSoft) : color.white,
                stroke: shown ? (ok ? color.sky : color.warn) : color.faint,
                width: 5,
              },
            )
            if (shown)
              text(ctx, ok ? '통과' : '틀림', x + 150, 352 + i * 125, {
                size: 46,
                weight: 800,
                align: 'center',
                fill: ok ? color.sky : color.warn,
              })
          })
        })
      })
      ;['가', '나', '다', '라'].forEach((n, i) =>
        text(ctx, `지원자 ${n}`, 150, 350 + i * 125, { size: 46, weight: 800 }),
      )
      if (!wide)
        note(ctx, t, '하나로는 못 갈라요', q.pass + 0.4, q._edge, { x: 1200, y: 500, fill: color.warn, size: 50 })
    })
    note(ctx, t, '나: 빈 목록에서 min() 이 멈춤 · 다: > 와 >= 를 헷갈림', q.ev, q._deep, {
      y: 845,
      fill: color.ink,
      size: 44,
    })
    S('deep', 'no', () => {
      layer(ctx, { alpha: arrive(t, q._deep + 0.2) }, () =>
        chip(ctx, '빈 입력에서 틀림', 960, 250, { size: 50, fill: color.warn }),
      )
      arrow(ctx, [960, 310], [960, 420], on(q._deep + 0.6), { width: 11 })
      layer(ctx, { alpha: arrive(t, q.how) }, () =>
        card(ctx, { x: 260, y: 440, w: 1400, h: 250 }, '"어떤 입력에서 깨질지, 어떻게 찾으세요?"', '면접에서 더 깊이', {
          size: 64,
        }),
      )
    })
    S('no', 'end', () => {
      ;[
        ['결혼했는지', q.n1],
        ['고향이 어딘지', q.n2],
        ['부모님 직업', q.n3],
      ].forEach(([s, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          card(ctx, { x: 150 + i * 560, y: 330, w: 500, h: 220 }, s, '', { size: 60, tone: color.gray })
          box(ctx, { x: 200 + i * 560, y: 435, w: 400 * on(q.law + i * 0.12), h: 12, r: 6 }, { fill: color.warn })
        }),
      )
      layer(ctx, { alpha: arrive(t, q.law) }, () =>
        chip(ctx, '채용절차법: 물을 수 없어요', 960, 690, { size: 52, fill: color.warn }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'pop', at: 0.5 },
    { kind: 'low', at: q.pass },
    { kind: 'pop', at: q.e1 },
    { kind: 'pop', at: q.e2, up: 1 },
    { kind: 'pop', at: q.e3, up: 2 },
    { kind: 'thud', at: q.f1 },
    { kind: 'thud', at: q.f2 },
    { kind: 'tick', at: q.ev },
    { kind: 'chime', at: q.how },
    { kind: 'thud', at: q.law },
  ],
})
