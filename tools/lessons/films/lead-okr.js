// 교육 영상 "분기 OKR" 의 그림: 다 했는데 여전히 느림 → 방향과 숫자 → 1150 에서 600 → 할 일 → 가려진 추세 → 두 개에서 다섯 개.
import script from './lead-okr.script.js'
import { arrive, arrow, box, chip, color, layer, text } from '../draw.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '한결 · 팀장',
  title: ['할 일은 다 했는데', '화면은 느려요'],
  cues: (w) => ({
    dir: w('two', '방향'),
    num: w('two', '숫자'),
    line: w('obj', '출근길에'),
    from: w('kr', '천백오십에서'),
    to: w('kr', '육백으로'),
    todo: w('task', '할 일이에요'),
    other: w('task', '다른'),
    now: w('base', '지금'),
    avg: w('base', '분기'),
    five: w('few', '두 개에서'),
    ten: w('few', '열 개면'),
  }),
  rules: [
    ['방향은', '방향은', '숫자 없이 한 줄', '"출근길에 믿고 보는 버스 정보"'],
    ['도착은', '도착은', '어디서 어디까지', 'p95 1150ms → 600ms'],
  ],
  turn: 'two',
  poster: (q) => q.to + 0.9,
  body(ctx, t, q, { on, S }) {
    S('ask', 'two', () => {
      ;['캐시 넣기', '서버 바꾸기'].forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, 0.5 + i * 0.5) }, () =>
          chip(ctx, `완료  ${s}`, 130, 500 + i * 110, { size: 50, fill: color.sky, align: 'left' }),
        ),
      )
      layer(ctx, { alpha: arrive(t, 3.4) }, () =>
        card(ctx, { x: 660, y: 450, w: 500, h: 220 }, '1,140ms', '그대로 느림', {
          size: 80,
          tone: color.warn,
          fill: color.warnSoft,
        }),
      )
    })
    S('two', 'base', () => {
      const o = t > q._obj
      const k = t > q._kr
      const d = t > q._task
      layer(ctx, { alpha: arrive(t, q.dir) }, () => {
        chip(ctx, '방향', 170, 230, { size: 46, fill: color.ink, align: 'left' })
        text(ctx, o && t > q.line ? '출근길에 믿고 보는 버스 정보' : '가고 싶은 곳, 한 줄', 400, 252, {
          size: 64,
          weight: 800,
        })
      })
      layer(ctx, { alpha: arrive(t, q.num) }, () => {
        chip(ctx, '숫자', 170, 420, { size: 46, fill: color.sky, align: 'left' })
        if (!k) text(ctx, '갔는지 알려 줄 것', 400, 442, { size: 64, weight: 800, fill: color.sky })
        else {
          const p = on(q.to, 1.1)
          text(ctx, '느린 응답', 400, 440, { size: 56, weight: 800 })
          layer(ctx, { alpha: arrive(t, q.from) }, () =>
            text(ctx, `${Math.round(1150 - 550 * p)}ms`, 760, 450, {
              size: 100,
              weight: 800,
              fill: p > 0.95 ? color.sky : color.warn,
            }),
          )
          box(ctx, { x: 1180, y: 385, w: 560, h: 70, r: 14 }, { fill: color.white, stroke: color.gray, width: 4 })
          box(
            ctx,
            { x: 1180, y: 385, w: 560 * (1 - 0.478 * p), h: 70, r: 14 },
            { fill: p > 0.95 ? color.sky : color.warn },
          )
        }
      })
      if (d)
        ['캐시 넣기', '서버 바꾸기', '쿼리 고치기'].forEach((s, i) => {
          const at = i === 2 ? q.other : q._task + 0.2 + i * 0.2
          layer(ctx, { alpha: arrive(t, at) * (t > q.other && i < 1 ? 0.35 : 1) }, () => {
            arrow(ctx, [480 + i * 480, 620], [480 + i * 480, 510], 1, { width: 8, stroke: color.gray })
            card(ctx, { x: 270 + i * 480, y: 630, w: 420, h: 160 }, s, t > q.todo ? '할 일' : '', {
              size: 48,
              tone: color.gray,
            })
          })
        })
    })
    S('base', 'few', () => {
      const v = [760, 800, 850, 900, 960, 1010, 1070, 1110, 1150]
      v.forEach((n, i) => {
        const h = n * 0.42
        box(
          ctx,
          { x: 300 + i * 130, y: 780 - h, w: 100, h, r: 14 },
          { fill: i > 6 && t > q.now ? color.sky : color.skyMid },
        )
      })
      layer(ctx, { alpha: arrive(t, q.now) }, () => chip(ctx, '지금 1,150', 1590, 310, { size: 46, fill: color.sky }))
      layer(ctx, { alpha: arrive(t, q.avg) }, () => {
        box(ctx, { x: 270, y: 780 - 957 * 0.42, w: 1210, h: 8, r: 4 }, { fill: color.warn })
        chip(ctx, '평균 957: 괜찮아 보임', 1610, 480, { size: 38, fill: color.warn })
      })
    })
    S('few', 'end', () => {
      const m = t > q.ten
      const n = m ? 10 : 3
      Array.from({ length: n }, (_, i) =>
        layer(ctx, { alpha: arrive(t, (m ? q.ten : q.five) + i * 0.06) }, () =>
          card(
            ctx,
            {
              x: m ? 160 + (i % 5) * 325 : 240 + i * 490,
              y: m ? 240 + Math.floor(i / 5) * 230 : 330,
              w: m ? 300 : 450,
              h: m ? 190 : 230,
            },
            `숫자 ${i + 1}`,
            '',
            { size: m ? 48 : 68, tone: m ? color.gray : color.sky },
          ),
        ),
      )
    })
  },
  sounds: (q) => [
    { kind: 'tick', at: 0.5 },
    { kind: 'tick', at: 1, up: 1 },
    { kind: 'thud', at: 3.4 },
    { kind: 'pop', at: q.dir },
    { kind: 'pop', at: q.num, up: 1 },
    { kind: 'chime', at: q.line, soft: true },
    { kind: 'chime', at: q.to + 0.9 },
    { kind: 'tick', at: q.todo },
    { kind: 'pop', at: q.now },
    { kind: 'low', at: q.avg },
    { kind: 'low', at: q.ten },
  ],
})
