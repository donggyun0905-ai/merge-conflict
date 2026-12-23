// 교육 영상 "시간 복잡도" 의 그림: 늘어나는 모양 두 가지 (점과 네모) → 1초 예산 → N 마다 되는 방법 → 숨은 반복.
import script from './algo-bigo.script.js'
import { MONO, arrive, box, chip, color, layer, note, text } from '../draw.js'
import { bar, code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

const PICKS = [
  ['N = 1,000', '두 겹 반복문', 'O(N²)', '100만 번'],
  ['N = 100,000', '정렬 · 이분 탐색', 'O(N log N)', '170만 번'],
  ['N = 1,000,000', '한 번만 훑기', 'O(N)', '100만 번'],
]

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '김하늘 · 데이터 엔지니어',
  title: ['코드는 맞는데', '왜 시간 초과일까요?'],
  cues: (w) => ({
    late: w('ask', '시간 초과'),
    shape: w('grow', '어떤 모양으로'),
    ten: w('n', '일도'),
    hundred: w('n2', '백 배'),
    huge: w('n2', '십만 개면'),
    sec: w('budget', '일 초에'),
    put: w('budget', '넣어'),
    p0: w('pick', '천 개면'),
    p1: w('pick', '십만 개면'),
    p2: w('pick', '백만 개면'),
    list: w('trap', '리스트에'),
    set: w('trap', '셋으로'),
  }),
  rules: [
    ['풀기', '풀기 전에', 'N 부터 보기', '1초에 천만 번쯤'],
    ['방법은', '방법은', 'N 이 정해요', 'O(N²) · O(N log N) · O(N)'],
  ],
  turn: 'budget',
  hard: 'n2',
  poster: (q) => q.hundred + 1,
  body(ctx, t, q, { on, S }) {
    S('ask', 'grow', () =>
      [
        ['예제 (10개)', '통과', false, 0.9],
        ['채점 (10만 개)', '시간 초과', true, q.late],
      ].forEach(([a, b, bad, at], i) =>
        layer(ctx, { alpha: arrive(t, at) }, () =>
          card(ctx, { x: 120 + i * 560, y: 490, w: 510, h: 220 }, a, b, {
            size: 54,
            tone: bad ? color.warn : color.sky,
            fill: bad ? color.warnSoft : color.white,
          }),
        ),
      ),
    )
    // Two shapes stay from here: a line of 10 and a square of 10 × 10.
    S('grow', 'budget', () => {
      const n2 = t > q._n2
      chip(ctx, '한 번 훑기', 480, 190, { size: 42, fill: color.sky })
      chip(ctx, '모든 짝 보기', 1440, 190, { size: 42, fill: t > q.hundred ? color.warn : color.ink })
      for (let i = 0; i < 10; i++) {
        const a = i === 0 ? 1 : on(q.ten + i * 0.05)
        layer(ctx, { alpha: Math.max(a, 0.12) }, () =>
          box(ctx, { x: 215 + i * 54, y: 460, w: 44, h: 44, r: 10 }, { fill: color.sky }),
        )
        for (let k = 0; k < 10; k++) {
          const b = i + k === 0 ? 1 : n2 ? on(q.hundred + (i + k) * 0.05) : 0
          layer(ctx, { alpha: Math.max(b, 0.1) }, () =>
            box(
              ctx,
              { x: 1175 + i * 54, y: 260 + k * 54, w: 44, h: 44, r: 10 },
              { fill: b > 0.5 && i + k ? color.warn : color.sky },
            ),
          )
        }
      }
      if (t > q._n) {
        layer(ctx, { alpha: on(q.ten) }, () =>
          text(ctx, '일도 10배 · O(N)', 480, 610, { size: 48, weight: 800, align: 'center', fill: color.sky }),
        )
        layer(ctx, { alpha: on(q.hundred) }, () =>
          text(ctx, '일은 100배 · O(N²)', 1440, 880, { size: 48, weight: 800, align: 'center', fill: color.warn }),
        )
      }
      layer(ctx, { alpha: on(q.huge) }, () =>
        card(ctx, { x: 215, y: 680, w: 530, h: 170 }, '10만 개면', '100억 번', {
          size: 48,
          tone: color.warn,
          fill: color.warnSoft,
        }),
      )
    })
    note(ctx, t, '데이터가 10배가 되면?', q.shape, q._n, { y: 880, size: 44 })
    S('budget', 'pick', () => {
      text(ctx, '파이썬 1초', 960, 220, { size: 48, weight: 800, align: 'center', fill: color.gray })
      layer(ctx, { alpha: on(q.sec) }, () =>
        text(ctx, '약 1,000만 번', 960, 330, { size: 96, weight: 800, align: 'center', fill: color.sky }),
      )
      const s = { x: 200, w: 1250, left: 400, h: 90 }
      if (t > q.put) {
        text(ctx, 'N = 100,000 을 넣으면', 960, 480, { size: 44, weight: 700, align: 'center' })
        bar(ctx, { ...s, y: 550, name: 'O(N log N)', p: on(q.put) * 0.17, value: '0.2초' })
        bar(ctx, { ...s, y: 690, name: 'O(N²)', p: arrive(t, q.put + 0.6, 1), value: '1,000초', tone: color.warn })
      }
    })
    S('pick', 'trap', () =>
      PICKS.forEach(([n, how, o, times], i) =>
        layer(ctx, { alpha: arrive(t, [q.p0, q.p1, q.p2][i]) }, () => {
          const y = 170 + i * 230
          box(
            ctx,
            { x: 200, y, w: 1520, h: 190, r: 28 },
            { fill: color.white, stroke: color.sky, width: 6, shadow: true },
          )
          text(ctx, n, 250, y + 115, { size: 52, font: MONO, weight: 800 })
          text(ctx, how, 760, y + 85, { size: 50, weight: 800, fill: color.sky })
          text(ctx, times, 760, y + 145, { size: 38, weight: 700, fill: color.gray })
          text(ctx, o, 1670, y + 115, { size: 52, font: MONO, weight: 700, align: 'right' })
        }),
      ),
    )
    S('trap', 'end', () => {
      const good = t > q.set
      code(
        ctx,
        [
          good ? 'seen = set()' : 'seen = []',
          'for x in data:',
          '    if x in seen:   # ' + (good ? '거의 한 번' : '처음부터 다 봐요'),
          '        continue',
          '    seen.' + (good ? 'add(x)' : 'append(x)'),
        ],
        330,
        180,
        1260,
        { size: 50, hot: good ? [0, 2] : t > q.list ? [2] : [] },
      )
      layer(ctx, { alpha: on(q.list) }, () =>
        chip(ctx, good ? '겉도 속도 O(N)' : '겉으로는 한 겹, 속은 O(N²)', 960, 770, {
          size: 50,
          fill: good ? color.sky : color.warn,
        }),
      )
    })
  },
  sounds: (q) => [
    { kind: 'chime', at: 0.9, soft: true },
    { kind: 'thud', at: q.late },
    { kind: 'slide', at: q.ten },
    { kind: 'low', at: q.hundred },
    { kind: 'thud', at: q.huge },
    { kind: 'pop', at: q.sec },
    { kind: 'low', at: q.put + 0.6 },
    { kind: 'pop', at: q.p0 },
    { kind: 'pop', at: q.p1, up: 1 },
    { kind: 'pop', at: q.p2, up: 2 },
    { kind: 'low', at: q.list },
    { kind: 'chime', at: q.set },
  ],
})
