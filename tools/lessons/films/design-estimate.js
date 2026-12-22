// 교육 영상 "숫자 어림하기" 의 그림: 큰 숫자가 나눗셈 한 줄로 작아짐 → 몰리는 봉우리 → 저장 곱셈 → 왕복 → 9 의 값.
import script from './design-estimate.script.js'
import { arrive, arrow, box, chip, clamp, color, layer, mix, note, text } from '../draw.js'
import { bar } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

/** The day's requests as a hill twice (morning, evening). */
const hill = (u) => 0.16 + 0.8 * Math.exp(-(((u - 0.35) / 0.045) ** 2)) + 0.62 * Math.exp(-(((u - 0.77) / 0.05) ** 2))

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '백도윤 · CTO',
  title: ['하루 2,000만 번,', '서버는 몇 대?'],
  cues: (w) => ({
    exact: w('day', '팔만'),
    round: w('day', '십만 초로'),
    div: w('avg', '나누면'),
    two: w('avg', '이백 번'),
    crowd: w('peak', '몰리니까'),
    five: w('peak', '다섯'),
    k: w('peak', '천 번'),
    m0: w('store', '한 줄 크기'),
    m1: w('store', '하루 줄'),
    m2: w('store', '보관할'),
    m3: w('store', '세 벌로'),
    mem: w('trip', '메모리를'),
    batch: w('trip', '한 번에'),
    n3: w('nine', '일 년에'),
    more: w('nine', '구 하나가'),
  }),
  rules: [
    ['하루는', '하루는 10만 초', '몰리면 다섯 배', '2,000만 ÷ 10만 × 5 = 1,000'],
    ['가정을', '계산할 때', '가정을 소리 내어', '한 사람이 20번 연다고 볼게요'],
  ],
  turn: 'avg',
  poster: (q) => q.k + 0.6,
  body(ctx, t, q, { on, S }) {
    S('ask', 'day', () =>
      layer(ctx, { alpha: arrive(t, 0.8) }, () =>
        card(ctx, { x: 120, y: 500, w: 900, h: 220 }, '20,000,000번 / 하루', '', { size: 76 }),
      ),
    )
    S('day', 'avg', () => {
      const r = on(q.round, 0.6)
      layer(ctx, { alpha: 1 - r * 0.75 }, () =>
        text(ctx, '86,400초', 960, mix(480, 320, r), {
          size: mix(150, 90, r),
          weight: 800,
          align: 'center',
          fill: r ? color.gray : color.ink,
        }),
      )
      layer(ctx, { alpha: r }, () =>
        text(ctx, '100,000초', 960, 560, { size: 170, weight: 800, align: 'center', fill: color.sky }),
      )
    })
    note(ctx, t, '자릿수만 맞으면 돼요', q.round + 1, q._avg, { y: 740, fill: color.sky, size: 50 })
    S('avg', 'peak', () => {
      card(ctx, { x: 150, y: 290, w: 640, h: 200 }, '2,000만 번', '하루 요청', { size: 70, tone: color.ink })
      layer(ctx, { alpha: arrive(t, q._avg + 0.9) }, () => {
        text(ctx, '÷', 880, 425, { size: 100, weight: 800, align: 'center' })
        card(ctx, { x: 970, y: 290, w: 640, h: 200 }, '10만 초', '하루', { size: 70, tone: color.ink })
      })
      layer(ctx, { alpha: arrive(t, q.two) }, () =>
        text(ctx, '1초에 200번', 960, 720, { size: 130, weight: 800, align: 'center', fill: color.sky }),
      )
    })
    S('peak', 'store', () => {
      const [x, y, w, h] = [260, 760, 1400, 520]
      const p = clamp((t - q._peak - 0.3) / 2.6)
      ctx.save()
      ctx.beginPath()
      ctx.moveTo(x, y)
      for (let i = 0; i <= 200 * p; i++) ctx.lineTo(x + (i / 200) * w, y - hill(i / 200) * h)
      ctx.lineTo(x + p * w, y)
      ctx.closePath()
      ctx.fillStyle = color.skySoft
      ctx.fill()
      ctx.strokeStyle = color.sky
      ctx.lineWidth = 8
      ctx.stroke()
      ctx.restore()
      box(ctx, { x, y, w, h: 8, r: 4 }, { fill: color.ink })
      ;['0시', '6시', '12시', '18시', '24시'].forEach((s, i) =>
        text(ctx, s, x + (i * w) / 4, y + 60, { size: 36, weight: 700, align: 'center', fill: color.gray }),
      )
      layer(ctx, { alpha: on(q._peak + 0.3) }, () => {
        box(ctx, { x, y: y - 0.2 * h, w, h: 6, r: 3 }, { fill: color.ink })
        text(ctx, '평균 200번', x + w, y - 0.2 * h - 20, { size: 42, weight: 800, align: 'right' })
      })
      layer(ctx, { alpha: on(q.five) }, () => {
        const top = x + 0.35 * w
        arrow(ctx, [top + 130, y - 0.22 * h], [top + 130, y - 0.94 * h], 1, { width: 9, stroke: color.warn })
        text(ctx, t > q.k ? '5배 = 1초에 1,000번' : '5배', top + 165, y - 0.88 * h, {
          size: 60,
          weight: 800,
          fill: color.warn,
        })
      })
    })
    S('store', 'trip', () => {
      ;[
        ['200B', '한 줄', q.m0],
        ['1억 줄', '하루', q.m1],
        ['365일', '보관', q.m2],
        ['3벌', '복제', q.m3],
      ].forEach(([a, b, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          if (i) text(ctx, '×', 125 + i * 435, 425, { size: 80, weight: 800, align: 'center' })
          card(ctx, { x: 170 + i * 435, y: 300, w: 350, h: 200 }, a, b, {
            size: 64,
            tone: i === 3 ? color.warn : color.sky,
          })
        }),
      )
      layer(ctx, { alpha: arrive(t, q.m2 + 0.5) }, () =>
        text(ctx, t > q.m3 ? '1년에 22TB' : '1년에 7.3TB', 960, 700, {
          size: 120,
          weight: 800,
          align: 'center',
          fill: t > q.m3 ? color.warn : color.sky,
        }),
      )
    })
    S('trip', 'nine', () => {
      const b = t > q.batch
      card(ctx, { x: 150, y: 340, w: 340, h: 200 }, '앱', '', { size: 60, tone: color.ink })
      card(ctx, { x: 1430, y: 340, w: 340, h: 200 }, 'DB', '', { size: 60, tone: color.ink })
      if (b) {
        arrow(ctx, [510, 400], [1410, 400], on(q.batch), { width: 26 })
        arrow(ctx, [1410, 490], [510, 490], on(q.batch + 0.4), { width: 26, stroke: color.gray })
        text(ctx, '100개를 한 번에', 960, 350, { size: 54, weight: 800, align: 'center', fill: color.sky })
      } else
        for (let i = 0; i < 9; i++) {
          const p = clamp((t - q._trip - 0.3 - i * 0.3) / 0.3)
          arrow(
            ctx,
            i % 2 ? [1410, 260 + i * 45] : [510, 260 + i * 45],
            i % 2 ? [510, 260 + i * 45] : [1410, 260 + i * 45],
            p,
            { width: 6, stroke: i % 2 ? color.gray : color.warn },
          )
        }
    })
    note(ctx, t, '왕복 한 번 = 메모리 읽기 수천 번', q.mem, q.batch, { y: 780, fill: color.warn, size: 50 })
    note(ctx, t, '왕복은 한 번이면 돼요', q.batch + 0.4, q._nine, { y: 780, fill: color.sky, size: 50 })
    S('nine', 'end', () => {
      text(ctx, '1년에 멈춰도 되는 시간', 960, 230, { size: 50, weight: 800, align: 'center', fill: color.gray })
      const s = { x: 220, w: 1250, left: 300, h: 110 }
      bar(ctx, { ...s, y: 300, name: '99.9%', p: arrive(t, q.n3, 0.8), value: t > q.n3 ? '9시간쯤' : '' })
      bar(ctx, {
        ...s,
        y: 460,
        name: '99.99%',
        p: on(q.more) * 0.1,
        value: t > q.more ? '53분쯤' : '',
        tone: color.warn,
      })
      layer(ctx, { alpha: on(q.more + 0.8) }, () =>
        chip(ctx, '9 하나 = 큰돈', 960, 700, { size: 54, fill: color.warn }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'tick', at: q.exact },
    { kind: 'chime', at: q.round },
    { kind: 'tick', at: q.div },
    { kind: 'chime', at: q.two },
    { kind: 'slide', at: q._peak + 0.5 },
    { kind: 'thud', at: q.five },
    { kind: 'pop', at: q.k, up: 1 },
    ...['m0', 'm1', 'm2'].map((k, i) => ({ kind: 'pop', at: q[k], up: i })),
    { kind: 'thud', at: q.m3 },
    { kind: 'low', at: q.mem },
    { kind: 'chime', at: q.batch },
    { kind: 'pop', at: q.n3 },
    { kind: 'thud', at: q.more },
  ],
})
