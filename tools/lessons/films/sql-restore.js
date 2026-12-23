// 교육 영상 "트랜잭션과 백업" 의 그림. 왼쪽은 셸, 오른쪽은 회원 표:
// WHERE 없는 DELETE → BEGIN 으로 연습장 → 0명 → ROLLBACK → COMMIT 은 확정 → 백업 120 + 오늘 3 = 123.
import script from './sql-restore.script.js'
import {
  MONO,
  arrive,
  arrow,
  box,
  chip,
  color,
  layer,
  note,
  place,
  pop,
  rules,
  teacher,
  terminal,
  text,
  timers,
  W,
} from '../draw.js'

export { script }
export const images = {
  sungho: 'src/assets/sprites/sungho-neutral.webp',
  sunghoSmile: 'src/assets/sprites/sungho-smile.webp',
}

export function cues(c) {
  const w = c.word
  return {
    want: 0.4,
    where: w('gone', '웨어를'),
    gone: w('gone', '회원이'),
    tx: c.from('begin') - 0.2,
    begin: w('begin', '비긴부터'),
    draft: w('draft', '연습장에'),
    others: w('draft', '다른'),
    del: c.from('check'),
    count: w('check', '몇 명이'),
    zero: w('check', '영 명'),
    back: c.from('rollback'),
    undone: w('rollback', '모두'),
    right: c.from('commit') - 0.1,
    commit: w('commit', '커밋'),
    real: w('commit', '진짜로'),
    never: w('commit', '이제는'),
    late: c.from('backup') - 0.2,
    file: w('backup', '어젯밤'),
    n120: w('backup', '백이십'),
    three: c.from('morning'),
    log: w('morning', '가입 기록'),
    sum: c.to('morning') - 0.6,
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.1,
    r2: w('end', '확인'),
    r3: w('end', '커밋'),
    total: c.total,
  }
}

