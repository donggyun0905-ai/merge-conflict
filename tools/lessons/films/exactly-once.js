// 교육 영상 "적어도 한 번과 멱등 컨슈머" 의 그림. 위는 토픽의 결제 메시지, 가운데는 컨슈머, 아래는 청구 장부:
// 받기 → 청구 → 커밋 → 커밋 전에 꺼지면 또 받음 (두 번 청구) → 커밋 먼저면 사라짐 → 번호를 적어 두고 넘어감.
import script from './exactly-once.script.js'
import {
  MONO,
  arrive,
  arrow,
  box,
  chip,
  color,
  layer,
  mix,
  note,
  pop,
  rules,
  teacher,
  text,
  timers,
  W,
} from '../draw.js'

export { script }
export const images = {
  jiyoon: 'src/assets/sprites/jiyoon-neutral.webp',
  jiyoonSmile: 'src/assets/sprites/jiyoon-smile.webp',
}

export function cues(c) {
  const w = c.word
  return {
    twice: w('six', '두 번'),
    six: w('six', '여섯'),
    normal: c.from('normal') - 0.3,
    take: w('normal', '받아서'),
    charge: w('normal', '청구하고'),
    commit: w('normal', '커밋해요'),
    crash: c.from('crash'),
    charge2: w('crash', '청구를'),
    off: w('crash', '꺼지면'),
    again: c.from('again') - 0.1,
    from: w('again', '마지막'),
    dup: w('again', '방금'),
    least: c.from('least') - 0.1,
    name: w('least', '적어도'),
    noLoss: w('least', '빠지지는'),
    flip: c.from('flip') - 0.2,
    off2: w('flip', '꺼지면'),
    gone: w('flip', '그냥'),
    key: c.from('key') - 0.2,
    note: w('key', '결제 번호를'),
    skip: c.from('skip') - 0.1,
    pass: w('skip', '넘어가요'),
    idem: w('skip', '멱등'),
    tx: c.from('tx') - 0.1,
    one: w('tx', '한 트랜잭션'),
    apart: w('tx', '따로'),
    bye: c.from('end') - 0.4,
    r1: c.from('end') + 0.2,
    r2: w('end', '처음부터'),
    total: c.total,
  }
}

const IDS = ['p1', 'p2', 'p3', 'p4']
const MX = (i) => 560 + i * 270
const TOP = 170

/** One message on the topic. */
function msg(ctx, x, y, id, { tone = color.ink, w = 220 } = {}) {
  box(ctx, { x: x - w / 2, y, w, h: 100, r: 18 }, { fill: color.white, stroke: tone, width: 5, shadow: true })
  text(ctx, id, x, y + 65, { size: 42, font: MONO, weight: 700, align: 'center', fill: tone })
}

/** The topic, the consumer and the ledger; `s` says what this run has done so far. */
function run(ctx, s) {
  text(ctx, '결제 토픽', 110, TOP + 64, { size: 38, weight: 800, fill: color.gray })
  IDS.forEach((id, i) => msg(ctx, MX(i), TOP, id, { tone: i === 1 ? color.sky : color.gray }))
  // The commit mark: everything left of it is done.
  const cx = MX(s.offset) + 135
  box(ctx, { x: cx - 5, y: TOP - 34, w: 10, h: 168, r: 5 }, { fill: color.ink })
  text(ctx, '커밋', cx, TOP - 48, { size: 32, weight: 800, align: 'center' })

  box(
    ctx,
    { x: 110, y: 420, w: 480, h: 280, r: 28 },
    {
      fill: s.off > 0.5 ? '#e6eaee' : color.white,
      stroke: s.off > 0.5 ? color.warn : color.sky,
      width: 6,
      shadow: true,
    },
  )
  text(ctx, '컨슈머', 350, 492, { size: 44, weight: 800, align: 'center', fill: s.off > 0.5 ? color.gray : color.ink })
  if (s.off > 0.5) chip(ctx, '꺼짐', 350, 590, { size: 48, fill: color.warn })
  else if (s.hold > 0)
    layer(ctx, { alpha: s.hold }, () => msg(ctx, 350, mix(TOP, 545, s.hold), 'p2', { tone: color.sky }))
  arrow(ctx, [610, 560], [800, 560], s.charge)
  layer(ctx, { alpha: s.charge }, () =>
    text(ctx, '청구', 705, 522, { size: 34, weight: 700, align: 'center', fill: color.sky }),
  )
  box(ctx, { x: 820, y: 420, w: 990, h: 280, r: 28 }, { fill: color.white, stroke: color.faint, shadow: true })
  text(ctx, '청구 장부', 860, 484, { size: 38, weight: 800, fill: color.gray })
  s.ledger.forEach(([id, a, tone, label], i) =>
    layer(ctx, { alpha: a }, () => {
      const x = 860 + i * 310
      box(
        ctx,
        { x, y: 530, w: 285, h: 120, r: 18 },
        { fill: tone === color.warn ? color.warnSoft : color.skySoft, stroke: tone, width: 5 },
      )
      text(ctx, id, x + 28, 606, { size: 42, font: MONO, weight: 700, fill: tone })
      text(ctx, label, x + 260, 604, { size: 34, weight: 700, align: 'right', fill: tone })
    }),
  )
}

