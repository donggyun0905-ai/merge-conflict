// 면접 11 "트랜잭션과 동시성" 의 그림: 송금 둘을 묶기 → 마지막 한 개를 두 명이 → 방법 셋 → 교착과 순서.
import script from './iv-transaction.script.js'
import { MONO, arrive, arrow, box, chip, color, layer, note, popIn, text } from '../draw.js'
import { code, interview, ways } from '../interview.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = interview({
  script,
  name: '윤성호 · DBA',
  question: ['트랜잭션이 뭔가요?'],
  weak: { text: '원자성, 일관성, 격리성, 지속성…', word: '네 글자를' },
  rail: [
    ['send', '왜 묶나'],
    ['next', '동시에 오면'],
    ['lock', '방법 셋'],
    ['dead', '조심할 것'],
  ],
  bones: [
    ['묶는', '묶는 이유', '다 되거나, 없던 일이거나'],
    ['부딪히는', '부딪히는 경우', '마지막 한 개를 둘이'],
    ['고른', '고른 방법', '잠그기 · 버전 · 한 문장'],
  ],
  turn: 'lock',
  cues: (w) => ({
    minus: w('send', '만 원을'),
    plus: w('send', '친구'),
    off: w('send', '빼기만'),
    tie: w('all', '하나로'),
    none: w('all', '아예'),
    two: w('next', '두 명이'),
    read: w('both', '둘 다 한 개'),
    buy: w('both', '둘 다 사요'),
    wait: w('lock', '기다려요'),
    often: w('lock', '자주'),
    ver: w('version', '버전'),
    rare: w('version', '드물게'),
    one: w('atomic', '한 문장'),
    easy: w('atomic', '단순한'),
    stuck: w('dead', '서로'),
    order: w('dead', '잠그는 순서'),
  }),
  body(ctx, t, q, { on, S }) {
    S('send', 'next', () => {
      const undo = on(q.none, 0.6)
      const out = on(q.minus, 0.5) * (1 - undo)
      const tie = on(q.tie)
      if (tie > 0)
        layer(ctx, { alpha: tie }, () => {
          box(
            ctx,
            { x: 150, y: 210, w: 1620, h: 460, r: 36 },
            { fill: '#e9f5fd', stroke: color.sky, width: 7, dash: [24, 16] },
          )
          chip(ctx, '트랜잭션', 960, 210, { size: 44, fill: color.sky })
        })
      const acct = (x, head, won, tone) => {
        box(ctx, { x, y: 300, w: 560, h: 270, r: 28 }, { fill: color.white, stroke: tone, width: 6, shadow: true })
        text(ctx, head, x + 280, 385, { size: 46, weight: 700, align: 'center', fill: color.gray })
        text(ctx, `${Math.round(won).toLocaleString('en-US')}원`, x + 280, 505, {
          size: 76,
          font: MONO,
          weight: 700,
          align: 'center',
        })
      }
      acct(220, '내 통장', 50000 - 10000 * out, out > 0.5 ? color.sky : color.faint)
      acct(1140, '친구 통장', 20000, color.faint)
      const broken = on(q.off)
      arrow(ctx, [800, 435], [1120, 435], on(q.plus - 0.3), {
        stroke: broken > 0.5 ? color.faint : color.sky,
        width: 10,
      })
      popIn(ctx, t, q.off, 960, 435, () =>
        layer(ctx, { alpha: 1 - undo }, () => chip(ctx, '꺼짐', 960, 435, { size: 46 })),
      )
    })
    note(ctx, t, '만 원이 사라졌어요', q.off + 0.6, q._all, { y: 780, fill: color.warn, size: 50 })
    note(ctx, t, '없던 일로: 5만 원 그대로', q.none + 0.3, q._next, { y: 780, fill: color.sky, size: 50 })

    S('next', 'lock', () => {
      const buyer = (x, s, i) => {
        layer(ctx, { alpha: arrive(t, q.two + i * 0.25) }, () => {
          box(
            ctx,
            { x, y: 230, w: 400, h: 150, r: 26 },
            { fill: color.white, stroke: color.ink, width: 5, shadow: true },
          )
          text(ctx, s, x + 200, 325, { size: 54, weight: 800, align: 'center' })
        })
        layer(ctx, { alpha: arrive(t, q.read + i * 0.2) }, () =>
          text(ctx, '한 개 남았네', x + 200, 470, { size: 46, weight: 700, align: 'center', fill: color.gray }),
        )
        popIn(ctx, t, q.buy + i * 0.2, x + 200, 600, () =>
          chip(ctx, '샀어요', x + 200, 600, { size: 50, fill: color.sky }),
        )
      }
      buyer(180, '손님 A', 0)
      buyer(1340, '손님 B', 1)
      layer(ctx, { alpha: arrive(t, q._next + 0.3) }, () => {
        const v = t > q.buy + 0.6 ? '-1' : '1'
        box(
          ctx,
          { x: 760, y: 280, w: 400, h: 340, r: 30 },
          {
            fill: v === '1' ? color.white : color.warnSoft,
            stroke: v === '1' ? color.sky : color.warn,
            width: 7,
            shadow: true,
          },
        )
        text(ctx, '남은 재고', 960, 370, { size: 44, weight: 700, align: 'center', fill: color.gray })
        text(ctx, v, 960, 540, {
          size: 140,
          font: MONO,
          weight: 700,
          align: 'center',
          fill: v === '1' ? color.ink : color.warn,
        })
      })
    })
    note(ctx, t, '묶기만 해서는 못 막아요', q.buy + 0.9, q._lock, { y: 780, fill: color.warn, size: 50 })

    S('lock', 'dead', () => {
      const now = ['lock', 'version', 'atomic'].findLastIndex((id) => t > q[`_${id}`])
      ways(ctx, t, [
        {
          at: q._lock,
          head: '읽을 때 잠그기',
          lit: now === 0 ? 1 : 0,
          plus: '자주 부딪힐 때',
          plusAt: q.often,
          minus: '뒷사람은 기다려요',
          minusAt: q.wait,
          draw: (c, x, y, w) => code(c, ['SELECT …', 'FOR UPDATE'], x + 50, y + 45, w - 100, { size: 44, hot: [1] }),
        },
        {
          at: q._version,
          head: '버전 번호',
          lit: now === 1 ? 1 : 0,
          plus: '드물게 부딪힐 때',
          plusAt: q.rare,
          minus: '바뀌었으면 다시 해요',
          minusAt: q.ver + 1.4,
          draw(c, x, y, w) {
            ;['읽을 때 v7', '쓸 때 v8'].forEach((s, i) => {
              layer(c, { alpha: arrive(t, q.ver + i * 0.8) }, () => {
                box(
                  c,
                  { x: x + 90, y: y + 25 + i * 100, w: w - 180, h: 80, r: 16 },
                  { fill: i ? color.warn : color.sky },
                )
                text(c, s, x + w / 2, y + 80 + i * 100, { size: 42, weight: 800, align: 'center', fill: color.white })
              })
            })
          },
        },
        {
          at: q._atomic,
          head: '한 문장으로',
          lit: now === 2 ? 1 : 0,
          plus: '단순한 재고라면 제일 쉬워요',
          plusAt: q.easy,
          draw: (c, x, y, w) =>
            code(c, ['SET stock = stock-1', 'WHERE stock > 0'], x + 25, y + 45, w - 50, { size: 36, hot: [1] }),
        },
      ])
    })
    S('dead', null, () => {
      const fixed = on(q.order + 0.4, 0.7)
      const cell = (x, y, s, held, tone) => {
        box(
          ctx,
          { x, y, w: 420, h: 116, r: 22 },
          {
            fill: held ? color.sky : color.white,
            stroke: held ? color.sky : tone,
            width: 6,
            dash: held ? undefined : [16, 12],
          },
        )
        text(ctx, s, x + 210, y + 75, { size: 46, weight: 800, align: 'center', fill: held ? color.white : tone })
      }
      const row = (y, who, cells, tone) => {
        text(ctx, who, 330, y + 72, { size: 48, weight: 800, align: 'right' })
        cells.forEach(([s, held], i) => cell(400 + i * 560, y, s, held, tone))
        arrow(ctx, [830, y + 58], [950, y + 58], 1, { width: 7, stroke: tone })
      }
      // Each holds one and waits for the other's; then both start from 1번, so one goes first.
      const ok = fixed > 0.5
      const tone = ok ? color.sky : color.warn
      row(270, 'A', [['1번 잠금', true], ok ? ['2번 잠금', true] : ['2번 기다림', false]], tone)
      layer(ctx, { alpha: arrive(t, q.stuck - 0.3) }, () =>
        row(
          450,
          'B',
          ok
            ? [
                ['1번 차례 기다림', false],
                ['그다음 2번', false],
              ]
            : [
                ['2번 잠금', true],
                ['1번 기다림', false],
              ],
          tone,
        ),
      )
    })
    note(ctx, t, '서로 기다리다 멈춤: 교착 (deadlock)', q.stuck + 0.3, q.order, { y: 700, fill: color.warn, size: 50 })
    note(ctx, t, '모두 1번부터 잠그면 줄어요', q.order + 0.5, q._end - 0.25, { y: 700, fill: color.sky, size: 50 })
  },
  sounds: (q) => [
    { kind: 'slide', at: q.minus },
    { kind: 'thud', at: q.off },
    { kind: 'chime', at: q.tie },
    { kind: 'slide', at: q.none },
    { kind: 'pop', at: q.two },
    { kind: 'pop', at: q.two + 0.25, up: 2 },
    { kind: 'low', at: q.buy + 0.6 },
    { kind: 'pop', at: q._lock },
    { kind: 'pop', at: q._version, up: 1 },
    { kind: 'pop', at: q._atomic, up: 2 },
    { kind: 'thud', at: q.stuck },
    { kind: 'chime', at: q.order + 0.5 },
  ],
})
