// 교육 영상 "폴백" 의 그림: 올라가는 에러 → try 가 받기 → 사내 모델 → 안내 문구 → 다 삼키는 except → 예상한 것만.
import script from './python-fallback.script.js'
import { arrive, arrow, chip, color, layer, MONO, note, text } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '박지훈 · 백엔드 개발자',
  title: ['외부 AI 가 죽었는데', '왜 우리까지?'],
  cues: (w) => ({
    rise: w('fall', '위로'),
    off: w('fall', '프로그램이'),
    catch: w('try', '여기서'),
    in: w('back', '사내'),
    out: w('back', '답은'),
    msg: w('none', '안내'),
    typo: w('all', '오타까지'),
    only: w('only', '예상한'),
    log: w('only', '로그에'),
  }),
  rules: [
    ['감싸고', '실패하면', '다른 길로', '외부 모델 → 사내 모델 → 안내 문구'],
    ['예상한', '받을 때는', '예상한 실패만', 'except ProviderError:'],
  ],
  turn: 'try',
  hard: 'fall',
  poster: (q) => q.out + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'fall', () => {
      layer(ctx, { alpha: arrive(t, 0.5) }, () =>
        card(ctx, { x: 120, y: 470, w: 480, h: 220 }, '외부 AI', '503', {
          size: 60,
          tone: color.warn,
          fill: color.warnSoft,
        }),
      )
      arrow(ctx, [620, 580], [720, 580], on(2.4), { stroke: color.warn })
      layer(ctx, { alpha: arrive(t, 2.6) }, () =>
        card(ctx, { x: 740, y: 470, w: 440, h: 220 }, '우리 챗봇', '꺼짐', {
          size: 60,
          tone: color.warn,
          fill: color.warnSoft,
        }),
      )
    })
    S('fall', 'back', () => {
      const tr = t > q._try
      const p = tr ? on(q.catch, 0.8) * 0.5 : on(q.rise, 1.6)
      ;[
        ['챗봇 프로그램', 'main()'],
        ['답 만들기', 'answer()'],
        ['외부 AI 부르기', 'groq_chat()'],
      ].forEach(([h, s], i) => {
        const dead = !tr && p > 1 - i * 0.45 - 0.05
        const shield = tr && i === 1
        card(ctx, { x: 560, y: 160 + i * 235, w: 800, h: 180 }, h, dead && i === 0 && t > q.off ? '꺼졌어요' : s, {
          size: 58,
          tone: dead || i === 2 ? color.warn : color.sky,
          fill: dead || i === 2 ? color.warnSoft : shield ? color.skySoft : color.white,
        })
        if (shield) chip(ctx, 'try · except', 1590, 485, { size: 46, font: MONO, fill: color.sky })
      })
      if (t > q._fall + 0.5) chip(ctx, '에러', 400, 720 - p * 470, { size: 50, fill: color.warn })
      layer(ctx, { alpha: tr ? on(q.catch + 0.7) : 0 }, () =>
        text(ctx, '여기서 멈춰요', 400, 590, { size: 42, weight: 700, align: 'center', fill: color.sky }),
      )
    })
    S('back', 'all', () => {
      const last = t > q._none
      ;[
        ['외부 모델', '503', 1, q._back],
        ['사내 모델', last ? '이것도 죽음' : '조금 느림', last ? 1 : 0, q.in],
        ['안내 문구', '"잠시 뒤 다시 물어봐 주세요"', 0, q.msg],
      ].forEach(([h, s, bad, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          card(ctx, { x: 180, y: 170 + i * 225, w: 760, h: 185 }, h, s, {
            size: 58,
            tone: bad ? color.warn : color.sky,
            fill: bad ? color.warnSoft : color.white,
          })
          if (i) arrow(ctx, [560, 130 + i * 225], [560, 165 + i * 225], 1, { width: 8 })
        }),
      )
      const ok = last ? q.msg : q.out
      const y = last ? 712 : 487
      arrow(ctx, [960, y], [1180, y], on(ok), { width: 12 })
      layer(ctx, { alpha: arrive(t, ok) }, () =>
        card(ctx, { x: 1200, y: y - 115, w: 540, h: 230 }, '손님', last ? '안내를 받아요' : '답을 받아요', {
          size: 64,
          tone: color.ink,
        }),
      )
    })
    S('all', 'end', () => {
      const o = t > q.only
      code(
        ctx,
        o ? ['except ProviderError as e:', '    log.warning("폴백: %s", e)'] : ['except:', '    pass'],
        160,
        220,
        960,
        { size: 52, hot: o ? (t > q.log ? [1] : [0]) : [0] },
      )
      ;[
        ['외부 AI 503', 0, q._all + 0.4],
        ['내 오타 (NameError)', 1, q.typo],
      ].forEach(([s, bug, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          const y = 210 + i * 250
          card(
            ctx,
            { x: 1240, y, w: 560, h: 200 },
            s,
            o ? (bug ? '그대로 보여요' : '받아요') : bug ? '조용히 사라짐' : '받아요',
            { size: 48, tone: bug && !o ? color.warn : color.sky, fill: bug && !o ? color.warnSoft : color.white },
          )
        }),
      )
    })
    note(ctx, t, '내 버그도 안 보여요', q.typo + 0.4, q.only, { x: 640, y: 620, fill: color.warn, size: 50 })
    note(ctx, t, '폴백을 탔다는 기록', q.log, q._end, { x: 640, y: 620, fill: color.sky, size: 50 })
  },
  sounds: (q) => [
    { kind: 'thud', at: 0.5 },
    { kind: 'low', at: 2.6 },
    { kind: 'slide', at: q.rise },
    { kind: 'thud', at: q.off },
    { kind: 'chime', at: q.catch + 0.6 },
    { kind: 'slide', at: q.in },
    { kind: 'chime', at: q.out, soft: true },
    { kind: 'pop', at: q.msg },
    { kind: 'thud', at: q.typo },
    { kind: 'chime', at: q.only },
    { kind: 'tick', at: q.log },
  ],
})
