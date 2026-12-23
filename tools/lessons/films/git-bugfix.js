// 교육 영상 "버그 고치는 순서" 의 그림: main 옆으로 낸 길 → 고치고 확인 → PR → 다시 main 으로.
import script from './git-bugfix.script.js'
import { arrive, box, chip, color, curve, dot, layer, MONO, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

const ROWS = [
  ['- if (pm10 > 100)', 1],
  ['+ if (pm10 > 80)', 1],
  ['- const API = "운영 주소"', 2],
  ['+ const API = "localhost"', 2],
]
/** A commit line from x0 to x1, drawn up to p. */
const road = (ctx, y, x0, x1, p, tone = color.ink) =>
  box(ctx, { x: x0, y: y - 6, w: (x1 - x0) * p, h: 12, r: 6 }, { fill: tone })

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '최유나 · Git 담당',
  title: ['버그를 찾았어요.', '바로 고칠까요?'],
  cues: (w) => ({
    stop: w('main', '팀 전체가'),
    name: w('branch', '픽스 빗금'),
    ok: w('fix', '메인은'),
    odd: w('look', '엉뚱한'),
    push: w('commit', '내 브랜치를'),
    pr: w('commit', '합쳐 달라고'),
    seen: w('review', '동료가'),
    test: w('review', '자동 검사가'),
    join: w('review', '그때'),
  }),
  rules: [
    ['옆길에서', '고칠 때는', '옆길에서', 'git switch -c fix/버그이름'],
    ['피알로', '합칠 때는', 'PR 로', '동료가 보고, 자동 검사가 통과한 다음'],
  ],
  turn: 'branch',
  hard: 'main',
  poster: (q) => q.join + 1.2,
  body(ctx, t, q, { on, S }) {
    S('ask', 'main', () => {
      road(ctx, 480, 120, 1180, 1)
      ;[250, 520, 790].forEach((x) => dot(ctx, x, 480, 26, color.ink))
      layer(ctx, { alpha: arrive(t, 1) }, () => chip(ctx, '버그 발견', 790, 610, { size: 48, fill: color.warn }))
    })
    S('main', 'look', () => {
      const bad = t > q.stop && t < q._branch
      road(ctx, 300, 160, 1760, 1, bad ? color.warn : color.ink)
      ;[320, 620, 920].forEach((x) => dot(ctx, x, 300, 28, bad ? color.warn : color.ink))
      chip(ctx, 'main', 240, 200, { size: 42, font: MONO, fill: bad ? color.warn : color.ink })
      if (t < q._branch)
        ['박지훈', '이서준', '김하늘', '서지윤'].forEach((s, i) =>
          card(ctx, { x: 200 + i * 390, y: 520, w: 340, h: 180 }, s, bad ? '멈춤' : '작업 중', {
            size: 48,
            tone: bad ? color.warn : color.sky,
            fill: bad ? color.warnSoft : color.white,
          }),
        )
      curve(ctx, [920, 300], [1180, 620], on(q._branch + 0.1, 0.7), { stroke: color.sky, width: 12 })
      road(ctx, 620, 1180, 1700, on(q._branch + 0.6, 0.6), color.sky)
      layer(ctx, { alpha: on(q.name) }, () =>
        chip(ctx, 'fix/dust-grade', 1420, 730, { size: 48, font: MONO, fill: color.sky }),
      )
      ;[1300, 1480, 1640].forEach((x, i) => dot(ctx, x, 620, 26 * arrive(t, q._fix + 0.4 + i * 0.5), color.sky))
      layer(ctx, { alpha: on(q.ok) }, () => chip(ctx, '멀쩡해요', 1440, 200, { size: 46, fill: color.ink }))
    })
    S('look', 'commit', () => {
      ROWS.forEach(([s, kind], i) => {
        const odd = kind === 2 && t > q.odd
        layer(ctx, { alpha: arrive(t, q._look + 0.3 + i * 0.15) }, () => {
          box(
            ctx,
            { x: 310, y: 220 + i * 112, w: 1300, h: 96, r: 14 },
            {
              fill: odd ? color.warnSoft : kind === 1 ? color.skySoft : color.white,
              stroke: odd ? color.warn : color.faint,
              width: 4,
            },
          )
          text(ctx, s, 360, 284 + i * 112, { size: 46, font: MONO, weight: 700, fill: odd ? color.warn : color.ink })
        })
      })
    })
    note(ctx, t, '이 줄은 왜 바뀌었죠?', q.odd + 0.2, q._commit, { y: 810, fill: color.warn, size: 50 })
    S('commit', 'end', () => {
      road(ctx, 260, 160, 1760, 1)
      chip(ctx, 'main', 240, 160, { size: 42, font: MONO })
      ;[320, 500].forEach((x) => dot(ctx, x, 260, 28, color.ink))
      curve(ctx, [500, 260], [700, 520], 1, { stroke: color.sky, width: 12 })
      road(ctx, 520, 700, 1250, 1, color.sky)
      ;[800, 1000, 1200].forEach((x) => dot(ctx, x, 520, 26, color.sky))
      layer(ctx, { alpha: on(q.pr) }, () =>
        card(ctx, { x: 640, y: 620, w: 700, h: 190 }, 'PR: 합쳐 주세요', 'fix: 미세먼지 등급 기준 수정', { size: 52 }),
      )
      ;[
        ['동료 확인', q.seen],
        ['자동 검사', q.test],
      ].forEach(([s, at], i) =>
        layer(ctx, { alpha: on(at) }, () => chip(ctx, `${s} 통과`, 1580, 670 + i * 105, { size: 42, fill: color.ink })),
      )
      curve(ctx, [1250, 520], [1560, 260], on(q.join, 0.8), { stroke: color.sky, width: 12 })
      dot(ctx, 1580, 260, 34 * arrive(t, q.join + 0.6), color.sky)
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 1 },
    { kind: 'thud', at: q.stop },
    { kind: 'slide', at: q._branch + 0.1 },
    { kind: 'pop', at: q.name },
    { kind: 'chime', at: q.ok, soft: true },
    { kind: 'low', at: q.odd },
    { kind: 'pop', at: q.pr },
    { kind: 'tick', at: q.seen },
    { kind: 'tick', at: q.test, up: 1 },
    { kind: 'chime', at: q.join + 0.6 },
  ],
})
