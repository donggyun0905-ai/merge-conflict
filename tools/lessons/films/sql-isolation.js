// 교육 영상 "격리 수준" 의 그림: 시간 줄 하나가 남아요. 리포트의 두 문장 사이에 주문이 끼어듦 → 사진 → 판 두 개 → 엄격함.
import script from './sql-isolation.script.js'
import { MONO, arrive, arrow, box, chip, color, layer, note, popIn, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

/** A lane of time with things on it. items: [x, s, sub, at, tone?] */
const lane = (ctx, t, y, name, items) => {
  text(ctx, name, 130, y + 14, { size: 40, weight: 800 })
  box(ctx, { x: 330, y: y - 4, w: 1460, h: 8, r: 4 }, { fill: color.faint })
  items.forEach(([x, s, sub, at, tone = color.sky]) =>
    popIn(ctx, t, at, x, y, () =>
      card(ctx, { x: x - 175, y: y - 80, w: 350, h: 160 }, s, sub, {
        size: 40,
        tone,
        fill: tone === color.warn ? color.warnSoft : color.white,
      }),
    ),
  )
}

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '윤성호 · DBA',
  title: ['합계와 명세가', '왜 안 맞을까요?'],
  cues: (w) => ({
    off: w('ask', '안 맞아요'),
    sum: w('between', '합계를'),
    who: w('between', '누가'),
    each: w('rc', '문장마다'),
    diff: w('rc', '본 세상이'),
    photo: w('rr', '사진을'),
    ok: w('rr', '이제'),
    ver: w('mvcc', '새 판을'),
    see: w('mvcc', '자기'),
    strict: w('ser', '하나씩'),
    fail: w('ser', '한쪽을'),
    again: w('retry', '처음부터'),
  }),
  rules: [
    ['보통은', '보통은', '기본값', 'READ COMMITTED'],
    ['사진을', '숫자가 서로 맞아야 하면', '사진 고정', 'REPEATABLE READ'],
  ],
  turn: 'rr',
  hard: 'between',
  poster: (q) => q.photo + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'between', () => {
      card(ctx, { x: 120, y: 480, w: 480, h: 220 }, '합계', '1,000,000원', { size: 60 })
      layer(ctx, { alpha: arrive(t, 1.4) }, () =>
        card(ctx, { x: 680, y: 480, w: 480, h: 220 }, '명세 더하기', '1,030,000원', {
          size: 60,
          tone: t > q.off ? color.warn : color.sky,
          fill: t > q.off ? color.warnSoft : color.white,
        }),
      )
    })
    S('between', 'mvcc', () => {
      const fixed = t > q._rr
      const good = t > q.photo
      lane(ctx, t, 290, '리포트', [
        [600, '합계 읽기', '100만', q.sum],
        [1550, '명세 읽기', good ? '100만' : '103만', q.sum + 1, good ? color.sky : color.warn],
      ])
      lane(ctx, t, 560, '다른 사람', [[1075, '주문 확정', '+3만', q.who, color.ink]])
      if (!fixed) {
        arrow(ctx, [1250, 520], [1450, 385], on(q.who + 0.5), { width: 8, stroke: color.warn, dash: [20, 16] })
        layer(ctx, { alpha: on(q.each) }, () => {
          chip(ctx, '이때 새로 봄', 600, 430, { size: 34, fill: color.gray })
          chip(ctx, '이때 또 새로 봄', 1550, 430, { size: 34, fill: color.warn })
        })
      }
      layer(ctx, { alpha: on(q.photo) }, () => {
        box(ctx, { x: 395, y: 180, w: 1360, h: 230, r: 34 }, { stroke: color.sky, width: 7, dash: [26, 18] })
        chip(ctx, '처음 본 순간의 사진', 1075, 180, { size: 38, fill: color.sky })
      })
    })
    note(ctx, t, '두 문장이 본 세상이 달라요', q.diff, q._rr, { y: 790, fill: color.warn, size: 48 })
    note(ctx, t, '합계 = 명세', q.ok, q._mvcc, { y: 790, fill: color.sky, size: 52 })
    S('mvcc', 'ser', () => {
      chip(ctx, '주문 7번 줄', 960, 190, { size: 44 })
      ;[
        ['옛 판', '100만', q._mvcc + 0.4, 440, '리포트가 보는 판'],
        ['새 판', '103만', q.ver, 1080, '새로 온 사람이 보는 판'],
      ].forEach(([a, b, at, x, who], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          card(ctx, { x, y: 290, w: 400, h: 230 }, a, b, { size: 60, tone: i ? color.ink : color.sky })
          layer(ctx, { alpha: on(q.see + i * 0.5) }, () => {
            arrow(ctx, [x + 200, 680], [x + 200, 540], 1, { width: 9, stroke: i ? color.ink : color.sky })
            text(ctx, who, x + 200, 740, { size: 42, weight: 800, align: 'center', fill: i ? color.ink : color.sky })
          })
        }),
      )
      arrow(ctx, [860, 405], [1060, 405], on(q.ver), { width: 9, stroke: color.gray })
    })
    S('ser', 'end', () => {
      const fail = t > q.fail
      const redo = t > q.again
      ;[
        ['READ COMMITTED', '문장마다 새로'],
        ['REPEATABLE READ', '처음 본 사진'],
        ['SERIALIZABLE', '차례로 한 것처럼'],
      ].forEach(([a, b], i) =>
        layer(ctx, { alpha: arrive(t, q._ser + 0.1 + i * 0.25) }, () => {
          const y = 590 - i * 200
          const w = 760 + (2 - i) * 170
          box(
            ctx,
            { x: 130, y, w, h: 170, r: 24 },
            { fill: i === 2 ? color.skySoft : color.white, stroke: i === 2 ? color.sky : color.faint, width: 6 },
          )
          text(ctx, a, 170, y + 75, { size: 46, font: MONO, weight: 700 })
          text(ctx, b, 170, y + 135, { size: 38, weight: 700, fill: color.gray })
        }),
      )
      layer(ctx, { alpha: on(q.strict) }, () => {
        card(ctx, { x: 1380, y: 200, w: 400, h: 170 }, '일 A', '성공', { size: 50 })
        card(ctx, { x: 1380, y: 440, w: 400, h: 170 }, '일 B', redo ? '다시 해서 성공' : fail ? '실패' : '', {
          size: 50,
          tone: fail && !redo ? color.warn : color.sky,
          fill: fail && !redo ? color.warnSoft : color.white,
        })
      })
    })
    note(ctx, t, '고장이 아니에요. 처음부터 다시', q.again, q._end - 0.3, { y: 845, fill: color.sky, size: 46 })
  },
  sounds: (q) => [
    { kind: 'thud', at: q.off },
    { kind: 'pop', at: q.sum },
    { kind: 'low', at: q.who },
    { kind: 'thud', at: q.diff },
    { kind: 'slide', at: q.photo },
    { kind: 'chime', at: q.ok },
    { kind: 'pop', at: q.ver, up: 1 },
    { kind: 'pop', at: q.see, up: 2 },
    { kind: 'thud', at: q.fail },
    { kind: 'chime', at: q.again },
  ],
})
