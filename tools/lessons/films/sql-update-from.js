// 교육 영상 "UPDATE FROM" 의 그림: 이력 표 → 회원 표와 짝짓기 → 두 줄인 함정 → 이번 사고만 → 먼저 보기.
import script from './sql-update-from.script.js'
import { arrive, arrow, box, chip, color, layer, note } from '../draw.js'
import { code } from '../interview.js'
import { lecture, table } from '../lecture.js'

export { script }

const NOW = [
  ['1', '김민지', 'vip'],
  ['2', '이도윤', 'vip'],
  ['3', '박서준', 'vip'],
]
const LOG = [
  ['1', 'basic', 'vip', 'batch', '02:10'],
  ['2', 'gold', 'vip', 'batch', '02:10'],
  ['3', 'silver', 'vip', 'batch', '02:10'],
]
const OLD = ['1', 'gold', 'basic', 'cs', '어제']

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '윤성호 · DBA',
  title: ['잘못 바뀐 등급,', '하나씩 고칠까요?'],
  cues: (w) => ({
    log: w('audit', '무엇을'),
    side: w('from', '옆 표를'),
    pair: w('join', '짝을'),
    move: w('join', '옛 등급을'),
    two: w('trap', '두 줄이에요'),
    who: w('trap', '아무도'),
    sift: w('only', '바꾼 사람과'),
    one: w('only', '한 명에'),
    see: w('check', '나란히'),
    go: w('check', '그때'),
  }),
  rules: [
    ['이력', '옆 표를 보며 고치기', 'UPDATE … FROM 이력', 'WHERE 회원 번호가 같은 줄'],
    ['한 명에', '짝짓기 전에', '한 명에 한 줄로', '바꾼 사람 · 시각으로 거르기'],
  ],
  turn: 'from',
  hard: 'trap',
  poster: (q) => q.move + 1.2,
  body(ctx, t, q, { on, S }) {
    S('ask', 'audit', () =>
      table(ctx, t, {
        x: 120,
        y: 450,
        cols: [200, 340, 360],
        head: ['번호', '이름', '지금 등급'],
        rows: NOW,
        at: 0.9,
        size: 44,
        rh: 88,
        tint: () => (t > 1.6 ? { fill: color.warnSoft, stroke: color.warn } : {}),
      }),
    )
    S('audit', 'from', () => {
      chip(ctx, '이력 표', 960, 210, { size: 44, fill: color.sky })
      table(ctx, t, {
        x: 260,
        y: 280,
        cols: [220, 300, 300, 300, 280],
        head: ['회원', '옛 등급', '새 등급', '바꾼 사람', '시각'],
        rows: LOG.map((r) => [...r]),
        at: q._audit + 0.2,
        size: 44,
        rh: 96,
      })
    })
    note(ctx, t, '옛 등급이 남아 있어요', q.log, q._from, { y: 820, fill: color.sky, size: 48 })
    S('from', 'check', () => {
      const trap = t > q._trap
      const rows = trap ? [...LOG, OLD] : LOG
      const done = t > q.move && !trap
      code(
        ctx,
        t > q.sift
          ? ['UPDATE … FROM 이력 h', "WHERE c.id = h.id AND h.actor = 'batch'"]
          : ['UPDATE customers c SET tier = h.old', 'FROM history h WHERE c.id = h.id'],
        340,
        110,
        1240,
        { size: 42, hot: [1] },
      )
      chip(ctx, '회원', 400, 370, { size: 38 })
      table(ctx, t, {
        x: 130,
        y: 415,
        cols: [130, 230, 220],
        head: ['번호', '이름', '등급'],
        rows: NOW.map((r, i) => [
          r[0],
          r[1],
          done ? LOG[i][1] : trap && i === 0 && t > q.who && t < q.one ? '?' : trap && t > q.one ? LOG[i][1] : r[2],
        ]),
        at: -1,
        size: 40,
        rh: 84,
        tint: (i) =>
          done || t > q.one
            ? { fill: color.skySoft, stroke: color.sky }
            : trap && i === 0 && t > q.two
              ? { fill: color.warnSoft, stroke: color.warn }
              : {},
      })
      layer(ctx, { alpha: arrive(t, q.side) }, () => {
        chip(ctx, '이력', 1430, 370, { size: 38, fill: color.sky })
        table(ctx, t, {
          x: 1070,
          y: 415,
          cols: [130, 220, 210, 180],
          head: ['회원', '옛 등급', '바꾼 이', '시각'],
          rows: rows.map((r) => [r[0], r[1], r[3], r[4]]),
          at: -1,
          size: 38,
          rh: 84,
          tint: (i) => (i === 3 ? (t > q.sift ? { alpha: 0.2 } : { fill: color.warnSoft, stroke: color.warn }) : {}),
        })
      })
      ;[0, 1, 2].forEach((i) =>
        arrow(ctx, [1055, 415 + 92 * (i + 1) + 36], [725, 415 + 92 * (i + 1) + 36], on(q.pair + i * 0.15), {
          width: 7,
        }),
      )
      if (trap)
        layer(ctx, { alpha: on(q.two) * (1 - on(q.sift)) }, () =>
          arrow(ctx, [1055, 415 + 92 * 4 + 36], [725, 415 + 92 + 60], 1, { width: 7, stroke: color.warn }),
        )
    })
    note(ctx, t, 'basic? gold? 어느 값일지 몰라요', q.who, q._only, { x: 430, y: 850, fill: color.warn, size: 42 })
    S('check', 'end', () => {
      table(ctx, t, {
        x: 410,
        y: 230,
        cols: [220, 300, 290, 290],
        head: ['번호', '이름', '지금', '되돌릴 값'],
        rows: NOW.map((r, i) => [r[0], r[1], r[2], LOG[i][1]]),
        at: q._check + 0.2,
        size: 46,
        rh: 96,
      })
      layer(ctx, { alpha: on(q.see) }, () =>
        box(ctx, { x: 922, y: 222, w: 596, h: 420, r: 20 }, { stroke: color.sky, width: 8 }),
      )
      layer(ctx, { alpha: arrive(t, q.go) }, () => chip(ctx, '맞으면 UPDATE', 960, 760, { size: 56, fill: color.sky }))
    })
  },
  sounds: (q) => [
    { kind: 'thud', at: 1.6 },
    { kind: 'pop', at: q.log },
    { kind: 'slide', at: q.side },
    { kind: 'slide', at: q.pair },
    { kind: 'chime', at: q.move },
    { kind: 'low', at: q.two },
    { kind: 'thud', at: q.who },
    { kind: 'tick', at: q.sift },
    { kind: 'chime', at: q.one },
    { kind: 'pop', at: q.go },
  ],
})
