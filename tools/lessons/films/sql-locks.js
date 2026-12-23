// 교육 영상 "잠금과 교착" 의 그림: 계좌 두 줄이 가운데 남고 A · B 가 양쪽에서 잡아요 → 고리 → 취소 → 같은 순서 → 버전 → 건너뛰기.
import script from './sql-locks.script.js'
import { MONO, arrive, arrow, box, chip, color, dot, layer, note, text } from '../draw.js'
import { code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

const who = (ctx, x, s, tone = color.ink) => {
  dot(ctx, x, 450, 95, tone)
  text(ctx, s, x, 474, { size: 68, weight: 800, align: 'center', fill: color.white })
}
/** Two rows in the middle; `held` = the owner's name of each, or ''. */
const rows = (ctx, held) =>
  ['계좌 1번', '계좌 2번'].forEach((s, i) => {
    const y = 250 + i * 270
    box(
      ctx,
      { x: 740, y, w: 440, h: 150, r: 24 },
      {
        fill: held[i] ? color.skySoft : color.white,
        stroke: held[i] ? color.sky : color.faint,
        width: 7,
        shadow: true,
      },
    )
    text(ctx, s, 960, y + 92, { size: 52, weight: 800, align: 'center' })
    if (held[i]) chip(ctx, `잠김: ${held[i]}`, 960, y, { size: 32, fill: color.sky })
  })
const L = [370, 450]
const R = [1550, 450]
const hook = (ctx, from, row, p, wait) =>
  arrow(
    ctx,
    [from[0] + (from === L ? 110 : -110), from[1] + (row ? 40 : -40)],
    [from === L ? 725 : 1195, 325 + row * 270],
    p,
    {
      width: 10,
      stroke: wait ? color.warn : color.sky,
      ...(wait ? { dash: [22, 16] } : {}),
    },
  )

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '윤성호 · DBA',
  title: ['송금 두 건이', '서로를 기다려요'],
  cues: (w) => ({
    wait: w('lock', '다음'),
    fine: w('lock', '여기까지는'),
    a1: w('dead', '일 번을 잡고'),
    b2: w('dead', '비는'),
    ring: w('dead', '일 번을 기다리면,'),
    name: w('dead', '그게 바로'),
    cancel: w('kill', '한쪽을'),
    redo: w('kill', '취소된'),
    small: w('order', '번호가'),
    noring: w('order', '고리가'),
    ver: w('opt', '버전을'),
    reread: w('opt', '다시'),
    hop: w('skip', '건너뛰고'),
  }),
  rules: [
    ['순서를', '잠그는', '순서를 맞추기', '번호가 작은 것부터'],
    ['짧게', '잠근 채로', '오래 있지 않기', 'lock_timeout'],
    ['실패하면', '실패하면', '처음부터 다시', 'deadlock detected'],
  ],
  turn: 'kill',
  hard: 'dead',
  poster: (q) => q.name,
  body(ctx, t, q, { on, S }) {
    S('ask', 'lock', () => {
      ;['A: 1번에서 2번으로', 'B: 2번에서 1번으로'].forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, 0.9 + i * 0.5) }, () =>
          card(ctx, { x: 120, y: 460 + i * 200, w: 760, h: 160 }, s, t > 3 ? '기다리는 중' : '', {
            size: 50,
            tone: t > 3 ? color.warn : color.sky,
            fill: t > 3 ? color.warnSoft : color.white,
          }),
        ),
      )
    })
    S('lock', 'dead', () => {
      rows(ctx, ['A', ''])
      who(ctx, L[0], 'A')
      hook(ctx, L, 0, on(q._lock + 0.4), false)
      layer(ctx, { alpha: on(q.wait) }, () => who(ctx, R[0], 'B'))
      hook(ctx, R, 0, on(q.wait + 0.3), true)
    })
    note(ctx, t, '차례를 기다릴 뿐, 정상이에요', q.fine, q._dead, { y: 800, fill: color.sky, size: 46 })
    S('dead', 'order', () => {
      const cut = t > q.cancel
      rows(ctx, [t > q.a1 ? 'A' : '', t > q.b2 && !cut ? 'B' : cut ? 'A' : ''])
      who(ctx, L[0], 'A')
      who(ctx, R[0], 'B', cut ? color.gray : color.ink)
      hook(ctx, L, 0, on(q.a1), false)
      if (!cut) {
        hook(ctx, R, 1, on(q.b2), false)
        hook(ctx, R, 0, on(q.ring), true)
      }
      hook(ctx, L, 1, on(q.a1 + 1), !cut)
      layer(ctx, { alpha: on(q.cancel) }, () => chip(ctx, '취소됨', R[0], 610, { size: 40, fill: color.warn }))
    })
    note(ctx, t, '교착: 서로 기다리는 고리', q.name, q._kill, { y: 800, fill: color.warn, size: 48 })
    note(ctx, t, 'B 는 처음부터 다시 하면 돼요', q.redo, q._order, { y: 800, fill: color.sky, size: 46 })
    S('order', 'opt', () => {
      rows(ctx, ['A', 'A'])
      who(ctx, L[0], 'A')
      who(ctx, R[0], 'B')
      hook(ctx, L, 0, on(q.small), false)
      hook(ctx, L, 1, on(q.small + 0.6), false)
      hook(ctx, R, 0, on(q.small + 1), true)
      layer(ctx, { alpha: on(q.small) }, () =>
        ['먼저', '다음'].forEach((s, i) =>
          text(ctx, s, 960, 440 + i * 270, { size: 38, weight: 800, align: 'center', fill: color.sky }),
        ),
      )
    })
    note(ctx, t, 'B 는 첫 줄에서 기다릴 뿐이에요', q.noring, q._opt, { y: 800, fill: color.sky, size: 46 })
    S('opt', 'skip', () => {
      code(ctx, ['UPDATE items SET stock = 9, version = 8', 'WHERE id = 1 AND version = 7;'], 300, 220, 1320, {
        size: 46,
        hot: t > q.ver ? [1] : [],
      })
      layer(ctx, { alpha: on(q.reread - 0.6) }, () =>
        [
          ['1줄 바뀜', '성공', color.sky, color.white],
          ['0줄 바뀜', '누가 먼저 고쳤으니 다시 읽기', color.warn, color.warnSoft],
        ].forEach(([a, b, tone, fill], i) =>
          card(ctx, { x: 300 + i * 680, y: 530, w: 640, h: 220 }, a, b, { size: 54, tone, fill }),
        ),
      )
    })
    S('skip', 'end', () => {
      ;['일 1', '일 2', '일 3', '일 4'].forEach((s, i) => {
        const taken = i === 0 || (i === 1 && t > q.hop)
        card(ctx, { x: 200 + i * 390, y: 460, w: 350, h: 170 }, s, taken ? `일꾼 ${i ? 'B' : 'A'} 가 잡음` : '', {
          size: 54,
          tone: taken ? color.sky : color.faint,
          fill: taken ? color.skySoft : color.white,
        })
      })
      chip(ctx, '일꾼 A', 375, 330, { size: 40 })
      arrow(ctx, [375, 370], [375, 450], on(q._skip + 0.3), { width: 9 })
      layer(ctx, { alpha: on(q.hop - 0.8) }, () => chip(ctx, '일꾼 B', 765, 330, { size: 40 }))
      arrow(ctx, [765, 370], [765, 450], on(q.hop), { width: 9 })
      chip(ctx, 'FOR UPDATE SKIP LOCKED', 960, 760, { size: 44, font: MONO, fill: color.ink })
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 3 },
    { kind: 'tick', at: q._lock + 0.4 },
    { kind: 'pop', at: q.wait },
    { kind: 'tick', at: q.a1 },
    { kind: 'tick', at: q.b2, up: 1 },
    { kind: 'low', at: q.ring },
    { kind: 'thud', at: q.name },
    { kind: 'slide', at: q.cancel },
    { kind: 'chime', at: q.redo, soft: true },
    { kind: 'chime', at: q.noring },
    { kind: 'pop', at: q.ver },
    { kind: 'pop', at: q.reread, up: 1 },
    { kind: 'slide', at: q.hop },
  ],
})
