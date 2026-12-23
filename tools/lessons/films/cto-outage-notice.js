// 교육 영상 "사과문" 의 그림: 줄여 말한 문장 → 사과 → 사실 → 우리 탓 → 날짜 있는 할 일 → 보상.
import script from './cto-outage-notice.script.js'
import { arrive, box, color, layer, note, text } from '../draw.js'
import { lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '백도윤 · CTO',
  title: ['이 사과문,', '왜 더 화가 날까요?'],
  cues: (w) => ({
    two: w('small', '두 시간'),
    temp: w('small', '일시적'),
    sry: w('sorry', '죄송합니다'),
    when: w('fact', '언제부터'),
    many: w('fact', '몇 명'),
    what: w('fact', '무엇을'),
    pii: w('fact', '개인정보'),
    us: w('we', '저희'),
    notthem: w('we', '외부'),
    date: w('plan', '날짜'),
    effort: w('plan', '노력'),
    to: w('pay', '누구에게'),
    auto: w('pay', '찾아오지'),
  }),
  rules: [
    ['사과,', '순서는', '사과 → 사실 → 우리 탓', '줄여 말하지 않아요'],
    ['날짜', '약속에는', '날짜를 붙이기', '"노력하겠습니다" 는 약속이 아니에요'],
  ],
  turn: 'sorry',
  hard: 'small',
  poster: (q) => q.pii + 0.9,
  body(ctx, t, q, { S }) {
    S('ask', 'small', () =>
      layer(ctx, { alpha: arrive(t, 0.4) }, () => {
        box(
          ctx,
          { x: 120, y: 460, w: 1060, h: 270, r: 26 },
          { fill: color.white, stroke: color.gray, width: 5, shadow: true },
        )
        text(ctx, '일시적인 문제로 일부 고객이', 180, 575, { size: 56, weight: 700 })
        text(ctx, '불편을 겪었습니다.', 180, 665, { size: 56, weight: 700 })
      }),
    )
    S('small', 'sorry', () =>
      [
        ['있었던 일', '2시간 결제 불가', q.two, color.ink],
        ['사과문', '"일시적", "일부"', q.temp, color.warn],
      ].forEach(([s, v, at, c], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          text(ctx, s, 260, 270 + i * 280, { size: 48, weight: 700, fill: color.gray })
          box(ctx, { x: 260, y: 300 + i * 280, w: i ? 620 : 1400, h: 150, r: 22 }, { fill: c })
          text(ctx, v, 310, 395 + i * 280, { size: 60, weight: 800, fill: color.white })
        }),
      ),
    )
    // The notice fills line by line; the part being talked about is blue.
    const lines = [
      ['사과', ['결제가 되지 않아 죄송합니다.'], q.sry, '_sorry', '_fact'],
      ['사실', ['3월 5일 10:10~12:10, 고객 8,200명', '결제 불가. 개인정보 유출은 없었습니다.'], q.when, '_fact', '_we'],
      ['원인', ['저희 점검이 부족했습니다.'], q.us, '_we', '_plan'],
      ['할 일', ['3월 20일까지 예비 결제 길을 만듭니다.'], q.date, '_plan', '_pay'],
      ['보상', ['8,200분께 쿠폰을 3월 8일 자동 지급'], q.to, '_pay', '_end'],
    ]
    S('sorry', 'end', () => {
      box(
        ctx,
        { x: 310, y: 90, w: 1300, h: 730, r: 28 },
        { fill: color.white, stroke: color.ink, width: 6, shadow: true },
      )
      let y = 172
      lines.forEach(([k, ls, at, a, b]) => {
        const hot = t > q[a] && t < q[b]
        layer(ctx, { alpha: arrive(t, at) }, () => {
          if (hot) box(ctx, { x: 335, y: y - 65, w: 1250, h: 50 + ls.length * 66, r: 18 }, { fill: color.skySoft })
          text(ctx, k, 370, y, { size: 46, weight: 800, fill: color.sky })
          ls.forEach((l, i) => text(ctx, l, 560, y + i * 66, { size: 46, weight: 700 }))
        })
        y += 60 + ls.length * 68
      })
    })
    note(ctx, t, '업체 탓 · 직원 이름은 쓰지 않아요', q.notthem, q._plan, { y: 885, fill: color.warn, size: 46 })
    note(ctx, t, '"노력하겠습니다" 는 약속이 아니에요', q.effort, q._pay, { y: 885, fill: color.warn, size: 46 })
    note(ctx, t, '찾아오지 않아도 받게', q.auto, q._end, { y: 885, fill: color.sky, size: 46 })
  },
  sounds: (q) => [
    { kind: 'thud', at: q.two },
    { kind: 'low', at: q.temp },
    { kind: 'pop', at: q.sry },
    { kind: 'pop', at: q.when, up: 1 },
    { kind: 'pop', at: q.us, up: 2 },
    { kind: 'low', at: q.notthem },
    { kind: 'pop', at: q.date, up: 3 },
    { kind: 'pop', at: q.to, up: 4 },
    { kind: 'chime', at: q.auto },
  ],
})
