// 교육 영상 "조인 방식 세 가지" 의 그림: 두 표가 양쪽에 남고 잇는 방법만 바뀜 → 예상과 실제가 어긋난 막대.
import script from './sql-plan.script.js'
import { MONO, arrive, arrow, box, chip, clamp, color, layer, note, text } from '../draw.js'
import { bar, code } from '../interview.js'
import { card, lecture } from '../lecture.js'

export { script }

const col = (ctx, x, name, list, { y = 250, gap = 82, hot = () => false, w = 260 } = {}) => {
  chip(ctx, name, x + w / 2, y - 50, { size: 36 })
  list.forEach((v, i) => {
    const lit = hot(v, i)
    box(
      ctx,
      { x, y: y + i * gap, w, h: 66, r: 14 },
      { fill: lit ? color.skySoft : color.white, stroke: lit ? color.sky : color.faint, width: lit ? 6 : 4 },
    )
    text(ctx, String(v), x + w / 2, y + i * gap + 47, { size: 38, weight: 800, align: 'center' })
  })
}
const mid = (i, y = 250, gap = 82) => y + i * gap + 33
const FEW = ['7번', '3번']
const MANY = ['3번', '9번', '1번', '7번', '5번', '2번', '8번']
const SORTED = ['1번', '2번', '3번', '5번', '7번', '8번', '9번']

