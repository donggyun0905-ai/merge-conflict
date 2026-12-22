// 교육 영상 "스트리밍이냐 배치냐" 의 그림: 느낌을 초로 → 버스 알림과 아침 보고서 → 늘 켜진 값 → 파티션 여섯 → 노는 둘.
import script from './streaming-design.script.js'
import { arrive, arrow, box, chip, color, layer, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '서지윤 · 스트리밍 담당',
  title: ['"실시간으로', '해 주세요"'],
  cues: (w) => ({
    who: w('who', '누가'),
    sec: w('who', '몇 초'),
    ten: w('bus', '십 초도'),
    st: w('bus', '이건'),
    once: w('report', '하루에'),
    ba: w('report', '이건'),
    night: w('cost', '밤에도'),
    duty: w('cost', '당직도'),
    in: w('part', '초당'),
    one: w('part', '한 명이'),
    six: w('part', '여섯이'),
    eight: w('idle', '여덟'),
    lazy: w('idle', '둘은'),
  }),
  rules: [
    ['느낌을', '실시간이라고 하면', '누가, 몇 초 안에?', '느낌을 숫자로 바꿔요'],
    ['초가', '초가 중요하면', '스트리밍, 아니면 배치', '파티션 = 최대 양 ÷ 한 명의 양'],
  ],
  turn: 'who',
  poster: (q) => q.ba + 0.8,
  body(ctx, t, q, { on, S }) {
    S('ask', 'who', () =>
      layer(ctx, { alpha: arrive(t, 0.5) }, () =>
        card(ctx, { x: 120, y: 470, w: 1000, h: 230 }, '다 실시간으로!', '기획팀 요청 3건', {
          size: 74,
          tone: color.ink,
        }),
      ),
    )
    S('who', 'cost', () => {
      const X = [560, 960, 1420]
      ;['누가', '몇 초 안에', '그래서'].forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, [q.who, q.sec, q._bus][i]) }, () =>
          text(ctx, s, X[i], 260, { size: 50, weight: 800, fill: color.gray }),
        ),
      )
      ;[
        ['버스 지연 알림', '기다리는 승객', '10초', '스트리밍', q._bus, q.ten, q.st],
        ['아침 회의 보고서', '팀장', '하루', '배치', q._report, q.once, q.ba],
      ].forEach(([a, b, c, d, at, a2, a3], i) => {
        const y = 310 + i * 230
        layer(ctx, { alpha: arrive(t, at) }, () => {
          box(
            ctx,
            { x: 110, y, w: 1700, h: 195, r: 26 },
            { fill: color.white, stroke: i ? color.ink : color.sky, width: 6, shadow: true },
          )
          text(ctx, a, 150, y + 118, { size: 50, weight: 800 })
          text(ctx, b, X[0], y + 116, { size: 44, weight: 700 })
          layer(ctx, { alpha: arrive(t, a2) }, () =>
            text(ctx, c, X[1], y + 126, { size: 74, weight: 800, fill: i ? color.ink : color.warn }),
          )
          layer(ctx, { alpha: arrive(t, a3) }, () =>
            chip(ctx, d, X[2], y + 98, { size: 58, fill: i ? color.ink : color.sky, align: 'left' }),
          )
        })
      })
    })
    S('cost', 'part', () =>
      [
        ['스트리밍', 24, q._cost, color.sky],
        ['배치', 1, q._cost + 0.3, color.ink],
      ].forEach(([n, h, at, c], r) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          const y = 270 + r * 260
          text(ctx, n, 160, y + 80, { size: 56, weight: 800 })
          Array.from({ length: 24 }, (_, i) =>
            box(
              ctx,
              { x: 450 + i * 54, y, w: 44, h: 120, r: 8 },
              { fill: (r ? i === 5 : i < h * on(q.night - 0.6, 1.4)) ? c : color.faint },
            ),
          )
          text(ctx, r ? '하루 한 번, 새벽에' : t > q.duty ? '24시간, 서버도 당직도' : '24시간', 450, y + 185, {
            size: 44,
            weight: 700,
            fill: color.gray,
          })
        }),
      ),
    )
    S('part', 'end', () => {
      const idle = t > q._idle
      if (!idle) {
        layer(ctx, { alpha: arrive(t, q.in) }, () =>
          card(ctx, { x: 150, y: 190, w: 480, h: 210 }, '5,400건', '1초에 오는 양', { size: 76 }),
        )
        layer(ctx, { alpha: arrive(t, q.one) }, () => {
          text(ctx, '÷', 715, 325, { size: 90, weight: 800, align: 'center' })
          card(ctx, { x: 800, y: 190, w: 480, h: 210 }, '1,000건', '한 명이 하는 양', { size: 76 })
        })
        layer(ctx, { alpha: arrive(t, q.six) }, () => {
          text(ctx, '→', 1360, 325, { size: 80, weight: 800, align: 'center' })
          text(ctx, '6', 1560, 370, { size: 210, weight: 800, align: 'center', fill: color.sky })
        })
      }
      const y = idle ? 260 : 520
      Array.from({ length: 6 }, (_, i) =>
        layer(ctx, { alpha: arrive(t, idle ? -9 : q.six + 0.3 + i * 0.1) }, () => {
          box(ctx, { x: 150 + i * 205, y, w: 185, h: 110, r: 16 }, { fill: color.sky })
          text(ctx, `P${i}`, 242 + i * 205, y + 72, { size: 50, weight: 800, align: 'center', fill: color.white })
        }),
      )
      if (idle)
        Array.from({ length: 8 }, (_, i) =>
          layer(ctx, { alpha: arrive(t, i < 6 ? q._idle + 0.2 : q.eight) }, () => {
            const off = i > 5
            if (!off) arrow(ctx, [242 + i * 205, 385], [242 + i * 205, 500], 1, { width: 9 })
            box(
              ctx,
              { x: 150 + i * 205, y: 515, w: 185, h: 150, r: 18 },
              { fill: off ? color.warnSoft : color.white, stroke: off ? color.warn : color.ink, width: 5 },
            )
            text(ctx, off && t > q.lazy ? '놀아요' : `${i + 1}번`, 242 + i * 205, 608, {
              size: 46,
              weight: 800,
              align: 'center',
            })
          }),
        )
    })
  },
  sounds: (q) => [
    { kind: 'pop', at: q.who },
    { kind: 'pop', at: q.sec, up: 1 },
    { kind: 'tick', at: q.ten },
    { kind: 'chime', at: q.st },
    { kind: 'chime', at: q.ba, soft: true },
    { kind: 'low', at: q.night },
    { kind: 'pop', at: q.in },
    { kind: 'pop', at: q.one, up: 1 },
    { kind: 'chime', at: q.six },
    { kind: 'thud', at: q.lazy },
  ],
})
