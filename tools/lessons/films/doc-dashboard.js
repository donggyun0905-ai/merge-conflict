// 교육 영상 "대시보드" 의 그림: 서른 개의 패널 → 질문 하나 → 숫자 · 선 → 막대 · 표 → 기준 없는 7% → 5% 기준선 → 알림.
import script from './doc-dashboard.script.js'
import { arrive, arrow, box, chip, color, dot, layer, note, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['패널 30개,', '보는 사람 0명'],
  cues: (w) => ({
    one: w('q', '질문'),
    drop: w('q', '빼요'),
    big: w('shape', '숫자 하나면'),
    line: w('shape', '날짜가'),
    bars: w('bar', '막대'),
    tab: w('bar', '표로요'),
    good: w('line', '좋은'),
    cut: w('mark', '그으면'),
    todo: w('mark', '넘었으니'),
    bell: w('same', '같은 값'),
    lie: w('same', '둘 다'),
  }),
  rules: [
    ['질문', '패널은', '질문 하나에 하나', '정할 게 없으면 빼기'],
    ['기준선이에요', '숫자에는', '기준선, 알림도 같은 값', '7% 만으로는 아무도 몰라요'],
  ],
  turn: 'q',
  hard: 'line',
  poster: (q) => q.todo + 0.9,
  body(ctx, t, q, { on, S }) {
    const rate = [2, 3, 2.5, 3.5, 3, 4, 4.5, 6, 7]
    const line = (x, y, w, h, vals, max, c, p = 1) => {
      ctx.save()
      ctx.beginPath()
      vals.forEach((v, i) => {
        if (i / (vals.length - 1) > p) return
        const px = x + (w * i) / (vals.length - 1)
        const py = y + h - (h * v) / max
        if (i) ctx.lineTo(px, py)
        else ctx.moveTo(px, py)
      })
      ctx.strokeStyle = c
      ctx.lineWidth = 10
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.stroke()
      ctx.restore()
    }
    S('ask', 'q', () =>
      Array.from({ length: 30 }, (_, i) =>
        layer(ctx, { alpha: arrive(t, 0.3 + i * 0.03) }, () => {
          const x = 120 + (i % 10) * 107
          const y = 450 + Math.floor(i / 10) * 100
          box(ctx, { x, y, w: 95, h: 85, r: 10 }, { fill: color.white, stroke: color.gray, width: 4 })
          line(x + 14, y + 18, 66, 48, [1, 3, 2, (i * 7) % 5, 3], 5, color.skyMid)
        }),
      ),
    )
    S('q', 'shape', () =>
      [
        ['오늘 실패율', '배포를 멈출까?', true],
        ['밀린 주문', '사람을 더 부를까?', true],
        ['전체 로그 줄 수', '…?', false],
      ].forEach(([a, b, keep], i) =>
        layer(ctx, { alpha: arrive(t, q._q + 0.2 + i * 0.12) * (keep ? 1 : 1 - 0.8 * on(q.drop)) }, () => {
          card(ctx, { x: 180 + i * 530, y: 260, w: 490, h: 200 }, a, undefined, {
            size: 54,
            tone: keep ? color.sky : color.gray,
          })
          layer(ctx, { alpha: arrive(t, q.one + i * 0.2) }, () => {
            arrow(ctx, [425 + i * 530, 475], [425 + i * 530, 560], arrive(t, q.one + i * 0.2), {
              stroke: keep ? color.sky : color.warn,
            })
            chip(ctx, b, 425 + i * 530, 620, { size: 46, fill: keep ? color.sky : color.warn })
          })
        }),
      ),
    )
    const panel = (i, at, name, fn) =>
      layer(ctx, { alpha: arrive(t, at) }, () => {
        const x = 240 + (i % 2) * 740
        const y = 100 + Math.floor(i / 2) * 385
        box(ctx, { x, y, w: 700, h: 355, r: 24 }, { fill: color.white, stroke: color.sky, width: 5, shadow: true })
        text(ctx, name, x + 36, y + 62, { size: 40, weight: 800, fill: color.gray })
        fn(x, y)
      })
    S('shape', 'line', () => {
      panel(0, q.big, '숫자 하나 → 크게', (x, y) =>
        text(ctx, '1,284', x + 350, y + 235, { size: 130, weight: 800, align: 'center', fill: color.sky }),
      )
      panel(1, q.line, '날짜 → 선', (x, y) => line(x + 60, y + 100, 580, 200, rate, 8, color.sky, on(q.line, 1.2)))
      panel(2, q.bars, '종류 비교 → 막대', (x, y) =>
        [180, 110, 145, 60].forEach((h, i) =>
          box(
            ctx,
            {
              x: x + 90 + i * 140,
              y: y + 315 - h * arrive(t, q.bars, 0.7),
              w: 100,
              h: h * arrive(t, q.bars, 0.7),
              r: 10,
            },
            { fill: color.sky },
          ),
        ),
      )
      panel(3, q.tab, '하나하나 → 표', (x, y) =>
        [
          ['1042', '김밥', '실패'],
          ['1043', '커피', '완료'],
          ['1044', '우유', '실패'],
        ].forEach((r, k) =>
          r.forEach((s, j) => text(ctx, s, x + 60 + j * 220, y + 140 + k * 75, { size: 46, weight: 700 })),
        ),
      )
    })
    S('line', 'end', () => {
      const [x, y, w, h, max] = [420, 170, 1080, 470, 8]
      box(
        ctx,
        { x: 300, y: 110, w: 1320, h: 590, r: 28 },
        { fill: color.white, stroke: color.faint, width: 5, shadow: true },
      )
      text(ctx, '실패율', 340, 175, { size: 44, weight: 800, fill: color.gray })
      const c = arrive(t, q.cut, 0.8)
      const yy = y + h - (h * 5) / max
      line(x, y, w, h, rate, max, color.sky, on(q._line + 0.2, 1.4))
      text(ctx, '7%', x + w + 22, y + h - (h * 7) / max + 20, {
        size: 54,
        weight: 800,
        fill: t > q.todo ? color.warn : color.sky,
      })
      if (c > 0) {
        box(ctx, { x: x - 80, y: yy - 4, w: (w + 160) * c, h: 8, r: 4 }, { fill: color.warn })
        text(ctx, '기준 5%', x - 80, yy - 24, { size: 44, weight: 800, fill: color.warn })
        ;[6, 7].forEach((v, i) =>
          dot(ctx, x + (w * (7 + i)) / 8, y + h - (h * v) / max, 18 * arrive(t, q.todo + i * 0.15), color.warn),
        )
      }
      note(ctx, t, '좋은 걸까, 나쁜 걸까?', q.good, q._mark, { y: 800, fill: color.gray, size: 52 })
      note(ctx, t, '넘었어요: 누군가 봐야 해요', q.todo, q._same, { y: 800, fill: color.warn, size: 52 })
      note(ctx, t, '알림도 5% 에서 울리기', q.bell, q._end, { y: 800, fill: color.sky, size: 52 })
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 0.6 },
    { kind: 'tick', at: q.one },
    { kind: 'thud', at: q.drop },
    { kind: 'pop', at: q.big },
    { kind: 'pop', at: q.line, up: 1 },
    { kind: 'pop', at: q.bars, up: 2 },
    { kind: 'pop', at: q.tab, up: 3 },
    { kind: 'low', at: q.good },
    { kind: 'slide', at: q.cut },
    { kind: 'thud', at: q.todo },
    { kind: 'chime', at: q.bell },
  ],
})
