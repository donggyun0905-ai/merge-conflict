// 교육 영상 "장애 대응 순서" 의 그림: 피해 숫자 → 알리기 → 돌아갈 길 셋 → 복구 → 같은 숫자 다시 → 회고.
import script from './incident-order.script.js'
import { arrive, box, color, layer, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

/** The failing share of requests, as one bar and one number. */
const gauge = (ctx, p, bad) => {
  text(ctx, '실패한 요청', 310, 260, { size: 48, weight: 700, fill: color.gray })
  text(ctx, `${Math.round(p * 100)}%`, 1610, 270, {
    size: 120,
    weight: 800,
    align: 'right',
    fill: bad ? color.warn : color.sky,
  })
  box(ctx, { x: 310, y: 320, w: 1300, h: 130, r: 24 }, { fill: color.white, stroke: color.ink, width: 6 })
  box(ctx, { x: 322, y: 332, w: 1276 * p, h: 106, r: 16 }, { fill: color.warn })
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '오태식 · 리눅스 서버 담당',
  title: ['서비스가 멈췄어요.', '껐다 켤까요?'],
  cues: (w) => ({
    num: w('look', '숫자로요'),
    line: w('say', '한 줄이면'),
    f1: w('find', '백업'),
    f2: w('find', '이력'),
    f3: w('find', '이전 버전'),
    small: w('fix', '작은'),
    live: w('fix', '먼저 살리고'),
    back: w('check', '제자리로'),
    who: w('why', '누가'),
    how: w('why', '왜 그럴'),
  }),
  rules: [
    ['피해', '순서는', '피해 → 복구 → 확인 → 회고', '급할수록 순서대로'],
    ['급할수록', '원인보다 먼저', '살리기', '이유는 회고에서 찾아요'],
  ],
  turn: 'look',
  hard: 'ask',
  poster: (q) => q.back + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'look', () => {
      layer(ctx, { alpha: arrive(t, 0.4) }, () =>
        card(ctx, { x: 120, y: 470, w: 1040, h: 230 }, '버스 시간표 화면이 안 열려요', '03:12  알림', {
          size: 60,
          tone: color.warn,
          fill: color.warnSoft,
        }),
      )
    })
    S('look', 'find', () => {
      gauge(ctx, on(q.num, 0.8) * 0.38, true)
      layer(ctx, { alpha: arrive(t, q._say) }, () => {
        box(
          ctx,
          { x: 310, y: 620, w: 1300, h: 190, r: 26 },
          { fill: color.white, stroke: color.faint, width: 5, shadow: true },
        )
        text(ctx, '#장애대응', 360, 685, { size: 38, weight: 700, fill: color.gray })
        layer(ctx, { alpha: arrive(t, q.line - 0.6) }, () =>
          text(ctx, '제가 보고 있어요. 요청의 38%가 실패해요.', 360, 765, { size: 50, weight: 700 }),
        )
      })
    })
    S('find', 'check', () => {
      const pick = t > q._fix
      ;[
        ['백업', '어젯밤 데이터', q.f1],
        ['이력', '바뀐 기록', q.f2],
        ['이전 버전', '어제 배포', q.f3],
      ].forEach(([h, s, at], i) =>
        layer(ctx, { alpha: arrive(t, at) * (pick && i < 2 ? 0.3 : 1) }, () =>
          card(ctx, { x: 140 + i * 560, y: 220, w: 520, h: 230 }, h, s, {
            size: 64,
            fill: pick && i === 2 ? color.skySoft : color.white,
          }),
        ),
      )
      if (pick)
        [0, 1, 2, 3].forEach((i) => {
          const ok = t > q.small + (i * (q.live - q.small)) / 4 + (i ? 0.6 : 0)
          card(ctx, { x: 180 + i * 400, y: 570, w: 360, h: 180 }, `서버 ${i + 1}`, ok ? '살아남' : '멈춤', {
            size: 52,
            tone: ok ? color.sky : color.warn,
            fill: ok ? color.white : color.warnSoft,
          })
        })
    })
    S('check', 'why', () => gauge(ctx, 0.38 * (1 - on(q.back - 0.4, 1.2)), t < q.back + 0.5))
    note(ctx, t, '아까 본 그 숫자로 확인해요', q.back + 0.7, q._why, { y: 720, fill: color.sky, size: 50 })
    S('why', 'end', () => {
      layer(ctx, { alpha: arrive(t, q.who - 0.2) * (1 - on(q.how) * 0.7) }, () =>
        card(ctx, { x: 180, y: 330, w: 700, h: 250 }, '누가 그랬나', '', { size: 66, tone: color.gray }),
      )
      layer(ctx, { alpha: arrive(t, q.how) }, () =>
        card(ctx, { x: 1040, y: 330, w: 700, h: 250 }, '왜 그럴 수 있었나', '고칠 게 나와요', { size: 66 }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'thud', at: 0.4 },
    { kind: 'low', at: q.num },
    { kind: 'pop', at: q.line - 0.6 },
    { kind: 'tick', at: q.f1 },
    { kind: 'tick', at: q.f2, up: 1 },
    { kind: 'tick', at: q.f3, up: 2 },
    { kind: 'chime', at: q.live, soft: true },
    { kind: 'chime', at: q.back + 0.6 },
    { kind: 'pop', at: q.how },
  ],
})