export function draw(ctx, t, q, img) {
  ctx.fillStyle = color.paper
  ctx.fillRect(0, 0, W, 1080)
  const { on, during } = timers(t)
  const bye = on(q.bye, 0.8)

  // ── The complaint ──
  layer(ctx, { alpha: 1 - on(q.normal, 0.4) }, () => {
    box(ctx, { x: 160, y: 230, w: 960, h: 340, r: 28 }, { fill: color.white, stroke: color.faint, shadow: true })
    text(ctx, '카드 결제 내역', 210, 305, { size: 38, weight: 700, fill: color.gray })
    const line = (y, time, warn, a) =>
      layer(ctx, { alpha: a }, () => {
        if (warn) box(ctx, { x: 190, y: y - 58, w: 900, h: 86, r: 14 }, { fill: color.warnSoft })
        text(ctx, time, 220, y, { size: 44, font: MONO, weight: 600, fill: warn ? color.warn : color.ink })
        text(ctx, '12,900원', 1060, y, { size: 48, weight: 800, align: 'right', fill: warn ? color.warn : color.ink })
      })
    line(405, '02:09', false, on(0.3))
    line(510, '02:13', true, on(q.twice))
    layer(ctx, { alpha: on(q.six), scale: pop(t, q.six), x: 640, y: 680 }, () =>
      chip(ctx, '민원 6건', 640, 680, { size: 52, fill: color.warn }),
    )
  })

  const S = color.sky
  const G = color.gray
  // ── Charge, then commit; and switched off in between ──
  layer(ctx, { alpha: during(q.normal + 0.2, q.flip, 0.45) }, () => {
    const second = t >= q.crash
    if (!second)
      run(ctx, {
        offset: on(q.commit, 0.6),
        hold: on(q.take, 0.6),
        off: 0,
        charge: on(q.charge, 0.5),
        ledger: [
          ['p1', 1, G, '한 번'],
          ['p2', on(q.charge + 0.4), S, '한 번'],
        ],
      })
    else {
      const back = t > q.again
      run(ctx, {
        offset: 0,
        hold: back ? on(q.from + 0.4, 0.7) : 1,
        off: during(q.off, q.again, 0.2),
        charge: back ? on(q.dup, 0.5) : on(q.charge2, 0.5),
        ledger: [
          ['p1', 1, G, '한 번'],
          ['p2', on(q.charge2 + 0.4), S, '청구'],
          ['p2', on(q.dup + 0.5), color.warn, '또 청구'],
        ],
      })
    }
  })
  note(ctx, t, '여기까지 했다고 표시', q.commit, q.crash, { fill: S, y: 800 })
  note(ctx, t, '청구는 했는데, 커밋을 못 했어요', q.off, q.again, { fill: color.warn, y: 800 })
  note(ctx, t, '커밋한 다음 자리부터 다시', q.from, q.least, { fill: color.warn, y: 800 })
  note(ctx, t, '적어도 한 번 (at least once)', q.name, q.noLoss, { size: 50, y: 800 })
  note(ctx, t, '빠지지 않는다 · 겹칠 수는 있다', q.noLoss, q.flip, { size: 50, y: 800 })

  // ── Commit first ──
  layer(ctx, { alpha: during(q.flip + 0.2, q.key, 0.45) }, () =>
    run(ctx, {
      offset: on(q.flip + 0.6, 0.6),
      hold: 1,
      off: on(q.off2, 0.2),
      charge: 0,
      ledger: [
        ['p1', 1, G, '한 번'],
        ['p2', on(q.gone), color.warn, '없음'],
      ],
    }),
  )
  note(ctx, t, '커밋은 지났는데 청구가 없어요: 사라진 메시지', q.gone, q.key, { fill: color.warn, y: 800 })

  // ── Remember the number ──
  layer(ctx, { alpha: during(q.key + 0.2, q.tx, 0.45) }, () => {
    const p = on(q.skip + 0.3, 0.7)
    text(ctx, '또 온 메시지', 330, 270, { size: 38, weight: 800, align: 'center', fill: G })
    msg(ctx, 330, 330, 'p2', { tone: S, w: 260 })
    arrow(ctx, [480, 380], [700, 380], p)
    box(ctx, { x: 720, y: 210, w: 480, h: 480, r: 28 }, { fill: color.white, stroke: S, width: 6, shadow: true })
    text(ctx, '이미 한 결제 번호', 960, 280, { size: 40, weight: 800, align: 'center' })
    ;['p1', 'p2'].forEach((id, i) =>
      layer(ctx, { alpha: arrive(t, q.note + i * 0.35) }, () => {
        const y = 330 + i * 130
        const hit = i === 1 ? on(q.skip + 0.9) : 0
        box(ctx, { x: 770, y, w: 380, h: 106, r: 18 }, { fill: hit > 0.5 ? S : color.skySoft })
        text(ctx, id, 960, y + 70, {
          size: 46,
          font: MONO,
          weight: 700,
          align: 'center',
          fill: hit > 0.5 ? color.white : color.ink,
        })
      }),
    )
    const ok = on(q.pass)
    arrow(ctx, [1220, 380], [1420, 380], ok, { stroke: G, dash: [18, 16] })
    layer(ctx, { alpha: ok, scale: pop(t, q.pass), x: 1610, y: 380 }, () =>
      chip(ctx, '넘어가요', 1610, 380, { size: 52, fill: S }),
    )
    layer(ctx, { alpha: ok }, () =>
      text(ctx, '청구는 그대로 한 번', 1610, 480, { size: 38, weight: 700, align: 'center', fill: G }),
    )
  })
  note(ctx, t, '멱등: 여러 번 해도 결과가 한 번과 같다', q.idem, q.tx, { fill: S, y: 800, size: 46 })

  // ── In the same transaction ──
  layer(ctx, { alpha: during(q.tx + 0.2, q.bye, 0.45) }, () => {
    const lone = on(q.apart, 0.5)
    const card = (x, a, b) => {
      box(ctx, { x, y: 330, w: 560, h: 240, r: 26 }, { fill: color.white, stroke: S, width: 6, shadow: true })
      text(ctx, a, x + 280, 430, { size: 48, weight: 800, align: 'center' })
      text(ctx, b, x + 280, 505, { size: 36, font: MONO, align: 'center', fill: G })
    }
    layer(ctx, { alpha: on(q.one, 0.5) * (1 - lone) }, () => {
      box(ctx, { x: 260, y: 270, w: 1400, h: 360, r: 34 }, { stroke: S, width: 8, dash: [24, 16] })
      chip(ctx, '트랜잭션 하나', 960, 270, { size: 44, fill: S })
    })
    card(mix(340, 250, lone), '청구하기', 'charges')
    card(mix(1020, 1110, lone), '번호 적기', 'processed')
    layer(ctx, { alpha: lone, scale: pop(t, q.apart), x: 960, y: 450 }, () =>
      chip(ctx, '꺼지면?', 960, 450, { size: 44, fill: color.warn }),
    )
  })
  note(ctx, t, '둘 다 남거나, 둘 다 안 남아요', q.one + 0.4, q.apart, { fill: S, y: 760 })
  note(ctx, t, '따로 적으면 청구만 남을 수 있어요', q.apart + 0.4, q.bye, { fill: color.warn, y: 760 })

  rules(ctx, t, [
    { at: q.r1, head: '메시지는', word: '두 번 올 수 있다', code: 'at least once' },
    { at: q.r2, head: '그래서', word: '두 번 와도 같게', code: '번호를 청구와 한 트랜잭션에' },
  ])
  teacher(
    ctx,
    t,
    bye > 0 ? img.jiyoonSmile : img.jiyoon,
    '서지윤 · 스트리밍 담당',
    bye > 0 ? bye : 1 - on(q.normal, 0.7),
  )
}
export const poster = (q) => q.dup + 1.2

