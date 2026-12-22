// 교육 영상 "신입 온보딩" 의 그림: 기다린 첫날과 맡은 둘째 날 → 첫날 준비 → 작은 한 바퀴 → 멘토 → 읽기부터 → 한 달.
import script from './lead-onboarding-plan.script.js'
import { arrive, arrow, chip, color, dot, layer, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '나은비 · 인사 담당',
  title: ['첫날은 대기,', '둘째 날은 운영 서버'],
  cues: (w) => ({
    fit: w('goal', '적응이에요'),
    acc: w('day', '계정과'),
    dev: w('day', '개발'),
    ready: w('day', '이미'),
    l1: w('loop', '고치고'),
    l2: w('loop', '리뷰받고'),
    l3: w('loop', '합치고'),
    typo: w('loop', '오타'),
    who: w('mentor', '작년에'),
    read: w('auth', '읽기부터요'),
    need: w('auth', '필요한 만큼'),
    big: w('month', '조금 큰'),
    talk: w('month', '리드와의'),
  }),
  rules: [
    ['준비된', '첫 주에는', '작은 일로 한 바퀴', '고치고 → 리뷰받고 → 합치기'],
    ['물어볼', '그리고', '물어볼 한 사람', '권한은 읽기부터'],
  ],
  turn: 'goal',
  poster: (q) => q.l3 + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'goal', () =>
      [
        ['1일', '권한 기다림', 0.6],
        ['2일', '운영 서버 담당', 2.8],
      ].forEach(([h, s, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () =>
          card(ctx, { x: 120 + i * 540, y: 470, w: 500, h: 230 }, h, s, {
            size: 84,
            tone: i ? color.warn : color.gray,
            fill: i ? color.warnSoft : color.white,
          }),
        ),
      ),
    )
    S('goal', 'day', () => {
      layer(ctx, { alpha: arrive(t, q._goal + 0.2) * (1 - on(q.fit) * 0.65) }, () =>
        card(ctx, { x: 200, y: 340, w: 660, h: 230 }, '실력 증명', '', { size: 76, tone: color.gray }),
      )
      layer(ctx, { alpha: arrive(t, q.fit) }, () =>
        card(ctx, { x: 1060, y: 340, w: 660, h: 230 }, '적응', '', { size: 90 }),
      )
    })
    S('day', 'loop', () =>
      [
        ['계정', q.acc],
        ['개발 환경', q.dev],
        ['자리', q.ready],
      ].forEach(([s, at], i) => {
        const ok = t > q.ready
        layer(ctx, { alpha: arrive(t, at) }, () =>
          card(ctx, { x: 150 + i * 560, y: 330, w: 500, h: 230 }, s, ok ? '준비됨' : '', {
            size: 66,
            fill: ok ? color.skySoft : color.white,
          }),
        )
      }),
    )
    S('loop', 'mentor', () => {
      const pts = [
        ['고치기', 420, 430, q.l1],
        ['리뷰', 960, 430, q.l2],
        ['합치기', 1500, 430, q.l3],
      ]
      pts.forEach(([s, x, y, at], i) => {
        if (i) arrow(ctx, [x - 380, y], [x - 165, y], on(at), { width: 12 })
        layer(ctx, { alpha: arrive(t, at) }, () => {
          dot(ctx, x, y, 112, color.sky, color.sky)
          dot(ctx, x, y, 102, color.white)
          text(ctx, s, x, y + 20, { size: 58, weight: 800, align: 'center' })
        })
      })
      layer(ctx, { alpha: arrive(t, q.typo) }, () =>
        chip(ctx, 'docs: 안내문 오타 고침', 960, 710, { size: 52, fill: color.ink }),
      )
    })
    S('mentor', 'auth', () => {
      card(ctx, { x: 200, y: 340, w: 560, h: 250 }, '신입', '뭘 물어야 할지 모름', { size: 72 })
      arrow(ctx, [780, 465], [1120, 465], on(q._mentor + 0.6), { width: 12 })
      layer(ctx, { alpha: arrive(t, q._mentor + 0.9) }, () =>
        card(ctx, { x: 1140, y: 340, w: 580, h: 250 }, '물어볼 한 사람', t > q.who ? '작년에 신입이던 동료' : '', {
          size: 64,
          tone: color.ink,
        }),
      )
    })
    S('auth', 'month', () =>
      [
        ['읽기', '첫날부터', q.read],
        ['개발 서버 쓰기', '첫 주', q.need],
        ['운영 쓰기', '필요할 때, 같이', q.need + 0.8],
      ].forEach(([h, s, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () =>
          card(ctx, { x: 260 + i * 200, y: 200 + i * 205, w: 1000, h: 170 }, h, s, {
            size: 58,
            tone: i === 2 ? color.warn : color.sky,
          }),
        ),
      ),
    )
    S('month', 'end', () =>
      [
        ['30일', '', q._month + 0.1],
        ['조금 큰 일 하나', '', q.big],
        ['리드와의 대화', '', q.talk],
      ].forEach(([h, s, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () =>
          card(ctx, { x: 130 + i * 570, y: 340, w: 520, h: 230 }, h, s, {
            size: i ? 58 : 96,
            tone: i ? color.sky : color.ink,
          }),
        ),
      ),
    )
  },
  sounds: (q) => [
    { kind: 'low', at: 0.6 },
    { kind: 'thud', at: 2.8 },
    { kind: 'chime', at: q.fit, soft: true },
    { kind: 'tick', at: q.acc },
    { kind: 'tick', at: q.dev, up: 1 },
    { kind: 'chime', at: q.ready },
    { kind: 'pop', at: q.l1 },
    { kind: 'pop', at: q.l2, up: 1 },
    { kind: 'chime', at: q.l3 },
    { kind: 'pop', at: q.who },
    { kind: 'tick', at: q.read },
    { kind: 'tick', at: q.need, up: 1 },
    { kind: 'pop', at: q.big },
    { kind: 'pop', at: q.talk, up: 1 },
  ],
})