/** The members as a block of little people-dots; `left` is the share still there. */
function crowd(ctx, x, y, left, tone = color.sky) {
  const n = 40
  for (let i = 0; i < n; i++) {
    const on = i < Math.round(left * n)
    box(
      ctx,
      { x: x + (i % 10) * 62, y: y + Math.floor(i / 10) * 62, w: 46, h: 46, r: 12 },
      on ? { fill: tone } : { stroke: color.faint, width: 4 },
    )
  }
}

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const { on, during } = timers(t)
  const bye = on(q.bye, 0.8)

  // ── The accident ──
  layer(ctx, { alpha: 1 - on(q.tx, 0.4) }, () => {
    terminal(ctx, t, {
      x: 90,
      y: 230,
      w: 1180,
      size: 40,
      prompt: 'commute=#',
      rows: [
        { cmd: 'DELETE FROM members;', at: q.want },
        { out: 'DELETE 123', at: q.gone, warn: true },
      ],
    })
    layer(ctx, { alpha: on(q.where) }, () => {
      text(ctx, '하려던 것', 90, 500, { size: 34, weight: 700, fill: color.gray })
      text(ctx, 'DELETE FROM members', 90, 565, { size: 42, font: MONO, weight: 600, fill: color.gray })
      chip(ctx, 'WHERE id = 57', 610, 552, { align: 'left', size: 42, font: MONO, fill: color.warn })
    })
    layer(ctx, { alpha: on(q.gone), scale: pop(t, q.gone), x: 680, y: 720 }, () =>
      chip(ctx, '회원 123명이 모두 사라짐', 680, 720, { size: 48, fill: color.warn }),
    )
  })

  // ── Inside a transaction: the draft on the left, the real table on the right ──
  const stage = during(q.tx + 0.2, q.late, 0.5)
  layer(ctx, { alpha: stage }, () => {
    const open = on(q.begin, 0.5)
    const wiped = during(q.del + 0.7, q.undone, 0.5)
    const right = on(q.right + 0.2)
    const real = on(q.real)
    layer(ctx, { alpha: 0.25 + open * 0.75 }, () =>
      place(ctx, { x: 100, y: 330, w: 800, h: 440 }, '내 연습장', { size: 38, tone: color.sky, lit: open }),
    )
    place(ctx, { x: 1020, y: 330, w: 800, h: 440 }, '진짜 회원 표', { size: 38, tone: color.ink })
    layer(ctx, { alpha: open }, () => crowd(ctx, 195, 450, right > 0 ? 39 / 40 : 1 - wiped))
    crowd(ctx, 1115, 450, real > 0.5 ? 39 / 40 : 1, color.ink)
    const mine = right > 0 ? 122 : Math.round(123 * (1 - wiped))
    layer(ctx, { alpha: open }, () =>
      text(ctx, `${mine}명`, 500, 745, { size: 44, weight: 800, align: 'center', fill: mine ? color.sky : color.warn }),
    )
    text(ctx, `${real > 0.5 ? 122 : 123}명`, 1420, 745, { size: 44, weight: 800, align: 'center' })
    layer(ctx, { alpha: on(q.commit) }, () => arrow(ctx, [912, 550], [1008, 550], on(q.commit, 0.6)))
  })
  const shell = (from, to, rows) => {
    const a = arrive(t, from, 0.4) * (1 - on(to, 0.3))
    if (a > 0)
      layer(ctx, { alpha: a }, () => terminal(ctx, t, { x: 260, y: 60, w: 1400, size: 38, rows, prompt: 'commute=#' }))
  }
  shell(q.begin - 0.2, q.del - 0.1, [{ cmd: 'BEGIN;', at: q.begin }])
  shell(q.del, q.back - 0.1, [
    { cmd: 'DELETE FROM members;', at: q.del + 0.1 },
    { cmd: 'SELECT COUNT(*) FROM members;', at: q.count },
    { out: '0', at: q.zero, warn: true },
  ])
  shell(q.back, q.right - 0.1, [{ cmd: 'ROLLBACK;', at: q.back + 0.2 }])
  shell(q.right, q.late - 0.1, [
    { cmd: 'DELETE FROM members WHERE id = 57;', at: q.right + 0.1 },
    { cmd: 'COMMIT;', at: q.commit },
  ])
  note(ctx, t, '다른 사람에게는 그대로 123명', q.others, q.del, { x: 1420, y: 850, size: 38 })
  note(ctx, t, 'COMMIT 전이라 아직 되돌릴 수 있어요', q.zero + 0.5, q.back, { fill: color.warn, y: 850 })
  note(ctx, t, 'BEGIN 하기 전으로', q.undone, q.right, { fill: color.sky, x: 500, y: 850 })
  note(ctx, t, 'COMMIT 한 뒤에는 되돌릴 수 없어요', q.never, q.late, { fill: color.warn, y: 850 })

  // ── From the backup ──
  const save = during(q.late + 0.2, q.bye, 0.5)
  layer(ctx, { alpha: save }, () => {
    const card = (x, w, from, name, code, n, tone) =>
      layer(ctx, { alpha: on(from), scale: pop(t, from, 0.5), x: x + w / 2, y: 400 }, () => {
        box(ctx, { x, y: 230, w, h: 350, r: 26 }, { fill: color.white, stroke: tone, width: 6, shadow: true })
        text(ctx, name, x + w / 2, 310, { size: 40, weight: 800, align: 'center' })
        text(ctx, code, x + w / 2, 362, { size: 28, font: MONO, align: 'center', fill: color.gray })
        text(ctx, n, x + w / 2, 510, { size: 120, weight: 800, align: 'center', fill: tone })
      })
    card(110, 480, q.file, '어젯밤 백업', 'members_backup_1203', '120', color.sky)
    layer(ctx, { alpha: on(q.three) }, () =>
      text(ctx, '+', 655, 440, { size: 100, weight: 700, align: 'center', fill: color.gray }),
    )
    card(720, 480, q.three + 0.2, '그 뒤에 가입', '가입 기록 (로그)', '3', color.sky)
    layer(ctx, { alpha: on(q.sum) }, () =>
      text(ctx, '=', 1265, 440, { size: 100, weight: 700, align: 'center', fill: color.gray }),
    )
    card(1330, 480, q.sum + 0.1, '되살린 회원', 'members', '123', color.ink)
  })
  note(ctx, t, '이제 ROLLBACK 은 안 돼요', q.late + 0.3, q.three, { fill: color.warn, y: 740 })
  note(ctx, t, '백업에는 백업한 때까지만 있어요', q.three + 0.4, q.bye, { y: 740 })

  rules(ctx, t, [
    { at: q.r1, head: '1. 시작', word: 'BEGIN', mono: true },
    { at: q.r2, head: '2. 숫자 확인', word: 'SELECT COUNT(*)', mono: true },
    { at: q.r3, head: '3. 맞으면 확정', word: 'COMMIT', mono: true },
  ])
  teacher(ctx, t, bye > 0 ? img.sunghoSmile : img.sungho, '윤성호 · DBA', bye > 0 ? bye : 1 - on(q.tx, 0.7))
}
export const poster = (q) => q.zero + 1

export function sounds(q) {
  return [
    { kind: 'type', at: q.want, letters: 20 },
    { kind: 'thud', at: q.gone },
    { kind: 'type', at: q.begin, letters: 6 },
    { kind: 'pop', at: q.draft },
    { kind: 'type', at: q.del + 0.1, letters: 20 },
    { kind: 'low', at: q.del + 0.8 },
    { kind: 'type', at: q.count, letters: 28 },
    { kind: 'thud', at: q.zero },
    { kind: 'type', at: q.back + 0.2, letters: 9 },
    { kind: 'chime', at: q.undone, soft: true },
    { kind: 'type', at: q.right + 0.1, letters: 30 },
    { kind: 'slide', at: q.commit },
    { kind: 'low', at: q.never },
    { kind: 'pop', at: q.file },
    { kind: 'pop', at: q.three + 0.2, up: 2 },
    { kind: 'chime', at: q.sum + 0.1 },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 2 },
    { kind: 'pop', at: q.r3, up: 4 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.gone, mood: 'held' },
  { from: q.undone, mood: 'open' },
  { from: q.late, mood: 'calm' },
]