export function sounds(q) {
  return [
    { kind: 'pop', at: 0.3 },
    { kind: 'thud', at: q.twice },
    { kind: 'low', at: q.six },
    { kind: 'slide', at: q.take },
    { kind: 'pop', at: q.charge + 0.4 },
    { kind: 'chime', at: q.commit + 0.3, soft: true },
    { kind: 'pop', at: q.charge2 + 0.4 },
    { kind: 'thud', at: q.off },
    { kind: 'slide', at: q.from + 0.4 },
    { kind: 'low', at: q.dup + 0.5 },
    { kind: 'pop', at: q.name },
    { kind: 'slide', at: q.flip + 0.6 },
    { kind: 'thud', at: q.off2 },
    { kind: 'low', at: q.gone },
    { kind: 'tick', at: q.note },
    { kind: 'tick', at: q.note + 0.35 },
    { kind: 'slide', at: q.skip + 0.3 },
    { kind: 'chime', at: q.pass },
    { kind: 'pop', at: q.one, up: 2 },
    { kind: 'low', at: q.apart },
    { kind: 'pop', at: q.r1 },
    { kind: 'pop', at: q.r2, up: 3 },
  ]
}
export const music = (q) => [
  { from: 0, mood: 'calm' },
  { from: q.off, mood: 'held' },
  { from: q.note, mood: 'open' },
]
