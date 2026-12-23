// 교육 영상 "컨슈머 랙" 의 그림: 끝 − 읽은 곳 → 다 같이 늘어남과 한 칸만 멈춤 → 컨슈머 늘리기 → 독 메시지 → 격리함.
import script from './event-consumer-lag.script.js'
import { arrive, arrow, box, chip, color, layer, MONO, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '서지윤 · 스트리밍 담당',
  title: ['알림이 두 시간', '늦게 와요'],
  cues: (w) => ({
    last: w('lag', '끝까지'),
    mine: w('lag', '내가'),
    diff: w('lag', '이 차이가'),
    both: w('shape', '다 같이'),
    single: w('shape', '한 칸만'),
    more: w('all', '늘리면'),
    cap: w('all', '파티션'),
    die: w('one', '죽고'),
    again: w('one', '또'),
    out: w('dlq', '옆으로'),
    flow: w('dlq', '다시'),
    twice: w('idem', '두 번'),
    skip: w('idem', '건너뛰게'),
  }),
  rules: [
    ['다 같이면', '랙이 다 같이 늘면', '컨슈머 늘리기', '파티션 수까지만'],
    ['한 칸이면', '한 칸만 멈추면', '독 메시지를 격리함으로', '고친 뒤 사람이 다시 넣어요'],
  ],
  turn: 'lag',
  hard: 'one',
  poster: (q) => q.flow + 1,
  body(ctx, t, q, { on, S }) {
    const row = (y, name, len, read, tone, labels) => {
      text(ctx, name, 230, y + 72, { size: 48, font: MONO, weight: 700, align: 'right' })
      box(
        ctx,
        { x: 270, y, w: len, h: 110, r: 16 },
        { fill: tone === 2 ? color.warnSoft : color.skySoft, stroke: tone === 2 ? color.warn : color.sky, width: 5 },
      )
      box(ctx, { x: 270, y, w: Math.min(read, len), h: 110, r: 16 }, { fill: tone === 2 ? color.warn : color.sky })
      if (labels)
        text(ctx, labels, 300 + len, y + 74, { size: 50, weight: 800, fill: tone === 2 ? color.warn : color.ink })
    }
    S('ask', 'lag', () =>
      [
        ['주문한 때', '10:02'],
        ['알림이 온 때', '12:07'],
      ].forEach(([s, v], i) =>
        layer(ctx, { alpha: arrive(t, 0.5 + i * 0.8) }, () =>
          card(ctx, { x: 120 + i * 540, y: 470, w: 500, h: 230 }, v, s, { size: 96, tone: i ? color.warn : color.sky }),
        ),
      ),
    )
    S('lag', 'shape', () => {
      const L = 1300 * on(q._lag + 0.2, 1.2)
      layer(ctx, { alpha: 1 }, () => row(380, 'P2', Math.max(20, L), 420 * on(q.mine - 0.3), 1))
      layer(ctx, { alpha: arrive(t, q.last) }, () => {
        text(ctx, '끝 320', 1570, 340, { size: 52, weight: 800, align: 'right' })
      })
      layer(ctx, { alpha: arrive(t, q.mine) }, () =>
        text(ctx, '읽은 곳 20', 690, 340, { size: 52, weight: 800, align: 'right', fill: color.sky }),
      )
      layer(ctx, { alpha: arrive(t, q.diff) }, () => {
        box(ctx, { x: 690, y: 520, w: 880, h: 12, r: 6 }, { fill: color.warn })
        text(ctx, '랙 300', 1130, 650, { size: 100, weight: 800, align: 'center', fill: color.warn })
      })
    })
    S('shape', 'all', () => {
      ;[0, 1].forEach((k) => {
        const at = k ? q.single : q.both
        layer(ctx, { alpha: arrive(t, at) }, () => {
          const x = 180 + k * 860
          chip(ctx, k ? '한 칸만 멈춤' : '다 같이 늘어남', x + 350, 200, { size: 48, fill: k ? color.warn : color.ink })
          ;[0, 1, 2].forEach((i) => {
            const v = k ? (i === 2 ? 520 : 40) : 300 + i * 30
            const h = v * on(at + 0.2, 0.9)
            box(ctx, { x: x + i * 245, y: 800 - h, w: 210, h, r: 18 }, { fill: k && i < 2 ? color.sky : color.warn })
            text(ctx, `P${i}`, x + 105 + i * 245, 860, { size: 44, font: MONO, weight: 700, align: 'center' })
          })
        })
      })
    })
    S('all', 'one', () => {
      const n = t > q.cap ? 4 : t > q.more ? 3 : 1
      ;[0, 1, 2].forEach((i) => {
        const y = 220 + i * 180
        row(y, `P${i}`, 700, 260 + (t > q.more ? 440 * on(q.more + 0.3, 1.6) : i ? 0 : 60 * on(q._all, 2)), 1)
      })
      ;[0, 1, 2, 3].slice(0, n).forEach((i) => {
        const idle = i === 3
        const y = 220 + i * 180
        if (!idle) arrow(ctx, [1240, y + 55], [1000, y + 55], 1, { width: 9 })
        card(ctx, { x: 1260, y: y - 15, w: 440, h: 140 }, idle ? '놀아요' : `컨슈머 ${i + 1}`, '', {
          size: 50,
          tone: idle ? color.gray : color.ink,
        })
      })
    })
    S('one', 'idem', () => {
      const d = t > q._dlq
      const p = on(q.out, 0.7)
      const f = on(q.flow, 1.4)
      Array.from({ length: 9 }, (_, i) => {
        if (i === 2) return
        const gone = f * 9 > i && i !== 2 && d
        layer(ctx, { alpha: i < 2 || gone ? 0.35 : 1 }, () => {
          box(
            ctx,
            { x: 180 + i * 140, y: 260, w: 120, h: 130, r: 16 },
            { fill: color.skySoft, stroke: color.sky, width: 5 },
          )
          text(ctx, String(18 + i), 240 + i * 140, 345, { size: 48, weight: 700, align: 'center' })
        })
      })
      box(ctx, { x: 460, y: 260 + p * 330, w: 120, h: 130, r: 16 }, { fill: color.warn })
      text(ctx, '20', 520, 345 + p * 330, { size: 48, weight: 800, align: 'center', fill: color.white })
      const dead = !d && ((t > q.die && t < q.die + 0.9) || t > q.again)
      card(ctx, { x: 1470, y: 220, w: 340, h: 210 }, '컨슈머', dead ? '죽음' : d && t > q.flow ? '다시 흐름' : '켜짐', {
        size: 54,
        tone: dead ? color.warn : color.sky,
        fill: dead ? color.warnSoft : color.white,
      })
      layer(ctx, { alpha: arrive(t, q._dlq + 0.2) }, () => {
        box(ctx, { x: 400, y: 550, w: 240, h: 210, r: 22 }, { stroke: color.ink, width: 6 })
        chip(ctx, '격리함 (DLQ)', 850, 655, { size: 48 })
      })
    })
    note(ctx, t, '켜지면 또 20번에서 죽어요', q.again, q._dlq, { x: 760, y: 560, fill: color.warn, size: 50 })
    S('idem', 'end', () =>
      ['21', '22', '21', '23'].forEach((s, i) => {
        const dup = i === 2
        layer(ctx, { alpha: arrive(t, dup ? q.twice : q._idem + 0.2 + i * 0.2) }, () =>
          card(
            ctx,
            { x: 180 + i * 400, y: 330, w: 350, h: 220 },
            `${s}번`,
            dup && t > q.skip ? '이미 함: 건너뜀' : dup ? '또 왔어요' : '처리',
            { size: 72, tone: dup ? color.gray : color.sky, fill: color.white },
          ),
        )
      }),
    )
  },
  sounds: (q) => [
    { kind: 'low', at: 1.3 },
    { kind: 'pop', at: q.last },
    { kind: 'pop', at: q.mine, up: 1 },
    { kind: 'thud', at: q.diff },
    { kind: 'low', at: q.both },
    { kind: 'low', at: q.single },
    { kind: 'chime', at: q.more },
    { kind: 'tick', at: q.cap },
    { kind: 'thud', at: q.die },
    { kind: 'thud', at: q.again },
    { kind: 'slide', at: q.out },
    { kind: 'chime', at: q.flow },
    { kind: 'pop', at: q.skip },
  ],
})
