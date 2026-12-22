// 교육 영상 "기록으로 평가하기" 의 그림: 지난주만 큰 기억 → 첫 달부터 → 기록 → 성격 대신 행동 → 회고는 따로 → 등급은 마지막.
import script from './lead-appraisal.script.js'
import { arrive, arrow, box, chip, color, layer, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '나은비 · 인사 담당',
  title: ['석 달 평가인데', '지난주만 떠올라요'],
  cues: (w) => ({
    big: w('recent', '최근'),
    first: w('recent', '첫 달'),
    r1: w('rec', '티켓'),
    r2: w('rec', '피알'),
    r3: w('rec', '리뷰'),
    quiet: w('rec', '조용히'),
    no: w('trait', '안 돼요'),
    days: w('act', '리뷰 답이'),
    ask: w('act', '하루'),
    keep: w('blame', '가져오지'),
    last: w('grade', '맨 마지막'),
    points: w('grade', '근거가'),
  }),
  rules: [
    ['첫 달부터', '볼 때는', '첫 달부터, 기록으로', '티켓 · PR · 리뷰'],
    ['바꿀', '쓸 때는', '성격 말고 행동', '무엇을 어떻게 바꾸면 되는지'],
  ],
  turn: 'recent',
  poster: (q) => q.ask + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'recent', () => {
      ;[60, 70, 60, 80, 70, 90, 110, 330].forEach((h, i) =>
        box(
          ctx,
          { x: 130 + i * 128, y: 800 - h, w: 100, h: h * on(0.5 + i * 0.1), r: 12 },
          { fill: i === 7 ? color.warn : color.faint },
        ),
      )
      text(ctx, '첫 달', 130, 860, { size: 42, weight: 700, fill: color.gray })
      text(ctx, '지난주', 1140, 860, { size: 42, weight: 700, align: 'right' })
    })
    S('recent', 'trait', () => {
      const p = on(q.first, 0.8)
      ;['1월', '2월', '3월'].forEach((m, i) => {
        const s = 1 + (i === 2 ? 0.25 : -0.2) * (1 - p)
        const w = 500 * s
        const cx = [370, 960, 1550][i]
        layer(ctx, { alpha: i === 2 ? 1 : 0.4 + 0.6 * p }, () => {
          box(
            ctx,
            { x: cx - w / 2, y: 480 - 260 * s, w, h: 520 * s, r: 28 },
            { fill: color.white, stroke: i === 0 && p > 0.5 ? color.sky : color.faint, width: 6, shadow: true },
          )
          chip(ctx, m, cx, 480 - 260 * s + 60, { size: 46, fill: color.ink })
        })
        ;[
          ['티켓', q.r1, ['14건', '11건', '12건'][i]],
          ['PR', q.r2, ['9건', '8건', '10건'][i]],
          ['리뷰', q.r3, ['31건', '28건', '7건'][i]],
        ].forEach(([h, at, v], r) =>
          layer(ctx, { alpha: arrive(t, at + i * 0.1) }, () => {
            const hot = r === 2 && i < 2 && t > q.quiet
            if (hot) box(ctx, { x: cx - 220, y: 555, w: 440, h: 84, r: 14 }, { fill: color.skySoft })
            text(ctx, h, cx - 190, 420 + r * 95, { size: 48, weight: 700 })
            text(ctx, v, cx + 190, 420 + r * 95, {
              size: 52,
              weight: 800,
              align: 'right',
              fill: hot ? color.sky : color.ink,
            })
          }),
        )
      })
    })
    note(ctx, t, '조용히 남을 도운 두 달', q.quiet, q._trait, { x: 660, y: 830, fill: color.sky, size: 48 })
    S('trait', 'blame', () => {
      const a = t > q._act
      layer(ctx, { alpha: a ? 0.3 : 1 }, () =>
        card(ctx, { x: 260, y: 190, w: 1400, h: 170 }, '"태도가 아쉽습니다"', '', { size: 62, tone: color.gray }),
      )
      if (!a) note(ctx, t, '뭘 바꾸면 되죠?', q.no, q._act, { y: 500, fill: color.warn, size: 58 })
      layer(ctx, { alpha: arrive(t, q.days) }, () =>
        card(ctx, { x: 260, y: 430, w: 1400, h: 170 }, '리뷰 답이 평균 3일 걸렸어요', '한 일', { size: 58 }),
      )
      layer(ctx, { alpha: arrive(t, q.ask) }, () =>
        card(ctx, { x: 260, y: 650, w: 1400, h: 170 }, '하루 안에 답해 주면 팀이 덜 기다려요', '바꿀 행동', {
          size: 58,
          fill: color.skySoft,
        }),
      )
    })
    S('blame', 'grade', () => {
      card(ctx, { x: 180, y: 330, w: 620, h: 250 }, '장애 회고', '시스템을 고치는 곳', { size: 66 })
      card(ctx, { x: 1120, y: 330, w: 620, h: 250 }, '사람 평가', '행동을 보는 곳', { size: 66, tone: color.ink })
      box(ctx, { x: 945, y: 260, w: 30, h: 400 * on(q.keep, 0.5), r: 15 }, { fill: color.warn })
    })
    S('grade', 'end', () => {
      ;['기록', '근거', '바꿀 행동'].forEach((s, i) => {
        card(ctx, { x: 110 + i * 435, y: 340, w: 380, h: 220 }, s, '', { size: 62 })
        arrow(ctx, [498 + i * 435, 450], [540 + i * 435, 450], 1, { width: 9 })
      })
      layer(ctx, { alpha: arrive(t, q.last) }, () =>
        card(ctx, { x: 1415, y: 340, w: 395, h: 220 }, '등급', t > q.points ? '근거를 따라' : '마지막에', {
          size: 62,
          tone: color.ink,
        }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 1.3 },
    { kind: 'slide', at: q.first },
    { kind: 'tick', at: q.r1 },
    { kind: 'tick', at: q.r2, up: 1 },
    { kind: 'tick', at: q.r3, up: 2 },
    { kind: 'chime', at: q.quiet },
    { kind: 'low', at: q.no },
    { kind: 'pop', at: q.days },
    { kind: 'chime', at: q.ask },
    { kind: 'thud', at: q.keep },
    { kind: 'pop', at: q.last },
  ],
})
