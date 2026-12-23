// 교육 영상 "바꾸기" 의 그림: INSERT · UPDATE · DELETE → WHERE 를 빼먹음 → SELECT 먼저 → BEGIN · ROLLBACK → UNIQUE.
import script from './sql-change.script.js'
import { arrive, arrow, box, chip, color, layer, MONO, note, terminal, text } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

const ROWS = [
  ['1', '김민지', 'vip'],
  ['2', '이도윤', 'basic'],
  ['3', '박서준', 'basic'],
]
const NEW = ['4', '최하은', 'basic']
const ALL = [...ROWS, NEW]
/** Member rows; tierOf gives the shown tier, bad paints it as a mistake. */
const people = (ctx, x, y, tierOf, bad, rows = ROWS, hot = '', plain = false) =>
  rows.forEach((r, i) => {
    const b = bad(r)
    box(
      ctx,
      { x, y: y + i * 120, w: 780, h: 104, r: 16 },
      {
        fill: b ? color.warnSoft : r[0] === hot ? color.skySoft : color.white,
        stroke: b ? color.warn : color.faint,
        width: 4,
      },
    )
    text(ctx, r[0], x + 40, y + 70 + i * 120, { size: 46, fill: color.gray })
    text(ctx, r[1], x + 150, y + 70 + i * 120, { size: 50, weight: 700 })
    text(ctx, plain ? r[2] : tierOf(r), x + 500, y + 70 + i * 120, {
      size: 50,
      weight: 700,
      fill: b ? color.warn : color.ink,
    })
  })

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '윤성호 · DBA',
  title: ['한 명만 바꾸려다', '전 회원이 VIP'],
  cues: (w) => ({
    ins: w('insert', '새 줄을'),
    fix: w('update', '고치고'),
    del: w('update', '지워요'),
    all: w('all', '전부'),
    err: w('all', '에러도'),
    same: w('first', '같은 웨어로'),
    one: w('first', '한 줄이'),
    begin: w('tx', '비긴으로'),
    odd: w('tx', '숫자가'),
    back: w('tx', '롤백'),
    uniq: w('key', '유니크를'),
    stop: w('key', '표가'),
  }),
  rules: [
    ['바꾸기', '바꾸기 전에', 'SELECT 로 세어 보기', '같은 WHERE 로, 몇 줄인지'],
    ['운영에서는', '운영에서는', 'BEGIN 부터', '이상하면 ROLLBACK, 맞으면 COMMIT'],
  ],
  turn: 'first',
  hard: 'all',
  poster: (q) => q.all + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'insert', () => people(ctx, 120, 430, t > 2 ? () => 'vip' : (r) => r[2], (r) => t > 2 && r[2] !== 'vip'))
    S('insert', 'first', () => {
      const all = t > q._all
      const lines = all
        ? ['UPDATE customers', "SET tier = 'vip';"]
        : t > q.del - 0.3
          ? ['DELETE FROM customers', 'WHERE id = 4;']
          : t > q._update
            ? ['UPDATE customers', "SET tier = 'vip'", 'WHERE id = 2;']
            : ['INSERT INTO customers', "VALUES (4, '최하은', 'basic');"]
      code(ctx, lines, 90, 250, 830, { size: 44, hot: all ? [1] : [lines.length - 1] })
      const fixed = t > q.fix
      people(
        ctx,
        1010,
        240,
        (r) => (all || (r[0] === '2' && fixed) ? 'vip' : r[2]),
        () => all && t > q.all,
        all ? ALL : t > q.del ? ROWS : t > q.ins ? [...ROWS, NEW] : ROWS,
        !all && fixed && t < q.del ? '2' : !all && t > q.ins && t < q._update ? '4' : '',
        all && t < q.all,
      )
      if (all)
        layer(ctx, { alpha: arrive(t, q._all + 0.4) }, () =>
          chip(ctx, 'WHERE 가 없어요', 505, 560, { size: 50, fill: color.warn }),
        )
      note(ctx, t, 'UPDATE 48210', q.err, q._first, { x: 505, y: 740, fill: color.ink, size: 52 })
    })
    S('first', 'tx', () => {
      code(ctx, ['SELECT count(*) FROM customers', 'WHERE id = 2;'], 110, 230, 960, { size: 44, hot: [1] })
      arrow(ctx, [1090, 320], [1190, 320], on(q.one - 0.3), { width: 10 })
      layer(ctx, { alpha: arrive(t, q.one) }, () =>
        card(ctx, { x: 1210, y: 220, w: 520, h: 200 }, '1줄', '맞아요', { size: 80 }),
      )
      layer(ctx, { alpha: arrive(t, q.one + 0.9) }, () =>
        code(ctx, ["UPDATE customers SET tier = 'vip'", 'WHERE id = 2;'], 110, 560, 960, { size: 44, hot: [1] }),
      )
      arrow(ctx, [550, 430], [550, 540], on(q.one + 0.9), { width: 10 })
    })
    S('tx', 'key', () =>
      terminal(ctx, t, {
        x: 310,
        y: 210,
        w: 1300,
        size: 48,
        prompt: '=> ',
        rows: [
          { cmd: 'BEGIN;', at: q.begin },
          { cmd: "UPDATE customers SET tier = 'vip';", at: q.begin + 0.7 },
          { out: 'UPDATE 48210', at: q.odd, warn: true },
          { cmd: 'ROLLBACK;', at: q.back },
          { out: 'ROLLBACK', at: q.back + 0.6 },
        ],
      }),
    )
    note(ctx, t, '없던 일이 됐어요', q.back + 0.7, q._key, { y: 830, fill: color.sky, size: 50 })
    S('key', 'end', () => {
      layer(ctx, { alpha: arrive(t, q._key + 0.2) }, () =>
        card(ctx, { x: 160, y: 300, w: 640, h: 200 }, '주문 1001', '이미 있는 줄', { size: 60 }),
      )
      const p = on(q._key + 0.9, 0.7)
      const hit = t > q.stop
      layer(ctx, { alpha: p }, () =>
        card(
          ctx,
          { x: 1180 - (hit ? 0 : p * 120), y: 300, w: 580, h: 200 },
          '주문 1001',
          hit ? '거절: 겹치는 번호' : '한 번 더 넣기',
          { size: 60, tone: color.warn, fill: hit ? color.warnSoft : color.white },
        ),
      )
      layer(ctx, { alpha: arrive(t, q.uniq) }, () => {
        box(ctx, { x: 930, y: 230, w: 22, h: 340, r: 11 }, { fill: color.ink })
        chip(ctx, 'UNIQUE (order_id)', 941, 670, { size: 52, font: MONO })
      })
    })
  },
  sounds: (q) => [
    { kind: 'thud', at: 2 },
    { kind: 'pop', at: q.ins },
    { kind: 'tick', at: q.fix },
    { kind: 'low', at: q.del },
    { kind: 'thud', at: q.all },
    { kind: 'chime', at: q.one },
    { kind: 'low', at: q.odd },
    { kind: 'chime', at: q.back + 0.6 },
    { kind: 'pop', at: q.uniq },
    { kind: 'thud', at: q.stop },
  ],
})