export const { images, cues, draw, poster, sounds, music } = lecture({
  script,
  name: '윤성호 · DBA',
  title: ['똑같은 JOIN,', '잇는 방법은 세 가지'],
  cues: (w) => ({
    each: w('nested', '왼쪽 한 줄마다'),
    few: w('nested', '왼쪽이 몇'),
    slots: w('hash', '작은'),
    scan: w('hash', '큰 표를'),
    big: w('hash', '큰 표끼리'),
    zip: w('merge', '지퍼처럼'),
    guess: w('who', '줄 수를'),
    cheap: w('who', '가장'),
    four: w('wrong', '네 줄인'),
    real: w('wrong', '사십만'),
    side: w('fix', '예상과'),
    fresh: w('fix', '통계를'),
  }),
  rules: [
    ['방법을', '느린 조인을 만나면', '방법 탓은 나중에', 'Nested Loop · Hash · Merge'],
    ['예상한', '먼저', '예상 줄 수 보기', 'EXPLAIN ANALYZE'],
  ],
  turn: 'fix',
  hard: 'wrong',
  poster: (q) => q.scan + 1.2,
  body(ctx, t, q, { on, S }) {
    S('ask', 'nested', () =>
      ['하나씩 찾기', '해시', '머지'].forEach((s, i) =>
        layer(ctx, { alpha: arrive(t, 1.6 + i * 0.6) }, () =>
          card(ctx, { x: 120 + i * 370, y: 500, w: 340, h: 200 }, s, ['Nested Loop', 'Hash Join', 'Merge Join'][i], {
            size: 48,
          }),
        ),
      ),
    )
    S('nested', 'hash', () => {
      const step = t < q.each ? -1 : Math.min(1, Math.floor((t - q.each) / 1.5))
      col(ctx, 380, '회원 2줄', FEW, { y: 420, hot: (_, i) => i === step })
      col(ctx, 1280, '제보', MANY, { hot: (v) => FEW.indexOf(v) >= 0 && FEW.indexOf(v) <= step })
      FEW.forEach((v, i) =>
        arrow(ctx, [655, mid(i, 420)], [1265, mid(MANY.indexOf(v))], on(q.each + 0.2 + i * 1.5), { width: 8 }),
      )
    })
    note(ctx, t, '몇 줄뿐이면 제일 빨라요', q.few, q._hash, { y: 875, fill: color.sky, size: 40 })
    S('hash', 'merge', () => {
      const filled = clamp((t - q.slots) / 1.2) * 4
      col(ctx, 160, '작은 표', ['7번', '3번', '1번', '8번'], { hot: (_, i) => i < filled })
      chip(ctx, '해시 칸', 960, 200, { size: 36, fill: color.sky })
      ;['1번', '3번', '7번', '8번'].forEach((v, i) => {
        box(ctx, { x: 830, y: 250 + i * 110, w: 260, h: 90, r: 14 }, { fill: color.white, stroke: color.sky, width: 5 })
        if (i < filled) text(ctx, v, 960, 310 + i * 110, { size: 42, weight: 800, align: 'center', fill: color.sky })
      })
      arrow(ctx, [440, 420], [810, 420], on(q.slots), { width: 9 })
      const at = Math.floor((t - q.scan) / 0.33)
      col(ctx, 1500, '큰 표', MANY, { hot: (_, i) => t > q.scan && i <= at })
      arrow(ctx, [1480, 470], [1110, 470], on(q.scan), { width: 9 })
    })
    note(ctx, t, '큰 표를 딱 한 번만 훑어요', q.big - 0.4, q._merge, { y: 875, fill: color.sky, size: 40 })
    S('merge', 'who', () => {
      const at = t < q.zip ? -1 : Math.floor((t - q.zip) / 0.3)
      col(ctx, 480, '회원 (순서대로)', SORTED, { hot: (_, i) => i <= at })
      col(ctx, 1180, '제보 (순서대로)', SORTED, { hot: (_, i) => i <= at })
      SORTED.forEach((_, i) => arrow(ctx, [755, mid(i)], [1165, mid(i)], on(q.zip + i * 0.3, 0.25), { width: 7 }))
    })
    S('who', 'wrong', () => {
      card(ctx, { x: 710, y: 180, w: 500, h: 170 }, '데이터베이스', t > q.guess ? '몇 줄일까?' : '', { size: 54 })
      ;[
        ['하나씩 찾기', '비용 28'],
        ['해시', '비용 5,435'],
        ['머지', '비용 9,120'],
      ].forEach(([a, b], i) => {
        const win = i === 0 && t > q.cheap
        arrow(ctx, [960, 360], [430 + i * 530, 530], on(q.guess + i * 0.15), {
          width: 7,
          stroke: win ? color.sky : color.faint,
        })
        layer(ctx, { alpha: arrive(t, q.guess + i * 0.15) }, () =>
          card(ctx, { x: 210 + i * 530, y: 540, w: 440, h: 200 }, a, b, {
            size: 50,
            tone: win ? color.sky : color.faint,
            fill: win ? color.skySoft : color.white,
          }),
        )
      })
    })
    const pair = (a, b) => {
      const s = { x: 180, w: 1420, left: 300, h: 110 }
      bar(ctx, { ...s, y: 280, name: '예상', p: on(a) * 0.015, value: '4줄' })
      bar(ctx, {
        ...s,
        y: 470,
        name: '실제',
        p: arrive(t, b, 1) * 0.72,
        value: t > b ? '40만 줄' : '',
        tone: color.warn,
      })
    }
    S('wrong', 'fix', () => pair(q.four, q.real))
    note(ctx, t, '인덱스를 40만 번 찾아가요', q.real + 0.5, q._fix, { y: 760, fill: color.warn, size: 48 })
    S('fix', 'end', () => {
      code(ctx, ['Nested Loop', '  (cost=4.74..28.22 rows=4)', '  (actual rows=400000)'], 300, 190, 1320, {
        size: 48,
        hot: t > q.side ? [2] : [],
      })
      layer(ctx, { alpha: on(q.fresh - 0.4) }, () => {
        arrow(ctx, [960, 520], [960, 610], 1, { width: 10 })
        chip(ctx, 'ANALYZE commute_reports;', 960, 690, { size: 46, font: MONO, fill: color.sky })
        text(ctx, '통계를 새로 모으기', 960, 800, { size: 42, weight: 700, align: 'center', fill: color.gray })
      })
    })
  },
  sounds: (q) => [
    ...[0, 1, 2].map((i) => ({ kind: 'pop', at: 1.6 + i * 0.6, up: i })),
    { kind: 'slide', at: q.each + 0.2 },
    { kind: 'slide', at: q.each + 1.7 },
    { kind: 'pop', at: q.slots },
    { kind: 'slide', at: q.scan },
    { kind: 'chime', at: q.zip },
    { kind: 'tick', at: q.guess },
    { kind: 'pop', at: q.cheap, up: 2 },
    { kind: 'thud', at: q.real },
    { kind: 'low', at: q.side },
    { kind: 'chime', at: q.fresh },
  ],
})
