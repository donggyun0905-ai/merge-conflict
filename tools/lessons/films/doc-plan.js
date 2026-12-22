// 교육 영상 "계획서" 의 그림: 어긋난 사흘 → 고치는 값 → 숫자로 쓴 목표 → 안 할 일 → 한 명의 담당 → 대응 있는 위험 → 회의록.
import script from './doc-plan.script.js'
import { arrive, box, color, layer, note, text } from '../draw.js'
import { bar } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['사흘 만들었는데', '"이게 아니었는데요"'],
  cues: (w) => ({
    ten: w('first', '십 분'),
    days: w('first', '사흘'),
    vague: w('goal', '빠르게'),
    nine: w('goal', '아홉'),
    no: w('out', '안 할'),
    grow: w('out', '끝없이'),
    one: w('who', '한 명'),
    two: w('who', '두 명'),
    act: w('risk', '그때'),
    worry: w('risk', '그냥'),
    said: w('note', '무슨 말'),
    set: w('note', '정했고'),
    due: w('note', '언제까지'),
  }),
  rules: [
    ['숫자로', '계획서에는', '숫자 목표, 안 할 일', '"빠르게" 말고 "09:00 전"'],
    ['한', '일마다', '담당은 한 명', '회의록도: 정한 것 · 누가 · 언제까지'],
  ],
  turn: 'first',
  hard: 'ask',
  poster: (q) => q.nine + 1,
  body(ctx, t, q, { S }) {
    S('ask', 'first', () =>
      ['1일', '2일', '3일'].forEach((d, i) =>
        layer(ctx, { alpha: arrive(t, 0.3 + i * 0.4) }, () =>
          card(ctx, { x: 120 + i * 350, y: 480, w: 310, h: 200 }, d, i === 2 ? '이게 아니라고?' : '만드는 중', {
            size: 66,
            tone: i === 2 ? color.warn : color.sky,
            fill: i === 2 ? color.warnSoft : color.white,
          }),
        ),
      ),
    )
    S('first', 'goal', () =>
      [
        ['글 고치기', 0.03, '10분', q.ten, color.sky],
        ['코드 고치기', 1, '3일', q.days, color.warn],
      ].forEach(([name, p, value, at, tone], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () =>
          bar(ctx, {
            x: 200,
            y: 290 + i * 210,
            w: 1360,
            h: 120,
            left: 280,
            name,
            p: p * arrive(t, at, 0.9),
            value,
            tone,
          }),
        ),
      ),
    )
    // One sheet; each line of talk fills a part of it.
    const sheetOf = [
      ['목표', q._goal, '_goal', '_out'],
      ['안 할 일', q.no, '_out', '_who'],
      ['담당', q._who + 0.2, '_who', '_risk'],
      ['위험', q._risk + 0.2, '_risk', '_note'],
    ]
    S('goal', 'note', () => {
      box(
        ctx,
        { x: 260, y: 90, w: 1400, h: 720, r: 28 },
        { fill: color.white, stroke: color.ink, width: 6, shadow: true },
      )
      sheetOf.forEach(([k, at, a, b], i) => {
        const y = 210 + i * 168
        const hot = t > q[a] && t < q[b]
        layer(ctx, { alpha: arrive(t, at) }, () => {
          if (hot) box(ctx, { x: 285, y: y - 82, w: 1350, h: 146, r: 18 }, { fill: color.skySoft })
          text(ctx, k, 320, y + 14, { size: 50, weight: 800, fill: color.sky })
        })
      })
      const v = arrive(t, q.nine)
      layer(ctx, { alpha: arrive(t, q.vague) * (1 - v) }, () =>
        text(ctx, '보고서를 빠르게', 600, 224, { size: 54, weight: 700, fill: color.warn }),
      )
      layer(ctx, { alpha: v }, () => text(ctx, '아침 09:00 전에 보고서', 600, 224, { size: 54, weight: 700 }))
      layer(ctx, { alpha: arrive(t, q.no + 0.3) }, () =>
        text(ctx, '실시간 화면, 앱 알림', 600, 392, { size: 54, weight: 700 }),
      )
      const two = t > q.two
      layer(ctx, { alpha: arrive(t, q.one) }, () =>
        text(ctx, two && t < q._risk ? '하늘, 지훈?' : '하늘', 600, 560, {
          size: 54,
          weight: 700,
          fill: two && t < q._risk ? color.warn : color.ink,
        }),
      )
      layer(ctx, { alpha: arrive(t, q._risk + 0.3) }, () =>
        text(ctx, '원본이 늦으면', 600, 728, { size: 54, weight: 700 }),
      )
      layer(ctx, { alpha: arrive(t, q.act) }, () =>
        text(ctx, '→ 어제 것 + 늦음 표시', 960, 728, { size: 54, weight: 700, fill: color.sky }),
      )
      note(ctx, t, '없으면 일이 끝없이 늘어요', q.grow, q._who, { y: 875, fill: color.warn, size: 46 })
      note(ctx, t, '둘이면 서로 상대가 하는 줄', q.two + 0.3, q._risk, { y: 875, fill: color.warn, size: 46 })
      note(ctx, t, '대응이 없으면 그냥 걱정', q.worry, q._note, { y: 875, fill: color.warn, size: 46 })
    })
    S('note', 'end', () => {
      layer(ctx, { alpha: 1 - 0.65 * arrive(t, q.set) }, () => {
        card(ctx, { x: 180, y: 240, w: 640, h: 400 }, '', undefined, { tone: color.gray })
        text(ctx, '누가 무슨 말을', 500, 320, { size: 46, weight: 800, align: 'center', fill: color.gray })
        ;['하늘: 늦지 않을까요', '지훈: 괜찮을 듯요', '하늘: 그래도…'].forEach((s, i) =>
          text(ctx, s, 240, 420 + i * 75, { size: 44, weight: 600, fill: color.gray }),
        )
      })
      layer(ctx, { alpha: arrive(t, q.set) }, () => {
        card(ctx, { x: 920, y: 240, w: 820, h: 400 }, '', undefined, { fill: color.skySoft })
        text(ctx, '정한 것', 980, 330, { size: 46, weight: 800, fill: color.sky })
        text(ctx, '08:30 에 자동으로 만들기', 980, 410, { size: 52, weight: 700 })
      })
      layer(ctx, { alpha: arrive(t, q.due) }, () => {
        text(ctx, '누가, 언제까지', 980, 510, { size: 46, weight: 800, fill: color.sky })
        text(ctx, '하늘, 3월 12일', 980, 590, { size: 52, weight: 700 })
      })
    })
  },
  sounds: (q) => [
    { kind: 'low', at: 1.1 },
    { kind: 'tick', at: q.ten },
    { kind: 'thud', at: q.days },
    { kind: 'chime', at: q.nine },
    { kind: 'pop', at: q.no },
    { kind: 'pop', at: q.one, up: 1 },
    { kind: 'low', at: q.two },
    { kind: 'pop', at: q.act, up: 2 },
    { kind: 'pop', at: q.set },
    { kind: 'chime', at: q.due },
  ],
})
