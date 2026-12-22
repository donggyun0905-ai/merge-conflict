// 교육 영상 "기술 부채" 의 그림: 산더미 → 매달 내는 이자 → 잃는 시간 ÷ 드는 날 → 0.75 와 12 → 다섯 칸 중 한 칸.
import script from './lead-tech-debt.script.js'
import { arrive, box, color, layer, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '한결 · 팀장',
  title: ['고칠 게 산더미,', '큰 것부터?'],
  cues: (w) => ({
    quick: w('debt', '빨랐지만'),
    pay: w('debt', '매달'),
    hour: w('cost', '한 달에'),
    day: w('div', '드는 날로'),
    out: w('div', '하루 들여'),
    big: w('cmp', '사십'),
    small: w('cmp', '이틀에'),
    twelve: w('win', '열두'),
    less: w('win', '한 시간도'),
    one: w('keep', '한 칸은'),
  }),
  rules: [
    ['이자를', '재는 법은', '잃는 시간 ÷ 고치는 날', '하루에 몇 시간을 돌려받나'],
    ['하루에', '먼저 갚을 것은', '많이 돌려받는 것', '매번 다섯 칸 중 한 칸은 비워 두기'],
  ],
  turn: 'debt',
  poster: (q) => q.less + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'debt', () =>
      ['통째로 다시', '느린 테스트', '옛 설정', '손 배포', '중복 코드', '낡은 문서'].forEach((s, i) => {
        const [r, c] = i < 1 ? [2, 1] : i < 3 ? [1, i - 0.5] : [0, i - 3]
        layer(ctx, { alpha: arrive(t, 0.4 + i * 0.12) }, () =>
          box(
            ctx,
            { x: 120 + (c + 0) * 350, y: 450 + (2 - r) * 135, w: 335, h: 120, r: 16 },
            { fill: i ? color.white : color.warnSoft, stroke: i ? color.gray : color.warn, width: 5 },
          ),
        )
        layer(ctx, { alpha: arrive(t, 0.4 + i * 0.12) }, () =>
          text(ctx, s, 120 + c * 350 + 167, 450 + (2 - r) * 135 + 75, { size: 42, weight: 700, align: 'center' }),
        )
      }),
    )
    S('debt', 'div', () => {
      layer(ctx, { alpha: arrive(t, q.quick) }, () =>
        card(ctx, { x: 130, y: 330, w: 420, h: 220 }, '급히 만듦', '3일 아낌', { size: 60 }),
      )
      ;['1월', '2월', '3월', '4월'].forEach((m, i) =>
        layer(ctx, { alpha: arrive(t, q.pay + i * 0.2) }, () => {
          card(ctx, { x: 640 + i * 300, y: 330, w: 270, h: 220 }, t > q.hour ? '24시간' : '이자', m, {
            size: 54,
            tone: color.warn,
            fill: color.warnSoft,
          })
        }),
      )
      note(ctx, t, '이자 = 팀이 매달 잃는 시간', q.hour, q._div, { y: 710, fill: color.warn, size: 52 })
    })
    S('div', 'cmp', () => {
      layer(ctx, { alpha: arrive(t, q._div + 0.1) }, () =>
        card(ctx, { x: 130, y: 340, w: 520, h: 230 }, '잃는 시간', '한 달', { size: 66, tone: color.warn }),
      )
      layer(ctx, { alpha: arrive(t, q.day) }, () => {
        text(ctx, '÷', 715, 485, { size: 96, weight: 800, align: 'center' })
        card(ctx, { x: 780, y: 340, w: 440, h: 230 }, '드는 날', '고치는 데', { size: 66, tone: color.ink })
      })
      layer(ctx, { alpha: arrive(t, q.out) }, () => {
        text(ctx, '=', 1285, 485, { size: 96, weight: 800, align: 'center' })
        card(ctx, { x: 1350, y: 340, w: 460, h: 230 }, '돌려받기', '하루에', { size: 66 })
      })
    })
    S('cmp', 'keep', () =>
      [
        ['통째로 다시 만들기', '30시간 ÷ 40일', '0.75시간', 0.75, q.big, q.less, color.gray],
        ['느린 테스트 고치기', '24시간 ÷ 2일', '12시간', 12, q.small, q.twelve, color.sky],
      ].forEach(([h, s, v, n, at, res, c], i) => {
        const y = 220 + i * 290
        layer(ctx, { alpha: arrive(t, at) }, () => {
          text(ctx, h, 180, y + 60, { size: 54, weight: 800 })
          text(ctx, s, 180, y + 135, { size: 46, weight: 700, fill: color.gray })
        })
        box(ctx, { x: 830, y, w: n * 58 * on(res, 0.9), h: 160, r: 18 }, { fill: c })
        layer(ctx, { alpha: arrive(t, res + 0.4) }, () =>
          text(ctx, v, 855 + n * 58, y + 102, { size: 62, weight: 800 }),
        )
      }),
    )
    S('keep', 'end', () => {
      Array.from({ length: 5 }, (_, i) => {
        const d = i === 4
        box(
          ctx,
          { x: 200 + i * 310, y: 330, w: 280, h: 240, r: 24 },
          { fill: d ? (t > q.one ? color.sky : color.white) : color.skySoft, stroke: color.sky, width: 6 },
        )
        text(ctx, d ? (t > q.one ? '빚 갚기' : '') : '기능', 340 + i * 310, 470, {
          size: 56,
          weight: 800,
          align: 'center',
          fill: d ? color.white : color.ink,
        })
      })
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 0.4 },
    { kind: 'pop', at: q.quick },
    { kind: 'low', at: q.pay },
    { kind: 'tick', at: q.hour },
    { kind: 'pop', at: q.day },
    { kind: 'pop', at: q.out, up: 1 },
    { kind: 'tick', at: q.big },
    { kind: 'tick', at: q.small, up: 1 },
    { kind: 'chime', at: q.twelve },
    { kind: 'low', at: q.less },
    { kind: 'chime', at: q.one, soft: true },
  ],
})
