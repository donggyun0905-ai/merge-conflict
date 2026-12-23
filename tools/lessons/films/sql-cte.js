// 교육 영상 "WITH 절" 의 그림: 겹겹이 든 상자 → 이름 붙은 단계 셋이 위에서 아래로 → 재귀로 조직도 따라 내려가기.
import script from './sql-cte.script.js'
import { MONO, arrive, arrow, box, chip, color, layer, note, text } from '../draw.js'
import { bar, code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

const NEST = ['SELECT … 평균보다 나쁜 날', '( SELECT avg … 전체 평균', '( SELECT … 하루 평균 ) )']
const nest = (ctx, t, x, y, w, at, read) =>
  NEST.forEach((s, i) =>
    layer(ctx, { alpha: arrive(t, at + i * 0.35) }, () => {
      const hot = read !== null && t > read + (2 - i) * 0.7
      box(
        ctx,
        { x: x + i * 50, y: y + i * 105, w: w - i * 100, h: 400 - i * 125, r: 24 },
        { fill: i === 2 ? color.warnSoft : color.white, stroke: hot ? color.warn : color.faint, width: 6 },
      )
      text(ctx, s, x + 40 + i * 50, y + 62 + i * 105, { size: 38, font: MONO, weight: 700 })
      if (hot) chip(ctx, String(3 - i), x + w - i * 50 - 60, y + 50 + i * 105, { size: 34, fill: color.warn })
    }),
  )
const STEPS = [
  ['daily', '날마다 평균', 'SELECT day, avg(pm10) … GROUP BY day'],
  ['overall', '전체 평균', 'SELECT avg(pm10) FROM daily'],
  ['', '견주기', 'daily 와 overall 을 이어서 WHERE'],
]
const PEOPLE = [
  ['팀장', 960, 230],
  ['대리', 560, 440, 0],
  ['과장', 1360, 440, 0],
  ['사원', 360, 650, 1],
  ['사원', 760, 650, 1],
  ['인턴', 1360, 650, 2],
]

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '윤성호 · DBA',
  title: ['안쪽부터 읽는 쿼리를', '위에서 아래로'],
  cues: (w) => ({
    back: w('inside', '거꾸로'),
    daily: w('with', '첫 단계'),
    avg: w('two', '전체'),
    reuse: w('two', '그대로'),
    cmp: w('last', '둘을'),
    story: w('last', '위에서'),
    same: w('speed', '거의'),
    easy: w('speed', '읽기'),
    down: w('rec', '부하의'),
    stop: w('rec', '더 없을'),
  }),
  rules: [
    ['단계가', '단계가 둘 이상이면', '이름을 붙이기', 'WITH daily AS (…)'],
    ['끝을', '끝을 모르면', '재귀 + 멈추는 조건', 'WHERE depth < 20'],
  ],
  turn: 'with',
  hard: 'inside',
  poster: (q) => q.story,
  body(ctx, t, q, { on, S }) {
    S('ask', 'inside', () => nest(ctx, t, 120, 450, 1080, 1, null))
    S('inside', 'with', () => nest(ctx, t, 300, 280, 1320, -2, q.back - 0.8))
    note(ctx, t, '안쪽부터 거꾸로', q.back, q._with, { y: 810, fill: color.warn })
    S('with', 'speed', () =>
      STEPS.forEach(([name, what, sql], i) =>
        layer(ctx, { alpha: arrive(t, [q.daily, q.avg, q.cmp][i]) }, () => {
          const y = 150 + i * 235
          box(
            ctx,
            { x: 300, y, w: 1320, h: 185, r: 26 },
            { fill: color.white, stroke: i === 2 ? color.ink : color.sky, width: 6, shadow: true },
          )
          chip(ctx, `${i + 1}`, 370, y + 62, { size: 38, fill: i === 2 ? color.ink : color.sky })
          text(ctx, what, 430, y + 78, { size: 46, weight: 800 })
          if (name) chip(ctx, name, 1480, y + 62, { size: 38, font: MONO, fill: color.sky })
          text(ctx, sql, 340, y + 145, { size: 36, font: MONO, weight: 600, fill: color.gray })
          if (i) arrow(ctx, [960, y - 48], [960, y - 4], on([0, q.reuse, q.cmp + 0.3][i]), { width: 10 })
        }),
      ),
    )
    note(ctx, t, '이야기처럼 읽혀요', q.story, q._speed, { y: 870, fill: color.sky, size: 40 })
    S('speed', 'rec', () => {
      const b = { x: 200, w: 1300, left: 380, h: 100 }
      text(ctx, '걸리는 시간', 200, 250, { size: 44, weight: 800, fill: color.gray })
      bar(ctx, { ...b, y: 300, name: '서브쿼리', p: on(q._speed + 0.3) * 0.7, value: '', tone: color.gray })
      bar(ctx, { ...b, y: 460, name: 'WITH', p: on(q.same - 0.3) * 0.7, value: t > q.same ? '거의 같아요' : '' })
    })
    note(ctx, t, '빨라지는 게 아니라, 읽기 쉬워져요', q.easy, q._rec, { y: 740, fill: color.sky, size: 50 })
    S('rec', 'end', () => {
      PEOPLE.forEach(([who, x, y, p], i) => {
        const depth = i ? (i > 2 ? 2 : 1) : 0
        const hot = t > q._rec + 0.9 + depth * 0.9
        if (p !== undefined)
          arrow(ctx, [PEOPLE[p][1], PEOPLE[p][2] + 60], [x, y - 62], on(q._rec + 0.6 + depth * 0.9), { width: 7 })
        card(ctx, { x: x - 130, y: y - 58, w: 260, h: 116 }, who, '', {
          tone: hot ? color.sky : color.faint,
          fill: hot ? color.skySoft : color.white,
        })
      })
      layer(ctx, { alpha: on(q.stop) }, () => code(ctx, ['WITH RECURSIVE … UNION ALL …'], 560, 770, 800, { size: 38 }))
    })
  },
  sounds: (q) => [
    { kind: 'low', at: q.back },
    { kind: 'pop', at: q.daily },
    { kind: 'pop', at: q.avg, up: 1 },
    { kind: 'pop', at: q.cmp, up: 2 },
    { kind: 'chime', at: q.story },
    { kind: 'tick', at: q.same },
    { kind: 'chime', at: q.easy, soft: true },
    ...[0, 1, 2].map((i) => ({ kind: 'pop', at: q._rec + 0.9 + i * 0.9, up: i })),
  ],
})
