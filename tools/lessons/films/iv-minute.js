// 면접 1 "내 프로젝트를 1분에" 의 그림: 흩어진 기술 이름 → 네 칸을 하나씩 채우기 → 면접관의 궁금증과 나란히 → 3분이면 두 칸 더.
import script from './iv-minute.script.js'
import { arrive, box, chip, color, layer, note, popIn, text } from '../draw.js'
import { interview } from '../interview.js'

export { script }

const ROWS = [
  ['who', '불편', '매장 통계가 점심에야 나왔어요', '무슨 문제였지?'],
  ['mine', '내 일', '저는 새벽 집계를 맡았어요', '이 사람은 뭘 했지?'],
  ['how', '이유', '바뀐 날짜만 다시 계산하게 했어요', '왜 그렇게 했지?'],
  ['result', '숫자', '40분 → 6분', '그래서 나아졌나?'],
]
const TOOLS = ['Kafka', 'Spark', 'Airflow', 'Docker', 'Kubernetes', 'Redis', 'FastAPI', 'PostgreSQL']

export const { images, cues, draw, poster, sounds, music } = interview({
  script,
  name: '한결 · 팀장',
  question: ['프로젝트를', '1분 동안 소개해 보세요.'],
  rail: ROWS.map(([id, label]) => [id, label]),
  bones: [
    ['불편', '불편', '누가, 무엇 때문에'],
    ['내 일', '내 일', '우리 말고 제가'],
    ['이유', '이유', '하나면 충분'],
    ['숫자', '숫자', '직접 잰 것만'],
  ],
  turn: 'why',
  cues: (w) => ({
    names: w('tool', '기술'),
    blank: w('tool', '아무'),
    drop: w('three', '버린'),
    stuck: w('three', '막혔던'),
    how: w('number', '어떻게'),
  }),
  body(ctx, t, q, { on, S }) {
    S('tool', 'who', () => {
      TOOLS.forEach((s, i) => {
        const x = 420 + (i % 4) * 360
        const y = 330 + Math.floor(i / 4) * 170 + (i % 2) * 40
        popIn(ctx, t, q.names + i * 0.13, x, y, () => chip(ctx, s, x, y, { size: 48, fill: color.gray }))
      })
      layer(ctx, { alpha: on(q.blank) }, () =>
        text(ctx, '그래서 무엇을 만들었는데요?', 960, 730, {
          size: 60,
          weight: 800,
          align: 'center',
          fill: color.warn,
        }),
      )
    })
    S('who', null, () => {
      const more = on(q._three + 0.2)
      const asks = on(q._why + 0.2) * (1 - more)
      const y0 = 185
      ROWS.forEach(([id, label, said, ask], i) => {
        const a = arrive(t, q[`_${id}`])
        // At three minutes, two rows open after the reason.
        const y = y0 + (i + (i === 3 ? 2 * more : 0)) * (150 - 35 * more)
        const h = 130 - 30 * more
        layer(ctx, { alpha: a }, () => {
          box(
            ctx,
            { x: 150, y, w: 1080, h, r: 22 },
            { fill: color.white, stroke: i === 3 && t > q._number ? color.sky : color.faint, width: 5, shadow: true },
          )
          text(ctx, label, 200, y + h / 2 + 16, { size: 44, weight: 800, fill: color.sky })
          text(ctx, said, 370, y + h / 2 + 16, { size: 46, weight: 700 })
        })
        if (asks > 0)
          layer(ctx, { alpha: asks * arrive(t, q._why + 0.3 + i * 0.35) }, () =>
            text(ctx, ask, 1280, y + h / 2 + 16, { size: 44, weight: 700, fill: color.gray }),
          )
      })
      ;[
        [q.drop, '버린 방법', '전부 다시 계산하기: 매일 40분'],
        [q.stuck, '막혔던 일', '늦게 들어온 주문이 빠졌어요'],
      ].forEach(([at, label, said], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () => {
          const y = y0 + (3 + i) * 115
          box(ctx, { x: 150, y, w: 1080, h: 100, r: 22 }, { fill: color.skySoft, stroke: color.sky, width: 5 })
          text(ctx, label, 200, y + 65, { size: 40, weight: 800, fill: color.sky })
          text(ctx, said, 420, y + 65, { size: 42, weight: 700 })
        }),
      )
      popIn(ctx, t, q._three + 0.1, 1520, 300, () => chip(ctx, '3분이면', 1520, 300, { size: 56 }))
      popIn(ctx, t, q.how, 1520, 810, () => chip(ctx, '어떻게 쟀나요?', 1520, 810, { size: 46, fill: color.warn }))
    })
    note(ctx, t, '면접관이 궁금한 순서와 같아요', q._why + 1.6, q._three, { y: 860, fill: color.sky })
  },
  sounds: (q) => [
    ...TOOLS.map((_, i) => ({ kind: 'tick', at: q.names + i * 0.13 })),
    { kind: 'low', at: q.blank },
    { kind: 'pop', at: q.drop },
    { kind: 'pop', at: q.stuck, up: 2 },
    { kind: 'low', at: q.how },
  ],
})
