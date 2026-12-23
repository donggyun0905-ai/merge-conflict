// 교육 영상 "장애 회고 쓰기" 의 그림: 사람 탓 → 왜를 이어 묻기 → 시각표와 알아챈 틈 → 할 일로 적기.
import script from './incident-postmortem.script.js'
import { arrive, arrow, box, chip, color, dot, layer, text } from '../draw.js'
import { card, lecture, table } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '한결 · 팀장',
  title: ['원인: 박 대리 실수,', '이렇게 쓸까요?'],
  cues: (w) => ({
    other: w('next', '다른 사람이'),
    trap: w('next', '함정은'),
    y1: w('why', '전부'),
    y2: w('why', '막는'),
    fix: w('real', '고칠'),
    t1: w('time', '언제 시작'),
    t2: w('time', '언제 알았고'),
    t3: w('time', '언제 끝났는지'),
    long: w('gap', '길었나요'),
    miss: w('gap', '알림이'),
    no: w('todo', '조심하겠습니다'),
    yes: w('todo', '무엇을'),
  }),
  rules: [
    ['사람이', '원인은', '사람이 아니라 구조', '무엇이 빠져 있었나, 증거와 함께'],
    ['다짐이', '재발 방지는', '다짐이 아니라 할 일', '무엇을 · 누가 · 언제까지'],
  ],
  turn: 'why',
  poster: (q) => q.y2 + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'why', () => {
      if (t < q._next)
        card(ctx, { x: 120, y: 470, w: 1000, h: 230 }, '박 대리 실수', '원인', { size: 74, tone: color.gray })
      else
        [
          ['이번 달', '박 대리', q._next],
          ['다음 달', '이 사원', q.other],
          ['그다음 달', '또 누군가', q.trap],
        ].forEach(([m, who, at], i) =>
          layer(ctx, { alpha: arrive(t, at) }, () => {
            text(ctx, m, 370 + i * 590, 250, { size: 46, weight: 700, align: 'center', fill: color.gray })
            card(ctx, { x: 130 + i * 590, y: 290, w: 480, h: 180 }, who, '', { size: 58, tone: color.gray })
            arrow(ctx, [370 + i * 590, 490], [370 + i * 590, 590], 1, { stroke: color.warn })
            card(ctx, { x: 130 + i * 590, y: 610, w: 480, h: 170 }, '같은 함정', '', {
              size: 54,
              tone: color.warn,
              fill: color.warnSoft,
            })
          }),
        )
    })
    S('why', 'time', () => {
      ;[
        ['서비스가 멈췄다', q._why],
        ['전부 바꾸는 쿼리가 돌았다', q.y1],
        ['막는 장치가 없었다', q.y2],
      ].forEach(([s, at], i) => {
        const hot = i === 2 && t > q.fix - 0.3
        layer(ctx, { alpha: arrive(t, at) }, () => {
          card(ctx, { x: 240 + i * 230, y: 180 + i * 225, w: 980, h: 150 }, s, '', {
            size: 58,
            tone: i === 2 ? color.sky : color.ink,
            fill: hot ? color.skySoft : color.white,
          })
          if (i) chip(ctx, '왜?', 120 + i * 230, 255 + i * 225, { size: 48, fill: color.sky })
        })
      })
    })
    S('time', 'todo', () => {
      box(ctx, { x: 200, y: 440, w: 1520 * on(q._time + 0.2, 1), h: 12, r: 6 }, { fill: color.ink })
      ;[
        [300, '02:10', '시작됐다', q.t1],
        [1180, '02:58', '알았다', q.t2],
        [1600, '03:20', '끝났다', q.t3],
      ].forEach(([x, h, s, at]) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          dot(ctx, x, 446, 28, color.sky)
          text(ctx, h, x, 385, { size: 62, weight: 800, align: 'center' })
          text(ctx, s, x, 540, { size: 48, align: 'center', weight: 700, fill: color.gray })
        }),
      )
      if (t > q._gap + 0.2)
        box(
          ctx,
          { x: 300, y: 610, w: 880 * on(q._gap + 0.2, 0.7), h: 80, r: 16 },
          { fill: color.warnSoft, stroke: color.warn, width: 5 },
        )
      layer(ctx, { alpha: arrive(t, q.long) }, () =>
        text(ctx, '48분 동안 몰랐다', 740, 666, { size: 48, weight: 800, align: 'center', fill: color.warn }),
      )
      layer(ctx, { alpha: arrive(t, q.miss) }, () =>
        chip(ctx, '고칠 거리: 알림 만들기', 740, 780, { size: 50, fill: color.sky }),
      )
    })
    S('todo', 'end', () => {
      layer(ctx, { alpha: arrive(t, q.no) * (1 - on(q.yes) * 0.65) }, () =>
        card(ctx, { x: 310, y: 180, w: 1300, h: 170 }, '"앞으로 조심하겠습니다"', '', { size: 58, tone: color.gray }),
      )
      layer(ctx, { alpha: arrive(t, q.yes) }, () =>
        table(ctx, t, {
          x: 310,
          y: 430,
          cols: [720, 300, 280],
          head: ['무엇을', '누가', '언제까지'],
          rows: [
            ['WHERE 없는 UPDATE 막기', '윤성호', '금요일'],
            ['실패율 알림 만들기', '오태식', '수요일'],
          ],
          at: q.yes,
          size: 46,
          rh: 100,
        }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'low', at: q.other },
    { kind: 'low', at: q.trap },
    { kind: 'tick', at: q.y1 },
    { kind: 'tick', at: q.y2, up: 1 },
    { kind: 'chime', at: q.fix },
    { kind: 'pop', at: q.t1 },
    { kind: 'pop', at: q.t2, up: 1 },
    { kind: 'pop', at: q.t3, up: 2 },
    { kind: 'thud', at: q.long },
    { kind: 'chime', at: q.yes },
  ],
})
