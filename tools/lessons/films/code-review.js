// 교육 영상 "코드 리뷰 잘하기" 의 그림: 약속과 코드를 나란히 → 딱 3만 원 → 두 번 환불 → 끼워 넣은 SQL → 어디가 · 왜 · 어떻게.
import script from './code-review.script.js'
import { arrive, arrow, box, chip, color, layer, MONO, place, text } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '한결 · 팀장',
  title: ['괜찮은 것 같아요,', '하고 넘겨도 될까요?'],
  cues: (w) => ({
    rule: w('promise', '정책은'),
    over: w('edge', '초과예요'),
    exact: w('edge', '딱'),
    late: w('retry', '응답만'),
    twice: w('retry', '환불도'),
    glue: w('sql', '글자를'),
    inject: w('sql', '남이'),
    where: w('write', '어디가'),
    why: w('write', '왜'),
    how: w('write', '어떻게'),
    praise: w('good', '잘한'),
    end: w('good', '결론은'),
  }),
  rules: [
    ['약속에', '읽을 때', '약속에 비춰 보기', '정책 · 외부 안내부터 읽어요'],
    ['어디가', '남길 때', '어디가 · 왜 · 어떻게', '그리고 분명한 결론'],
  ],
  turn: 'write',
  hard: 'edge',
  poster: (q) => q.exact + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'promise', () => {
      box(
        ctx,
        { x: 120, y: 470, w: 1060, h: 300, r: 26 },
        { fill: color.white, stroke: color.faint, width: 5, shadow: true },
      )
      text(ctx, 'PR #42  환불 자동화', 170, 560, { size: 50, weight: 800 })
      layer(ctx, { alpha: arrive(t, 1.8) }, () =>
        chip(ctx, '괜찮은 것 같아요', 170, 670, { size: 46, fill: color.gray, align: 'left' }),
      )
    })
    S('promise', 'retry', () => {
      const e = t > q._edge
      layer(ctx, { alpha: arrive(t, q.rule - 0.4) }, () =>
        card(ctx, { x: 160, y: 190, w: 1600, h: 200 }, '3만 원 이상이면 상담사 승인', '정책', { size: 62 }),
      )
      layer(ctx, { alpha: arrive(t, q._edge) }, () =>
        code(ctx, ['if amount > 30000:', '    ask_agent()'], 160, 450, 850, { size: 54, hot: t > q.over ? [0] : [] }),
      )
      if (e)
        [
          ['30,001원', '승인', 0],
          ['30,000원', '그냥 환불', 1],
        ].forEach(([m, s, bad], i) =>
          layer(ctx, { alpha: arrive(t, q.exact - 0.5 + i * 0.4) }, () => {
            card(ctx, { x: 1090, y: 440 + i * 190, w: 670, h: 165 }, m, s, {
              size: 54,
              tone: bad ? color.warn : color.sky,
              fill: bad ? color.warnSoft : color.white,
            })
          }),
        )
    })
    S('retry', 'sql', () => {
      place(ctx, { x: 150, y: 230, w: 480, h: 500 }, '우리 서버', { size: 44 })
      place(ctx, { x: 1290, y: 230, w: 480, h: 500 }, '결제 회사', { size: 44 })
      arrow(ctx, [650, 400], [1270, 400], on(q._retry + 0.4, 0.6), { width: 11 })
      text(ctx, '환불해 주세요', 960, 370, { size: 44, weight: 700, align: 'center' })
      arrow(ctx, [1270, 500], [1000, 500], on(q.late, 0.8), { width: 9, stroke: color.gray, dash: [18, 16] })
      layer(ctx, { alpha: on(q.late) }, () =>
        text(ctx, '답이 늦음', 1130, 560, { size: 38, align: 'center', fill: color.gray }),
      )
      arrow(ctx, [650, 650], [1270, 650], on(q.twice - 0.7, 0.6), { width: 11, stroke: color.warn })
      layer(ctx, { alpha: on(q.twice - 0.7) }, () =>
        text(ctx, '다시 환불해 주세요', 960, 625, { size: 44, weight: 700, align: 'center', fill: color.warn }),
      )
      const n = t > q.twice ? 2 : t > q._retry + 1 ? 1 : 0
      text(ctx, `${n}번`, 1530, 560, { size: 130, weight: 800, align: 'center', fill: n > 1 ? color.warn : color.sky })
    })
    S('sql', 'write', () => {
      code(ctx, ['f"… WHERE name = \'{name}\'"'], 310, 190, 1300, { size: 52, hot: t > q.glue ? [0] : [] })
      layer(ctx, { alpha: arrive(t, q.inject) }, () => {
        text(ctx, '이름 칸에 이렇게 적으면', 960, 420, { size: 46, align: 'center', weight: 700 })
        chip(ctx, "' OR '1'='1", 960, 510, { size: 56, font: MONO, fill: color.warn })
      })
      layer(ctx, { alpha: arrive(t, q.inject + 1.2) }, () => {
        text(ctx, '값은 자리표시자로', 960, 670, { size: 46, align: 'center', weight: 700, fill: color.sky })
        code(ctx, ['"… WHERE name = ?", (name,)'], 460, 710, 1000, { size: 48 })
      })
    })
    S('write', 'end', () => {
      const g = t > q._good
      if (!g)
        [
          ['어디가', '11번째 줄', 'where'],
          ['왜', '딱 3만 원이 그냥 환불돼요', 'why'],
          ['어떻게', '>= 로 바꾸고 테스트 하나', 'how'],
        ].forEach(([h, s, id], i) =>
          layer(ctx, { alpha: arrive(t, q[id]) }, () => {
            box(
              ctx,
              { x: 250, y: 200 + i * 200, w: 1420, h: 168, r: 24 },
              { fill: color.white, stroke: color.sky, width: 6, shadow: true },
            )
            chip(ctx, h, 300, 284 + i * 200, { size: 48, fill: color.sky, align: 'left' })
            text(ctx, s, 610, 302 + i * 200, { size: 52, weight: 700 })
          }),
        )
      else {
        layer(ctx, { alpha: arrive(t, q.praise) }, () =>
          card(ctx, { x: 260, y: 240, w: 1400, h: 180 }, '실패할 때 로그를 남긴 점이 좋아요', '', { size: 56 }),
        )
        ;[
          ['승인', color.sky],
          ['변경 요청', color.ink],
        ].forEach(([s, c], i) =>
          layer(ctx, { alpha: arrive(t, q.end + 0.3 + i * 0.3) }, () =>
            chip(ctx, s, 650 + i * 620, 610, { size: 76, fill: c }),
          ),
        )
      }
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 1.8 },
    { kind: 'pop', at: q.rule },
    { kind: 'thud', at: q.exact },
    { kind: 'slide', at: q._retry + 0.4 },
    { kind: 'thud', at: q.twice },
    { kind: 'low', at: q.inject },
    { kind: 'chime', at: q.inject + 1.2, soft: true },
    { kind: 'pop', at: q.where },
    { kind: 'pop', at: q.why, up: 1 },
    { kind: 'pop', at: q.how, up: 2 },
    { kind: 'chime', at: q.praise },
    { kind: 'tick', at: q.end },
  ],
})
