// 교육 영상 "ISMS-P 심사" 의 그림: 말로 답하기 → 증적 → 점검 기록 → 보관 1년 · 2년 → 빈 7월 → 소급은 거짓 → 조치.
import script from './cto-isms-audit.script.js'
import { arrive, box, color, layer, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '강보라 · 보안 담당',
  title: ['"매달 점검하세요?"', '"네" 라고만 하면?'],
  cues: (w) => ({
    base: w('proof', '기록이'),
    name: w('proof', '증적'),
    d: w('show', '날짜'),
    who: w('show', '본 사람'),
    found: w('show', '찾은'),
    one: w('keep', '일 년'),
    two: w('keep', '이 년'),
    july: w('hole', '비었네요'),
    make: w('hole', '지금'),
    lie: w('never', '거짓'),
    shake: w('never', '인증이'),
    a: w('fix', '무엇을'),
    b: w('fix', '누가'),
    c: w('fix', '언제까지'),
    pass: w('fix', '고치면'),
  }),
  rules: [
    ['말', '심사에는', '말 대신 기록으로', '날짜 · 본 사람 · 찾은 것'],
    ['빠진', '빠진 게 있으면', '인정하고 조치로', '소급해서 만들지 않아요'],
  ],
  turn: 'proof',
  hard: 'hole',
  poster: (q) => q.found + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'proof', () => {
      layer(ctx, { alpha: arrive(t, 0.5) }, () =>
        card(ctx, { x: 120, y: 470, w: 520, h: 200 }, '심사원', '점검하세요?', { size: 60, tone: color.ink }),
      )
      layer(ctx, { alpha: arrive(t, 2.6) }, () =>
        card(ctx, { x: 700, y: 470, w: 440, h: 200 }, '"네"', '근거는?', {
          size: 66,
          tone: color.warn,
          fill: color.warnSoft,
        }),
      )
    })
    S('proof', 'show', () => {
      layer(ctx, { alpha: 1 - 0.7 * on(q.base) }, () =>
        card(ctx, { x: 260, y: 320, w: 560, h: 240 }, '말', '"매달 해요"', { size: 76, tone: color.gray }),
      )
      layer(ctx, { alpha: arrive(t, q.base) }, () =>
        card(ctx, { x: 1100, y: 320, w: 560, h: 240 }, '기록', '근거가 돼요', { size: 76, fill: color.skySoft }),
      )
      note(ctx, t, '증적', q.name, q._show, { x: 1380, y: 660, fill: color.sky, size: 60 })
    })
    S('show', 'keep', () => {
      const cols = [
        ['날짜', q.d],
        ['본 사람', q.who],
        ['찾은 것', q.found],
      ]
      const rows = [
        ['5월 3일', '강보라', '없음'],
        ['6월 2일', '강보라', '새벽 접속 1건, 확인함'],
      ]
      box(
        ctx,
        { x: 260, y: 180, w: 1400, h: 520, r: 28 },
        { fill: color.white, stroke: color.sky, width: 6, shadow: true },
      )
      text(ctx, '접속기록 점검', 320, 270, { size: 52, weight: 800 })
      cols.forEach(([s, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          const x = [320, 640, 960][i]
          text(ctx, s, x, 380, { size: 42, weight: 700, fill: color.sky })
          rows.forEach((r, k) => text(ctx, r[i], x, 480 + k * 110, { size: 48, weight: 700 }))
        }),
      )
    })
    S('keep', 'hole', () =>
      [
        ['접속기록', 1, '1년', q.one, color.sky],
        ['5만 명 이상 · 민감정보', 2, '2년', q.two, color.ink],
      ].forEach(([s, n, v, at, c], i) => {
        const y = 270 + i * 260
        layer(ctx, { alpha: arrive(t, at) }, () => {
          text(ctx, s, 260, y, { size: 50, weight: 800 })
          box(ctx, { x: 260, y: y + 35, w: n * 600 * arrive(t, at, 1), h: 110, r: 18 }, { fill: c })
          text(ctx, `${v} 이상`, 260 + n * 600 + 30, y + 108, { size: 54, weight: 800, fill: c })
        })
      }),
    )
    S('hole', 'fix', () => {
      const gone = on(q.july, 0.6)
      ;['4월', '5월', '6월', '7월', '8월', '9월'].forEach((m, i) => {
        const x = 240 + i * 245
        const empty = i === 3 && gone > 0.1
        box(
          ctx,
          { x, y: 280, w: 215, h: 220, r: 22 },
          {
            fill: empty ? color.warnSoft : color.sky,
            stroke: empty ? color.warn : color.sky,
            width: 6,
            dash: empty ? [16, 12] : undefined,
          },
        )
        text(ctx, empty ? '빔' : '점검', x + 107, 410, {
          size: 54,
          weight: 800,
          align: 'center',
          fill: empty ? color.warn : color.white,
        })
        text(ctx, m, x + 107, 565, { size: 46, weight: 700, align: 'center' })
      })
      note(ctx, t, '지금 만들어 넣을까?', q.make, q._never, { x: 1082, y: 690, fill: color.gray, size: 50 })
      note(ctx, t, '날짜를 앞당긴 기록 = 거짓', q.lie, q._fix, { x: 960, y: 680, fill: color.warn, size: 54 })
      note(ctx, t, '인증 전체가 흔들려요', q.shake, q._fix, { x: 960, y: 800, fill: color.ink, size: 46 })
    })
    S('fix', 'end', () => {
      ;[
        ['무엇을', '점검 알림을 자동으로', q.a],
        ['누가', '강보라', q.b],
        ['언제까지', '10월 31일', q.c],
      ].forEach(([s, v, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          box(
            ctx,
            { x: 420, y: 190 + i * 160, w: 1080, h: 130, r: 22 },
            { fill: color.white, stroke: color.sky, width: 6, shadow: true },
          )
          text(ctx, s, 480, 272 + i * 160, { size: 48, weight: 800, fill: color.sky })
          text(ctx, v, 800, 272 + i * 160, { size: 50, weight: 700 })
        }),
      )
      note(ctx, t, '결함도 고치면 통과할 수 있어요', q.pass, q._end, { y: 760, fill: color.sky, size: 52 })
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 2.6 },
    { kind: 'chime', at: q.name },
    { kind: 'tick', at: q.d },
    { kind: 'tick', at: q.who, up: 1 },
    { kind: 'tick', at: q.found, up: 2 },
    { kind: 'slide', at: q.one },
    { kind: 'slide', at: q.two },
    { kind: 'low', at: q.july },
    { kind: 'thud', at: q.lie },
    { kind: 'pop', at: q.a },
    { kind: 'pop', at: q.b, up: 1 },
    { kind: 'pop', at: q.c, up: 2 },
    { kind: 'chime', at: q.pass },
  ],
})
