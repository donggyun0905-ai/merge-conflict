// 면접 8 "메시지가 두 번 오면" 의 그림: 일 → 적기 사이에서 꺼짐 → 순서를 바꾸면 잃어버림 → 둘 중 고르기 → 방법 셋 → 늦게 오는 것.
import script from './iv-duplicate.script.js'
import { MONO, arrive, arrow, box, chip, color, dot, layer, note, popIn, text } from '../draw.js'
import { code, interview, ways } from '../interview.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = interview({
  script,
  name: '서지윤 · 스트리밍 담당',
  question: ['메시지가 중복되면', '어떻게 하나요?'],
  weak: { text: '안 생기게 하겠습니다', word: '안 생기게' },
  rail: [
    ['why', '왜 생기나'],
    ['choose', '무엇을 고르나'],
    ['key', '어떻게 거르나'],
    ['late', '늦게 오면'],
  ],
  bones: [
    ['적어도', '적어도 한 번 받고', '잃어버리지 않게'],
    ['두 번', '두 번 와도 같게', '번호 · 정하기 · 트랜잭션'],
  ],
  turn: 'key',
  cues: (w) => ({
    work: w('why', '일은'),
    die: w('why', '꺼지면'),
    again: w('why', '같은'),
    swap: w('first', '먼저'),
    lost: w('first', '꺼지는'),
    better: w('choose', '두 번 오는 쪽이'),
    skip: w('key', '넘어가요'),
    set: w('upsert', '이 값으로'),
    inside: w('tx', '카프카 안에서'),
    out: w('tx', '바깥'),
    window: w('late', '잰 시각'),
  }),
  body(ctx, t, q, { on, S }) {
    // Two orders of the same two steps, and where it goes dark.
    const lane = (y, a, b, dieAt, end, tone) => {
      const step = (x, s, lit, fill) => {
        box(
          ctx,
          { x, y, w: 380, h: 130, r: 24 },
          { fill: lit ? fill : color.white, stroke: lit ? fill : color.faint, width: 5, shadow: true },
        )
        text(ctx, s, x + 190, y + 82, { size: 48, weight: 800, align: 'center', fill: lit ? color.white : color.gray })
      }
      const dead = on(dieAt)
      step(200, a, true, color.sky)
      arrow(ctx, [596, y + 65], [1104, y + 65], 1, { stroke: dead > 0.5 ? color.faint : color.sky })
      step(1120, b, false, color.sky)
      popIn(ctx, t, dieAt, 850, y + 65, () => chip(ctx, '꺼짐', 850, y + 65, { size: 46, fill: color.ink }))
      layer(ctx, { alpha: on(dieAt + 0.7) }, () => text(ctx, end, 1540, y + 82, { size: 46, weight: 800, fill: tone }))
    }
    S('why', 'choose', () => {
      layer(ctx, { alpha: arrive(t, q.work) }, () =>
        lane(270, '일하기', '끝났다고 적기', q.die, '또 받아요', color.sky),
      )
      if (t > q._first)
        layer(ctx, { alpha: arrive(t, q.swap) }, () =>
          lane(540, '끝났다고 적기', '일하기', q.lost, '잃어버려요', color.warn),
        )
    })
    S('choose', 'key', () => {
      const pick = on(q.better)
      ;[
        ['두 번 오기', '우리가 거를 수 있어요', color.sky],
        ['잃어버리기', '되찾을 방법이 없어요', color.warn],
      ].forEach(([head, sub, tone], i) =>
        layer(ctx, { alpha: arrive(t, q._choose + 0.3 + i * 0.4) * (i ? 1 - pick * 0.6 : 1) }, () => {
          const x = 180 + i * 820
          box(
            ctx,
            { x, y: 270, w: 740, h: 340, r: 30 },
            {
              fill: i || pick < 0.5 ? color.white : '#e9f5fd',
              stroke: i || pick < 0.5 ? color.faint : color.sky,
              width: 7,
              shadow: true,
            },
          )
          text(ctx, head, x + 370, 410, { size: 68, weight: 800, align: 'center', fill: tone })
          layer(ctx, { alpha: pick }, () => text(ctx, sub, x + 370, 510, { size: 44, weight: 700, align: 'center' }))
        }),
      )
    })
    S('key', 'late', () => {
      const now = ['key', 'upsert', 'tx'].findLastIndex((id) => t > q[`_${id}`])
      const small = { size: 32, font: MONO, weight: 700 }
      ways(ctx, t, [
        {
          at: q._key,
          head: '번호 적어 두기',
          lit: now === 0 ? 1 : 0,
          plus: '이미 있으면 넘어가요',
          plusAt: q.skip,
          minus: '번호를 둘 표가 필요',
          minusAt: q.skip + 1,
          draw(c, x, y, w) {
            ;['pay-101', 'pay-102', 'pay-102'].forEach((s, i) => {
              const dup = i === 2
              layer(c, { alpha: arrive(t, q._key + 0.6 + i * 0.4) }, () => {
                box(
                  c,
                  { x: x + 60, y: y + 12 + i * 70, w: w - 120, h: 60, r: 12 },
                  {
                    fill: dup ? color.white : color.skySoft,
                    stroke: dup ? color.warn : color.sky,
                    width: 4,
                    dash: dup ? [12, 10] : undefined,
                  },
                )
                text(c, s, x + 90, y + 53 + i * 70, small)
                if (dup)
                  text(c, '건너뜀', x + w - 85, y + 53 + i * 70, {
                    size: 32,
                    weight: 800,
                    align: 'right',
                    fill: color.warn,
                  })
              })
            })
          },
        },
        {
          at: q._upsert,
          head: '정하기로 바꾸기',
          lit: now === 1 ? 1 : 0,
          plus: '몇 번을 해도 같아요',
          plusAt: q.set + 0.8,
          minus: '더하기만 되는 일엔 못 써요',
          minusAt: q.set + 2,
          draw(c, x, y, w) {
            text(c, 'stock = stock - 1', x + w / 2, y + 70, { ...small, size: 38, align: 'center', fill: color.gray })
            layer(c, { alpha: on(q.set) }, () => {
              box(c, { x: x + w / 2 - 200, y: y + 55, w: 400, h: 7, r: 3 }, { fill: color.warn })
              code(c, ['stock = 7'], x + w / 2 - 165, y + 110, 330, { size: 42, hot: [0] })
            })
          },
        },
        {
          at: q._tx,
          head: 'Kafka 트랜잭션',
          lit: now === 2 ? 1 : 0,
          plus: 'Kafka 안에서는 딱 한 번',
          plusAt: q.inside + 0.4,
          minus: 'DB · 문자까지는 못 지켜요',
          minusAt: q.out,
          draw(c, x, y) {
            box(
              c,
              { x: x + 40, y: y + 40, w: 320, h: 140, r: 20 },
              { fill: '#e9f5fd', stroke: color.sky, width: 5, dash: [16, 12] },
            )
            chip(c, '읽기', x + 115, y + 110, { size: 32, fill: color.sky })
            arrow(c, [x + 172, y + 110], [x + 225, y + 110], 1, { width: 5 })
            chip(c, '쓰기', x + 285, y + 110, { size: 32, fill: color.sky })
            layer(c, { alpha: on(q.out) }, () => chip(c, 'DB', x + 435, y + 110, { size: 36, fill: color.warn }))
          },
        },
      ])
    })
    S('late', null, () => {
      for (let i = 0; i < 4; i++) {
        const x = 240 + i * 370
        box(
          ctx,
          { x, y: 280, w: 340, h: 260, r: 22 },
          { fill: color.white, stroke: i === 1 && t > q.window ? color.sky : color.faint, width: 6 },
        )
        text(ctx, `09:${i}0`, x, 610, { size: 38, font: MONO, weight: 600, align: 'center', fill: color.gray })
        for (let k = 0; k < 3; k++) dot(ctx, x + 80 + k * 90, 380 + ((k + i) % 2) * 70, 17, color.skyMid)
      }
      const p = on(q.window, 0.8)
      dot(ctx, 1500 - p * 760, 220 + p * 290, 28, color.sky)
      layer(ctx, { alpha: 1 - on(q.window + 0.5) }, () =>
        text(ctx, '잰 시각 09:15', 1500 - p * 760 + 44, 232 + p * 290, { size: 38, weight: 800, fill: color.sky }),
      )
      layer(ctx, { alpha: on(q.window + 0.7) }, () => chip(ctx, '09:15', 780, 320, { size: 34, fill: color.sky }))
    })
    note(ctx, t, '언제까지 기다릴지는 워터마크로', q.window + 1.4, q._end - 0.25, { y: 760, size: 50, fill: color.sky })
  },
  sounds: (q) => [
    { kind: 'pop', at: q.work },
    { kind: 'thud', at: q.die },
    { kind: 'pop', at: q.swap },
    { kind: 'thud', at: q.lost },
    { kind: 'low', at: q.lost + 0.7 },
    { kind: 'chime', at: q.better },
    { kind: 'pop', at: q._key },
    { kind: 'chime', at: q.skip, soft: true },
    { kind: 'pop', at: q._upsert, up: 1 },
    { kind: 'pop', at: q._tx, up: 2 },
    { kind: 'low', at: q.out },
    { kind: 'slide', at: q.window },
  ],
})
